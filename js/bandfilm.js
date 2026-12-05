/*
 * Assistant « Nouvelle chanson », parcours Musique de film : l'étape 1 du style film (repères, tempo calé sur la synchro,
 * émotions, courbes de tension et d'énergie), le thème et sa mélodie, l'orchestre et les écoutes de contrôle.
 * Sorti de js/band.js sans changement de comportement : SS.bandFilm(ctx) reçoit les outils et l'état de l'assistant
 * (ctx, donné par band.js au premier usage) et rend les fonctions que band.js appelle.
 */
window.SS = window.SS || {};
SS.bandFilm = (ctx) => {
  const { FM, S, dropEdits, renderSong, renderPresets, refresh, filmTpl, filmOf, setPreset, h, musicians, instOpts, tempo, filmSpec, noteName, musState, ensOf, wizSong, spec, kitOf, parseKeyStr, listenScene, L, preset, $ } = ctx;

    /* ---------- Musique de film : repères, tempo calé, émotions et courbes (étape 1, style film) ----------
     * Le modèle « La lumière revient » se lit (ses repères sont figés : ses accords et son thème sont écrits pour eux) ;
     * « Modifier les repères » en fait une scène libre. Dans la scène libre, chaque repère ouvre un passage (une scène de
     * la chanson) : temps, émoticône, nom, tension et énergie (1 à 5), synchro forte. Le tempo se cale sur la synchro. */
    /** Résumé d'un départ de musique de film (liste des départs). */
    function filmMeta(p) {
      const f = FM().TEMPLATES[p.id] || S.film || FM().blankScene();
      const tm = FM().timing(f);
      return `${tm.bpm} BPM · ${tm.bars} mesures · ${f.cues.length} repères`;
    }
    /** Un repère de la scène libre a changé : les réglages par scène repartent du nouveau plan, le tempo suit la synchro. */
    function filmChanged() {
      dropEdits(true);
      if (S.wiz) S.wiz.tempo = null;
      renderSong();
      renderPresets();
      refresh();
    }
    function filmEdit(fn) {
      if (filmTpl()) return;
      fn(S.film);
      // les lignes du tableau suivent les repères triés (FM().timing) : l'ordre de S.film.cues doit être le même
      S.film.cues.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
      filmChanged();
    }
    /** Le modèle devient une scène libre (mêmes repères, accords et thème gardés là où les passages ne changent pas de longueur). */
    function filmUnlock() {
      S.film = FM().editable(filmOf());
      setPreset('scene');
      filmChanged();
    }
    const TEN_C = '#d8d8e6'; // tension : blanc cassé, en pointillé
    const ENE_C = '#e5382f'; // énergie : rouge
    const emoC = (k) => FM().emoOf(k).color;
    /** Encre lisible (noire ou blanche) pour un numéro posé sur une couleur rendue à l'opacité a sur le fond du panneau. */
    function stripInk(hex, a) {
      const c = /^#([0-9a-f]{6})$/i.exec(hex || '');
      if (!c) return '#fff';
      const bg = [0x23, 0x23, 0x29]; // --bw-panel2
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const ch = [0, 2, 4].map((k, j) => a * parseInt(c[1].slice(k, k + 2), 16) + (1 - a) * bg[j]);
      const L = 0.2126 * lin(ch[0]) + 0.7152 * lin(ch[1]) + 0.0722 * lin(ch[2]);
      return L > 0.18 ? '#0d0d12' : '#fff'; // contraste le plus fort des deux
    }
    /** Frise de la scène : passages, repères (émoticônes), synchro forte, mesures. */
    function filmStrip(tm) {
      const W = 640;
      const x = (t) => 8 + ((t - tm.start) / Math.max(1, tm.end - tm.start)) * (W - 16);
      let svg = `<rect x="8" y="30" width="${W - 16}" height="26" rx="4" fill="var(--bw-panel2)"/>`;
      // chaque passage à son tempo (repère avec un tempo propre) : ses mesures ont leur propre longueur
      const barTimes = [];
      tm.sections.forEach((s, i) => {
        const x0 = x(s.cue.land);
        const x1 = x(s.cue.land + s.bars * s.cue.barLen);
        for (let b = 0; b < s.bars; b++) barTimes.push(s.cue.land + b * s.cue.barLen);
        const a = 0.35 + 0.12 * s.ene; // plus d'énergie, couleur plus franche
        svg += `<rect x="${x0.toFixed(1)}" y="30" width="${Math.max(1, x1 - x0 - 1).toFixed(1)}" height="26" rx="3" fill="${s.color}" opacity="${a.toFixed(2)}"/>`;
        svg += `<text x="${(x0 + 5).toFixed(1)}" y="47" font-size="12" font-weight="700" fill="${stripInk(s.color, a)}">${i + 1}</text>`;
      });
      barTimes.push(tm.start + tm.seconds);
      for (let b = 0; b < barTimes.length; b++) {
        const xb = x(barTimes[b]);
        if (xb > W - 8) break;
        svg += `<line x1="${xb.toFixed(1)}" x2="${xb.toFixed(1)}" y1="56" y2="${b % 4 === 0 ? 64 : 60}" stroke="var(--bw-dim)"/>`;
      }
      tm.marks.forEach((m) => {
        const xm = x(m.t);
        svg += `<line x1="${xm.toFixed(1)}" x2="${xm.toFixed(1)}" y1="22" y2="58" stroke="${m.sync ? '#ffd75e' : 'var(--bw-muted)'}" stroke-width="${m.sync ? 2.5 : 1}"/>`;
        svg += `<circle cx="${xm.toFixed(1)}" cy="13" r="7" fill="${emoC(m.emo)}" stroke="${m.sync ? '#ffd75e' : '#0d0d12'}" stroke-width="2"/>`;
      });
      svg += `<text x="8" y="78" font-size="11" fill="var(--bw-text)">${FM().fmt(tm.start)}</text><text x="${W - 8}" y="78" font-size="11" text-anchor="end" fill="var(--bw-text)">${FM().fmt(tm.end)}</text>`;
      return h('div', { class: 'bfm-strip', html: `<svg viewBox="0 0 ${W} 82" role="img" aria-label="Frise des repères">${svg}</svg>` });
    }
    /** Courbes de tension et d'énergie, passage par passage (elles ne vont pas toujours ensemble). */
    function filmCurves(tm) {
      const W = 640;
      const H = 96;
      const xb = (b) => 8 + (b / tm.bars) * (W - 16);
      const y = (v) => 8 + ((5 - v) / 4) * (H - 24);
      const path = (k) => tm.sections.map((s, i) => `${i ? 'L' : 'M'}${xb(s.startBar).toFixed(1)},${y(s[k]).toFixed(1)} L${xb(s.startBar + s.bars).toFixed(1)},${y(s[k]).toFixed(1)}`).join(' ');
      let svg = '';
      [1, 3, 5].forEach((v) => (svg += `<line x1="8" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="var(--bw-line)"/>`));
      // bande des émotions, sous les courbes
      tm.sections.forEach((s) => (svg += `<rect x="${(xb(s.startBar) + 1).toFixed(1)}" y="${H - 10}" width="${Math.max(1, xb(s.startBar + s.bars) - xb(s.startBar) - 2).toFixed(1)}" height="8" rx="2" fill="${s.color}"/>`));
      svg += `<path d="${path('ene')}" fill="none" stroke="${ENE_C}" stroke-width="2.5"/><path d="${path('ten')}" fill="none" stroke="${TEN_C}" stroke-width="2" stroke-dasharray="6 4"/>`;
      return h('div', { class: 'bfm-curves', html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbes de tension et d’énergie">${svg}</svg>` });
    }
    const lvlSel = (v, label, on) => h('select', { 'aria-label': label, onchange: (e) => on(+e.target.value), disabled: filmTpl() }, ...[1, 2, 3, 4, 5].map((n) => h('option', { value: n, selected: n === v }, String(n))));
    /* ---------- 04 Thème et mélodie (musique de film) ----------
     * Le motif (contour, intervalle-clé, rythme, 3 à 5 notes, 3 propositions), ses transformations, la phrase qui l'énonce
     * et ce qu'il devient dans chaque passage (leitmotiv). Le thème écrit est joué par le musicien « Thème » ; tout s'écoute
     * au son de ce musicien. Choisir un thème sur le modèle en fait une scène libre (ses accords restent). */
    const FT = { tr: 'id' }; // transformation affichée (aperçu, non enregistrée)
    /** Le son du musicien qui porte le thème (sinon un piano), pour les écoutes du bloc Thème. */
    function themeTrack() {
      const mu = musicians().find((m) => m.role === 'lead');
      const o = mu ? instOpts(mu) : { type: 'instrument', family: 'keys', instrument: 'piano', category: 'mono' };
      const fam = o.type === 'synth' ? 'analog' : o.family;
      return o.type === 'synth' ? { ...o, type: 'instrument', id: null, family: fam, instrument: o.analog, junoPatch: o.patch, octave: SS.findFamily(fam).octave } : { ...o, id: null, octave: SS.findFamily(fam).octave };
    }
    /** Joue des notes [{ t, d, m }] (temps en noires) au tempo de la scène, avec les accords en dessous si chords(b) est donné. */
    function playTheme(ns, chords) {
      try {
        SS.audio.ensureCtx();
        const sec = 60 / tempo();
        const out = ns.map((n) => ({ midi: n.m, at: n.t * sec, dur: Math.max(0.12, n.d * sec * 0.95), vel: 0.8 }));
        if (chords) {
          const bars = Math.ceil(Math.max(...ns.map((n) => n.t + n.d)) / 4);
          for (let b = 0; b < bars; b++) (chords(b) || []).forEach((p, i) => out.push({ midi: 48 + ((p - 48) % 12 + 12) % 12 + (i ? 0 : -12), at: b * 4 * sec, dur: 4 * sec * 0.98, vel: i ? 0.32 : 0.4 }));
        }
        SS.audio.playPhrase(themeTrack(), out);
      } catch (e) {
        console.warn(e);
      }
    }
    /** Petit rouleau de notes (SVG). */
    function themeRoll(ns, beats, cls = 'bfm-roll') {
      const W = 360;
      const H = 70;
      if (!ns.length) return h('div', { class: cls + ' empty' }, 'Silence');
      const ms = ns.map((n) => n.m);
      const lo = Math.min(...ms) - 2;
      const hi = Math.max(...ms) + 2;
      const x = (b) => 4 + (b / beats) * (W - 8);
      const y = (m) => 4 + ((hi - m) / Math.max(1, hi - lo)) * (H - 14);
      let svg = '';
      for (let b = 0; b <= beats; b += 4) svg += `<line x1="${x(b).toFixed(1)}" x2="${x(b).toFixed(1)}" y1="2" y2="${H - 2}" stroke="var(--bw-line)"/>`;
      ns.forEach((n) => (svg += `<rect x="${(x(n.t) + 0.5).toFixed(1)}" y="${(y(n.m) - 3).toFixed(1)}" width="${Math.max(3, x(n.t + n.d) - x(n.t) - 1.5).toFixed(1)}" height="6" rx="2" fill="#ffd75e"/>`));
      return h('div', { class: cls, html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>` });
    }
    /** Change le thème : sur le modèle, la scène devient libre d'abord (mêmes repères, mêmes accords). */
    function themeEdit(fn) {
      if (filmTpl()) {
        S.film = FM().editable(filmOf());
        setPreset('scene');
      }
      fn(S.film);
      filmChanged();
    }
    function filmThemeBlock(f, tm) {
      const key = FM().parseKey(f.key);
      const head = h('div', { class: 'bfm-h' }, h('b', {}, '04'), ' Thème et mélodie');
      const firstEmo = tm.sections[0].emo;
      if (!f.motif) {
        return [
          head,
          h('p', { class: 'bfm-why' }, filmTpl() || f.theme ? 'Le thème du modèle est écrit : ' + (f.themeNote || 'une mélodie par passage.') : 'Pas encore de thème : l’assistant écrit une mélodie pour chaque scène.'),
          h('div', { class: 'bfm-row' }, h('button', { type: 'button', class: 'btn btn-small', id: 'bfmThemeNew', title: 'Un motif de 3 à 5 notes, réglé d’après l’émotion du premier passage', onclick: () => themeEdit((x) => (x.motif = FM().motifFor(firstEmo))) }, 'Inventer un thème')),
        ];
      }
      const p = f.motif;
      const set = (k, v) => themeEdit((x) => Object.assign(x.motif, { [k]: k === 'n' ? +v : v, ...(k !== 'pick' && k !== 'ph' ? { pick: 0 } : {}) }));
      const chips = (id, label, table, cur, k) =>
        h('div', { class: 'bfm-row' }, h('span', { class: 'bh-lbl' }, label), h('span', { class: 'bfm-chips', id, role: 'radiogroup', 'aria-label': label }, ...Object.entries(table).map(([v, o]) =>
          h('button', { type: 'button', class: 'chip' + (v === cur ? ' active' : ''), role: 'radio', 'aria-checked': String(v === cur), 'data-v': v, title: o.why || '', onclick: () => set(k, v) }, o.label))));
      const M = FM().genMotif(p, key);
      const props = FM().proposals(p, key);
      const s0 = tm.sections[0];
      const spec0 = filmSpec().sections[s0.id];
      const k0 = FM().parseKey(spec0.key || f.key);
      const chords0 = (b) => FM().chordAt(spec0.grid, k0, b % s0.bars);
      const tr = FM().TRANSFORMS[FT.tr] || FM().TRANSFORMS.id;
      const trNs = tr.f(M, key);
      const trBeats = Math.max(4, Math.ceil(Math.max(...trNs.map((n) => n.t + n.d)) / 4) * 4);
      const ph = FM().phrase(M, p.ph, key, chords0, 8);
      const eff = filmSpec();
      const leitRows = tm.sections.map((s) => {
        const cur = FM().treatOf(f, s);
        const ev = (eff.sections[s.id].theme || []).map((e) => ({ t: e.step / 4, d: e.len / 4, m: e.notes[0] }));
        const spS = eff.sections[s.id];
        const kS = FM().parseKey(spS.key || f.key);
        return h(
          'tr',
          { 'data-sec': s.id },
          h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), `${s.name}`, h('small', {}, s.bars > 1 ? ` m. ${s.startBar + 1}–${s.startBar + s.bars}` : ` m. ${s.startBar + 1}`)),
          h('td', {}, h('select', { class: 'bfm-treat', 'aria-label': `Le thème dans « ${s.name} »`, onchange: (e) => themeEdit((x) => (x.leit = { ...(x.leit || {}), [s.id]: e.target.value })) },
            ...Object.entries(FM().TREATMENTS).map(([v, o]) => h('option', { value: v, selected: v === cur, title: o.why }, o.label + (v === FM().EMO_TREAT[s.emo] ? ' (émotion)' : ''))))),
          h('td', { class: 'bfm-rollcell' }, themeRoll(ev, s.bars * 4, 'bfm-roll wide')),
          h('td', {}, ev.length ? h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Écouter le thème dans ce passage, avec ses accords', 'aria-label': `Écouter « ${s.name} »`, onclick: () => playTheme(ev, (b) => FM().chordAt(spS.grid, kS, b)) }, '▶') : null)
        );
      });
      return [
        head,
        h('div', { class: 'bfm-theme' },
          h('div', { class: 'bfm-tcol' },
            h('div', { class: 'bfm-sub' }, '1 · Le motif (3 à 5 notes)'),
            chips('bfmCont', 'Contour', FM().CONT, p.cont, 'cont'),
            chips('bfmIntv', 'Intervalle-clé', FM().INTV, p.intv, 'intv'),
            chips('bfmRhy', 'Rythme', FM().RHY, p.rhy, 'rhy'),
            chips('bfmN', 'Notes', { 3: { label: '3' }, 4: { label: '4' }, 5: { label: '5' } }, String(p.n), 'n'),
            h('p', { class: 'bfm-why' }, `${FM().CONT[p.cont].label} (${FM().CONT[p.cont].why}), ${FM().INTV[p.intv].label.toLowerCase()} (${FM().INTV[p.intv].why}), rythme ${FM().RHY[p.rhy].why}.`),
            h('div', { class: 'bfm-row' },
              h('button', { type: 'button', class: 'btn btn-small', title: 'Les réglages proposés pour l’émotion du premier passage', onclick: () => themeEdit((x) => (x.motif = { ...FM().motifFor(firstEmo), ph: x.motif.ph })) }, '↺ Selon l’émotion'),
              h('button', { type: 'button', class: 'btn btn-small', id: 'bfmThemeOff', title: 'Revenir à la mélodie écrite par l’assistant (ou au thème du modèle)', onclick: () => themeEdit((x) => (delete x.motif, delete x.leit)) }, 'Retirer le thème'))
          ),
          h('div', { class: 'bfm-tcol' },
            h('div', { class: 'bfm-sub' }, '3 propositions'),
            ...props.map((pm, i) => h(
              'div',
              { class: 'bfm-prop' + (i === (p.pick || 0) ? ' on' : ''), 'data-pick': i },
              h('button', { type: 'button', class: 'btn btn-small btn-icon', 'aria-label': `Écouter la proposition ${i + 1}`, onclick: () => playTheme(pm) }, '▶'),
              themeRoll(pm, 4),
              h('span', { class: 'bfm-notes' }, pm.map((n) => noteName(n.m)).join(' – ')),
              h('button', { type: 'button', class: 'btn btn-small' + (i === (p.pick || 0) ? ' btn-accent' : ''), 'aria-pressed': String(i === (p.pick || 0)), onclick: () => set('pick', i) }, i === (p.pick || 0) ? 'Choisi' : 'Choisir')
            ))
          )
        ),
        h('div', { class: 'bfm-theme' },
          h('div', { class: 'bfm-tcol' },
            h('div', { class: 'bfm-sub' }, '2 · Le transformer (un seul changement à la fois)'),
            h('span', { class: 'bfm-chips', id: 'bfmTr' }, ...Object.entries(FM().TRANSFORMS).map(([v, o]) =>
              h('button', { type: 'button', class: 'chip' + (v === FT.tr ? ' active' : ''), 'aria-pressed': String(v === FT.tr), title: o.why, onclick: () => ((FT.tr = v), renderSong(), playTheme(tr === o ? trNs : o.f(M, key))) }, o.label))),
            themeRoll(trNs, trBeats, 'bfm-roll wide'),
            h('p', { class: 'bfm-why' }, tr.why)
          ),
          h('div', { class: 'bfm-tcol' },
            h('div', { class: 'bfm-sub' }, '3 · La phrase (8 mesures sur les accords)'),
            chips('bfmPh', 'Structure', FM().PHRASES, p.ph || 'qr', 'ph'),
            themeRoll(ph, 32, 'bfm-roll wide'),
            h('p', { class: 'bfm-why' }, (FM().PHRASES[p.ph] || FM().PHRASES.qr).why + ' Elle énonce le thème dans les passages « Énoncé ».'),
            h('div', { class: 'bfm-row' }, h('button', { type: 'button', class: 'btn btn-small', onclick: () => playTheme(ph, chords0) }, '▶ La phrase avec les accords'))
          )
        ),
        h('div', { class: 'bfm-sub' }, '4 · Le thème dans chaque passage (leitmotiv)'),
        h('table', { class: 'bfm-leit' }, h('tbody', {}, ...leitRows)),
        h('p', { class: 'bfm-why' }, 'Le motif revient dans chaque scène, transformé selon l’émotion du passage (ou ton choix). « Générer et écouter » joue le tout avec l’orchestre.'),
      ];
    }

    /* ---------- 05 Orchestre (musique de film) : l'effectif par couleur, qui porte le thème, les percussions sur les repères ---------- */
    const PERC_FR = { lt: 'timbale', mt: 'roulement de timbale', bd: 'grosse caisse', sd: 'caisse claire', cr: 'cymbale', oh: 'cymbale en crescendo', ht: 'cymbales frappées', rd: 'triangle', misc: 'tam-tam' };
    /** Résumé des percussions d'un passage : « impact : grosse caisse, cymbale, timbale · timbale sur les temps forts ». */
    function percText(hits) {
      if (!hits) return '';
      const at0 = Object.entries(hits).filter(([, l]) => l.some(([st]) => st === 0)).map(([k]) => PERC_FR[k]);
      const out = [];
      if (hits.bd.some(([st]) => st === 0)) out.push('impact : ' + at0.join(', '));
      else if (at0.length) out.push(at0.join(', ') + ' à l’entrée');
      if (hits.mt.length) out.push('roulement avant la synchro');
      if (hits.oh && hits.oh.length) out.push('cymbale qui culmine sur la synchro');
      if (hits.bd.some(([st]) => st % 16 === 6)) out.push('coups 3+3+2');
      const sd = hits.sd || [];
      if (sd.length > 12) out.push('roulement de caisse claire');
      else if (sd.length) out.push('l’horloge à la caisse claire');
      const lt = hits.lt.filter(([st]) => st > 0);
      if (lt.length) out.push(lt.some(([st]) => st % 16 === 3) ? 'battement de cœur à la timbale' : 'timbale sur les temps forts');
      return out.join(' · ') || '—';
    }
    function filmOrchBlock(tm) {
      const mu = musicians().find((m) => m.orch);
      const head = h('div', { class: 'bfm-h' }, h('b', {}, '05'), ' Orchestre');
      if (!mu) return [head, h('p', { class: 'bfm-why' }, 'Pas d’orchestre dans le groupe : ajoute-le à l’étape Instruments.')];
      const ms = musState()[mu.id];
      const cur = ensOf(ms);
      const pick = (id) => {
        ms.ens = id;
        renderSong();
        refresh();
      };
      const res = S.wiz ? wizSong().res : null;
      const sp = spec();
      const percMu = musicians().find((m) => m.kits && m.role === 'perc' && kitOf(musState()[m.id]) === 'orchperc');
      const LV = { light: 'Léger', mid: 'Moyen', full: 'Tout l’effectif' };
      const rows = tm.sections.map((s) => {
        const sc = res && res.scenes.find((x) => x.sec === s.id);
        const o = sc && sc.orch && sc.orch[mu.id];
        const carriers = o ? Object.entries(o.lines).filter(([, L]) => L.role === 'melody').map(([id]) => SS.orchestra.PART[id].label) : [];
        const sec = sp.sections[s.id] || {};
        const leadMu = musicians().find((m) => m.role === 'lead');
        const theme = ((sec.theme && sec.theme.length) || sec.lead) && leadMu ? [leadMu.label || 'Thème', ...carriers] : carriers;
        return h(
          'tr',
          { 'data-sec': s.id },
          h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), s.name),
          h('td', {}, (o ? LV[o.level] : LV[SS.orchestra.levelOf(FM().energyOf(s.ene))]) + (sec.dyn ? ` · ${sec.dyn}` : '') + (sec.ramps && sec.ramps.some((r) => r.to > r.from) ? ' crescendo' : '') + (sec.motor ? ' · ostinato 3+3+2' : '') + (sec.stabs ? ' · accents cuivres' : '')),
          h('td', {}, theme.length ? theme.join(' + ') : 'personne (le thème se tait)'),
          h('td', { class: 'bfm-perc' }, percMu ? percText(sec.hits) : '—')
        );
      });
      return [
        head,
        h('div', { class: 'bfm-row' }, h('span', { class: 'bh-lbl' }, 'Couleur'), h('span', { class: 'bfm-chips', id: 'bfmEns', role: 'radiogroup', 'aria-label': 'Effectif de l’orchestre' },
          ...SS.orchestra.ENSEMBLES.filter((e) => e.film || e.id === 'chamber').map((e) =>
            h('button', { type: 'button', class: 'chip' + (e.id === cur.id ? ' active' : ''), role: 'radio', 'aria-checked': String(e.id === cur.id), 'data-ens': e.id, title: e.parts.map((id) => SS.orchestra.PART[id].label).join(', '), onclick: () => pick(e.id) }, e.id === 'chamber' ? 'Étude' : e.label)))),
        h('p', { class: 'bfm-why' }, `${cur.text} Pupitres : ${cur.parts.map((id) => SS.orchestra.PART[id].label.toLowerCase()).join(', ')}. La densité suit l’énergie de chaque passage ; les cuivres (sauf le cor) attendent les scènes fortes.`),
        h('table', { class: 'bfm-orch' },
          h('thead', {}, h('tr', {}, ...['Passage', 'Densité', 'Le thème', 'Percussions d’orchestre'].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...rows)),
        h('p', { class: 'bfm-why' }, 'L’étape Orchestration règle chaque scène en détail (densité, pupitres coupés) ; l’étape Instruments change les sons.'),
      ];
    }

    /* ---------- Écoutes de contrôle (mix à l'image) ----------
     * Mono et faible volume : elles ne changent que ce qu'on entend, jamais le projet ni les exports. */
    const monitorOn = (k) => (SS.audio.monitorState ? SS.audio.monitorState()[k] : false);
    function filmMonitorBlock() {
      const mon = (k, label, title) => {
        const on = monitorOn(k);
        return h('button', { type: 'button', class: 'chip' + (on ? ' active' : ''), 'aria-pressed': String(on), 'data-mon': k, title, onclick: () => {
          SS.audio.setMonitor({ [k]: !monitorOn(k) });
          renderSong();
        } }, label);
      };
      return h('div', { class: 'bfm-row bfm-mon' }, h('span', { class: 'bh-lbl' }, 'Écoutes de contrôle'),
        mon('mono', 'Mono', 'La sortie mélange gauche et droite : on vérifie que rien ne disparaît (télévision, téléphone)'),
        mon('low', 'Faible volume', '−20 dB : ce qu’on entend encore sous les dialogues'),
        h('span', { class: 'bfm-why' }, 'Coche « Dialogue » sur les passages où l’on parle : la musique s’efface sous les mots.'));
    }

    /* Harmonie de chaque passage (scène libre) : une technique de film, choisie d'après l'émotion, la tension et la place
     * du passage (✓ = choix automatique), que l'on change d'un clic. Les modèles gardent leurs accords écrits. */
    function filmHarmBlock(f, tm, tpl) {
      const head = h('div', { class: 'bfm-h' }, 'Harmonie de chaque passage');
      const sp = spec();
      const key = parseKeyStr(f.key || 'D minor');
      const names = (sec) => (sec && sec.grid ? sec.grid.map((g) => SS.harmony.gridChord(sec.key ? parseKeyStr(sec.key) : key, g.degree, g.type, g.acc || 0, g.bass || 0).name) : []);
      const rows = tm.sections.map((s, i) => {
        const last = i === tm.sections.length - 1;
        // un passage aux accords écrits (repris d'un modèle) : « Accords du modèle » est le choix par défaut
        const written = !!(s.cue.grid && s.cue.gridBars === s.bars);
        const auto = written ? 'written' : FM().autoHarm(s, last, key.mode);
        const cur = s.cue.harm && FM().HARM[s.cue.harm] ? s.cue.harm : auto;
        const opts = written ? [{ k: 'written', label: 'Accords du modèle', rule: 'les accords écrits pour ce passage', effect: 'tels que dans le modèle' }, ...FM().HARMONY] : FM().HARMONY;
        const sec = sp && sp.sections[s.id];
        const T = FM().HARM[cur] || (written && cur === 'written' ? opts[0] : null);
        const res = S.wiz ? wizSong().res : null;
        const sc = res && res.scenes.find((x) => x.sec === s.id);
        return h(
          'tr',
          { 'data-sec': s.id },
          h('td', { class: 'bfm-emotd', style: `--c:${s.color}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), s.name, !tpl && T ? h('span', { class: 'bfm-why' }, `${T.label} : ${T.rule} (${T.effect}).`) : null),
          h('td', {}, tpl
            ? null
            : h('span', { class: 'bfm-chips bfm-harm', role: 'radiogroup', 'aria-label': `Harmonie du passage ${s.name}` }, ...opts.map((x) =>
                h('button', { type: 'button', class: 'chip' + (x.k === cur ? ' active' : '') + (x.k === auto ? ' auto' : ''), role: 'radio', 'aria-checked': String(x.k === cur), 'data-harm': x.k, title: `${x.rule} : ${x.effect}${x.k === auto ? ' (choix automatique)' : ''}`, onclick: () => filmEdit((y) => (y.cues[i].harm = x.k === auto ? undefined : x.k)) }, x.label + (x.k === auto ? ' ✓' : ''))))),
          h('td', { class: 'bfm-chords' }, names(sec).join(' · ')),
          h('td', {}, sc ? h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Écouter ce passage en boucle', 'aria-label': `Écouter ${s.name}`, onclick: () => listenScene(sc.id) }, L.mode === 'scene' && L.scene === sc.id ? '■' : '▶') : null)
        );
      });
      return [
        head,
        h('p', { class: 'bfm-why' }, tpl ? 'Les accords du modèle sont écrits pour ses repères. « Modifier les repères » ouvre ta scène, où chaque passage reçoit une technique de film.' : 'Une technique de film par passage, choisie d’après l’émotion, la tension et sa place dans la scène (✓). Clique pour en changer.'),
        h('table', { class: 'bfm-harmt' }, h('tbody', {}, ...rows)),
      ];
    }

    /**
     * Pas de texte explicatif à l'écran : chaque explication (.bfm-why) devient un « ? » qui ouvre une bulle d'aide
     * (js/help.js). Un paragraphe sous un titre de bloc rejoint le « ? » de ce titre ; une explication dans une ligne
     * est remplacée par son « ? » sur place.
     */
    function filmHelpTips(box) {
      const help = new Map();
      box.querySelectorAll('.bfm-why').forEach((el) => {
        const text = el.textContent.trim();
        if (!text) return el.remove();
        // un paragraphe sous un titre de bloc (.bfm-h) ou de sous-partie (.bfm-sub) rejoint le « ? » de ce titre
        let head = null;
        if (el.tagName === 'P') {
          const cls = el.parentElement === box ? 'bfm-h' : 'bfm-sub';
          for (let x = el.previousElementSibling; x; x = x.previousElementSibling) if (x.classList.contains(cls)) { head = x; break; }
        }
        if (head) {
          help.set(head, [...(help.get(head) || []), text]);
          el.remove();
        } else el.replaceWith(SS.helpTip(text, ''));
      });
      help.forEach((texts, head) => head.append(SS.helpTip(texts.join(' '), head.textContent.replace(/^\d+\s*(·\s*)?/, '').trim())));
    }

    function renderFilm() {
      const f = filmOf();
      const tpl = filmTpl();
      const tm = FM().timing(f);
      const key = SS.harmony.label(parseKeyStr(f.key || 'D minor'));
      const sync = tm.marks.find((m) => m.sync);
      const rows = tm.marks.map((m, i) => {
        const set = (k) => (v) => filmEdit((x) => (x.cues[i][k] = v));
        const drift = Math.abs(m.drift) >= 0.05 ? ` (${m.drift > 0 ? '+' : '−'}${Math.abs(m.drift).toFixed(2).replace('.', ',')} s)` : '';
        return h(
          'tr',
          { class: m.sync ? 'sync' : '' },
          h('td', {}, i === 0 ? h('span', { class: 'bfm-t' }, FM().fmt(m.t)) : h('input', { type: 'number', class: 'bfm-time', min: tm.start, max: tm.end, step: 0.1, value: m.t, disabled: tpl, 'aria-label': `Temps du repère ${i + 1} (secondes)`, onchange: (e) => set('t')(Math.max(tm.start, Math.min(tm.end - 0.1, +e.target.value || 0))) })),
          h('td', { class: 'bfm-emotd', style: `--c:${emoC(m.emo)}` }, h('i', { class: 'bfm-dot', 'aria-hidden': 'true' }), h('select', { class: 'bfm-emo', disabled: tpl, 'aria-label': `Émotion du repère ${i + 1}`, onchange: (e) => set('emo')(e.target.value) }, ...FM().EMOS.map((x) => h('option', { value: x.k, selected: x.k === FM().emoOf(m.emo).k }, x.label)))),
          h('td', {}, h('input', { type: 'text', class: 'bfm-name', value: m.name || '', disabled: tpl, maxlength: 40, 'aria-label': `Nom du passage ${i + 1}`, onchange: (e) => set('name')(e.target.value.trim()) })),
          h('td', {}, lvlSel(tm.sections[i].ten, `Tension du passage ${i + 1}`, set('ten'))),
          h('td', {}, lvlSel(tm.sections[i].ene, `Énergie du passage ${i + 1}`, set('ene'))),
          h('td', {}, h('input', {
            type: 'number', class: 'bfm-bpm' + (m.own ? ' own' : ''), min: FM().TEMPO_MIN, max: FM().TEMPO_MAX, step: 1, value: m.own ? m.bpm : '', placeholder: String(tm.bpm), disabled: tpl,
            title: 'Tempo propre au passage (vide : celui de la scène)', 'aria-label': `Tempo du passage ${i + 1}`,
            onchange: (e) => filmEdit((x) => {
              const v = Math.round(+e.target.value);
              if (v >= FM().TEMPO_MIN && v <= FM().TEMPO_MAX && v !== tm.bpm) x.cues[i].bpm = v;
              else delete x.cues[i].bpm;
            }),
          })),
          h('td', { class: 'bfm-c' }, h('input', { type: 'checkbox', class: 'bfm-hold', checked: !!m.hold, disabled: tpl, title: 'Point d’orgue : la dernière mesure du passage tient l’accord, la musique suspend son souffle (la synchro reste calée)', 'aria-label': `Point d’orgue à la fin du passage ${i + 1}`, onchange: (e) => set('hold')(e.target.checked) })),
          h('td', { class: 'bfm-c' }, h('input', { type: 'checkbox', class: 'bfm-dlg', checked: !!m.dlg, disabled: tpl, title: 'On parle dans ce passage : la musique s’efface sous les mots (un cran d’énergie en moins, sans harpe ni percussions, piano tenu)', 'aria-label': `Dialogue dans le passage ${i + 1}`, onchange: (e) => set('dlg')(e.target.checked) })),
          h('td', { class: 'bfm-c' }, h('input', { type: 'radio', name: 'bfmSync', checked: !!m.sync, disabled: tpl || i === 0, 'aria-label': `Synchro forte sur le repère ${i + 1}`, onchange: () => filmEdit((x) => x.cues.forEach((c, j) => (c.sync = j === i))) })),
          h('td', { class: 'bfm-bar' }, `m. ${m.bar + 1}${drift}`),
          h('td', {}, tpl || tm.marks.length <= 1 ? null : h('button', { type: 'button', class: 'btn btn-small btn-icon', title: 'Retirer ce repère', 'aria-label': `Retirer le repère ${i + 1}`, onclick: () => filmEdit((x) => x.cues.splice(i, 1)) }, '✕'))
        );
      });
      const addCue = () =>
        filmEdit((x) => {
          const last = tm.marks[tm.marks.length - 1];
          const t = Math.min(tm.end - 1, Math.round((last.t + (tm.end - last.t) / 2) * 10) / 10);
          if (t > last.t) x.cues.push({ t, emo: 'suspense', name: '', ten: 3, ene: 3 });
        });
      const head = (n, t) => h('div', { class: 'bfm-h' }, h('b', {}, n), ' ', t);
      const syncLine = sync
        ? h('p', { class: 'bfm-why' }, `Entre l’entrée (${FM().fmt(tm.start)}) et la synchro forte (${FM().fmt(sync.t)}) : ${String(+(sync.t - tm.start).toFixed(1)).replace('.', ',')} s. BPM = 60 × noires ÷ secondes = 60 × (${sync.bar} mesures × ${tm.beats}) ÷ ${String(+(sync.t - tm.start).toFixed(1)).replace('.', ',')} = `, h('b', {}, `${(FM().tempoOf(sync.bar, sync.t - tm.start, tm.beats)).toFixed(1).replace('.', ',').replace(',0', '')} BPM`), '.')
        : h('p', { class: 'bfm-why' }, `Pas de synchro forte : le tempo moyen des émotions (${Math.round(tm.target)} BPM). Marque un repère « synchro » pour caler la musique sur l’image.`);
      const opts = !tpl && tm.options.length
        ? h('div', { class: 'bfm-opts', role: 'radiogroup', 'aria-label': 'Tempo calé' }, ...tm.options.map((o) =>
            h('button', { type: 'button', class: 'chip' + (o.bpm === tm.bpm ? ' active' : ''), role: 'radio', 'aria-checked': String(o.bpm === tm.bpm), 'data-bpm': o.bpm, title: Math.abs(o.drift) < 0.005 ? 'La synchro tombe pile' : `La synchro tombe ${Math.abs(o.drift * 1000).toFixed(0)} ms ${o.drift > 0 ? 'après' : 'avant'} l’image`, onclick: () => filmEdit((x) => (x.bpm = o.bpm)) }, `${o.bars} mesures · ${o.bpm} BPM`)))
        : null;
      const kids = [
        h('div', { class: 'bs-kind' }, tpl ? 'Modèle de musique de film' : 'Ta scène'),
        h('div', { class: 'bs-title' }, h('b', {}, f.title || preset().song),
          // mode tutoriel (js/tutorial.js) : un coach à droite apprend à composer une musique de film
          SS.tutorial ? h('button', { type: 'button', class: 'btn btn-small bfm-tuto', id: 'bfmTuto', 'aria-pressed': String(SS.tutorial.isOn()), title: 'Apprendre à composer une musique de film, pas à pas', onclick: () => SS.tutorial.toggle() }, '🎓 Tutoriel') : null),
        h('div', { class: 'bs-artist' }, `${key} · ${tm.bpm} BPM · ${tm.bars} mesures · ${FM().fmt(tm.seconds)}`),
        h('div', { class: 'bs-desc' }, f.story || preset().desc),
        head('01', 'Scène et repères'),
        filmStrip(tm),
        h('div', { class: 'bfm-io' },
          h('label', {}, 'Entrée ', h('input', { type: 'number', id: 'bfmStart', min: 0, step: 0.1, value: tm.start, disabled: tpl, onchange: (e) => filmEdit((x) => { const v = Math.max(0, +e.target.value || 0); x.start = Math.min(v, (x.end || 30) - 1); }) }), ' s'),
          h('label', {}, 'Fin ', h('input', { type: 'number', id: 'bfmEnd', min: 1, step: 0.1, value: tm.end, disabled: tpl, onchange: (e) => filmEdit((x) => (x.end = Math.max((x.start || 0) + 1, +e.target.value || 30))) }), ' s'),
          tpl
            ? h('button', { type: 'button', class: 'btn btn-small', id: 'bfmUnlock', title: 'Copie les repères du modèle dans « Ma scène », pour les déplacer et en ajouter', onclick: filmUnlock }, 'Modifier les repères')
            : h('button', { type: 'button', class: 'btn btn-small', id: 'bfmAdd', disabled: tm.marks.length >= 12, onclick: addCue }, '+ Repère')
        ),
        filmMonitorBlock(),
        h('table', { class: 'bfm-cues' },
          h('thead', {}, h('tr', {}, ...['Temps', 'Émotion', 'Passage', 'Tension', 'Énergie', 'Tempo', 'Tenue', 'Dialogue', 'Synchro', 'Mesure', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...rows)
        ),
        head('02', 'Tempo calé'),
        syncLine,
        opts,
        head('03', 'Émotions et courbes'),
        filmCurves(tm),
        h('p', { class: 'bfm-legend' }, h('i', { style: `background:${ENE_C}` }), ' Énergie sonore ', h('i', { class: 'dash', style: `color:${TEN_C}` }), ' Tension'),
        h('p', { class: 'bfm-why' }, 'La bande de couleur : l’émotion de chaque passage, qui devient une scène ; l’énergie règle la densité de l’orchestre.'),
        h('p', { class: 'bfm-palette' }, ...FM().EMOS.map((x) => h('span', { style: `--c:${x.color}` }, h('i', { 'aria-hidden': 'true' }), x.label))),
        ...filmHarmBlock(f, tm, tpl),
        ...filmThemeBlock(f, tm),
        ...filmOrchBlock(tm)
      ];
      $('#bandSong').replaceChildren(...kids.filter(Boolean));
      filmHelpTips($('#bandSong'));
    }


  return { filmMeta, filmChanged, filmUnlock, renderFilm };
};
