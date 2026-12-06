/*
 * Transitions automatiques (js/transitions.js) et liaisons jouées par le moteur (sec.link, js/bandsong.js).
 *   node --test tests/transitions.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
['dirt.js', 'dirt-tuning.js', 'sounds.js', 'harmony.js', 'project.js', 'band-presets.js', 'band-songs.js', 'melody.js', 'transitions.js', 'bandsong.js'].forEach((f) => require('../js/' + f));
const SS = globalThis.SS;
const TR = SS.transitions;
const PRESETS = SS.Band.STYLES.flatMap((st) => st.presets.map((p) => ({ ...p, style: st.id })));
const tracksOf = (p) =>
  p.musicians.filter((m) => !m.injected).flatMap((m) =>
    m.kits
      ? m.pieces.map((pc) => ({ id: m.role + ':' + pc, type: 'drum', sound: pc, band: { key: m.role + ':' + pc } }))
      : [{ id: m.role, type: 'instrument', category: m.role === 'bass' || m.role === 'lead' ? 'mono' : 'chord', band: { key: m.role } }]
  );

test('catégories : vers un refrain, d’un refrain à un couplet, vers un pont, vers l’outro', () => {
  const c = (a, b, da, db) => TR.category({ kind: a, drums: da }, { kind: b, drums: db });
  assert.equal(c('pre', 'chorus'), 'up');
  assert.equal(c('build', 'drop'), 'up');
  assert.equal(c('chorus', 'chorus2'), 'upsmall');
  assert.equal(c('chorus', 'verse'), 'down');
  assert.equal(c('chorus', 'bridge'), 'bridge');
  assert.equal(c('chorus', 'outro'), 'end');
  assert.equal(c('intro', 'verse'), 'flat');
});

test('idées : intensité, ↻ qui tourne, pas de liaison quand on n’en veut pas', () => {
  const a = TR.idea('up', 1, 0);
  const b = TR.idea('up', 1, 1);
  assert.notDeepEqual(a, b);
  assert.deepEqual(TR.idea('up', 1, 3), { ...a, n: 0 }); // 3 idées : la 4e revient à la première
  assert.equal(TR.idea('up', 0, 0).recipe, 'none'); // discrètes : un fill seul
  assert.equal(TR.idea('down', 2, 0).link, 'break');
  assert.equal(TR.idea('down', 2, 0, { links: false }).link, 'none');
  assert.equal(TR.idea('down', 2, 0, { prevLink: true }).link, 'none');
  assert.equal(TR.idea('up', 2, 0, { fromKind: 'pre' }).link, 'none'); // pas de liaison Montée après un pré-refrain
  assert.equal(TR.idea('up', 2, 2, { withFx: false }).link, 'none'); // Silence : il faut le musicien Effets
  // toutes les idées sont valides : recette, fill, procédés connus
  for (const per of Object.values(TR.IDEAS))
    for (const list of per)
      for (const o of list) {
        assert.ok(!o.recipe || TR.RECIPES.some((r) => r[0] === o.recipe));
        assert.ok(['off', 'roll', 'toms', 'clap4', 'kick', 'cut', 'open', undefined].includes(o.fill));
        (o.procs || []).forEach((k) => assert.ok(TR.WRITES.includes(k)));
        assert.ok(!o.link || TR.linkOf(o.link));
      }
});

test('jonctions d’une idée : complètes, longueurs plafonnées, réparties autour d’une liaison', () => {
  const D = SS.bandSong.junctionDefaults({ sections: { a: { bars: 8 }, b: { bars: 8 } } }, 'a', 'b');
  const one = TR.junctionOf({ recipe: 'risecut', fill: 'roll', crash: true, procs: ['pedal', 'susp'], link: 'none' }, { prevBars: 2 });
  assert.equal(one.inn, undefined);
  assert.deepEqual(Object.keys(one.out).sort(), Object.keys(D).sort());
  assert.ok(one.out.riser.on && one.out.riser.len === 2 && one.out.hp.on && one.out.gap.len === 4 && one.out.impact.on && !one.out.down.on);
  assert.ok(one.out.pedal.on && one.out.susp.on && !one.out.frag.on);
  const two = TR.junctionOf({ recipe: 'boom', fill: 'roll', crash: true, procs: ['pedal', 'susp'], link: 'rise' }, { prevBars: 16, big: true });
  assert.ok(two.out.pedal.on && !two.out.susp.on && !two.out.riser.on && !two.out.impact.on, 'avant la liaison : les procédés de fin de scène');
  assert.ok(two.inn.riser.on && two.inn.riser.len === 2 && two.inn.impact.on && two.inn.susp.on && !two.inn.pedal.on && two.inn.gap.len === 0, 'après la liaison : la recette et la suspension');
});

test('liaison : section du plan, accords qui préparent la scène d’après, seuls les musiciens prévus jouent', () => {
  const p = PRESETS.find((x) => x.id === 'brightside');
  const spec = JSON.parse(JSON.stringify(SS.BandSongs[p.id]));
  const tr = tracksOf(p);
  for (const L of TR.LINKS) {
    const sec = TR.linkSection(spec.sections.chorus, L.id, { minor: false });
    assert.equal(sec.bars, L.bars);
    assert.equal(sec.chords.split('|').length, L.id === 'bridge' ? 4 : 1);
    const sp = { ...spec, sections: { ...spec.sections, lk: sec }, form: spec.form.replace('pre chorus', 'pre lk chorus') };
    const res = SS.bandSong.build(sp, p.id, tr);
    const sc = res.scenes.find((s) => s.sec === 'lk');
    assert.ok(sc && sc.bars === L.bars, `${L.id} : la scène existe`);
    const plays = Object.entries(sc.data).filter(([, d]) => (d.steps || []).some((v) => v > 0) || (d.events || []).length).map(([id]) => id);
    tr.forEach((t) => {
      const kind = t.band.key.startsWith('fx') ? 'fx' : t.type === 'drum' ? 'drums' : SS.bandSong.DEFAULT_KIND[t.band.key.split(':')[0]];
      if (plays.includes(t.id)) assert.ok(TR.linkPlays(L.id, kind), `${L.id} : ${t.id} ne devrait pas jouer`);
    });
    if (L.id === 'silence') assert.ok(!plays.some((id) => !id.startsWith('fx')), 'silence : rien ne joue (sauf les effets)');
    if (L.id === 'break') assert.ok(plays.some((id) => id.startsWith('drums')) && plays.includes('bass'), 'break : batterie et basse');
    // le reste de la chanson ne change pas
    const ref = SS.bandSong.build(spec, p.id, tr);
    const strip = (r) => JSON.stringify(r.scenes.filter((s) => s.sec !== 'lk').map((s) => ({ ...s, id: 0 })));
    assert.equal(strip(res), strip(ref), `${L.id} : les autres scènes ne bougent pas`);
  }
});
