/* js/dom.js : texte protégé et création d'éléments, communs à toutes les fenêtres. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

globalThis.window = globalThis;
require('../js/dom.js');

// juste ce qu'il faut du navigateur pour SS.h
globalThis.document = {
  createElement: (tag) => ({
    tag, attrs: {}, kids: [], on: {}, style: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener(k, f) { this.on[k] = f; },
    append(c) { this.kids.push(c); },
  }),
};

test('SS.esc protège les cinq caractères du HTML, apostrophe comprise', () => {
  assert.equal(SS.esc(`<b a="1" c='2'>&`), '&lt;b a=&quot;1&quot; c=&#39;2&#39;&gt;&amp;');
  assert.equal(SS.esc(12), '12');
});

test('SS.h : attributs, événements, enfants', () => {
  const click = () => {};
  const e = SS.h('button', { class: 'x', style: 'color: red', title: 'T', hidden: true, disabled: false, id: null, onclick: click }, 'a', null, [2, false, 'b']);
  assert.equal(e.className, 'x');
  assert.equal(e.style.cssText, 'color: red');
  assert.deepEqual(e.attrs, { title: 'T', hidden: '' });
  assert.equal(e.on.click, click);
  assert.deepEqual(e.kids, ['a', 2, 'b']);
  assert.equal(SS.h('textarea', { value: 'v' }).value, 'v');
  assert.deepEqual(SS.h('input', { value: 'v' }).attrs, { value: 'v' });
  assert.deepEqual(SS.h('i').attrs, {});
});

test('SS.hc : classe d’abord, true et false écrits en toutes lettres', () => {
  const e = SS.hc('button', 'x', { 'aria-pressed': false, text: 'Go' }, 'k');
  assert.equal(e.className, 'x');
  assert.equal(e.textContent, 'Go');
  assert.deepEqual(e.attrs, { 'aria-pressed': 'false' });
});

test('aucune fenêtre ne recopie ces fonctions', () => {
  const dir = path.join(__dirname, '..', 'js');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'dom.js')) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/const esc = \(/.test(s), `${f} : prendre SS.esc`);
    assert.ok(!/(function (h|el)|const (h|el) =) ?\(tag, (cls, )?attrs/.test(s), `${f} : prendre SS.h ou SS.hc`);
  }
});

test('SS.whenText : jamais « il y a 60 min »', () => {
  const ago = (ms) => SS.whenText(Date.now() - ms);
  assert.equal(ago(5e3), 'à l’instant');
  assert.equal(ago(61e3), 'il y a 1 min');
  assert.equal(ago(3600e3 - 5e3), 'il y a 59 min');
});
