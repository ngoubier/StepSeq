/*
 * Retard du moteur quand on joue en direct (pads, clavier), page téléphone :
 *   node tests/e2e/jeu-direct.js
 * Un relevé branché juste avant la sortie mesure le temps entre liveNoteOn et le premier échantillon du coup.
 * - batterie avec compresseur + limiteur (chanson Pop du téléphone) : coup direct, sans le retard de sa tranche ;
 * - son du coup direct = son du coup passé par la tranche (écart sous −25 dB) ;
 * - calage entre pistes : 0 à l'arrêt, rétabli pendant la lecture.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.otf': 'font/otf' };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  // nœuds branchés sur la sortie : le dernier est le mastering
  await page.addInitScript(() => {
    window.__outs = [];
    const orig = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (t, ...r) {
      if (t instanceof AudioDestinationNode) window.__outs.push(this);
      return orig.call(this, t, ...r);
    };
  });
  await page.goto(`http://localhost:${server.address().port}/telephone.html`);
  await page.waitForSelector('[data-act="new"]');
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const ctx = SS.audio.ensureCtx();
    await wait(1000);
    const code = `class P extends AudioWorkletProcessor{constructor(){super();this.arm=-1;this.rec=null;this.port.onmessage=(e)=>{this.arm=e.data;this.rec=[];}}
      process(i){const c=i[0]&&i[0][0];if(this.arm>=0&&c){for(let k=0;k<c.length;k++){if(!this.rec.length&&Math.abs(c[k])<0.003)continue;if(!this.rec.length)this.at=(currentFrame+k)/sampleRate-this.arm;this.rec.push(c[k]);}
      if(this.rec.length>=4096){this.port.postMessage({d:this.at,rec:this.rec.slice(0,4096)});this.arm=-1;}}return true}}
      registerProcessor('releve',P)`;
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const outs = [...new Set(window.__outs)].filter((n) => n.context === ctx);
    const probe = new AudioWorkletNode(ctx, 'releve');
    outs[outs.length - 1].connect(probe);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    probe.connect(mute).connect(ctx.destination);
    const measure = (fn) => {
      const got = new Promise((res) => {
        probe.port.onmessage = (e) => res(e.data);
        setTimeout(() => res(null), 3000);
      });
      probe.port.postMessage(ctx.currentTime);
      fn();
      return got;
    };
    const P = SS.phoneSong;
    const rc = P.fresh('pop');
    const p = P.build({ ...rc, scenes: [rc.scenes[0]] });
    // master neutre : on compare le son de la piste seule
    p.master = { mix: { comp: { on: false }, lim: { on: false } }, mastering: { on: false }, effects: { on: false } };
    SS.audio.applyMaster(p);
    const t = p.tracks.find((x) => x.type === 'drum' && x.mix && x.mix.comp && x.mix.comp.on && x.mix.lim && x.mix.lim.on);
    const out = { piece: t && t.sound };
    if (!t) return out;
    await SS.audio.prepareTrack(t);
    await SS.audio.warmDirect(t);
    await wait(1500);
    const lat = SS.audio._stripLat(t.id);
    out.stripMs = (lat.track + (lat.group - lat.track)) * 1000; // retard propre de la tranche (piste la plus en retard)
    // deux coups : le meilleur compte (le premier peut tomber pendant un calcul de la page)
    let direct = null;
    for (let i = 0; i < 2; i++) {
      const x = await measure(() => SS.audio.liveNoteOn(t, null, 0.9));
      if (x && (!direct || x.d < direct.d)) direct = x;
      await wait(2000);
    }
    const sliced = await measure(() => SS.audio.preview(t)); // même coup, par la tranche (20 ms d'avance prise par preview)
    out.directMs = direct && direct.d * 1000;
    out.slicedMs = sliced && (sliced.d - 0.02) * 1000;
    if (direct && sliced) {
      let e = 0;
      let d = 0;
      for (let i = 0; i < 4000; i++) {
        e += sliced.rec[i] ** 2;
        d += (sliced.rec[i] - direct.rec[i]) ** 2;
      }
      out.diffDb = 10 * Math.log10(d / e);
    }
    return out;
  });
  ok(!!r.piece, `pièce de batterie avec compresseur et limiteur : ${r.piece}`);
  ok(r.stripMs > 8, `retard de sa tranche : ${r.stripMs && r.stripMs.toFixed(1)} ms`);
  ok(r.directMs != null && r.directMs < r.slicedMs - 8, `coup direct ${r.directMs && r.directMs.toFixed(1)} ms, par la tranche ${r.slicedMs && r.slicedMs.toFixed(1)} ms`);
  ok(r.diffDb < -25, `même son : écart ${r.diffDb && r.diffDb.toFixed(1)} dB`);

  // calage : à l'arrêt rien, pendant la lecture la basse attend la batterie
  const al = await page.evaluate(async () => {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const P = SS.phoneSong;
    const rc = P.fresh('pop');
    const p = P.build({ ...rc, scenes: [rc.scenes[0]] });
    const bass = p.tracks.find((x) => x.band && /bass/.test(x.band.key));
    p.tracks.forEach((t) => SS.audio.ensureBus(t));
    await wait(300);
    const stopped = SS.audio._stripLat(bass.id);
    SS.audio.start(() => p, () => {}, { from: 0 });
    await wait(800);
    const playing = SS.audio._stripLat(bass.id);
    SS.audio.stop();
    await wait(400);
    return { stopped, playing, after: SS.audio._stripLat(bass.id) };
  });
  ok(al.stopped.track > 0.002, `la basse a un calage : ${(al.stopped.track * 1000).toFixed(1)} ms`);
  ok(al.stopped.delay < 1e-4, `à l'arrêt, calage non appliqué (${(al.stopped.delay * 1000).toFixed(1)} ms)`);
  ok(Math.abs(al.playing.delay - al.playing.track) < 1e-4, `pendant la lecture, calage appliqué (${(al.playing.delay * 1000).toFixed(1)} ms)`);
  ok(al.after.delay < 0.002, `après l'arrêt, calage retiré (${(al.after.delay * 1000).toFixed(1)} ms)`);
  ok(!errs.length, 'aucune erreur : ' + errs.join(' | '));
  await b.close();
  server.close();
})();
