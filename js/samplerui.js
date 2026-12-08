/*
 * Échantillonneur (js/sampler.js), interface :
 *   SS.samplerPanel : fenêtre d'une piste Boucle (maquette validée le 2026-12-04) : « Mes sons » à gauche (sons de
 *     départ et sons importés, ▷ pour écouter, Importer ou glisser un fichier), à droite le son choisi : sa longueur en
 *     mesures (− / ＋, tempo d'origine déduit), Normaliser, À l'envers, Écouter, sa forme d'onde découpée en mesures,
 *     le Warp (Étirer, Platine, Sans) et le filtre DJ. Tout s'entend aussitôt ; Annuler rétablit la piste d'avant.
 *   SS.samplerLane : dans la Grille, la forme d'onde de la boucle répétée sur la scène, à la place des cases ; clic :
 *     la fenêtre. build(track, grid, app) depuis js/ui.js (buildTrack), refresh(track), at(step), subtitle(track).
 */
window.SS = window.SS || {};

(() => {
  const el = (tag, cls, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    kids.flat().forEach((k) => k != null && n.append(k));
    return n;
  };
  const SM = () => SS.sampler;
  const cssVar = (name, dflt = '#e8b04a') => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || dflt;
  const fr = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
  const barsLabel = (n) => `${n} mesure${n > 1 ? 's' : ''}`;
  const djLabel = (v) => (Math.abs(v) < 0.02 ? 'ouvert' : (v < 0 ? 'passe-bas ' : 'passe-haut ') + Math.round(Math.abs(v) * 100) + ' %');

  /**
   * Dessine une forme d'onde (pics) dans un canvas : reps = nombre de fois que le son est répété sur la largeur,
   * beats = temps sur la largeur (un trait par temps, plus marqué à chaque mesure de perBar temps), head = barre de lecture (0..1).
   */
  function drawWave(cv, pk, { reps = 1, beats = 4, perBar = 4, color, head = null, marks = null } = {}) {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.min(4096, Math.round(r.width * dpr))), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) (cv.width = W), (cv.height = H);
    const c = cv.getContext('2d');
    c.clearRect(0, 0, W, H);
    if (pk) {
      const mid = H / 2;
      c.fillStyle = color;
      for (let x = 0; x < W; x++) {
        const f = ((x / W) * reps) % 1;
        const v = pk[Math.min(pk.length - 1, Math.floor(f * pk.length))] || 0;
        const h = Math.max(1, v * (H / 2 - 2));
        c.fillRect(x, mid - h, 1, h * 2);
      }
    }
    for (let k = 1; k < beats; k++) {
      c.fillStyle = k % perBar === 0 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)';
      c.fillRect(Math.round((k / beats) * W), 0, Math.max(1, dpr), H);
    }
    // tranches (mode Tranches) : un fond de couleur par tranche, son numéro, la tranche choisie plus marquée
    if (marks) {
      const css = getComputedStyle(cv);
      marks.forEach((m) => {
        const x0 = Math.round(m.from * W), x1 = Math.round(m.to * W);
        const col = m.color.startsWith('var(') ? css.getPropertyValue(m.color.slice(4, -1)).trim() || '#888' : m.color;
        c.globalAlpha = m.sel ? 0.32 : 0.12;
        c.fillStyle = col;
        c.fillRect(x0, 0, Math.max(1, x1 - x0), H);
        c.globalAlpha = 1;
        c.fillRect(x0, 0, Math.max(1, dpr), H);
        c.font = `${11 * dpr}px system-ui, sans-serif`;
        c.fillText(m.label, x0 + 3 * dpr, 12 * dpr);
      });
    }
    if (head != null) {
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.fillRect(Math.round(head * W), 0, Math.max(1, 1.5 * dpr), H);
    }
  }

  /* ================================================================== */
  /* Fenêtre de la piste                                                 */
  /* ================================================================== */
  SS.samplerPanel = (() => {
    let app = null;
    let track = null;
    let snap = null;
    let dlg = null;
    let q = '';
    let listening = null; // clé du son en écoute dans la liste
    let pads = null; // partie Tranches (js/samplerpads.js)
    let fx = null; // pads d'effets du mode Boucle (js/samplerfx.js)
    let mic = null; // enregistrement au micro en cours
    const tr = () => SM().modeOf(track) === 'tranches';
    const MODE_TITLES = { boucle: '◉ Boucle', tranches: '▦ Tranches', instrument: '♪ Instrument' };
    /** Passage en Tranches d'une piste vide : découpe aux attaques, chaque tranche à sa place dans la scène. */
    function firstTranches() {
      const s = S();
      const buf = SM().bufferFor(SS.audio.ensureCtx(), s);
      if (!buf) return;
      const d = data();
      d.chop = d.chop || { how: 'attaques', seuil: 0.5 };
      d.slices = SM().chopTimes(d.chop, { dur: buf.duration, bars: s.bars, beats: (s.info && s.info.beats) || 4, data: buf.getChannelData(0), sr: buf.sampleRate });
      const L = SM().loopSteps(app.project(), s.bars);
      const one = SM().originalPattern(d.slices, buf.duration, L);
      const n = SS.trackLen(app.project(), track);
      const evs = [];
      for (let o = 0; o < n; o += L) one.forEach((e) => o + e.step < n && evs.push({ ...e, step: o + e.step, len: Math.min(e.len, n - o - e.step), notes: e.notes.slice() }));
      track.events = evs;
    }
    const changed = () => app && app.changed();
    const S = () => SM().settings(track);
    const data = () => (track.sampler = track.sampler || {});
    function set(k, v) {
      data()[k] = v;
      changed();
      app.renderTrack && app.renderTrack(track);
      head();
      wave();
    }

    /** Choisit un son pour la piste : mesures devinées, nom de la piste s'il était celui par défaut. */
    async function choose(src, dur = 0) {
      const ctx = SS.audio.ensureCtx();
      const old = S().info;
      track.sampler = { ...SM().settingsFor(src, { dur, tempo: app.project().tempo }), ...(track.sampler && track.sampler.dj ? { dj: track.sampler.dj } : {}) };
      const info = SM().findSound(src);
      if (info && (!track.name || track.name === 'Boucle' || (old && track.name === old.nom))) track.name = info.nom;
      changed();
      app.renderTrack && app.renderTrack(track);
      render();
      await SM().loadRaw(ctx, src);
      head();
      wave();
    }
    async function importFiles(files) {
      // un .zip de sons : la fenêtre du kit, puis la piste joue le kit (un son par pad)
      const zip = [...files].find((f) => /\.zip$/i.test(f.name));
      if (zip && SS.samplerKitUi) {
        const ok = await SS.samplerKitUi.open(zip.name, new Uint8Array(await zip.arrayBuffer()), { onDone: async (src) => (await choose(src), renderLib()) });
        if (!ok) SS.ui.toast(`« ${zip.name} » : pas de sons dans ce zip.`);
        return;
      }
      const list = [...files].filter((f) => SM().isAudioFile(f));
      if (!list.length) return SS.ui.toast('Ce fichier n’est pas un son (WAV, MP3, AIFF, FLAC, OGG, M4A).');
      let last = null;
      for (const f of list) {
        try {
          last = await SM().importFile(f);
        } catch (e) {
          console.warn(e);
          SS.ui.toast(`« ${f.name} » : son illisible par le navigateur.`);
        }
      }
      if (last) await choose(last.src, last.dur);
      renderLib();
    }

    /* ---------- Mes sons ---------- */
    const srcId = (src) => (src.lib === 'depart' ? 'd:' + src.id : 'u:' + src.key);
    /* famille Voix : puces de sous-familles, voix de femme / d'homme, tonalité de la scène d'abord */
    const vf = { sous: null, voix: null, key: true };
    function songKeyStr() {
      const k = SS.sceneKey(app.project());
      return k ? `${k.tonic} ${k.mode || 'major'}` : null;
    }
    /** Badge de tonalité d'un son : ✓ s'il va avec la scène, sinon sa tonalité courte (« Ré m »). */
    function keyBadge(x, sk) {
      if (!x.tonalite || !SS.samplerBand) return null;
      const fit = SS.samplerBand.keyFit(x.tonalite, sk);
      if (!fit.known) return null;
      return fit.ok && sk
        ? el('span', 'smp-key ok', { text: '✓', title: `${x.tonalite} : dans la tonalité de la scène` })
        : el('span', 'smp-key', { text: x.tonalite.replace(' mineur', ' m').replace(' majeur', ''), title: x.tonalite });
    }
    function voixBar(g, sk) {
      const D = SS.DEPART || {};
      const subs = (D.sous || []).filter((f) => g.sons.some((x) => x.sous === f.id));
      const voices = [['femme', 'Femme'], ['homme', 'Homme']].filter(([v]) => g.sons.some((x) => x.voix === v));
      if (subs.length < 2 && !voices.length) return [];
      const chip = (label, on, fn) => {
        const b = el('button', 'smp-chip' + (on ? ' on' : ''), { type: 'button', text: label, 'aria-pressed': String(on) });
        b.addEventListener('click', (e) => (e.stopPropagation(), fn(), renderLib()));
        return b;
      };
      const out = [el('div', 'smp-chips', {}, chip('Toutes', !vf.sous, () => (vf.sous = null)), ...subs.map((f) => chip(f.nom, vf.sous === f.id, () => (vf.sous = vf.sous === f.id ? null : f.id))))];
      const row = el('div', 'smp-chips smp-chips2', {});
      if (voices.length) row.append(...voices.map(([v, l]) => chip(l, vf.voix === v, () => (vf.voix = vf.voix === v ? null : v))));
      if (sk) row.append(chip('✓ Tonalité d’abord', vf.key, () => (vf.key = !vf.key)));
      if (row.children.length) out.push(row);
      return out;
    }
    function voixSons(g, sk) {
      let sons = g.sons.filter((x) => (!vf.sous || x.sous === vf.sous) && (!vf.voix || x.voix === vf.voix));
      if (vf.key && sk && SS.samplerBand) {
        const fits = (x) => (x.tonalite && SS.samplerBand.keyFit(x.tonalite, sk).ok ? 0 : 1);
        sons = sons.map((x, i) => [x, i]).sort((a, b) => fits(a[0]) - fits(b[0]) || a[1] - b[1]).map((a) => a[0]);
      }
      return sons;
    }
    function renderLib() {
      const box = dlg.querySelector('#smpLib');
      const cur = S().src;
      const groups = SM().library(q);
      const sk = songKeyStr();
      box.replaceChildren(
        ...groups.flatMap((g) => [
          el('div', 'smp-grp', { text: g.id === 'voix' ? `${g.nom} · ${g.sons.length}` : g.nom }),
          ...(g.id === 'voix' ? voixBar(g, sk) : []),
          ...(g.id === 'voix' ? voixSons(g, sk) : g.sons).map((x) => {
            const id = srcId(x.src);
            const on = cur && srcId(cur) === id;
            const play = el('button', 'smp-listen' + (listening === id ? ' on' : ''), { type: 'button', title: 'Écouter', 'aria-label': `Écouter ${x.nom}`, text: listening === id ? '■' : '▷' });
            play.addEventListener('click', async (e) => {
              e.stopPropagation();
              if (listening === id) {
                SM().stopListen();
                listening = null;
                return renderLib();
              }
              listening = id;
              renderLib();
              const ok = await SM().listen(x.src, { onEnd: () => listening === id && ((listening = null), dlg.open && renderLib()) });
              if (!ok) SS.ui.toast('Ce son n’est plus dans ce navigateur.');
            });
            const row = el('div', 'smp-item' + (on ? ' sel' : ''), { role: 'option', 'aria-selected': String(!!on), tabindex: 0, title: x.tonalite ? `Tonalité : ${x.tonalite}` : null }, play, el('span', 'smp-nm', { text: x.nom }), keyBadge(x, sk), el('span', 'smp-meta', { text: x.meta }));
            row.addEventListener('click', () => choose(x.src, x.duree));
            row.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choose(x.src, x.duree)));
            return row;
          }),
        ]),
        ...(groups.length ? [] : [el('div', 'smp-empty', { text: 'Aucun son' })])
      );
    }

    /* ---------- le son choisi ---------- */
    function head() {
      const s = S();
      const info = s.info;
      const ctx = SS.audio.ensureCtx();
      const dur = SM().duration(ctx, s) || (info && info.duree) || s.dur || 0;
      dlg.querySelector('#smpName').textContent = info ? info.nom : 'Choisis un son';
      // son de « Mes sons » absent de ce navigateur (chanson venue d'ailleurs sans ses sons) : Retrouver…
      const miss = s.src && s.src.lib === 'user' && SM().loaded(ctx, s.src) === null;
      dlg.querySelector('#smpMiss').hidden = !miss;
      if (miss) dlg.querySelector('#smpMissName').textContent = `${s.src.name || 'Son importé'} · piste « ${track.name} »`;
      dlg.querySelector('#smpBars').textContent = barsLabel(s.bars);
      const bpm = dur ? SM().srcBpm(dur, s.bars, (info && info.beats) || 4) : null;
      dlg.querySelector('#smpBpm').textContent = bpm ? `${fr(bpm)} BPM d’origine` : '';
      dlg.querySelector('#smpNorm').classList.toggle('on', !!s.norm);
      dlg.querySelector('#smpRev').classList.toggle('on', !!s.rev);
      dlg.querySelectorAll('#smpWarp button').forEach((b) => b.classList.toggle('on', b.dataset.w === s.warp));
      const dj = dlg.querySelector('#smpDj');
      if (document.activeElement !== dj) dj.value = s.dj || 0;
      dlg.querySelector('#smpDjV').textContent = djLabel(s.dj || 0);
      dlg.querySelector('#smpTrack').textContent = `Piste « ${track.name} » · tempo de la chanson ${app.project().tempo} BPM`;
      dlg.querySelectorAll('.smp-need').forEach((b) => (b.disabled = !s.src));
      const m = SM().modeOf(track);
      const t = m === 'tranches';
      dlg.querySelectorAll('#smpMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
      dlg.querySelector('#smpTitle').textContent = MODE_TITLES[m];
      dlg.classList.toggle('smp-tranches', t);
      dlg.classList.toggle('smp-withpads', true);
      pads.pads.hidden = m === 'boucle';
      fx.box.hidden = m !== 'boucle';
      if (m === 'boucle') fx.render();
      dlg.querySelectorAll('.smp-loop').forEach((x) => (x.hidden = m !== 'boucle'));
      dlg.querySelectorAll('.smp-bars').forEach((x) => (x.hidden = m === 'instrument'));
      const pt = s.pitch || 0;
      dlg.querySelector('#smpPitchV').textContent = pt ? `${pt > 0 ? '+' : '−'}${Math.abs(pt)} demi-ton${Math.abs(pt) > 1 ? 's' : ''}` : 'Hauteur d’origine';
      dlg.querySelector('#smpPitch').hidden = m !== 'boucle' || s.warp === 'platine';
      if (m !== 'boucle' && pads) pads.render();
    }
    function wave() {
      const s = S();
      const cv = dlg.querySelector('#smpWave');
      const ctx = SS.audio.ensureCtx();
      const pk = s.src ? SM().peaks(ctx, s, 1200) : null;
      const P = app.project();
      const perBar = SS.stepsPerBar(P) / SS.stepsPerBeat(P);
      drawWave(cv, pk, { beats: SM().modeOf(track) === 'instrument' ? 0 : s.bars * perBar, perBar, color: cssVar('--c-amber'), marks: tr() ? pads.marks() : null, head: tr() ? pads.head() : null });
    }

    function build() {
      dlg = el('dialog', 'smp-dialog', { 'aria-labelledby': 'smpTitle' });
      dlg.innerHTML = `<form method="dialog">
        <div class="smp-top"><h2 id="smpTitle">◉ Boucle</h2><span class="smp-seg" id="smpMode"><button type="button" data-m="boucle">Boucle</button><button type="button" data-m="tranches">Tranches</button><button type="button" data-m="instrument">Instrument</button></span><span class="spacer"></span></div>
        <div class="smp-body">
          <section class="smp-lib">
            <h3>Mes sons</h3>
            <input type="search" id="smpQ" placeholder="Chercher…" aria-label="Chercher un son">
            <div class="smp-list" id="smpLib" role="listbox" aria-label="Mes sons"></div>
            <label class="smp-drop" id="smpDrop" tabindex="0">＋ Importer un son, une vidéo ou un kit (.zip)<input type="file" id="smpFile" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aif,.aiff,video/*,.mp4,.mov,.zip" multiple hidden></label>
            <div class="smp-row smp-microw"><button type="button" class="btn smp-mic" id="smpMic">● Micro</button><span class="smp-val" id="smpMicT"></span></div>
          </section>
          <section class="smp-main">
            <div class="smp-head">
              <span class="smp-name" id="smpName"></span>
              <span class="smp-stepper smp-bars"><button type="button" id="smpBarsM" class="smp-need" aria-label="Une mesure de moins">−</button><span id="smpBars"></span><button type="button" id="smpBarsP" class="smp-need" aria-label="Une mesure de plus">＋</button></span>
              <span class="smp-bpm smp-bars" id="smpBpm"></span>
              <span class="spacer"></span>
              <button type="button" class="btn smp-need" id="smpNorm">Normaliser</button>
              <button type="button" class="btn smp-need" id="smpRev">À l’envers</button>
              <button type="button" class="btn smp-need" id="smpPlay">▷ Écouter</button>
              <button type="button" class="btn smp-need" id="smpResample">● Rééchantillonner</button>
            </div>
            <div class="smp-miss" id="smpMiss" hidden><span class="ic">⚠</span><span class="tx"><b>Son absent</b><small id="smpMissName"></small></span><button type="button" class="btn" id="smpFind">Retrouver…</button></div>
            <div class="smp-wave"><canvas id="smpWave"></canvas></div>
            <div id="smpTr" class="smp-tr"></div>
            <div class="smp-row">
              <span class="smp-lab smp-loop">Warp</span>
              <span class="smp-seg smp-loop" id="smpWarp"></span>
              <span class="smp-stepper smp-loop smp-pitch" id="smpPitch"><button type="button" id="smpPitchM" class="smp-need" aria-label="Un demi-ton plus bas">−</button><span id="smpPitchV"></span><button type="button" id="smpPitchP" class="smp-need" aria-label="Un demi-ton plus haut">＋</button></span>
              <span class="smp-lab">Filtre DJ</span>
              <input type="range" id="smpDj" min="-1" max="1" step="0.01" aria-label="Filtre DJ">
              <output class="smp-val" id="smpDjV"></output>
            </div>
          </section>
          <div id="smpPadsCol" class="smp-padscol"></div>
        </div>
        <div class="dlg-footer"><span class="amb-muted" id="smpTrack"></span><span class="spacer"></span><button type="button" class="btn" id="smpCancel">Annuler</button><button type="submit" class="btn btn-accent" value="ok">OK</button></div>
      </form>`;
      document.body.append(dlg);
      const $ = (s) => dlg.querySelector(s);
      $('.smp-lib h3').append(SS.helpTip('Les sons fournis avec StepSeq (libres de droits) et ceux que tu importes. Clic : la piste joue ce son. ▷ : écouter. Un son importé reste dans ce navigateur : il n’est jamais envoyé en ligne, et une chanson exportée ne garde que son nom.', 'Mes sons'));
      $('.smp-head .smp-bpm').after(SS.helpTip('Le nombre de mesures est deviné d’après la durée du son ; s’il est faux, la boucle va trop vite ou trop lentement : change-le avec − et ＋. Le tempo d’origine en découle.', 'Mesures'));
      SM().WARPS.forEach((w) => $('#smpWarp').append(el('button', null, { type: 'button', 'data-w': w.id, text: w.label, class: 'smp-need' })));
      pads = SS.samplerPads.build({ track: () => track, S, changed, renderTrack: () => app.renderTrack && app.renderTrack(track), project: () => app.project(), redraw: () => wave(), lib: () => renderLib() });
      fx = SS.samplerFx.build({ track: () => track, changed, renderTrack: () => app.renderTrack && app.renderTrack(track) });
      $('#smpTr').append(pads.chop, pads.seq);
      pads.bindWave($('#smpWave'));
      $('#smpFind').addEventListener('click', async () => {
        const key = S().src && S().src.key;
        const n = await SS.songSoundsUi.retrouver(app.project(), key, () => {
          changed();
          app.renderTrack && app.renderTrack(track);
        });
        if (!n) return;
        await SM().loadRaw(SS.audio.ensureCtx(), S().src);
        render();
        head();
        wave();
      });
      $('#smpMiss').append(SS.helpTip('Ce son vient de « Mes sons » d’un autre navigateur : la chanson ne garde que son nom. Retrouver… : choisis le fichier (plusieurs à la fois : les autres sons absents de même nom sont retrouvés aussi). Pour l’éviter, enregistre la chanson avec « Joindre mes sons ».', 'Son absent'));
      // Échap pendant une prise Au doigt : arrête la prise, pas la fenêtre
      dlg.addEventListener('cancel', (e) => {
        if (pads.tapping()) e.stopImmediatePropagation(), e.preventDefault(), pads.stop();
      });
      $('#smpPadsCol').append(pads.pads, fx.box);
      $('#smpResample').after(SS.helpTip('Resample de la MPC : la piste seule, telle qu’on l’entend dans la scène (motif, Warp, effets, filtre), devient un nouveau son de « Mes sons », calé sur les mesures de la scène.', 'Rééchantillonner'));
      $('#smpMicT').after(SS.helpTip('Enregistre le micro (ou l’entrée de la carte son) dans « Mes sons » ; ● pour commencer, ■ pour arrêter (une minute au plus). Le son reste dans ce navigateur.', 'Micro'));
      $('#smpResample').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        if (b.disabled) return;
        b.disabled = true;
        b.textContent = '● Calcul…';
        try {
          const r = await SM().resample(app.project(), track, `${track.name} rééch. ${app.project().tempo}`);
          if (!r) SS.ui.toast('Rien à rééchantillonner : la piste ne joue rien dans cette scène.');
          else {
            SS.ui.toast(`« ${r.src.name.replace(/\.wav$/, '')} » ajouté à Mes sons (${r.bars} mesure${r.bars > 1 ? 's' : ''}).`);
            renderLib();
          }
        } catch (err) {
          console.warn(err);
          SS.ui.toast('Rééchantillonnage impossible : ' + err.message);
        } finally {
          b.disabled = !S().src;
          b.textContent = '● Rééchantillonner';
        }
      });
      $('#smpMic').addEventListener('click', async () => {
        const b = $('#smpMic');
        if (mic) {
          const m = mic;
          mic = null;
          clearInterval(m.timer);
          b.classList.remove('on');
          b.textContent = '● Micro';
          $('#smpMicT').textContent = '';
          try {
            const r = await m.rec.stop();
            await choose(r.src, r.dur);
            renderLib();
          } catch (err) {
            console.warn(err);
            SS.ui.toast('Enregistrement illisible par le navigateur.');
          }
          return;
        }
        try {
          const rec = await SM().micStart();
          const t0 = Date.now();
          mic = { rec, timer: null };
          b.classList.add('on');
          b.textContent = '■ Arrêter';
          const tick = () => {
            const s = Math.floor((Date.now() - t0) / 1000);
            $('#smpMicT').textContent = `0:${String(s).padStart(2, '0')}`;
            if (s >= 60) b.click();
          };
          tick();
          mic.timer = setInterval(tick, 250);
        } catch (err) {
          console.warn(err);
          SS.ui.toast('Micro indisponible : autorise-le dans le navigateur, ou branche une entrée son.');
        }
      });
      $('#smpMode').after(SS.helpTip('Boucle : le son entier, calé sur le tempo (Clip de la MPC). Tranches : le son découpé, une tranche par pad, que les notes de la piste jouent (programme Drum de la MPC). Instrument : le son joué à toutes les hauteurs par les notes de la piste, comme un clavier (Keygroup de la MPC).', 'Mode'));
      $('#smpMode').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-m]');
        if (!b || !S().src) return;
        const d = data();
        pads.reset();
        fx.stop();
        // les effets enregistrés du mode Boucle (notes 0–7) ne veulent rien dire en Tranches ou en Instrument
        if (b.dataset.m !== 'boucle' && (track.events || []).some((x) => SM().isFxEvent(x))) track.events = track.events.filter((x) => !SM().isFxEvent(x));
        if (b.dataset.m === 'tranches' || b.dataset.m === 'instrument') d.mode = b.dataset.m;
        else delete d.mode;
        // première fois en Tranches : découpe aux attaques et motif d'origine, la boucle se rejoue telle quelle
        if (d.mode === 'tranches' && !(track.events || []).length) firstTranches();
        changed();
        app.renderTrack && app.renderTrack(track);
        render();
      });
      dlg.addEventListener('keydown', (e) => (SM().modeOf(track) === 'boucle' ? fx.key(e) : pads.key(e)) && e.preventDefault());
      dlg.addEventListener('keyup', (e) => (pads.keyUp(e), fx.keyUp(e)));
      const warpTip = SS.helpTip('Étirer : la boucle suit le tempo de la chanson sans changer de hauteur, d’un seul tenant (voix, accords, guitares). Rythmique : chaque double croche repart sur son temps, les attaques restent nettes (batterie). Platine : comme un vinyle accéléré, la hauteur suit la vitesse. Sans : vitesse d’origine, la boucle repart à chaque tour. − / ＋ : transposer en demi-tons sans changer la durée (sauf Platine).', 'Warp');
      warpTip.classList.add('smp-loop');
      $('#smpWarp').after(warpTip);
      $('#smpDjV').after(SS.helpTip('À gauche : coupe les aigus (passe-bas). À droite : coupe les graves (passe-haut). Pour un mouvement au fil de la chanson : l’automation Filtre de la piste.', 'Filtre DJ'));
      $('#smpQ').addEventListener('input', (e) => {
        q = e.target.value;
        renderLib();
      });
      $('#smpFile').addEventListener('change', (e) => {
        importFiles(e.target.files);
        e.target.value = '';
      });
      const drop = $('#smpDrop');
      drop.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), $('#smpFile').click()));
      dlg.addEventListener('dragover', (e) => {
        if (![...(e.dataTransfer.types || [])].includes('Files')) return;
        e.preventDefault();
        drop.classList.add('hot');
      });
      dlg.addEventListener('dragleave', (e) => e.target === dlg && drop.classList.remove('hot'));
      dlg.addEventListener('drop', (e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        drop.classList.remove('hot');
        importFiles(e.dataTransfer.files);
      });
      $('#smpBarsM').addEventListener('click', () => set('bars', Math.max(1, S().bars - 1)));
      $('#smpBarsP').addEventListener('click', () => set('bars', Math.min(SM().MAX_BARS, S().bars + 1)));
      $('#smpNorm').addEventListener('click', () => set('norm', !S().norm || undefined));
      $('#smpRev').addEventListener('click', () => set('rev', !S().rev || undefined));
      $('#smpPitchM').addEventListener('click', () => set('pitch', Math.max(-SM().PITCH_MAX, (S().pitch || 0) - 1) || undefined));
      $('#smpPitchP').addEventListener('click', () => set('pitch', Math.min(SM().PITCH_MAX, (S().pitch || 0) + 1) || undefined));
      $('#smpWarp').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-w]');
        if (b) set('warp', b.dataset.w);
      });
      $('#smpDj').addEventListener('input', (e) => {
        data().dj = +e.target.value;
        $('#smpDjV').textContent = djLabel(+e.target.value);
      });
      $('#smpDj').addEventListener('change', () => changed());
      $('#smpDj').addEventListener('dblclick', (e) => {
        e.target.value = 0;
        set('dj', 0);
      });
      $('#smpPlay').addEventListener('click', () => SS.audio.preview(track, SM().modeOf(track) === 'instrument' ? S().root : 60, Math.min(8, SM().duration(SS.audio.ensureCtx(), S()) || 4)));
      $('#smpCancel').addEventListener('click', () => {
        restore();
        dlg.close();
      });
      dlg.addEventListener('cancel', () => restore());
      dlg.addEventListener('close', () => {
        SM().stopListen();
        pads.stop();
        fx.stop();
        if (mic) {
          clearInterval(mic.timer);
          mic.rec.cancel();
          mic = null;
          dlg.querySelector('#smpMic').classList.remove('on');
          dlg.querySelector('#smpMic').textContent = '● Micro';
          dlg.querySelector('#smpMicT').textContent = '';
        }
        listening = null;
        window.removeEventListener('resize', wave);
      });
    }
    function restore() {
      if (!snap) return;
      if (snap.sampler) track.sampler = JSON.parse(snap.sampler);
      else delete track.sampler;
      track.name = snap.name;
      track.events = JSON.parse(snap.events);
      changed();
      app.renderTrack && app.renderTrack(track);
    }
    function render() {
      renderLib();
      head();
      requestAnimationFrame(wave);
    }
    function open(t) {
      if (!SS.isSampler(t)) return;
      const ctx = SS.audio.ensureCtx();
      track = t;
      snap = { sampler: t.sampler ? JSON.stringify(t.sampler) : null, name: t.name, events: JSON.stringify(t.events || []) };
      if (!dlg) build();
      pads.reset();
      fx.stop();
      dlg.querySelector('#smpQ').value = q;
      render();
      dlg.returnValue = '';
      dlg.showModal();
      window.addEventListener('resize', wave);
      const s = S();
      if (s.src) SM().loadRaw(ctx, s.src).then(() => dlg.open && track === t && (head(), wave()));
    }
    function init(appApi) {
      app = appApi;
    }
    return { init, open, importFiles: (files) => importFiles(files) };
  })();

  /* ================================================================== */
  /* Bande de la Grille                                                  */
  /* ================================================================== */
  SS.samplerLane = (() => {
    const lanes = new Map(); // track.id -> { lane, redraw, step }
    let app = null;

    function subtitle(track) {
      const s = SM().settings(track);
      const w = (SM().WARPS.find((x) => x.id === s.warp) || {}).label;
      if (s.mode === 'instrument') return s.info ? `Instrument · ${s.info.nom} · ${SS.noteNameFr(s.root)}` : 'Instrument · aucun son';
      if (s.mode === 'tranches') return s.info ? `Tranches · ${s.info.nom}${s.slices ? ` · ${s.slices.length} pads` : ''}` : 'Tranches · aucun son';
      const nfx = (track.events || []).filter((e) => SM().isFxEvent(e)).length;
      return s.info ? `Boucle · ${s.info.nom} · ${barsLabel(s.bars)} · ${w}${nfx ? ` · ${nfx} effet${nfx > 1 ? 's' : ''}` : ''}` : 'Boucle · aucun son';
    }

    function build(track, grid, appApi) {
      app = appApi;
      grid.classList.add('amb-grid');
      const cv = document.createElement('canvas');
      cv.style.width = '100%';
      cv.style.height = '100%';
      const tag = el('div', 'amb-tag');
      const lane = el('div', 'amb-lane smp-lane', { role: 'button', tabindex: 0, 'aria-label': `Boucle « ${track.name} » : ouvrir sa fenêtre` }, cv, tag);
      grid.append(lane);
      let x0 = 0, x1 = 1;
      const entry = { lane, step: -1, redraw: null };
      function measure() {
        const cells = grid._cells || [];
        const n = Math.min(cells.length, SS.trackLen(app.project(), track)) || cells.length;
        if (!n) return;
        x0 = cells[0].offsetLeft;
        const last = cells[n - 1];
        x1 = last.offsetLeft + last.offsetWidth;
        lane.style.left = x0 + 'px';
        lane.style.width = Math.max(1, x1 - x0) + 'px';
      }
      function draw() {
        const p = app.project();
        const s = SM().settings(track);
        const ctx = SS.audio.ensureCtx();
        const pk = s.src ? SM().peaks(ctx, s, 600) : null;
        if (s.src && !pk) SM().loadRaw(ctx, s.src).then((b) => b && lane.isConnected && draw()); // son absent (null) : pas de boucle sans fin
        const n = SS.trackLen(p, track);
        const L = SM().loopSteps(p, s.bars);
        const playing = SS.audio.isPlaying() && entry.step >= 0;
        drawWave(cv, pk, {
          reps: n / L,
          beats: n / SS.stepsPerBeat(p),
          perBar: SS.stepsPerBar(p) / SS.stepsPerBeat(p),
          color: track.color || cssVar('--c-amber'),
          head: playing ? (entry.step % n) / n : null,
        });
        tag.textContent = s.info ? `${s.info.nom} · ${barsLabel(s.bars)}` : 'clic : choisir un son';
      }
      entry.redraw = () => (measure(), draw());
      entry.draw = draw;
      lanes.set(track.id, entry);
      const open = () => !(SS.freeze && SS.freeze.guard(track)) && SS.samplerPanel.open(track);
      lane.addEventListener('click', open);
      lane.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()));
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => (lane.isConnected ? entry.redraw() : ro.disconnect()));
        ro.observe(grid);
      }
      requestAnimationFrame(entry.redraw);
      return lane;
    }
    function refresh(track) {
      const e = lanes.get(track.id);
      if (e && e.lane.isConnected) e.redraw();
    }
    function at(step) {
      lanes.forEach((e, id) => {
        if (!e.lane.isConnected) return lanes.delete(id);
        if (e.step === step) return;
        e.step = step;
        e.draw();
      });
    }
    return { build, refresh, at, subtitle };
  })();
})();
