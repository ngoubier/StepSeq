/*
 * Panneau de choix d'un son : recherche, catégories, filtres et favoris (★), pour les instruments qui en ont beaucoup
 * (84 basses). La liste est dessinée dans un élément fourni par l'appelant, qui garde la main sur la lecture : toucher un
 * son appelle onPick, le panneau reste ouvert.
 *
 * Expose SS.soundPanel : CAT_BASS, categoryOf, match, groups, ordered, neighbour, favs, toggleFav (pur, testé sous
 * Node) et create(élément, options) → { render, reset }.
 *   Un son : { tok, label, detail, tag ('rec' | 'syn' | 'gm' | ''), style? (son conseillé pour le style) }
 *   options : kind ('bass', 'drums'…) ou kind(), items(), current(), onPick(tok), onPlay?(tok, bouton) (▶ pour
 *             écouter), playing?(tok), cats?() → [{ id, label, toks }] (familles imposées), away?(tok) (son grisé :
 *             il attend le réseau ; le toucher appelle quand même onPick ou onPlay)
 * Utilisé par js/looperpanel.js (Looper) et js/phone.js (chansons du téléphone).
 */
window.SS = window.SS || {};
SS.soundPanel = (() => {
  const w = (s) => s.split(/\s+/).filter(Boolean);
  /* Les basses, rangées par couleur de son plutôt que par bibliothèque : [id, libellé, jetons sans « syn_ »]. */
  const CAT_BASS = [
    ['ac', 'Électriques et contrebasse', []],
    ['sub', 'Sub et rondes', w('sub techsub sub808 rubber sqbass junobass organbass sawbass funkbass dubbass')],
    ['moog', 'Moog', w('moogbass minimoog moogronde moogsat moog16 moogclac boogie ifeellove flashlight onenation cars babybemine moogpound')],
    ['sh', 'SH-101', w('sh101 sh101court sh101pulse wecloseeyes voodooray thewalk decompression sweetdreams rollsh')],
    ['acid', 'Acides 303', w('acid acidladder acidsub acidtracks dafunk')],
    ['dark', 'Sombres et grondantes', w('reese pwmreese growl darkres darkclip noirfm grainfm grainsub prophetbite nightsweep')],
    ['arp', 'Arpèges et séquences', w('arpmassue arpsync arpfm arppulse arpoctaves arpdark brbass crockett bluemonday discostereo octbass blbass')],
    ['move', 'Qui bougent', w('wobble pwmbass evolbass')],
    ['other', 'Autres synthés', []],
    ['dirt', 'Dirt-Samples', []],
  ];
  const BASS_OF = new Map(CAT_BASS.flatMap(([id, , l]) => l.map((t) => ['syn_' + t, id])));
  /** Catégorie d'une basse. */
  function categoryOf(tok) {
    if (BASS_OF.has(tok)) return BASS_OF.get(tok);
    if (tok.startsWith('dirt_')) return 'dirt';
    if (/^(vsco_|libre_|vcsl_)|^gm_(?!synth)/.test(tok)) return 'ac';
    return 'other';
  }

  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const isStar = (o) => String(o.detail || '').startsWith('★');
  /** Filtres : Tous, mes favoris, sons du style, morceaux célèbres, vrais instruments, synthé, General MIDI. */
  /** @type {[string, string, (o: any, fav: Set<string>) => boolean][]} */
  const FILTERS = [
    ['', 'Tous', () => true],
    ['fav', '★ Mes favoris', (o, fav) => fav.has(o.tok)],
    ['style', 'Du style', (o) => !!o.style],
    ['star', 'Morceaux célèbres', isStar],
    ['rec', 'Vrais instruments', (o) => o.tag === 'rec'],
    ['syn', 'Synthé', (o) => o.tag === 'syn'],
    ['gm', 'General MIDI', (o) => o.tag === 'gm'],
  ];
  /** Un son passe-t-il la recherche (chaque mot, sans accents) et le filtre ? */
  function match(o, q, filt, fav) {
    const text = norm(o.label + ' ' + o.detail);
    const f = FILTERS.find((x) => x[0] === filt) || FILTERS[0];
    return norm(q).split(/\s+/).every((m) => text.includes(m)) && f[2](o, fav || new Set());
  }
  /** Les sons rangés par catégories : [{ id, label, items }] (catégories vides retirées). */
  function groups(kind, items, cats) {
    let defs;
    if (cats && cats.length) defs = cats.map((c) => [c.id, c.label, (o) => c.toks.includes(o.tok)]);
    else if (kind === 'bass') defs = CAT_BASS.map(([id, label]) => [id, label, (o) => categoryOf(o.tok) === id]);
    else defs = ((SS.phoneSounds && SS.phoneSounds.FAMS[kind]) || []).map(([id, label, toks]) => [id, label, (o) => toks.includes(o.tok)]);
    const seen = new Set();
    const out = defs.map(([id, label, has]) => ({ id, label, items: items.filter((o) => !seen.has(o.tok) && has(o) && seen.add(o.tok)) }));
    const rest = items.filter((o) => !seen.has(o.tok));
    if (rest.length) out.push({ id: 'autres', label: 'Autres', items: rest });
    return out.filter((g) => g.items.length);
  }
  /** Jetons dans l'ordre affiché : l'ordre des boutons ‹ ›. */
  const ordered = (kind, items, cats) => groups(kind, items, cats).flatMap((g) => g.items.map((o) => o.tok));
  /** Son suivant (d = 1) ou précédent (-1) de cur. */
  function neighbour(kind, items, cur, d, cats) {
    const l = ordered(kind, items, cats);
    if (!l.length) return cur;
    const i = l.indexOf(cur);
    return l[i < 0 ? 0 : (i + d + l.length) % l.length];
  }

  /* Favoris : les mêmes pour le Looper et les chansons, retenus sur cet appareil. */
  const FAVS = 'stepseq.favsons';
  function favs() {
    try {
      const l = JSON.parse(localStorage.getItem(FAVS) || '[]');
      return new Set(Array.isArray(l) ? l : []);
    } catch (e) {
      return new Set();
    }
  }
  function toggleFav(tok) {
    const s = favs();
    if (!s.delete(tok)) s.add(tok);
    try {
      localStorage.setItem(FAVS, JSON.stringify([...s]));
    } catch (e) {
      /* stockage indisponible */
    }
    return s;
  }

  const TAGS = { gm: 'GM', rec: 'enregistré', syn: '' };

  function create(root, opt) {
    const esc = SS.esc;
    let q = '';
    let cat = '';
    let filt = '';
    root.classList.add('sp');
    root.innerHTML = '<div class="sp-search"><input type="text" enterkeyhint="search" placeholder="Chercher (moog, acide…)" aria-label="Chercher un son" autocomplete="off"><button type="button" class="sp-clear" aria-label="Effacer la recherche" hidden>✕</button></div><div class="sp-chips sp-cats"></div><div class="sp-chips sp-filters"></div><div class="sp-list"></div>';
    const input = root.querySelector('input');
    const clear = /** @type {HTMLButtonElement} */ (root.querySelector('.sp-clear'));
    const catsEl = root.querySelector('.sp-cats');
    const filtEl = root.querySelector('.sp-filters');
    const list = root.querySelector('.sp-list');
    const kind = () => (typeof opt.kind === 'function' ? opt.kind() : opt.kind);

    function render() {
      const fav = favs();
      const items = opt.items();
      const all = groups(kind(), items, opt.cats && opt.cats());
      if (cat && !all.some((g) => g.id === cat)) cat = '';
      const shown = all.map((g) => ({ ...g, items: g.items.filter((o) => match(o, q, filt, fav)) }));
      const total = shown.reduce((n, g) => n + g.items.length, 0);
      const chip = (k, id, label, n, on) => `<button type="button" class="sp-chip${on ? ' on' : ''}" data-${k}="${id}" aria-pressed="${on}">${esc(label)}${n == null ? '' : `<b>${n}</b>`}</button>`;
      const lefts = [catsEl.scrollLeft, filtEl.scrollLeft];
      const top = list.scrollTop;
      catsEl.innerHTML = all.length > 1 ? chip('cat', '', 'Tout', total, !cat) + shown.filter((g) => g.items.length || g.id === cat).map((g) => chip('cat', g.id, g.label, g.items.length, cat === g.id)).join('') : '';
      filtEl.innerHTML = FILTERS.filter(([id, , f]) => !id || id === 'fav' || id === filt || items.some((o) => f(o, fav))).map(([id, label]) => chip('filt', id, label, null, filt === id)).join('');
      const cur = opt.current();
      list.innerHTML =
        shown
          .filter((g) => g.items.length && (!cat || g.id === cat))
          .map(
            (g) =>
              (all.length > 1 ? `<div class="sp-grp">${esc(g.label)} · ${g.items.length}</div>` : '') +
              g.items
                .map((o) => {
                  const on = o.tok === cur;
                  const pl = opt.playing && opt.playing(o.tok);
                  const away = !!opt.away && opt.away(o.tok);
                  return `<div class="sp-row${on ? ' on' : ''}${away ? ' away' : ''}">${opt.onPlay ? `<button type="button" class="sp-pl${pl ? ' go' : ''}" data-play="${esc(o.tok)}" aria-label="Écouter ${esc(o.label)}">${pl ? '■' : '▶'}</button>` : ''}<button type="button" class="sp-pk" data-tok="${esc(o.tok)}" aria-pressed="${on}"><span>${esc(o.label)}</span>${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</button>${away ? '<em class="sp-tag">avec réseau</em>' : TAGS[o.tag] ? `<em class="sp-tag">${TAGS[o.tag]}</em>` : ''}<button type="button" class="sp-fav${fav.has(o.tok) ? ' on' : ''}" data-fav="${esc(o.tok)}" aria-label="Favori : ${esc(o.label)}" aria-pressed="${fav.has(o.tok)}">${fav.has(o.tok) ? '★' : '☆'}</button></div>`;
                })
                .join(''),
          )
          .join('') || '<div class="sp-empty">Aucun son</div>';
      [catsEl.scrollLeft, filtEl.scrollLeft] = lefts;
      list.scrollTop = top;
      clear.hidden = !q;
    }
    /** Nouveau musicien ou nouvelle ouverture : recherche et filtres remis à zéro, le son choisi à la vue. */
    function reset() {
      q = cat = filt = '';
      input.value = '';
      render();
      const on = /** @type {HTMLElement} */ (list.querySelector('.sp-row.on'));
      list.scrollTop = on ? on.offsetTop - list.offsetTop - list.clientHeight / 2 : 0;
    }

    input.addEventListener('input', () => {
      q = input.value;
      list.scrollTop = 0;
      render();
    });
    input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur()); // le clavier du téléphone se replie
    root.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? /** @type {HTMLElement} */ (e.target.closest('button')) : null;
      if (!b) return;
      const d = b.dataset;
      if (b === clear) {
        q = '';
        input.value = '';
      } else if (d.cat != null) {
        cat = d.cat;
        list.scrollTop = 0;
      } else if (d.filt != null) {
        filt = d.filt;
        list.scrollTop = 0;
      } else if (d.fav != null) toggleFav(d.fav);
      else if (d.play != null) return void opt.onPlay(d.play, b);
      else if (d.tok != null) {
        input.blur();
        opt.onPick(d.tok);
        if (!root.isConnected) return;
      } else return;
      render();
    });
    return { render, reset };
  }

  return { CAT_BASS, categoryOf, match, groups, ordered, neighbour, favs, toggleFav, create };
})();
