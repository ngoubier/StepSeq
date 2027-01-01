/* Google Drive (js/gdrive.js) : requêtes, liste du dossier StepSeq, nuage de « Mes chansons », envoi multipart. Sans réseau. */
globalThis.window = globalThis;
const test = require('node:test');
const assert = require('node:assert/strict');
['library.js', 'dirt.js', 'dirt-tuning.js', 'sounds.js', 'juno.js', 'arp.js', 'project.js', 'gdrive.js'].forEach((f) => require('../js/' + f));
const D = SS.gdrive;

test('les requêtes de recherche protègent les apostrophes', () => {
  assert.equal(D._quote("L'été"), "'L\\'été'");
  const q = D._songQuery('dossier1', 'abc', 'song');
  assert.match(q, /^'dossier1' in parents and trashed = false/);
  assert.match(q, /key='stepseqId' and value='abc'/);
  assert.match(q, /key='kind' and value='song'/);
});

test('titres et noms de fichiers', () => {
  assert.equal(D._titleOf('Néons en fuite.stepseq.json'), 'Néons en fuite');
  assert.equal(D._titleOf('Calle.wav'), 'Calle');
  assert.equal(D._audioName('A/B: test'), 'A_B_ test.wav');
  assert.equal(SS.fileName({ title: 'Néons en fuite' }), 'Néons en fuite.stepseq.json');
});

test('la liste du dossier : chansons avec leur audio, la plus récente en premier', () => {
  const files = [
    { id: 'f1', name: 'Calle.stepseq.json', modifiedTime: '2026-11-28T10:00:00Z', appProperties: { stepseqId: 's1', kind: 'song' } },
    { id: 'f2', name: 'Néons.stepseq.json', modifiedTime: '2026-11-29T10:00:00Z', appProperties: { stepseqId: 's2', kind: 'song' } },
    { id: 'a1', name: 'Calle.wav', modifiedTime: '2026-11-28T10:00:01Z', appProperties: { stepseqId: 's1', kind: 'audio' } },
    { id: 'x', name: 'autre.txt', modifiedTime: '2026-11-29T11:00:00Z' },
  ];
  const songs = D._songsOf(files);
  assert.deepEqual(songs.map((s) => [s.title, s.songId, s.audioId]), [['Néons', 's2', null], ['Calle', 's1', 'a1']]);
});

test('nuage : à jour, modifiée depuis l’envoi, jamais envoyée', () => {
  assert.equal(D._cloudStatus(null, 1000), null);
  assert.equal(D._cloudStatus({ at: 10000 }, 9000), 'ok');
  assert.equal(D._cloudStatus({ at: 10000 }, 11000), 'ok'); // l'enregistrement automatique juste après l'envoi
  assert.equal(D._cloudStatus({ at: 10000 }, 20000), 'changed');
});

test('métadonnées : création dans le dossier, mise à jour du nom seulement', () => {
  assert.deepEqual(D._fileMeta({ name: 'a.stepseq.json', folderId: 'F', songId: 's', kind: 'song', mime: 'application/json' }), { name: 'a.stepseq.json', mimeType: 'application/json', parents: ['F'], appProperties: { stepseqId: 's', kind: 'song' } });
  assert.deepEqual(D._fileMeta({ name: 'b.wav', update: true }), { name: 'b.wav' });
  assert.deepEqual(D._fileMeta({ name: 'b.mp3', kind: 'audio', mime: 'audio/mpeg', update: true }), { name: 'b.mp3', mimeType: 'audio/mpeg' });
});

test('corps multipart : métadonnées puis contenu', () => {
  const parts = D._multipartParts({ name: 'a' }, '{"x":1}', 'application/json', 'B');
  const text = parts.join('');
  assert.equal(text, '--B\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"a"}\r\n--B\r\nContent-Type: application/json\r\n\r\n{"x":1}\r\n--B--');
});

test('ID client de StepSeq ; pas de nuage tant qu’on ne s’est pas connecté', () => {
  assert.equal(D.configured(), true);
  assert.equal(D.status('s1', 0), null);
});
