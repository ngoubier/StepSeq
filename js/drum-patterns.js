/*
 * Bibliothèque de motifs de batterie (une mesure de 16 pas), par style : utilisée par l'assistant de chanson
 * (SS.bandSong.build, option parts.drums, js/bandsong.js). Aucun accès au DOM.
 *
 * Motif : { id, name, energy (1 calme, 2 moyen, 3 intense), desc?, lanes: { K, S, C, H, O, R?, T?, P? } }
 *   K kick, S caisse claire, C clap, H charleston fermé, O charleston ouvert (ou ride),
 *   R rimshot, T toms (pas 0–5 : tom aigu, 6–10 : médium, 11–15 : grave), P percussion (shaker, tambourin, congas…).
 *   Chaque piste est un texte de 16 caractères : x = fort, o = moyen, . = léger, r = roulement (trois coups dans le pas),
 *   - = silence ; absente ou vide = muette. R, T et P absentes : ces pièces gardent le jeu du plan.
 * Fills : { name, from (pas de départ dans la mesure), ev: [[pas, piste, vélocité, tom?]] } ; piste T = toms
 *   (tom 0 aigu, 1 médium, 2 grave).
 */
window.SS = window.SS || {};
// Nuances (nov. 2026) : les charlestons et rides réguliers sont accentués sur les temps (x), plus doux entre (o, .).

SS.DRUM_PATTERNS = {
    synthwave: [
      { id: 'motorik', name: 'Motorik', energy: 2, lanes: { K: 'x---x---x---x---', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'night-drive', name: 'Night Drive', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'x.x.x.x.x.x.x.x.', O: '--------------x-' } },
      { id: 'ballade-half-time', name: 'Ballade half-time', energy: 1, lanes: { K: 'x-------x-------', S: '--------x-------', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'linndrum-pop', name: 'LinnDrum pop', energy: 2, lanes: { K: 'x-----x-x-------', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'retro-groove', name: 'Retro groove', energy: 2, lanes: { K: 'x-----x---x-----', S: '----x-------x---', H: 'x.x.x.x.x.x.x.x.' } },
      { id: 'outrun', name: 'Outrun', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'x.-.x.-.x.-.x.-.', O: '--x---x---x---x-' } },
      { id: 'darksynth', name: 'Darksynth', energy: 3, lanes: { K: 'x-x-x---x-x-x---', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'gated-snare', name: 'Gated snare', energy: 2, lanes: { K: 'x-------x-x-----', S: 'o---x-------x---', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'chillwave', name: 'Chillwave', energy: 1, lanes: { K: 'x-------x--x----', S: '----o-------o---', H: '--x---x---x---x-' } },
      { id: 'shuffle-neon', name: 'Shuffle néon', energy: 2, lanes: { K: 'x-----x-x-----x-', S: '----x-------x---', H: 'x-x.x-x.x-x.x-x.' } },
      { id: 'disco-84', name: 'Disco 84', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', H: '--x---x---x---x-', O: '--x---x---x---x-' } },
      { id: 'sidechain-pump', name: 'Sidechain pump', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '--x---x---x---x-' } },
      { id: 'breakbeat-retro', name: 'Breakbeat rétro', energy: 3, lanes: { K: 'x-----x---x-x---', S: '----x--o-o--x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'simmons', name: 'Simmons', energy: 2, lanes: { K: 'x-------x-------', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', O: '------------x---' } },
      { id: 'kick-seul', name: 'Kick seul', energy: 1, lanes: { K: 'x---x---x---x---' } },
      { id: 'charleston-seul', name: 'Charleston seul', energy: 1, lanes: { H: 'x-o-x-o-x-o-x-o-', O: '--------------x-' } },
      { id: 'caisse-sur-le-4', name: 'Caisse sur le 4', energy: 1, lanes: { K: 'x-------x-------', S: '------------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'power-ballad', name: 'Power ballad', energy: 2, lanes: { K: 'x-------x-x-----', S: '----x-------x---', H: 'x.x.x.x.x.x.x.x.', O: '--------------x-' } },
      { id: 'cyberpunk', name: 'Cyberpunk', energy: 3, lanes: { K: 'x--x--x-x--x--x-', S: '----x-------x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo' } },
      { id: 'grand-final', name: 'Grand final', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', O: '--x---x---x---x-' } },
    ],
    edm: [
      { id: 'four-on-the-floor', name: 'Four on the floor', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '--x---x---x---x-' } },
      { id: 'big-room', name: 'Big Room', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', O: '--x---x---x---x-' } },
      { id: 'deep-house', name: 'Deep House', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '..o...o...o...o.', O: '--x---x---x---x-' } },
      { id: 'tech-house', name: 'Tech House', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'x.o.x.o.x.o.x.o.', O: '--x---x---x---x-' } },
      { id: 'progressive', name: 'Progressive', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', O: '--x---x---x---x-' } },
      { id: 'future-house', name: 'Future House', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '-------x------x-', H: 'x-o-x-o-x-o-x-o-', O: '--x---x---x---x-' } },
      { id: 'tropical', name: 'Tropical', energy: 2, lanes: { K: 'x---x---x---x---', S: '---x--x----x--x-', C: '----x-------x---', H: '--x---x---x---x-' } },
      { id: 'breakdown', name: 'Breakdown', energy: 1, lanes: { C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'montee-croches', name: 'Montée en croches', energy: 2, lanes: { K: 'x---x---x---x---', S: 'x-x-x-x-x-x-x-x-' } },
      { id: 'montee-doubles', name: 'Montée en doubles', energy: 3, lanes: { K: 'x---x---x---x---', S: 'xoxoxoxoxoxoxoxo' } },
      { id: 'trance', name: 'Trance', energy: 3, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'x-o.x-o.x-o.x-o.', O: '--x---x---x---x-' } },
      { id: 'electro-house', name: 'Electro House', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo' } },
      { id: 'drop-half-time', name: 'Drop half-time', energy: 3, lanes: { K: 'x-------x-x-----', S: '--------x-------', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'uk-garage', name: 'UK Garage', energy: 2, lanes: { K: 'x------x--x-----', S: '----x-------x---', H: 'x-o.-.o-x-o.-.o-' } },
      { id: 'disco-house', name: 'Disco House', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', O: '--x---x---x---x-' } },
      { id: 'minimal', name: 'Minimal', energy: 2, lanes: { K: 'x---x---x---x---', C: '------------x---', H: '--x---x---x---x-' } },
      { id: 'kick-edm', name: 'Kick seul', energy: 1, lanes: { K: 'x---x---x---x---' } },
      { id: 'intro-filtree', name: 'Intro filtrée', energy: 1, lanes: { K: 'x---x---x---x---', H: '--x---x---x---x-' } },
      { id: 'moombah', name: 'Moombah', energy: 2, lanes: { K: 'x---x---x---x---', S: '---x--x----x--x-', H: 'x-o-x-o-x-o-x-o-' } },
      { id: 'festival', name: 'Festival', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', O: '--x---x---x---x-' } },
    ],
    ambient: [
      { id: 'battement-lent', name: 'Battement lent', energy: 1, lanes: { K: 'x---------------', H: '--------o-------' } },
      { id: 'pouls-doux', name: 'Pouls doux', energy: 1, lanes: { K: 'o-------o-------', H: '----.-------.---' } },
      { id: 'downtempo', name: 'Downtempo', energy: 2, lanes: { K: 'x------x--x-----', S: '----o-------o---', H: 'o-.-o-.-o-.-o-.-' } },
      { id: 'trip-hop', name: 'Trip-hop', energy: 2, lanes: { K: 'x-----x---x-----', S: '----x-------x---', H: 'x.o.x.o.x.o.x.o.' } },
      { id: 'glitch', name: 'Glitch', energy: 2, lanes: { K: 'x--x------x--x--', C: '------o------o-o', H: 'o.-o.o--o.-o.o-.' } },
      { id: 'charleston-fantome', name: 'Charleston fantôme', energy: 1, lanes: { H: '..o...o...o...o.' } },
      { id: 'balancier', name: 'Balancier', energy: 1, lanes: { K: 'o-------o-------', C: '------------o---' } },
      { id: 'rim-et-shaker', name: 'Rim et shaker', energy: 1, lanes: { S: '----.-------.---', H: '.o.o.o.o.o.o.o.o' } },
      { id: 'lo-fi', name: 'Lo-fi', energy: 2, lanes: { K: 'x-------x-x-----', S: '----o-------o---', H: 'o-o-o-o-o-o-o-o-' } },
      { id: 'respiration', name: 'Respiration', energy: 1, lanes: { O: 'o---------------' } },
      { id: 'croches-douces', name: 'Croches douces', energy: 2, lanes: { K: 'o---o---o---o---', H: '..o...o...o...o.' } },
      { id: 'berceuse', name: 'Berceuse', energy: 1, lanes: { K: 'o-----------o---', H: 'o---o---o---o---' } },
      { id: 'pluie', name: 'Pluie', energy: 1, lanes: { H: '.o.o.o.o.o.o.o.o' } },
      { id: 'coeur', name: 'Cœur', energy: 1, lanes: { K: 'x--o------------' } },
      { id: 'deep-ambient', name: 'Deep ambient', energy: 2, lanes: { K: 'o---o---o---o---', C: '------------o---', H: '--.---.---.---.-' } },
      { id: 'organique', name: 'Organique', energy: 2, lanes: { K: 'x-----x---x--x--', S: '----o-------o---', H: '.-.-.-.-.-.-.-.-' } },
      { id: 'dub', name: 'Dub', energy: 2, lanes: { K: 'x-------x-------', S: '--------x-------', O: '------o-------o-' } },
      { id: 'montee-douce', name: 'Montée douce', energy: 2, lanes: { K: 'o---o---o---o---', H: 'o-o-o-o-o-o-o-o-' } },
      { id: 'sans-batterie', name: 'Sans batterie', energy: 1, lanes: {  } },
      { id: 'cinematique', name: 'Cinématique', energy: 3, lanes: { K: 'x-------x-x-----', S: '----x-------x---', C: '----o-------o---', H: 'xoxoxoxoxoxoxoxo', O: '--------------x-' } },
    ],
    techno: [
      { id: 'techno-classique', name: 'Techno classique', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '..o...o...o...o.', O: '--x---x---x---x-' } },
      { id: 'rolling', name: 'Rolling', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '..o...o...o...o.', O: '--o-------o-----' } },
      { id: 'minimal-techno', name: 'Minimal', energy: 2, lanes: { K: 'x---x---x---x---', C: '------------x---', H: 'o.o.o.o.o.o.o.o.', O: '------o-------o-' } },
      { id: 'intro-kick', name: 'Intro : kick seul', energy: 1, lanes: { K: 'x---x---x---x---' } },
      { id: 'intro-hats', name: 'Intro : kick et charleston', energy: 1, lanes: { K: 'x---x---x---x---', H: '--o---o---o---o-' } },
      { id: 'break-calme', name: 'Break calme', energy: 1, lanes: { C: '--------o-------', H: '.-.-.-.-.-.-.-.-' } },
      { id: 'break-pouls', name: 'Break : pouls lent', energy: 1, lanes: { K: 'o-------o-------', H: '..o...o...o...o.' } },
      { id: 'montee-claps', name: 'Montée en croches', energy: 2, lanes: { K: 'x---x---x---x---', S: 'x-x-x-x-x-x-x-x-' } },
      { id: 'montee-serree', name: 'Montée serrée', energy: 3, lanes: { K: 'x---x---x---x---', S: 'xoxoxoxoxoxoxoxo' } },
      { id: 'peak-time', name: 'Peak time', energy: 3, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', O: '--x---x---x---x-' } },
      { id: 'drumcode', name: 'Drumcode', energy: 3, lanes: { K: 'x---x---x---x---', S: '-------.-------.', C: '----x-------x---', H: 'o.o.o.o.o.o.o.o.', O: '--x---x---x---x-' } },
      { id: 'hypnotique', name: 'Hypnotique', energy: 2, lanes: { K: 'x---x---x---x---', H: '--o---o---o---o-', O: '--------o-------' } },
      { id: 'afterlife', name: 'Afterlife', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: '.-o-.-o-.-o-.-o-', O: '--o---o---o---o-' } },
      { id: 'tech-house-techno', name: 'Tech house', energy: 2, lanes: { K: 'x---x---x---x---', C: '----x-------x---', H: 'x.o.x.o.x.o.x.o.', O: '--x---x---x---x-' } },
      { id: 'kick-brise', name: 'Kick brisé', energy: 2, lanes: { K: 'x---x---x--xx---', C: '----x-------x---', H: '..o...o...o...o.', O: '--x---x---x---x-' } },
      { id: 'industriel', name: 'Industriel', energy: 3, lanes: { K: 'x---x---x---x-x-', S: '----x-------x---', H: 'xoxoxoxoxoxoxoxo' } },
      { id: 'minimal-sourd', name: 'Minimal sourd', energy: 1, lanes: { K: 'x---x---x---x---', H: '--.---.---.---.-' } },
      { id: 'drop-pleine', name: 'Drop pleine', energy: 3, lanes: { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', O: '--x---x---x---x-' } },
      { id: 'outro-allege', name: 'Outro allégé', energy: 1, lanes: { K: 'x---x---x---x---', C: '------------o---', H: '..o...o...o...o.' } },
      { id: 'break-charleston', name: 'Break : charleston seul', energy: 1, lanes: { H: 'o.o.o.o.o.o.o.o.' } },
    ],
};

/* ---------- Motifs ajoutés (nov. 2026) : lignes R, T, P et roulements « r ». Nuances : charleston, ride et percussions
   accentués sur les temps (x), plus doux entre (o, .) ; ghost notes de caisse claire (.) en funk, soul, hip-hop, rock, drum & bass ---------- */
(() => {
  const D = (id, name, energy, lanes, desc) => ({ id, name, energy, lanes, ...(desc ? { desc } : {}) });
  const ADD = {
    synthwave: [
      D('italo', 'Italo disco', 3, { K: 'x---x---x---x---', S: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', P: '.o.o.o.o.o.o.o.o' }, 'Doubles serrées et shaker : le dancefloor de 1984'),
      D('toms-80s', 'Toms électroniques', 2, { K: 'x-------x-x-----', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', T: '----------x-x-xx' }, 'Toms Simmons en fin de mesure'),
      D('new-wave', 'New wave', 2, { K: 'x-x---x-x-x-----', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', R: '--------------x-' }, 'Kick bondissant, rim discret'),
      D('vaporwave', 'Vaporwave', 1, { K: 'x-------x--x----', S: '--------x-------', H: '--o---o---o---o-', R: '----o-------o---' }, 'Lent et feutré, rim sur 2 et 4'),
      D('tambourin-pop', 'Tambourin pop', 2, { K: 'x-----x-x-------', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', P: '----x-------x---' }, 'Le tambourin double la caisse claire'),
      D('rim-nocturne', 'Rim nocturne', 1, { K: 'x-------x-------', R: '----x-------x---', H: '..o...o...o...o.' }, 'Couplet retenu : rim à la place de la caisse'),
      D('trap-retro', 'Trap rétro', 3, { K: 'x------x--x-----', C: '--------x-------', H: 'x-x-x-x-xrx-x-rr' }, 'Half-time, charlestons qui roulent'),
      D('toms-final', 'Toms du final', 3, { K: 'x---x---x---x---', S: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', T: 'x--x--x-----xxxx' }, 'Toms qui descendent vers la reprise'),
    ],
    edm: [
      D('future-bass', 'Future bass', 3, { K: 'x-----x---x-----', C: '--------x-------', H: 'x-x-x-xrx-x-x-rr' }, 'Half-time, clap sur le 3, charlestons qui roulent'),
      D('bass-house', 'Bass house', 3, { K: 'x---x---x---x---', C: '----x-------x---', H: '..x...x...x...x.', P: 'x..x..x...x..x..' }, 'Percussion syncopée en 3-3-2'),
      D('uk-2step', 'UK 2-step', 2, { K: 'x------x--x-----', S: '----x-------x---', H: '..xx..x...xx..x.', R: '-------o------o-' }, 'Kick décalé, charleston qui sautille'),
      D('afro-house', 'Afro house', 2, { K: 'x---x---x---x---', C: '------------x---', H: '--x---x---x---x-', P: 'x.ox.oxox.ox.ox.' }, 'Percussions roulantes sur kick droit'),
      D('melodic-house', 'Melodic house', 2, { K: 'x---x---x---x---', C: '----x-------x---', H: '..o...o...o...o.', R: '---o-----o----o-' }, 'Rim syncopé, très aéré'),
      D('hardstyle', 'Hardstyle', 3, { K: 'x---x---x---x---', C: '----x-------x---', O: '--x---x---x---x-' }, 'Kick massif, charleston ouvert sur le « et »'),
      D('slap-house', 'Slap house', 3, { K: 'x---x---x---x---', C: '----x-------x---', H: 'x.x.x.x.x.x.x.x.', P: '--o---o---o---o-' }, 'Kick droit, shaker sur les contretemps'),
      D('toms-tribaux', 'Toms tribaux', 2, { K: 'x---x---x---x---', H: '..o...o...o...o.', T: '--x--x----x--x-x' }, 'Toms qui tournent autour du kick'),
    ],
    ambient: [
      D('mains', 'Percussions de mains', 1, { P: 'o..o..o...o..o..', R: '----.-------.---' }, 'Sans kick : des mains sur une peau'),
      D('balais', 'Balais', 1, { K: 'o-------o-------', H: '.o.o.o.o.o.o.o.o', R: '----o-------o---' }, 'Batterie aux balais, très douce'),
      D('dub-lent', 'Dub lent', 2, { K: 'x-------x-------', R: '--------x-------', O: '------o-------o-', T: '-------------o-o' }, 'Rim sur le 3, toms en écho'),
      D('tambours', 'Tambours lointains', 1, { K: 'o---------------', T: 'o-----o---o-----' }, 'Toms graves et espacés'),
      D('shaker', 'Shaker seul', 1, { P: '.o.o.o.o.o.o.o.o' }, 'Un souffle régulier'),
      D('rim-kick', 'Rim et kick', 1, { K: 'x-------x-------', R: '------------o---' }, 'Le strict minimum'),
      D('neo-classique', 'Néo-classique', 2, { K: 'x-----x---x-----', R: '----o-------o---', H: 'o.o.o.o.o.o.o.o.', P: '...o...o...o...o' }, 'Beat minimal sous le piano'),
      D('marche-lente', 'Marche lente', 2, { K: 'x-------x-------', S: '----o-------o---', T: '--------------oo' }, 'Pas lents, toms en fin de mesure'),
    ],
    techno: [
      D('acid', 'Acid', 3, { K: 'x---x---x---x---', C: '----x-------x---', H: 'x.x.x.x.x.x.x.x.', R: '--o--o----o--o--' }, 'Pour la basse 303 : rim en 3-3-2'),
      D('hard-techno', 'Hard techno', 3, { K: 'x---x---x---x-x-', C: '----x-------x---', H: 'xx.xxx.xxx.xxx.x', O: '--x---x---x---x-' }, 'Kick doublé, charleston plein'),
      D('techno-cassee', 'Techno cassée', 2, { K: 'x-----x---x-----', S: '----x-------x---', H: '..o...o...o...o.', P: '.o..o..o.o..o..o' }, 'Kick brisé, percussions en zigzag'),
      D('dub-techno', 'Dub techno', 1, { K: 'x---x---x---x---', R: '------o-------o-', H: '--.---.---.---.-' }, 'Rim à contretemps, tout est dans l’écho'),
      D('tribale', 'Techno tribale', 2, { K: 'x---x---x---x---', H: '..o...o...o...o.', T: '--x---x--x---x-x' }, 'Toms qui roulent sur le kick'),
      D('rumble', 'Rumble', 3, { K: 'x-o-x-o-x-o-x-o-', C: '----x-------x---', H: '..o...o...o...o.' }, 'Kick et sa traîne grave en croches'),
      D('ebm', 'EBM', 2, { K: 'x-x-x-x-x-x-x-x-', S: '----x-------x---', H: '--o---o---o---o-' }, 'Kick en croches, martial'),
      D('percu-roulantes', 'Percussions roulantes', 2, { K: 'x---x---x---x---', C: '----x-------x---', H: '..o...o...o...o.', P: 'xoo.xoo.xoo.xoo.' }, 'Shaker en doubles, accent sur le temps'),
    ],
    pop: [
      D('rock8', 'Rock en croches', 2, { K: 'x-------x-x-----', S: '----x-----.-x---', H: 'x-o-x-o-x-o-x-o-' }, 'Le groove de base du rock'),
      D('pop4', 'Pop quatre temps', 2, { K: 'x---x---x---x---', S: '----x-----.-x---', H: 'x-o-x-o-x-o-x-o-' }, 'Kick sur chaque temps : pop dansante'),
      D('disco-rock', 'Disco-rock', 3, { K: 'x---x---x---x---', S: '----x-------x---', H: 'x---x---x---x---', O: '--x---x---x---x-' }, 'Charleston ouvert sur le « et »'),
      D('train', 'Train', 2, { K: 'x-------x-------', S: '.o.ox.o..o.ox.o.' }, 'Caisse claire en doubles, accents sur 2 et 4'),
      D('ballade-rock', 'Ballade rock', 1, { K: 'x-----x---------', S: '--------x-------', H: 'x-o-x-o-x-o-x-o-' }, 'Half-time : caisse claire sur le 3'),
      D('toms', 'Toms', 2, { K: 'x-------x-------', S: '----x-------x---', T: 'x--x--x---x--x--' }, 'Toms qui martèlent, sans charleston'),
      D('punk', 'Punk', 3, { K: 'x---x---x---x---', S: '--x---x---x---x-', H: 'x-o-x-o-x-o-x-o-' }, 'Caisse claire sur tous les contretemps'),
      D('refrain-ride', 'Refrain : ride', 3, { K: 'x-----x-x-------', S: '----x-------x---', O: 'x-o-x-o-x-o-x-o-' }, 'Le refrain s’ouvre sur la ride'),
      D('couplet-rim', 'Couplet : rim', 1, { K: 'x-------x-x-----', R: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Rim au lieu de caisse : couplet retenu'),
      D('pont-tambours', 'Pont : tambours', 1, { K: 'x-------x-------', T: 'x-----x---x-----' }, 'Juste kick et toms'),
      D('rock-doubles', 'Rock en doubles', 3, { K: 'x-----x-x-x-----', S: '----x-----.-x---', H: 'xoxoxoxoxoxoxoxo' }, 'Charleston en doubles, ça pousse'),
      D('hymne', 'Hymne de stade', 3, { K: 'x---x---x---x---', S: '----x-------x---', C: '----x-------x---', O: 'x-o-x-o-x-o-x-o-' }, 'Kick, caisse et clap ensemble, ride ouverte'),
      D('pop-moderne', 'Pop moderne', 2, { K: 'x------x--x-----', C: '----x-------x---', H: '..x...x...x...x.', P: '.o.o.o.o.o.o.o.o' }, 'Kick syncopé, clap, shaker'),
      D('shuffle', 'Shuffle', 2, { K: 'x-----x-x-------', S: '----x--.----x--.', H: 'x--.x--.x--.x--.' }, 'Croches ternaires : ça balance'),
      D('intro-toms', 'Intro : toms', 1, { K: 'x-------x-------', T: 'x-------x---x-x-' }, 'Une entrée aux toms'),
      D('charleston-pop', 'Charleston seul', 1, { H: 'x-o-x-o-x-o-x-o-' }, 'Le décompte avant l’entrée du groupe'),
    ],
    funk: [
      D('disco', 'Disco', 3, { K: 'x---x---x---x---', S: '----x-------x---', H: 'x---x---x---x---', O: '--x---x---x---x-' }, 'Le charleston qui s’ouvre sur le « et »'),
      D('funk16', 'Funk en doubles', 2, { K: 'x-x---x---x--x--', S: '----x--o-o--x--o', H: 'xoxoxoxoxoxoxoxo' }, 'Doubles au charleston, caisse qui répond'),
      D('ghost', 'Notes fantômes', 2, { K: 'x-----x-x-------', S: '----x..o..o.x...', H: 'x-o-x-o-x-o-x-o-' }, 'Petites notes de caisse entre les temps'),
      D('nu-disco', 'Nu-disco', 2, { K: 'x---x---x---x---', C: '----x-------x---', H: '..x...x...x...x.', P: '.o.o.o.o.o.o.o.o' }, 'Kick droit, shaker, clap'),
      D('french', 'French touch', 3, { K: 'x---x---x---x---', C: '----x-------x---', H: 'x.-.x.-.x.-.x.-.', O: '--x---x---x---x-' }, 'Filtré, compressé, qui pompe'),
      D('break-funk', 'Break funk', 3, { K: 'x-x---x--xx-----', S: '----x--o-o--x--o', H: 'x-o-x-o-x-o-x-o-' }, 'Un break à sampler'),
      D('congas', 'Pont : congas', 1, { P: 'x--.--o-x--.-.--', H: 'x-o-x-o-x-o-x-o-' }, 'Sans kick : congas et charleston'),
      D('boogie', 'Boogie', 2, { K: 'x--x--x-x-------', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', R: '-------o-------o' }, 'Kick syncopé, électro-funk 80s'),
      D('disco-tambourin', 'Disco : tambourin', 3, { K: 'x---x---x---x---', S: '----x-------x---', H: 'x---x---x---x---', O: '--x---x---x---x-', P: '----x-------x---' }, 'Le tambourin sur 2 et 4'),
      D('funk-lent', 'Funk lent', 2, { K: 'x--x------x-----', S: '----x--.--.-x---', H: 'x-o-x-o-x-o-x-o-' }, 'Lourd et posé'),
      D('go-go', 'Go-go', 2, { K: 'x-----x---x-----', S: '----x--o----x--o', H: 'x-o-x-o-x-o-x-o-', P: 'x--.--o---o-x---' }, 'Congas en clave, caisse qui rebondit'),
      D('funk-syncope', 'Funk syncopé', 3, { K: 'x--x-x----x-x---', S: '----x--.--.-x--.', H: 'xoxoxoxoxoxoxoxo' }, 'Kick qui danse autour des temps'),
      D('intro-charleston', 'Intro : charleston', 1, { H: 'x---x---x---x---', O: '--x---x---x---x-' }, 'Le « tss » disco tout seul'),
      D('kick-disco', 'Kick seul', 1, { K: 'x---x---x---x---' }, 'Le quatre temps avant l’entrée'),
      D('electro-funk', 'Électro-funk', 2, { K: 'x-----x-x-----x-', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-', R: '--o-----o-------' }, 'Boîte à rythmes 80s, rim syncopé'),
      D('breakdown-funk', 'Breakdown', 1, { K: 'x-------x-------', R: '----x-------x---', P: '.o.o.o.o.o.o.o.o' }, 'La batterie se retire'),
      D('disco-droit', 'Disco funk droit', 2, { K: 'x---x---x---x---', S: '----x-------x---', H: 'o.x.o.x.o.x.o.x.' }, 'Grosse caisse sur les quatre temps, caisse claire sur 2 et 4, charleston en doubles accentué sur les contretemps'),
    ],
    hiphop: [
      D('boombap', 'Boom bap', 2, { K: 'x------x--x-----', S: '----x--.----x--.', H: 'x-o-x-o-x-o-x-o-' }, 'Kick lourd, caisse sèche'),
      D('lofi', 'Lo-fi', 1, { K: 'x------x-x------', S: '----o-------o---', H: 'o.o.o.o.o.o.o.o.' }, 'Feutré : tout un peu en retrait'),
      D('trap', 'Trap', 3, { K: 'x------x--x-----', C: '--------x-------', H: 'x-x-x-x-xrx-x-rr' }, 'Clap sur le 3, charlestons qui roulent'),
      D('drill', 'Drill', 3, { K: 'x-----x---x-----', C: '--------x-----x-', H: 'x--x--x-x--x-r-x' }, 'Caisse décalée, charleston en triolets'),
      D('trap-minimal', 'Trap minimal', 2, { K: 'x-------x-------', C: '--------x-------', H: 'x---x---x---x-r-' }, 'Presque vide : la 808 fait le reste'),
      D('decale', 'Groove décalé', 2, { K: 'x-----x--x------', S: '----x--.----x--o', H: 'x-o.x-o-x-o.x-o-' }, 'Swing lourd, caisse en retard'),
      D('jazz-hop', 'Jazz-hop', 1, { K: 'x-------x-x-----', R: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Rim et charleston doux, très swingué'),
      D('vinyle', 'Intro : vinyle', 1, { H: '..o...o...o...o.', R: '------------o---' }, 'Juste un charleston et un rim'),
      D('trap-intro', 'Trap : intro', 1, { H: 'x-o-x-o-x-o-x-o-' }, 'Charleston seul avant le drop'),
      D('trap-drop', 'Trap : drop', 3, { K: 'x------x--x--x--', C: '--------x-------', H: 'x-x-xrx-x-x-xrrr' }, 'Tout tombe, roulements à chaque fin de temps'),
      D('lofi-pluie', 'Lo-fi pluie', 1, { K: 'x-------x-x-----', R: '----o-------o---', P: '.o.o.o.o.o.o.o.o' }, 'Shaker comme une pluie fine'),
      D('boombap-lourd', 'Boom bap lourd', 3, { K: 'x-x----x--x-----', S: '----x--.----x--.', H: 'xoxoxoxoxoxoxoxo', O: '--------------x-' }, 'Le refrain qui cogne'),
      D('west-coast', 'West coast', 2, { K: 'x------x-x------', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Clap sec, kick qui rebondit'),
      D('phonk', 'Phonk', 3, { K: 'x------x--x-----', C: '--------x-------', H: 'x-x-x-x-x-x-x-xr', P: 'x.x.x.x.x.x.x.x.' }, 'Percussions en croches, très sombre'),
      D('old-school', 'Old school', 2, { K: 'x------x-x------', S: '----x--.----x--.', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Caisse et clap ensemble, boîte à rythmes 80s'),
      D('kick-808', 'Kick et 808', 1, { K: 'x-------x-x-----' }, 'Le kick seul, la basse remplit'),
    ],
    dnb: [
      D('two-step', 'Two-step', 3, { K: 'x---------x-----', S: '----x--.----x--.', H: 'x-o-x-o-x-o-x-o-' }, 'Le squelette de la drum & bass'),
      D('liquid', 'Liquid', 2, { K: 'x---------x-----', S: '----x-------x---', H: 'xoxoxoxoxoxoxoxo', P: '.o.o.o.o.o.o.o.o' }, 'Doux, shaker en doubles'),
      D('jungle', 'Jungle', 3, { K: 'x-x-------x-----', S: '----x--o-o--x--o', H: 'x-o-x-o-x-o-x-o-' }, 'Break haché, caisses fantômes'),
      D('roller', 'Roller', 3, { K: 'x---------x--x--', S: '----x--.--.-x---', H: 'xo-oxoxoxoxoxo-o', O: '--x-----------x-' }, 'Kick de relance, roule sans fin'),
      D('half-time', 'Half-time', 2, { K: 'x-----x---------', S: '--------x-------', H: 'x-o-x-o-x-o-x-o-' }, 'Moitié de vitesse : lourd'),
      D('breakbeat', 'Breakbeat 90s', 2, { K: 'x--x--x---x-----', S: '----x-------x---', H: 'x-o-x-o-x-o-x---', O: '--------------x-' }, 'À 130–140 : big beat'),
      D('intro-dnb', 'Intro : charleston', 1, { H: 'x-o-x-o-x-o-x-o-', P: '.o.o.o.o.o.o.o.o' }, 'L’intro avant que le break tombe'),
      D('drop-dnb', 'Drop : kick et caisse', 3, { K: 'x---------x-----', S: '----x-------x---', C: '----x-------x---' }, 'Sec, la basse prend toute la place'),
      D('liquid-intro', 'Liquid : intro', 1, { H: '..o...o...o...o.', P: '.o.o.o.o.o.o.o.o' }, 'Nappes et shaker'),
      D('neurofunk', 'Neurofunk', 3, { K: 'x---------x--x--', S: '----x----.--x---', H: 'x.x.x.x.x.x.x.x.', R: '-------o------o-' }, 'Précis et sombre'),
      D('jump-up', 'Jump-up', 3, { K: 'x-x-------x-----', S: '----x--.----x---', C: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Kick doublé, très dansant'),
      D('minimal-dnb', 'Minimal', 2, { K: 'x---------x-----', S: '----x-------x---', R: '--o-----o-------' }, 'Sans charleston, rim discret'),
      D('big-beat', 'Big beat', 3, { K: 'x--x--x---x-x---', S: '----x-------x---', H: 'xoxoxoxoxoxoxo-o', O: '--------------x-' }, 'Break massif à 135'),
      D('break-toms', 'Break : toms', 2, { K: 'x---------x-----', S: '----x-----------', T: '--x---x-----x-xx' }, 'Toms qui roulent dans le break'),
      D('half-drop', 'Half-time : drop', 3, { K: 'x-----x---x-----', S: '--------x-------', H: 'x-o-x-o-x-o-x---', O: '--------------x-' }, 'Le drop lourd'),
      D('kick-dnb', 'Kick seul', 1, { K: 'x---------x-----' }, 'Le kick avant le drop'),
    ],
    latin: [
      D('dembow', 'Dembow', 2, { K: 'x---x---x---x---', S: '---x--x----x--x-', H: 'x-o-x-o-x-o-x-o-' }, 'Le moteur du reggaeton'),
      D('afrobeats', 'Afrobeats', 2, { K: 'x-----x---x-----', R: '---x--x----x--x-', H: '--x---x---x---x-', P: 'xoxoxoxoxoxoxoxo' }, 'Kick posé, rim en 3-3-2, shaker'),
      D('one-drop', 'One drop', 1, { K: '--------x-------', R: '--------x-------', H: 'x-o-x-o-x-o-x-o-' }, 'Rien sur le 1 : kick et rim sur le 3'),
      D('steppers', 'Steppers', 2, { K: 'x---x---x---x---', R: '--------x-------', H: '--x---x---x---x-' }, 'Reggae qui avance, kick sur chaque temps'),
      D('bossa', 'Bossa nova', 1, { K: 'o--oo--oo--oo--o', R: 'x--x--x---x--x--', H: 'x-o-x-o-x-o-x-o-' }, 'Clave bossa au rim, kick doux'),
      D('clave-son', 'Clave son', 2, { K: 'x---------x-----', R: 'x--x--x---x-x---', H: 'x-o-x-o-x-o-x-o-', P: '----x-x-----x-xo' }, 'Clave 3-2 et congas'),
      D('samba', 'Samba', 3, { K: 'o-----x-o-----x-', S: '--x--x-x--x--x-x', P: 'xoxxxoxxxoxxxoxx' }, 'Surdo, tamborim, roulement'),
      D('percussions', 'Pont : percussions', 1, { P: 'x.ox.ox.x.ox.ox.' }, 'Les percussions seules'),
      D('reggaeton-lent', 'Reggaeton lent', 1, { K: 'x---x---x---x---', R: '---x--x----x--x-' }, 'Dembow au rim, très doux'),
      D('moombahton', 'Moombahton', 3, { K: 'x---x---x---x---', S: '---x--x----x--x-', H: 'x-o-x-o-x-o-x---', O: '--------------x-' }, 'Dembow plein, charleston ouvert en fin de mesure'),
      D('amapiano', 'Amapiano', 2, { K: 'x---x---x---x---', R: '--o--o----o--o--', P: '.o.o.o.o.o.o.o.o' }, 'Kick droit, rim en 3-3-2, shaker'),
      D('rockers', 'Rockers', 2, { K: 'x-------x-------', R: '--------x-------', H: 'x-o-x-o-x-o-x-o-', P: '--o---o---o---o-' }, 'Reggae : kick sur 1 et 3, rim sur le 3'),
      D('cumbia', 'Cumbia', 2, { K: 'x-------x-------', R: '--x---x---x---x-', P: 'x-o.x-o.x-o.x-o.' }, 'Guacharaca en doubles'),
      D('bossa-balais', 'Bossa : balais', 1, { H: '.o.o.o.o.o.o.o.o', R: 'x--x--x---x--x--' }, 'Sans kick, juste les balais et la clave'),
      D('afrobeat-70', 'Afrobeat 70s', 3, { K: 'x-----x---x--x--', S: '----x--o----x---', H: 'x-o-x-o-x-o-x-o-', P: 'x--.--o---o-x---' }, 'Batterie qui ne s’arrête jamais, clave aux congas'),
      D('dancehall', 'Dancehall', 2, { K: 'x-----x-x-------', S: '---x--x----x--x-', H: 'x-o-x-o-x-o-x-o-' }, 'Kick bondissant, caisse en 3-3-2'),
      // Salsa (nov. 2026) : une mesure = un cycle de clave en croches ; bombo sur le « et » du 2, tumbao aux congas
      D('salsa-cascara', 'Salsa : cascara', 2, { K: '---x-------x----', R: 'x.ox.o.xo.xo.x.o', H: '--o---o---o---o-', P: 'o.x.o.xxo.x.o.xx' }, 'Cascara sur le fût, bombo, tumbao aux congas'),
      D('salsa-mambo', 'Salsa : mambo', 3, { K: '---x-------x----', S: '---.---o---.--xr', R: '--x-x---x--x--x-', O: 'x-oox-o-x-oox-o-', P: 'o.x.o.xxo.x.o.xx' }, 'Campana à la cloche de ride, clave 2-3, abanico en fin de mesure'),
      D('salsa-romantica', 'Salsa romántica', 1, { K: '---o-------o----', R: 'o--o--o---o-o---', H: '..o...o...o...o.', P: '.-o-.-oo.-o-.-oo' }, 'Douce : clave 3-2 au rim, congas feutrées'),
      D('songo', 'Songo', 3, { K: '---x---x---x--x-', S: '.o.x..o..ox..o.x', O: 'x-o-x-o-x-o-x-o-', P: 'o.x.o.xxo.x.o.xx' }, 'Salsa moderne : caisse pleine de ghost notes'),
      D('cha-cha', 'Cha-cha-chá', 1, { K: 'x-------x-----o-', R: '----x-------x---', O: 'x---o---x---o---', P: 'x-o-x-o-x-o-xoxo' }, 'Güiro qui finit en « cha-cha-chá »'),
      D('salsa-congas', 'Salsa : congas et clave', 1, { R: 'x--x--x---x-x---', P: 'o.x.o.xxo.x.o.xx' }, 'Pont : clave 3-2 et tumbao seuls'),
      // Salsa en clave 2-3 (kit « Percussions salsa ») : le batteur fait le timbalero (cáscara au rim, campana à la cloche
      // de ride, paila et abanico aux timbales), la clave au clap, le bombo à la tumba ; congas, bongos et güiro sont au
      // Percussionniste (style « Salsa »)
      D('salsa23-cascara', 'Salsa 2-3 : cáscara', 2, { K: '-----------o----', R: 'o.x.xo.ox.ox.o.o', C: '--o-o---o--o--o-' }, 'Couplet : cáscara sur la coque, clave 2-3, bombo'),
      D('salsa23-campana', 'Salsa 2-3 : campana', 3, { K: '-----------o----', O: 'x-o-x-o-x-o-x-o-', C: '--o-o---o--o--o-' }, 'Montuno : la cloche sur les temps, clave 2-3'),
      D('salsa23-mambo', 'Salsa 2-3 : mambo', 3, { K: '---o-------o----', S: '--.-.---.--.--xr', O: 'x-o-x-o-x-o-x-o-', C: '--o-o---o--o--o-' }, 'Mambo : campana, coups de timbales sur la clave, abanico'),
      D('salsa23-clave', 'Salsa 2-3 : clave seule', 1, { C: '--x-x---x--x--x-' }, 'Intro ou pont : la clave 2-3 toute seule'),
      // Reggae (nov. 2026)
      D('one-drop-ghost', 'One drop : ghost notes', 1, { K: '--------x-------', R: '--------x-------', S: '--.---.-----.-.-', H: 'x.o.x.o.x.oxx.o.', O: '-------------x--' }, 'One drop vivant : caisse fantôme, charleston qui respire'),
      D('rocksteady', 'Rocksteady', 2, { K: '--------x-----o-', S: '----x--.----x---', H: 'x-o-x-o-x-o-x-o-' }, 'Plus lent que le ska : caisse sur 2 et 4, kick sur le 3'),
      D('ska', 'Ska', 3, { K: 'x-------x-------', S: '----x--.----x-.-', H: 'o---o---o---o---', O: '--x---x---x---x-' }, 'Charleston ouvert à contretemps, ça sautille'),
      D('nyabinghi', 'Nyabinghi', 1, { K: 'x-------o-------', R: '----o-------o---', P: 'x--ox--ox--ox--o' }, 'Tambours rasta en battement de cœur'),
    ],
    soul: [
      D('neo-soul', 'Neo-soul', 2, { K: 'x------x-x------', S: '----x--.--.-x--.', H: 'x-o.x-o-x-o.x-o-' }, 'En retard, très swingué'),
      D('motown', 'Motown', 2, { K: 'x-----x-x-----x-', S: '----x--.----x---', H: 'x-o-x-o-x-o-x-o-', P: 'x---x---x---x---' }, 'Tambourin sur chaque temps'),
      D('swing', 'Swing jazz', 2, { K: 'o-------o-------', H: '----x-------x---', O: 'x---x--.x---x--.' }, 'Ride « ding ding-a », charleston au pied sur 2 et 4'),
      D('ballade-soul', 'Ballade soul', 1, { K: 'x-------x-x-----', R: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Rim sur 2 et 4, très posé'),
      D('gospel', 'Gospel shuffle', 3, { K: 'x-----x-x-----x-', S: '----x--.--.-x---', H: 'x-o.x-o.x-o.x-o.' }, 'Shuffle qui pousse'),
      D('rnb-90', 'R&B 90s', 2, { K: 'x-------x-x--x--', S: '----x-----.-x---', H: 'x-o-x-o-x-o-x-o-', R: '-------o--------' }, 'Kick syncopé, très propre'),
      D('balais-soul', 'Balais', 1, { K: 'o-------o-------', H: '.o.o.o.o.o.o.o.o', R: '----o-------o---' }, 'Batterie aux balais'),
      D('funk-moite', 'Funk lent', 2, { K: 'x--x------x-----', S: '----x--.--.-x---', H: 'x-o-x-o-x-o-x-o-' }, 'Moite et lourd'),
      D('swing-balais', 'Swing : balais', 1, { H: '.o.o.o.o.o.o.o.o', O: 'x---x--.x---x--.' }, 'Balais et ride, sans kick'),
      D('ride-seule', 'Jazz : ride seule', 1, { H: '----x-------x---', O: 'x---x--.x---x--.' }, 'Ride et charleston au pied'),
      D('philly', 'Philly soul', 3, { K: 'x---x---x---x---', S: '----x--.----x---', H: 'x---x---x---x---', O: '--x---x---x---x-' }, 'Soul orchestrale qui annonce le disco'),
      D('soul-60', 'Soul 60s', 2, { K: 'x-----x-x-------', S: '----x-----.-x---', P: 'x-o-x-o-x-o-x-o-' }, 'Tambourin en croches'),
      D('neo-soul-couplet', 'Neo-soul : couplet', 1, { K: 'x------x-x------', R: '----x-------x---', H: 'x-o-x-o-x-o-x-o-' }, 'Rim au lieu de caisse'),
      D('gospel-refrain', 'Gospel : refrain', 3, { K: 'x-----x-x-----x-', S: '----x--.----x---', C: '----x-------x---', O: 'x-o-x-o-x-o-x-o-' }, 'Claps et ride : tout le monde chante'),
      D('quiet-storm', 'Quiet storm', 1, { K: 'x-------x-------', R: '----x-------x---', P: '.o.o.o.o.o.o.o.o' }, 'Ballade R&B nocturne'),
      D('bebop', 'Bebop', 3, { K: 'o---------o-----', S: '-----o-----o---o', H: '----x-------x---', O: 'x---x--.x---x--.' }, 'Ride rapide, caisse qui commente'),
    ],
  };
  Object.entries(ADD).forEach(([st, list]) => (SS.DRUM_PATTERNS[st] = (SS.DRUM_PATTERNS[st] || []).concat(list)));
})();

SS.DRUM_FILLS = {
  roll: { name: 'Roulement de caisse claire', from: 8, ev: [8, 9, 10, 11, 12, 13, 14, 15].map((s, i) => [s, 'S', Math.round((0.35 + i * 0.09) * 100) / 100]) },
  toms: { name: 'Toms descendants', from: 8, ev: [[8, 'T', 0.9, 0], [9, 'T', 0.7, 0], [10, 'T', 0.85, 1], [11, 'T', 0.7, 1], [12, 'T', 0.9, 2], [13, 'T', 0.75, 2], [14, 'S', 0.9], [15, 'S', 1]] },
  clap4: { name: 'Clap × 4', from: 12, ev: [[12, 'C', 0.6], [13, 'C', 0.7], [14, 'C', 0.85], [15, 'C', 1]] },
  kick: { name: 'Kick qui accélère', from: 8, ev: [[8, 'K', 0.8], [10, 'K', 0.8], [12, 'K', 0.85], [13, 'K', 0.85], [14, 'K', 0.9], [15, 'K', 1]] },
  cut: { name: 'Coupure avant la reprise', from: 12, ev: [] },
  open: { name: 'Charleston ouvert', from: 14, ev: [[14, 'O', 0.9]] },
};

// fréquence du fill automatique : jamais, dernière mesure de la scène, toutes les 4 ou 8 mesures
SS.DRUM_FILL_EVERY = { off: 'Jamais', end: 'Fin de scène', 4: 'Toutes les 4 mesures', 8: 'Toutes les 8 mesures' };

/** Motif d'un style (null s'il n'existe pas) ; sans style, cherche l'identifiant dans tous les styles. */
SS.drumPattern = (styleId, id) => {
  const M = SS.DRUM_PATTERNS_METER || {};
  if (styleId && M[styleId]) return M[styleId].find((x) => x.id === id) || null; // motif d'une mesure ternaire (style = '6/8'…)
  const styles = styleId ? [styleId] : Object.keys(SS.DRUM_PATTERNS);
  for (const s of styles) {
    const p = (SS.DRUM_PATTERNS[s] || []).find((x) => x.id === id);
    if (p) return p;
  }
  return null;
};

/*
 * Motifs par mesure ternaire (Nouvelle chanson en 3/4, 5/4, 6/8 ou 12/8) : mêmes champs que SS.DRUM_PATTERNS, une mesure de
 * 12 pas (3/4, 6/8), 20 pas (5/4 : 3 + 2 temps) ou 24 pas (12/8) ; un pas = une double croche, un temps = 4 pas en 3/4 et 5/4, 6 pas (noire pointée) en 6/8 et 12/8.
 * La clé de la mesure sert de « style » (d.style = '6/8').
 */
SS.DRUM_PATTERNS_METER = {
  '3/4': [
    { id: 'valse', name: 'Valse', energy: 1, desc: 'Grosse caisse sur le 1, caisse claire légère sur le 2 et le 3', lanes: { K: 'x-----------', S: '----o---o---', H: 'x-o-x-o-x-o-' } },
    { id: 'valse-jazz', name: 'Valse jazz', energy: 1, desc: 'Ride swing, charleston au pied sur le 2', lanes: { K: 'x-----------', H: '----o-------', O: 'x---x--ox---' } },
    { id: 'valse-musette', name: 'Valse musette', energy: 2, desc: 'Le « poum-tchak-tchak » appuyé du bal', lanes: { K: 'x-----------', S: '----x---x---', H: 'x.o.x.o.x.o.' } },
    { id: 'pop-34', name: 'Pop 3/4', energy: 2, desc: 'Grosse caisse sur 1 et 3, caisse claire sur 2', lanes: { K: 'x-------o---', S: '----x-------', H: 'x-o-x-o-x-o-' } },
    { id: 'valse-rock', name: 'Valse rock', energy: 3, desc: 'Caisse claire sur 2 et 3, charleston en doubles', lanes: { K: 'x-----x-x---', S: '----x---x---', C: '----x---x---', H: 'xoxoxoxoxoxo', O: '----------x-' } },
    { id: 'charleston-34', name: 'Charleston seul', energy: 1, desc: 'Seulement le charleston, en croches', lanes: { H: 'x-o-x-o-x-o-' } },
  ],
  '5/4': [
    { id: 'ballade-54', name: 'Ballade 5/4', energy: 1, desc: 'Rimshot sur 3 et 5, charleston léger', lanes: { K: 'x-----------x-------', R: '--------o-------o---', H: 'o-.-o-.-o-.-o-.-o-.-' } },
    { id: 'jazz-54', name: 'Jazz à cinq', energy: 1, desc: 'Ride swing, charleston au pied', lanes: { K: 'o-----------o-------', S: '----------.-------.-', H: '----o---o-------o---', O: 'x---x--ox---x---x--o' } },
    { id: 'pop-54', name: 'Pop 5/4', energy: 2, desc: 'Caisse claire sur 3 et 5, grosse caisse sur 1 et 4', lanes: { K: 'x-----o-----x-------', S: '--------x-------x---', H: 'x-o-x-o-x-o-x-o-x-o-' } },
    { id: 'techno-54', name: 'Techno 5/4', energy: 2, desc: 'Grosse caisse sur les cinq temps, charleston ouvert à contretemps', lanes: { K: 'x---x---x---x---x---', C: '--------o-------o---', H: '.-.-.-.-.-.-.-.-.-.-', O: '--o---o---o---o---o-' } },
    { id: 'rock-54', name: 'Rock 5/4', energy: 3, desc: 'Grosse caisse qui relance, charleston ouvert en fin de mesure', lanes: { K: 'x-----x---o-x-x-----', S: '--------x-------x---', H: 'x-o-x-o-x-o-x-o-x---', O: '------------------x-' } },
    { id: 'charleston-54', name: 'Charleston seul', energy: 1, desc: 'Seulement le charleston, en croches, appuyé sur 1 et 4', lanes: { H: 'x-o-o-o-o-o-x-o-o-o-' } },
  ],
  '6/8': [
    { id: 'berceuse-68', name: 'Berceuse', energy: 1, desc: 'Charleston en croches, grosse caisse sur le 1', lanes: { K: 'x-----------', H: 'o-.-.-o-.-.-' } },
    { id: 'ballade-68', name: 'Ballade 6/8', energy: 1, desc: 'Rimshot sur le 2e temps, croches au charleston', lanes: { K: 'x-----------', R: '------o-----', H: 'x-o-o-x-o-o-' } },
    { id: 'rock-68', name: 'Rock 6/8', energy: 2, desc: 'Caisse claire sur le 2e temps, grosse caisse qui relance', lanes: { K: 'x---o-------', S: '------x-----', H: 'x-o-o-x-o-o-' } },
    { id: 'afro-68', name: 'Afro 6/8', energy: 2, desc: 'Cloche africaine, grosse caisse sur chaque temps', lanes: { K: 'x-----x-----', R: '----o-----o-', P: 'x---x---o-x-', H: 'o-.-.-o-.-.-' } },
    { id: 'galop-68', name: 'Galop 6/8', energy: 3, desc: 'Grosse caisse en galop, caisse claire sur le 2e temps', lanes: { K: 'x---x-x---x-', S: '------x-----', H: 'x-o-o-x-o-o-' } },
    { id: 'rock-68-fort', name: 'Rock 6/8 intense', energy: 3, desc: 'Clap et caisse claire, charleston ouvert en fin de mesure', lanes: { K: 'x---x-x-----', S: '------x-----', C: '------x-----', H: 'x-o-o-x-o-o-', O: '----------x-' } },
  ],
  '12/8': [
    { id: 'slow-128', name: 'Slow 12/8', energy: 1, desc: 'Le slow des années 50 : triolets au charleston, caisse claire sur 2 et 4', lanes: { K: 'x---------o-x-----------', S: '------x-----------x-----', H: 'x-o-o-x-o-o-x-o-o-x-o-o-' } },
    { id: 'doo-wop', name: 'Doo-wop', energy: 1, desc: 'Grosse caisse sur 1 et 3, caisse claire douce sur 2 et 4', lanes: { K: 'x-----------x-----------', S: '------o-----------o-----', H: 'x-o-o-x-o-o-x-o-o-x-o-o-' } },
    { id: 'shuffle-128', name: 'Shuffle', energy: 2, desc: 'Charleston long-court, le balancement du blues', lanes: { K: 'x-----------x-----------', S: '------x-----------x-----', H: 'x---o-x---o-x---o-x---o-' } },
    { id: 'bembe', name: 'Bembé', energy: 2, desc: 'Cloche afro-cubaine en 12/8, grosse caisse sur 1 et 3', lanes: { K: 'x-----------x-----------', R: '------o-----------o-----', P: 'x---x---x-x---x---x---x-' } },
    { id: 'blues-rock-128', name: 'Blues rock', energy: 3, desc: 'Caisse claire et clap sur 2 et 4, grosse caisse qui pousse', lanes: { K: 'x---o-x-----x---o-------', S: '------x-----------x-----', C: '------x-----------x-----', H: 'x-o-o-x-o-o-x-o-o-x-o-o-', O: '----------------------x-' } },
    { id: 'boogie-128', name: 'Boogie', energy: 3, desc: 'Grosse caisse et charleston en shuffle sur chaque temps', lanes: { K: 'x---o-x---o-x---o-x---o-', S: '------x-----------x-----', H: 'x---o-x---o-x---o-x---o-', O: '----------------------x-' } },
  ],
};

/** Fills des mesures ternaires (mêmes noms que SS.DRUM_FILLS, en croches de triolet sur le dernier temps) ; absent : celui de 4/4 calé sur la fin de la mesure. */
SS.DRUM_FILLS_METER = {
  '6/8': {
    roll: { from: 6, ev: [6, 7, 8, 9, 10, 11].map((s, i) => [s, 'S', Math.round((0.45 + i * 0.11) * 100) / 100]) },
    toms: { from: 6, ev: [[6, 'T', 0.9, 0], [8, 'T', 0.85, 1], [10, 'T', 0.9, 2], [11, 'S', 1]] },
    clap4: { from: 6, ev: [[6, 'C', 0.65], [8, 'C', 0.8], [10, 'C', 1]] },
    kick: { from: 6, ev: [[6, 'K', 0.8], [8, 'K', 0.85], [10, 'K', 0.9], [11, 'K', 1]] },
  },
  '12/8': {
    roll: { from: 12, ev: [[12, 'S', 0.45], [14, 'S', 0.5], [16, 'S', 0.55], ...[18, 19, 20, 21, 22, 23].map((s, i) => [s, 'S', Math.round((0.6 + i * 0.08) * 100) / 100])] },
    toms: { from: 12, ev: [[12, 'T', 0.9, 0], [14, 'T', 0.75, 0], [16, 'T', 0.85, 1], [18, 'T', 0.9, 1], [20, 'T', 0.9, 2], [22, 'T', 0.8, 2], [23, 'S', 1]] },
    clap4: { from: 18, ev: [[18, 'C', 0.65], [20, 'C', 0.8], [22, 'C', 1]] },
    kick: { from: 12, ev: [[12, 'K', 0.8], [16, 'K', 0.8], [18, 'K', 0.85], [20, 'K', 0.9], [22, 'K', 1]] },
  },
};
