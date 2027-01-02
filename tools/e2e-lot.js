/*
 * Lot rapide de tests navigateur (tests/e2e/*.js) : une trentaine de tests fiables qui couvrent les grandes zones
 * (Grille, Assistant, scènes, sons, mix, fichiers, échantillonneur, Looper, téléphone, outils pour Claude).
 * Lancé par GitHub sur chaque PR (.github/workflows/navigateur.yml), environ 3 minutes à 3 tests en même temps.
 *
 *   node tools/e2e-lot.js            tout le lot ; résumé à la fin, code de sortie 1 si un test échoue
 *   node tools/e2e-lot.js --liste    affiche seulement la liste
 *   PARALLELE=1 node tools/e2e-lot.js   un test à la fois (machine lente)
 *
 * Écartés du lot : les tests ⏱ de tests/AGENTS.md (lecture en temps réel, mesures longues) et ceux marqués ✗
 * (cassés sur master, à réparer avant d'entrer dans le lot).
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const LOT = [
  // Grille
  'line-select.js', 'chord-lane.js', 'bass-motif.js', 'sound-tabs.js',
  // Assistant et bascule Assistant ↔ Grille
  'blank-start.js', 'wizard-keys.js', 'wizard-horns.js', 'wizard-mix.js', 'wiz-scene-sheet.js',
  'view-switch.js', 'grid-read.js',
  'new-song-wizard.js', 'wizard-foundations.js', 'wizard-band.js', 'wizard-meter.js', 'wizard-parts.js',
  'wizard-drums.js', 'band-close.js',
  // Scènes, arrangement, mix
  'song-ui.js', 'scenes-direct.js', 'mix-master-ui.js',
  // Fichiers, clavier, échantillonneur, Looper
  'autosave.js', 'save-newest.js', 'save-fail.js', 'save-tabs.js', 'close-project.js', 'live-keyboard.js', 'sampler.js', 'looper.js',
  // Téléphone
  'phone-onglets.js', 'phone-tableau.js', 'phone-tonalite.js', 'phone-arpege.js', 'phone-paroles.js', 'phone-doigt.js', 'phone-pas-jouer.js', 'phone-export.js', 'phone-chansons.js', 'phone-corrections.js', 'phone-finition.js', 'phone-transitions.js', 'phone-tonalite-scene.js', 'phone-sans-reseau.js', 'phone-brouillon.js', 'phone-ordi.js', 'phone-pads.js', 'phone-sampler-instrument.js',
  // Claude dans Chrome (window.StepSeq) : le plus long, lancé en premier
  'claude-tools.js',
];

const DIR = path.join(__dirname, '..', 'tests', 'e2e');
const PAR = Math.max(1, Number(process.env.PARALLELE) || 3);

if (require.main === module) {
  if (process.argv.includes('--liste')) {
    console.log(LOT.join('\n'));
    process.exit(0);
  }
  const manque = LOT.filter((f) => !fs.existsSync(path.join(DIR, f)));
  if (manque.length) {
    console.error('Tests absents de tests/e2e : ' + manque.join(', '));
    process.exit(1);
  }
  // le plus long d'abord, pour que le lot finisse au plus tôt
  const file = ['claude-tools.js', ...LOT.filter((f) => f !== 'claude-tools.js')];
  const resultats = [];
  const t0 = Date.now();
  const lance = (f) =>
    new Promise((ok) => {
      const debut = Date.now();
      let sortie = '';
      const p = spawn(process.execPath, [path.join(DIR, f)], { stdio: ['ignore', 'pipe', 'pipe'] });
      p.stdout.on('data', (d) => (sortie += d));
      p.stderr.on('data', (d) => (sortie += d));
      const minuterie = setTimeout(() => p.kill('SIGKILL'), 5 * 60 * 1000);
      p.on('close', (code) => {
        clearTimeout(minuterie);
        const s = Math.round((Date.now() - debut) / 1000);
        const echecs = (sortie.match(/^FAIL .*/gm) || []).length;
        const bon = code === 0;
        console.log(`${bon ? 'OK  ' : 'FAIL'} ${f} (${s} s)`);
        if (!bon) console.log(sortie.split('\n').map((l) => '     │ ' + l).join('\n'));
        resultats.push({ f, bon, echecs });
        ok();
      });
    });
  (async () => {
    const travailleurs = Array.from({ length: PAR }, async () => {
      while (file.length) await lance(file.shift());
    });
    await Promise.all(travailleurs);
    const rates = resultats.filter((r) => !r.bon);
    console.log(`\n${resultats.length - rates.length}/${resultats.length} tests navigateur passent en ${Math.round((Date.now() - t0) / 1000)} s`);
    if (rates.length) {
      console.log('À regarder : ' + rates.map((r) => r.f).join(', '));
      process.exit(1);
    }
  })();
}

module.exports = { LOT };
