/*
 * Téléphone : « Mes chansons » sur l'accueil : date, durée, groupes par date, tri, recherche.
 *   SS.phoneList(ctx) → { html, find, open, close, back, sortMenu, sort }
 *     ctx : l'état et les fonctions de js/phone.js (S, $, render, renderFoot, playing(id), marks(s))
 *   html()          l'en-tête (nombre, Récentes ▾, loupe) et la liste
 *   find()          l'écran Chercher, à la place du reste de l'accueil (S.find : le texte cherché, null si fermé)
 *   open(), close() l'ouvrir, le fermer ; back() : le bouton Retour du téléphone le ferme aussi
 *   sortMenu(), sort(k)   Récentes | A – Z, retenu d'une fois sur l'autre
 * Fonctions pures (tests/phonelist.test.js) :
 *   SS.phoneList.info(projet)     { sec, key } : durée et tonalité, lues dans la chanson telle qu'elle est rangée
 *   SS.phoneList.when(t, now)     « 22:10 », « hier », « mercredi », « 18 déc. », « mars 2025 »
 *   SS.phoneList.group(t, now)    « Aujourd'hui », « Cette semaine », « En décembre », « En mars 2025 »
 *   SS.phoneList.hit(texte, q)    où se trouve q, sans tenir compte des accents ni des majuscules : [début, fin] ou null
 * S.songs : { title, updated, sec, key, … } (loadSongs, js/phone.js), de la plus récente à la plus ancienne.
 * Utilisé par js/phone.js et js/phoneactions.js. Test : node tests/e2e/phone-chansons.js.
 */
window.SS = window.SS || {};

SS.phoneList = (ctx) => {
  const { S, $, render, renderFoot, playing, marks } = ctx;
  const { when, group, hit } = SS.phoneList;
  const esc = SS.esc;
  const SORT_KEY = 'stepseq.phone.sort';
  const SORTS = [['new', 'Récentes'], ['az', 'A – Z']];
  const COVERS = ['violet', 'cyan', 'amber', 'green', 'pink', 'orange', 'blue', 'teal'];
  const LOUPE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
  let order = 'new';
  try {
    if (localStorage.getItem(SORT_KEY) === 'az') order = 'az';
  } catch (e) {
    /* stockage indisponible : les récentes d'abord */
  }

  const clock = (x) => `${Math.floor(x / 60)}:${String(Math.round(x) % 60).padStart(2, '0')}`;
  /** Un texte, avec ce qu'on cherche en ambre. */
  const lit = (text, q) => {
    const h = q ? hit(text, q) : null;
    return h ? `${esc(text.slice(0, h[0]))}<mark>${esc(text.slice(h[0], h[1]))}</mark>${esc(text.slice(h[1]))}` : esc(text);
  };
  function row(s, now, q = '') {
    const on = s.id === S.sel;
    const color = COVERS[S.songs.indexOf(s) % COVERS.length]; // la même dans les deux tris et dans Chercher
    const meta = `${s.phone ? s.phone.tempo : s.tempo} BPM · ${s.key ? lit(s.key, hit(s.title, q) ? '' : q) : `${s.tracks} piste${s.tracks > 1 ? 's' : ''}`}${s.meter ? ' · ' + s.meter : ''}`;
    return `<button class="ph-song${on ? ' on' : ''}" data-act="sel" data-id="${esc(s.id)}" aria-pressed="${on}"><span class="ph-cov" style="background:var(--c-${color})"></span><span class="ph-sx"><span class="t">${lit(s.title, q)}</span><span class="m">${playing(s.id) ? '♪ ' : ''}${meta}</span>${s.todoName ? `<span class="ph-todo">À finir · ${esc(s.todoName)}</span>` : ''}</span>${marks(s)}<span class="ph-when">${when(s.updated, now)}${s.sec ? `<i>${clock(s.sec)}</i>` : ''}</span></button>`;
  }
  function html() {
    const l = S.songs;
    const now = Date.now();
    const tools = l.length > 1
      ? `<span class="ph-sort"><button data-act="sortmenu" aria-haspopup="true" aria-expanded="false">${SORTS.find(([k]) => k === order)[1]} ▾</button><span class="ph-sortmenu" hidden>${SORTS.map(([k, t]) => `<button data-act="sortby" data-k="${k}" class="${k === order ? 'on' : ''}" aria-pressed="${k === order}">${t}</button>`).join('')}</span></span><button class="ic" data-act="find" aria-label="Chercher une chanson">${LOUPE}</button>`
      : '';
    const head = `<div class="ph-songhd"><b>Mes chansons</b><small>${l.length || ''}</small>${tools}</div>`;
    if (!l.length) return `${head}<div class="ph-empty">Aucune chanson</div>`;
    if (order === 'az') return head + [...l].sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true, sensitivity: 'base' })).map((s) => row(s, now)).join('');
    let last = null;
    return head + l.map((s) => {
      const g = group(s.updated, now);
      const title = g === last ? '' : `<div class="ph-grp">${g}</div>`;
      last = g;
      return title + row(s, now);
    }).join('');
  }

  /* ---------- Chercher ---------- */
  function find() {
    if (!$('#phFind')) {
      $('#phBody').innerHTML = `<div class="ph-find">${LOUPE}<input id="phFind" type="text" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Titre ou tonalité" placeholder="Titre ou tonalité"><button data-act="findno" aria-label="Fermer la recherche">✕</button></div><div class="ph-grp" id="phFindN" role="status"></div><div class="ph-found"></div>`;
      const inp = /** @type {HTMLInputElement} */ ($('#phFind'));
      inp.value = S.find;
      inp.addEventListener('input', () => {
        S.find = inp.value;
        results();
        renderFoot();
      });
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && inp.blur()); // le clavier se range, les résultats restent
    }
    results();
  }
  function results() {
    const q = S.find.trim();
    const l = S.songs.filter((s) => !q || hit(s.title, q) || hit(s.key || '', q, true));
    if (!l.some((s) => s.id === S.sel)) S.sel = l.length ? l[0].id : null; // la barre du bas agit sur une chanson qu'on voit
    const n = S.songs.length;
    $('#phFindN').textContent = !q ? `${n} chanson${n > 1 ? 's' : ''}` : `${l.length || 'Aucune'} chanson${l.length > 1 ? 's' : ''} sur ${n}`;
    $('.ph-found').innerHTML = l.map((s) => row(s, Date.now(), q)).join('');
  }
  function open() {
    S.find = '';
    history.pushState({ d: 0, find: true }, ''); // le bouton Retour du téléphone ferme la recherche
    render();
    $('#phBody').scrollTop = 0;
    $('#phFind').focus(); // dans le toucher : le clavier s'ouvre
  }
  const close = () => history.back();
  /** Avant de redessiner l'écran après un retour : la recherche est-elle encore là ? */
  function back(state) {
    const was = S.find != null;
    S.find = state && state.find ? S.find || '' : null;
    if (was && S.find == null) setTimeout(() => $('.ph-song.on') && $('.ph-song.on').scrollIntoView({ block: 'nearest' }));
  }

  /* ---------- Trier ---------- */
  function sortMenu(show = null) {
    const m = $('.ph-sortmenu');
    if (!m) return;
    m.hidden = show == null ? !m.hidden : !show;
    $('[data-act="sortmenu"]').setAttribute('aria-expanded', String(!m.hidden));
  }
  document.addEventListener('pointerdown', (e) => !(/** @type {Element} */ (e.target).closest('.ph-sort')) && sortMenu(false));
  function sort(k) {
    order = k;
    try {
      localStorage.setItem(SORT_KEY, k);
    } catch (e) {
      /* stockage indisponible : pour cette fois */
    }
    render();
  }

  return { html, find, open, close, back, sortMenu, sort };
};

/* ---------- Fonctions pures ---------- */
(() => {
  const DAY = 86400000;
  const day0 = (t) => new Date(t).setHours(0, 0, 0, 0);
  /** Jours de calendrier entre t et now (0 : aujourd'hui, 1 : hier). */
  const daysAgo = (t, now) => Math.round((day0(now) - day0(t)) / DAY);
  const monthsAgo = (t, now) => {
    const [a, b] = [new Date(t), new Date(now)];
    return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  };
  const fr = (t, o) => new Date(t).toLocaleDateString('fr-FR', o);

  SS.phoneList.when = (t, now) => {
    if (!t) return '';
    const n = daysAgo(t, now);
    if (n <= 0) return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (n === 1) return 'hier';
    if (n < 7) return fr(t, { weekday: 'long' });
    return monthsAgo(t, now) < 12 ? fr(t, { day: 'numeric', month: 'short' }) : fr(t, { month: 'short', year: 'numeric' });
  };
  SS.phoneList.group = (t, now) => {
    if (!t) return 'Sans date';
    const n = daysAgo(t, now);
    if (n <= 0) return 'Aujourd’hui';
    if (n < 7) return 'Cette semaine';
    return 'En ' + fr(t, monthsAgo(t, now) < 12 ? { month: 'long' } : { month: 'long', year: 'numeric' });
  };

  /** Lettre par lettre, sans accent ni majuscule ; la position d'origine de chaque lettre est gardée (« œ » en fait deux). */
  function plain(text) {
    const at = [];
    let out = '';
    [...text].reduce((i, c) => {
      const k = ({ 'œ': 'oe', 'Œ': 'oe', 'æ': 'ae', 'Æ': 'ae', '♯': '#', '♭': 'b', '’': "'" })[c] || c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (const x of k) {
        out += x;
        at.push([i, i + c.length]);
      }
      return i + c.length;
    }, 0);
    return { out, at };
  }
  /** word : seulement au début d'un mot (« do » trouve « Do majeur », « min » trouve « La mineur », « ajeur » rien). */
  SS.phoneList.hit = (text, q, word = false) => {
    const t = plain(text);
    const k = plain(q.trim()).out;
    if (!k) return null;
    const i = word ? ` ${t.out}`.indexOf(` ${k}`) : t.out.indexOf(k);
    return i < 0 ? null : [t.at[i][0], t.at[i + k.length - 1][1]];
  };

  /** Lu dans la chanson rangée, sans la nettoyer (une chanson très ancienne peut ne rien donner : null, ''). */
  SS.phoneList.info = (d) => {
    const out = { sec: null, key: '', meter: '' };
    if (!d) return out;
    try {
      out.sec = SS.songLength(d).seconds || null;
      const sig = (d.timeSig || [4, 4]).join('/');
      out.meter = sig === '4/4' ? '' : sig;
      const first = d.scenes.find((x) => x.id === d.song[0].scene);
      if (first && first.key) out.key = SS.harmony.label(first.key);
    } catch (e) {
      /* pas de durée ni de tonalité à montrer */
    }
    return out;
  };
})();
