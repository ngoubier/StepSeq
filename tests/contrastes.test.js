/* Textes lisibles : contrastes de la palette (4,5 attendus par les règles d'accessibilité WCAG) et usage du gris le plus pâle. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS = path.join(__dirname, '..', 'css');
const palette = Object.fromEntries([...fs.readFileSync(path.join(CSS, 'palette.css'), 'utf8').matchAll(/(--c-[\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(palette[a]), luminance(palette[b])].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('les trois gris de texte se lisent sur tous les fonds de l’interface', () => {
  for (const bg of ['--c-bg-deep', '--c-bg', '--c-surface-1', '--c-panel', '--c-panel-2', '--c-panel-3'])
    for (const fg of ['--c-text', '--c-text-2', '--c-muted']) assert.ok(contrast(fg, bg) >= 4.5, `${fg} sur ${bg} : ${contrast(fg, bg).toFixed(2)}`);
});

test('--c-faint (trop pâle pour un texte) ne sert qu’aux poignées et aux boutons éteints', () => {
  const allowed = /disabled|grip/;
  for (const file of fs.readdirSync(CSS).filter((f) => f.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(CSS, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/(^|[;\s])color:\s*var\(--(c-faint|bw-dim)\)/.test(body)) assert.match(sel, allowed, `${file} : ${sel.trim()} (prendre --c-muted)`);
  }
});
