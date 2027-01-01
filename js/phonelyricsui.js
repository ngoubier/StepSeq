/*
 * Téléphone : l'écran Paroles d'une scène (#paroles, ouvert depuis l'onglet Song ; calculs : js/phonelyrics.js).
 *   SS.phoneLyricsUi(ctx) → { open(scène), render(), sync(), act(action, bouton) }
 *     ctx : S, DRAFT, $, top, go, view, player(), play, saveSoon(), playDraft(), stopPlay(), toast(), closeSheet(), sheet(html)
 *   render()  les vers (lettre de rime, syllabes face aux notes, « Caler »), la piste qui chante, « Créer la mélodie »
 *   sync()    pendant l'écoute : le vers chanté, ses syllabes allumées
 *   act()     boutons data-act="ly…" ; rend false si l'action n'est pas d'ici
 * Pendant la frappe, une barre de rimes se pose au-dessus du clavier. Le dictionnaire (js/rimes.js) n'est chargé qu'à
 * l'ouverture de l'écran : son adresse est dans <link id="phRimes"> de telephone.html.
 * Utilisé par js/phone.js. Test : node tests/e2e/phone-paroles.js.
 */
window.SS = window.SS || {};

SS.phoneLyricsUi = (ctx) => {
  const P = SS.phoneSong;
  const W = SS.phoneLyrics;
  const esc = SS.esc;
  const { S, DRAFT, $ } = ctx;
  const X = { with: null, blur: 0, raf: 0, now: '', proj: null, key: '' };
  const sc = () => S.lySc;

  /* ---------- Rimes ---------- */
  let asked = null;
  function loadRhymes() {
    if (SS.RIMES || asked) return;
    const link = /** @type {HTMLLinkElement} */ (document.getElementById('phRimes'));
    if (!link) return;
    asked = document.createElement('script');
    asked.src = link.href;
    asked.onload = () => ctx.view() === 'paroles' && (counts(), rhymes());
    asked.onerror = () => (asked.remove(), (asked = null));
    document.head.appendChild(asked);
  }

  /** La chanson construite, pour les notes de la mélodie ; refaite seulement quand autre chose que les vers a changé. */
  function song() {
    const key = JSON.stringify({ ...S.recipe, lyrics: undefined }) + sc();
    if (X.key !== key) Object.assign(X, { key, proj: P.build({ ...S.recipe, scenes: [sc()], reps: undefined }, { id: 'telephone', title: 'Paroles' }) });
    return X.proj;
  }
  const rows = () => W.rows(S.recipe, sc(), song());

  /* ---------- L'écran ---------- */
  function open(id) {
    S.lySc = id;
    X.with = null;
    ctx.go('paroles');
  }
  const areaOf = (i) => /** @type {HTMLTextAreaElement} */ (document.querySelector(`textarea[data-ly="${i}"]`));
  const typing = () => {
    const a = /** @type {HTMLElement} */ (document.activeElement);
    return a && a.matches && a.matches('textarea[data-ly]') ? +a.dataset.ly : -1;
  };
  function badge(row, write) {
    const has = row.notes != null && row.notes > 0;
    const good = has && row.count === row.notes;
    const txt = !row.count ? '' : has ? `${row.count}/${row.notes}` : String(row.count);
    const say = !row.count ? '' : `${row.count} syllabe${row.count > 1 ? 's' : ''}${has ? ` pour ${row.notes} note${row.notes > 1 ? 's' : ''}` : ''}`;
    return `<b class="${good ? 'ok' : has ? 'off' : ''}" aria-label="${say}">${txt}</b>${has && !good && row.count && write ? '<button class="ph-lyfit" data-act="lyfit">Caler</button>' : ''}`;
  }
  const mark = (row) => `<i class="${/^[A-Z]$/.test(row.letter) ? 'r' + ((row.letter.charCodeAt(0) - 65) % 4) : ''}">${row.letter || '·'}</i>`;

  function render() {
    loadRhymes();
    const r = S.recipe;
    const id = sc();
    ctx.top(`${P.sceneType(id, r).label} · Paroles`);
    const x = W.get(r, id);
    const R = rows();
    const list = R.rows.length ? R.rows : [{ text: '', letter: '', count: 0, notes: null }];
    const by = W.singer(r, id);
    const snd = by && P.sounds(by, r)[r.mus[by].pick || 0];
    const who = by ? `${esc(P.playerInfo(by, r).label)}${snd && !r.mus[by].son ? ` · ${esc(snd.label)}` : ''}` : '＋ Soliste';
    const some = list.some((l) => l.text.trim());
    $('#phBody').innerHTML = `<div class="ph-lyhead"><span id="phLyLbl">Vers</span><span id="phLyMute">E muets</span><div class="ph-seg" role="group" aria-label="E muets"><button data-act="lysung" data-v="" class="${x.sung ? '' : 'on'}" aria-pressed="${!x.sung}">Parlés</button><button data-act="lysung" data-v="1" class="${x.sung ? 'on' : ''}" aria-pressed="${!!x.sung}">Chantés</button></div></div>
      <div class="ph-lys">${list.map((l, i) => `<div class="ph-ly" data-i="${i}">${mark(l)}<label class="ph-lyt"><span aria-hidden="true">${esc(l.text)}\u200b</span><textarea data-ly="${i}" rows="1" maxlength="200" enterkeyhint="next" autocapitalize="sentences" aria-label="Vers ${i + 1}" placeholder="Écris un vers">${esc(l.text)}</textarea></label><span class="ph-lyn">${badge(l, R.write)}</span></div>`).join('')}</div>
      ${list.length < W.LINES_MAX ? '<button class="ph-more ph-lyadd" data-act="lyadd">＋ Un vers de plus</button>' : ''}
      <button class="ph-lywho" data-act="lywho"><span>Chanté par</span><b>${who} ›</b></button>
      <button class="ph-lygo${R.made ? ' again' : ''}" data-act="lysing"${some ? '' : ' disabled'}>${R.made ? '🎲 Une autre mélodie' : '♪ Créer la mélodie'}</button>`;
    $('#phLyLbl').appendChild(SS.helpTip('Un vers par ligne. Le chiffre compte ses syllabes ; avec une mélodie, 7/8 veut dire 7 syllabes pour 8 notes, et « Caler » ajuste les notes. Les vers qui riment ont la même lettre. « Créer la mélodie » fait jouer ces vers par l’instrument choisi, une note par syllabe ; à l’écoute, les mots s’allument. Les paroles valent chaque fois que la scène revient : Dupliquer, dans Song, crée un Couplet 2 avec les siennes.', 'Paroles'));
    $('#phLyMute').appendChild(SS.helpTip('Parlés : les e muets ne comptent pas, comme dans la chanson d’aujourd’hui. Chantés : « Com-me un pha-re », comme en poésie classique.', 'E muets'));
    X.now = '';
    sync();
  }
  /** Lettres de rime, syllabes et « Caler » à jour pendant la frappe, sans toucher aux champs. */
  function counts() {
    const R = rows();
    document.querySelectorAll('.ph-ly').forEach((el, i) => {
      const row = R.rows[i] || { letter: '', count: 0, notes: null };
      el.querySelector('i').outerHTML = mark(row);
      el.querySelector('.ph-lyn').innerHTML = badge(row, R.write);
    });
    const go = /** @type {HTMLButtonElement} */ (document.querySelector('.ph-lygo'));
    if (go) go.disabled = !R.rows.some((l) => l.text.trim());
  }
  const texts = () => [...document.querySelectorAll('textarea[data-ly]')].map((a) => /** @type {HTMLTextAreaElement} */ (a).value);
  function save(lines = texts()) {
    W.set(S.recipe, sc(), { lines });
    ctx.saveSoon();
  }
  /** Redessine et pose le curseur à la fin du vers i (dans le geste : le clavier reste ouvert). */
  function focus(i) {
    clearTimeout(X.blur);
    render();
    while (!areaOf(i) && i > 0) i--;
    const a = areaOf(i);
    if (!a) return;
    a.focus();
    a.setSelectionRange(a.value.length, a.value.length);
  }
  /** Affiche les vers `lines`, même vides, puis écrit dans le vers i. */
  function put(lines, i) {
    const last = lines.length - 1;
    save(lines);
    // un dernier vers vide n'est pas gardé dans la recette : il existe seulement à l'écran
    const kept = W.get(S.recipe, sc()).lines.length;
    focus(Math.min(i, kept - 1));
    for (let k = Math.max(kept, document.querySelectorAll('.ph-ly').length); k <= last; k++) addRow(k);
    const a = areaOf(i);
    if (a) a.focus();
    rhymes();
  }
  function addRow(k) {
    const first = document.querySelector('.ph-ly');
    const el = /** @type {HTMLElement} */ (first.cloneNode(true));
    el.dataset.i = String(k);
    el.className = 'ph-ly';
    el.querySelector('i').outerHTML = mark({ letter: '' });
    el.querySelector('.ph-lyt > span').textContent = '\u200b';
    el.querySelector('.ph-lyn').innerHTML = '';
    const a = el.querySelector('textarea');
    a.dataset.ly = String(k);
    a.setAttribute('aria-label', `Vers ${k + 1}`);
    a.value = a.textContent = '';
    document.querySelector('.ph-lys').append(el);
  }

  /* ---------- Frappe ---------- */
  document.addEventListener('input', (e) => {
    const a = /** @type {HTMLTextAreaElement} */ (e.target);
    if (!a.matches || !a.matches('textarea[data-ly]')) return;
    if (/\n/.test(a.value)) {
      // plusieurs lignes collées (ou Entrée d'un clavier qui ne dit pas la touche) : un vers par ligne
      const i = +a.dataset.ly;
      const more = a.value.split(/\n+/);
      const all = texts();
      all.splice(i, 1, ...more);
      return put(all.slice(0, W.LINES_MAX), Math.min(W.LINES_MAX, i + more.length) - 1);
    }
    a.previousElementSibling.textContent = a.value + '\u200b';
    save();
    counts();
    rhymes();
  });
  document.addEventListener('keydown', (e) => {
    const a = /** @type {HTMLTextAreaElement} */ (e.target);
    if (!a.matches || !a.matches('textarea[data-ly]') || e.isComposing) return;
    const i = +a.dataset.ly;
    const all = texts();
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!a.value.trim()) return a.blur();
      if (i + 1 < all.length && !all[i + 1].trim()) return areaOf(i + 1).focus();
      if (all.length >= W.LINES_MAX) return;
      all.splice(i + 1, 0, '');
      put(all, i + 1);
    } else if (e.key === 'Backspace' && !a.value && all.length > 1) {
      e.preventDefault();
      all.splice(i, 1);
      put(all, Math.max(0, i - 1));
    }
  });
  document.addEventListener('focusin', (e) => {
    const a = /** @type {HTMLElement} */ (e.target);
    if (!a.matches || !a.matches('textarea[data-ly]')) return;
    clearTimeout(X.blur);
    X.with = null;
    document.querySelectorAll('.ph-ly.on').forEach((x) => x.classList.remove('on'));
    a.closest('.ph-ly').classList.add('on');
    clearLight();
    rhymes();
    setTimeout(() => a.isConnected && a.scrollIntoView({ block: 'center' }), 250); // une fois le clavier ouvert
  });
  document.addEventListener('focusout', (e) => {
    const a = /** @type {HTMLElement} */ (e.target);
    if (!a.matches || !a.matches('textarea[data-ly]')) return;
    clearTimeout(X.blur);
    // le clavier se ferme : la barre de rimes s'en va, les vers vides aussi
    X.blur = window.setTimeout(() => {
      if (typing() >= 0) return;
      rhymes();
      if (ctx.view() !== 'paroles') return;
      const all = texts();
      document.querySelectorAll('.ph-ly.on').forEach((x) => x.classList.remove('on'));
      if (all.length > 1 && all.some((l) => !l.trim())) {
        save(all.filter((l) => l.trim()));
        render();
      }
    }, 250);
  });

  /* ---------- La barre de rimes, au-dessus du clavier ---------- */
  function rhymes() {
    const i = ctx.view() === 'paroles' ? typing() : -1;
    let bar = document.getElementById('phRhy');
    document.body.classList.toggle('ph-typing', i >= 0);
    if (i < 0) return bar && bar.remove();
    const words = W.rhymeWith(texts(), i);
    if (!words.includes(X.with)) X.with = words[0] || null;
    const list = X.with && SS.RIMES ? SS.lyrics.rhymes(X.with, { max: 40 }) : [];
    if (!list.length && words.length < 2) return bar && bar.remove();
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'phRhy';
      bar.className = 'ph-rhy';
      bar.addEventListener('pointerdown', (e) => e.preventDefault()); // le clavier reste ouvert
      bar.addEventListener('mousedown', (e) => e.preventDefault());
      document.body.appendChild(bar);
    }
    const key = `${X.with}|${words.length}|${list.length}`;
    if (bar.dataset.key !== key) {
      bar.dataset.key = key;
      bar.innerHTML = `<button class="ph-rhyw" data-act="lywith"${words.length > 1 ? '' : ' disabled'}>Rime avec « ${esc(X.with)} »${words.length > 1 ? ' ›' : ''}</button><div>${list.map((x) => `<button data-act="lyrime" data-w="${esc(x.word)}">${esc(x.word)}</button>`).join('') || '<span>Aucune rime</span>'}</div>`;
    }
    place();
  }
  function place() {
    const bar = document.getElementById('phRhy');
    const v = window.visualViewport;
    if (bar && v) bar.style.bottom = `${Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop))}px`;
  }
  if (window.visualViewport) ['resize', 'scroll'].forEach((n) => window.visualViewport.addEventListener(n, place));

  /* ---------- Pendant l'écoute ---------- */
  function clearLight() {
    if (!X.now) return;
    X.now = '';
    document.querySelectorAll('.ph-ly.sung').forEach((el) => {
      el.classList.remove('sung');
      el.querySelector('.ph-lyt > span').textContent = el.querySelector('textarea').value + '\u200b';
    });
  }
  function sync() {
    cancelAnimationFrame(X.raf);
    if (ctx.view() !== 'paroles' || !S.recipe) return;
    const p = ctx.play && ctx.play.id === DRAFT && ctx.play.sec === sc() ? ctx.play : null;
    if (!p) return clearLight();
    const ps = p.proj && p.calc == null && !p.live ? ctx.player().pos() : null;
    if (ps && ps.step >= 0 && typing() < 0) {
      if (X.played !== p.proj || X.words !== S.recipe.lyrics) Object.assign(X, { played: p.proj, words: S.recipe.lyrics, R: W.rows(S.recipe, sc(), p.proj) });
      const at = W.at(X.R, ps.step);
      const now = at ? `${at.line}:${at.syl}` : '';
      if (now !== X.now) {
        const el = at && document.querySelector(`.ph-ly[data-i="${at.line}"]`);
        const was = X.now.split(':')[0];
        if (!el || was !== String(at.line)) clearLight();
        if (el) light(el, X.R.rows[at.line], at.syl);
        X.now = now;
      }
    }
    X.raf = requestAnimationFrame(sync);
  }
  function light(el, row, k) {
    const ends = W.cuts(row.text, row.syllables);
    const t = row.text;
    const last = Math.min(k, row.syllables.length - 1);
    const from = ends ? (last ? ends[last - 1] : 0) : 0;
    const to = ends ? ends[last] : t.length;
    el.classList.add('sung');
    el.querySelector('.ph-lyt > span').innerHTML = `<em>${esc(t.slice(0, from))}</em><em class="now">${esc(t.slice(from, to))}</em>${esc(t.slice(to))}\u200b`;
  }

  /* ---------- Gestes ---------- */
  function sing() {
    const r = S.recipe;
    if (!W.singer(r, sc()) && P.canAdd(r, 'solo')) P.addPlayer(r, 'solo');
    const msg = W.sing(r, sc(), { again: rows().made });
    if (msg) return ctx.toast(msg);
    render();
    ctx.playDraft(sc());
  }
  function whoSheet() {
    const r = S.recipe;
    const cur = W.singer(r, sc());
    const list = W.singers(r);
    if (cur && !list.some((m) => m.id === cur)) list.unshift(P.playerInfo(cur, r));
    const item = (m) => `<button class="ph-cpsc${m.id === cur ? ' on' : ''}" style="--sc:${m.vivid || m.color}" data-act="lyby" data-id="${m.id}" aria-pressed="${m.id === cur}"><span>${esc(m.label)}<small>${esc((P.sounds(m.id, r)[r.mus[m.id].pick || 0] || {}).label || '')}</small></span>${m.id === cur ? '<i class="ck"></i>' : ''}</button>`;
    ctx.sheet(`<h3>Chanté par</h3>${list.map(item).join('')}${P.canAdd(r, 'solo') ? '<button class="ph-more" data-act="lyby" data-id="+">＋ Ajouter un Soliste</button>' : ''}${cur && !P.isOrd(cur) ? `<button class="ph-more" data-act="snd" data-id="${cur}">Changer son instrument</button>` : ''}<button class="ph-more" data-act="sheetno">Annuler</button>`);
  }
  const ACTS = {
    lyadd: () => {
      const all = texts();
      const empty = all.findIndex((l) => !l.trim());
      if (empty >= 0) return areaOf(empty).focus();
      put([...all, ''], all.length);
    },
    lysung: (b) => {
      W.set(S.recipe, sc(), { lines: texts(), sung: !!b.dataset.v });
      render();
    },
    lysing: sing,
    lyfit: (b) => {
      const i = +b.closest('.ph-ly').dataset.i;
      const ok = W.fit(S.recipe, sc(), i, song());
      render();
      if (!ok) ctx.toast('La phrase n’a plus de note assez longue à couper');
      ctx.playDraft(sc());
    },
    lywho: whoSheet,
    lyby: (b) => {
      const id = b.dataset.id === '+' ? P.addPlayer(S.recipe, 'solo') : b.dataset.id;
      ctx.closeSheet();
      if (id && id !== W.get(S.recipe, sc()).by) W.set(S.recipe, sc(), { by: id, every: undefined });
      render();
    },
    lywith: () => {
      const words = W.rhymeWith(texts(), typing());
      X.with = words[(words.indexOf(X.with) + 1) % words.length];
      rhymes();
    },
    lyrime: (b) => {
      const a = areaOf(typing());
      if (!a) return;
      a.value = W.putRhyme(a.value, b.dataset.w);
      a.previousElementSibling.textContent = a.value + '\u200b';
      a.setSelectionRange(a.value.length, a.value.length);
      save();
      counts();
    },
  };
  const act = (name, b) => (ACTS[name] && ctx.view() === 'paroles' ? (ACTS[name](b), true) : false);

  return { open, render, sync, act };
};
