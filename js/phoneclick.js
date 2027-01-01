/*
 * Décompte et clic de l'écran Jouer du téléphone (telephone.html, js/phone.js).
 *
 * Avant une prise ●, une mesure de « tic » seule ; puis, si le Clic est allumé, un tic à chaque temps pendant que la
 * scène tourne. Le clic sonne dans le contexte audio du lecteur (js/phoneplayer.js), calé sur l'heure où il fait
 * entendre le pas 0 de la scène : il n'est jamais dans la chanson, l'export ni l'écoute.
 *
 *   SS.phoneClick.pattern('6/8')                  // { ticks, every, levels, beats } (fonction pure)
 *   SS.phoneClick.countLabel('6/8', k)            // chiffre affiché pour le k-ième tic du décompte (0…ticks-1)
 *   const m = SS.phoneClick.create(ctx)
 *   m.run(clock, on)                              // clock() : { when, step } ou null ; on(k) : ce tic sonne-t-il ?
 *   m.stop()
 */
window.SS = window.SS || {};
SS.phoneClick = (() => {
  /*
   * Tics d'une mesure : en 4/4, 3/4 et 5/4 un par noire (4 pas) ; en 6/8 et 12/8 un par croche (2 pas), le temps (noire
   * pointée) plus marqué. levels : 2 = premier temps, 1 = autre temps, 0 = croche du temps.
   */
  const PATTERNS = {
    '4/4': { ticks: 4, every: 4, beat: 1 },
    '3/4': { ticks: 3, every: 4, beat: 1 },
    '5/4': { ticks: 5, every: 4, beat: 1 },
    '6/8': { ticks: 6, every: 2, beat: 3 },
    '12/8': { ticks: 12, every: 2, beat: 3 },
  };
  function pattern(meter) {
    const p = PATTERNS[meter] || PATTERNS['4/4'];
    const levels = Array.from({ length: p.ticks }, (_, i) => (i === 0 ? 2 : i % p.beat === 0 ? 1 : 0));
    return { ticks: p.ticks, every: p.every, levels, beats: p.ticks / p.beat };
  }
  /** Chiffre du décompte pour le tic k : le temps (1, 2…) ; en ternaire, les croches gardent le chiffre de leur temps. */
  function countLabel(meter, k) {
    const p = PATTERNS[meter] || PATTERNS['4/4'];
    return String(Math.floor(k / p.beat) + 1);
  }

  /** Un tic court : plus aigu et plus fort sur le premier temps, plus doux sur les croches. */
  const VOICE = [
    { f: 1200, g: 0.22 },
    { f: 1500, g: 0.4 },
    { f: 2000, g: 0.55 },
  ];
  function blip(ctx, t, level) {
    const v = VOICE[level] || VOICE[1];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = v.f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v.g, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
    osc.onended = () => g.disconnect(); // débranché après le tic : rien ne reste dans le graphe
  }

  /*
   * Ordonnanceur : toutes les 25 ms, pose les tics des 150 ms qui viennent. clock() donne l'heure (contexte audio) du
   * pas 0 et la durée d'un pas ; elle peut bouger (un morceau du rendu en retard) : on repart de l'heure actuelle.
   * Le tic k tombe sur le pas k × every (négatif pendant le décompte). meter() : la mesure en cours.
   */
  function create(ctx) {
    let timer = null;
    let last = -Infinity; // heure du dernier tic posé
    function stop() {
      clearInterval(timer);
      timer = null;
      last = -Infinity;
    }
    function run(clock, on, meter) {
      stop();
      const pass = () => {
        const c = clock();
        if (!c || !(c.step > 0)) return;
        const pt = pattern(meter());
        const gap = pt.every * c.step;
        const now = ctx.currentTime;
        let k = Math.ceil((Math.max(now, last + gap / 2) - c.when) / gap);
        for (let t = c.when + k * gap; t < now + 0.15; k++, t = c.when + k * gap) {
          if (t <= last + gap / 2 || t < now) continue;
          last = t;
          if (on(k)) blip(ctx, t, pt.levels[((k % pt.ticks) + pt.ticks) % pt.ticks]);
        }
      };
      pass();
      timer = setInterval(pass, 25);
    }
    return { run, stop, running: () => !!timer };
  }

  return { pattern, countLabel, create };
})();
