/* js/phonelist.js : dates, groupes, recherche et durée de « Mes chansons » sur téléphone. */
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.window = globalThis;
['dom', 'sounds', 'project', 'harmony', 'phonelist'].forEach((f) => require(`../js/${f}.js`));
const L = SS.phoneList;
const at = (...a) => new Date(...a).getTime();
const now = at(2027, 0, 5, 9, 30); // mardi 5 janvier 2027

test('la date dit ce qui est utile : heure, hier, jour, date, puis mois et année', () => {
  assert.equal(L.when(at(2027, 0, 5, 0, 5), now), '00:05');
  assert.equal(L.when(at(2027, 0, 4, 23, 59), now), 'hier');
  assert.equal(L.when(at(2026, 11, 30, 12), now), 'mercredi');
  assert.equal(L.when(at(2026, 11, 29, 12), now), '29 déc.');
  assert.equal(L.when(at(2025, 2, 3), now), 'mars 2025');
  assert.equal(L.when(0, now), '');
});

test('groupes : aujourd’hui, cette semaine, puis par mois ; l’année seulement quand il y en a deux pareils', () => {
  assert.equal(L.group(at(2027, 0, 5, 0, 5), now), 'Aujourd’hui');
  assert.equal(L.group(at(2026, 11, 30), now), 'Cette semaine');
  assert.equal(L.group(at(2026, 11, 29), now), 'En décembre');
  assert.equal(L.group(at(2026, 1, 2), now), 'En février');
  assert.equal(L.group(at(2026, 0, 31), now), 'En janvier 2026');
  assert.equal(L.group(now + 3600000, now), 'Aujourd’hui'); // horloge en avance
});

test('chercher : sans accents ni majuscules, et où se trouvent les lettres', () => {
  const cut = (t, q, w) => (L.hit(t, q, w) ? t.slice(...L.hit(t, q, w)) : null);
  assert.equal(cut('Été sans FIN', 'ete'), 'Été');
  assert.equal(cut('Cœur léger', 'oeur l'), 'œur l');
  assert.equal(cut('Ciel d’ambre', "d'am"), 'd’am');
  assert.equal(cut('E\u0301toile', 'toi'), 'toi'); // accent en deux caractères
  assert.equal(cut('Lune pâle', 'soleil'), null);
  assert.equal(cut('Lune pâle', '  '), null);
  assert.equal(cut('Do♯ mineur', 'do#', true), 'Do♯');
  assert.equal(cut('Do♯ mineur', 'min', true), 'min');
  assert.equal(cut('Do majeur', 'ajeur', true), null);
});

test('durée et tonalité lues dans la chanson rangée', () => {
  const p = { tempo: 120, timeSig: [3, 4], bars: 8, current: 'a', scenes: [{ id: 'a', bars: 2, key: { tonic: 'A', mode: 'minor' } }, { id: 'b', bars: 4, tempo: 60 }], song: [{ scene: 'a', repeat: 2 }, { scene: 'b', repeat: 1 }], tracks: [] };
  assert.deepEqual(L.info(p), { sec: 8 * 2 * 1.5 + 4 * 3, key: 'La mineur', meter: '3/4' });
  assert.deepEqual(L.info({ tempo: 120 }), { sec: null, key: '', meter: '' });
  assert.deepEqual(L.info(null), { sec: null, key: '', meter: '' });
});
