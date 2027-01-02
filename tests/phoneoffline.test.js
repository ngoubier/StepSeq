/* Ouvrir sans réseau (sw.js, js/phoneoffline.js) : ce qui est gardé, ce qui est toujours demandé au réseau. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { rule, refs, PAGES, EXTRA } = require('../sw.js');
const ROOT = path.join(__dirname, '..');
const BASE = 'https://exemple.fr/StepSeq/';
const at = (p) => rule(BASE + p, BASE);

test('les pages du téléphone passent par le réseau d’abord, l’ordinateur n’est jamais copié', () => {
  for (const p of ['telephone.html', 'telephone.html#song', 'render.html', 'jam.html?x=1']) assert.equal(at(p), 'page', p);
  for (const p of ['', 'index.html', 'index.html?full=1', 'guide.html', 'demos/x.json']) assert.equal(at(p), null, p);
  assert.equal(rule('https://exemple.fr/autre/telephone.html', BASE), null);
});

test('un script n’est pris dans la copie que par son empreinte ; « nouvelle version ? » va toujours au réseau', () => {
  assert.equal(at('js/phone.js?v=12345678'), 'app');
  assert.equal(at('js/version.js?t=1798890840068'), null);
  assert.equal(at('js/phone.js'), null);
});

test('les sons : ceux de l’application et des banques figées ; une branche en cours ou un autre site, non', () => {
  assert.equal(at('samples/live/rock/bd.mp3'), 'son');
  assert.equal(at('samples/live/live.json'), 'frais');
  const src = fs.readFileSync(path.join(ROOT, 'js/sounds.js'), 'utf8');
  const pins = [...src.matchAll(/'([\w.-]+\/[\w.-]+)\/[\w.-]+': '([0-9a-f]{40})'/g)];
  assert.ok(pins.length >= 3, 'SS.SOUND_PINS lu');
  pins.forEach(([, repo, sha]) => assert.equal(rule(`https://raw.githubusercontent.com/${repo}/${sha}/x.wav`, BASE), 'son'));
  assert.equal(rule('https://raw.githubusercontent.com/a/b/main/x.wav', BASE), null);
  assert.equal(rule('https://www.googleapis.com/drive/v3/files', BASE), null);
});

test('la copie contient tout ce que les pages chargent', () => {
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const kept = refs(html).map((x) => x.split('?')[0]);
    const all = [...html.matchAll(/(?:src|href)="((?:js|css|icons|vendor|fonts)\/[^"?]+|manifest[^"]*)/g)].map((m) => m[1]);
    assert.ok(kept.length > 10, page);
    all.forEach((f) => assert.ok(kept.includes(f) || EXTRA.includes(f), `${page} charge ${f} : pas dans la copie`));
  }
  EXTRA.forEach((f) => assert.ok(fs.existsSync(path.join(ROOT, f)), f));
});

test('sw.js et js/phoneoffline.js parlent des mêmes caches', () => {
  const names = (f) => [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/const (APP|SONS) = '([^']+)'/g)].map((m) => m[1] + m[2]).sort();
  assert.equal(names('sw.js').length, 2);
  assert.deepEqual(names('sw.js'), names('js/phoneoffline.js'));
});
