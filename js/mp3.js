/*
 * Audio léger : un .wav 16 bits devient un .mp3 (encodeur LAME en JavaScript, vendor/lamejs/).
 *   SS.mp3.encode(wav, { kbps, onProgress, signal }) → Promise<Uint8Array>   octets d'un .mp3 ; le calcul se fait dans un
 *     Worker (ce même fichier, chargé une seconde fois), l'écran ne se fige pas ; signal l'arrête
 *   SS.mp3.bytes(secondes, kbps)   taille du fichier, avant de le calculer
 *   SS.mp3.KBPS                    débit : 192 kbit/s, environ 1,4 Mo par minute
 *   SS.mp3.run(lamejs, wav, kbps, onProgress)   l'encodage lui-même, sans Worker (Worker et tests)
 * L'encodeur (170 Ko) n'est chargé qu'au premier export.
 * Utilisé par js/phoneexport.js. Tests : tests/mp3.test.js, node tests/e2e/phone-export.js.
 */
(() => {
  const KBPS = 192;
  const BLOCK = 1152; // une trame MP3
  const inWorker = typeof window === 'undefined';

  /** wav : Uint8Array écrit par SS.render.encodeWav (en-tête de 44 octets, stéréo, 16 bits). */
  function run(lame, wav, kbps = KBPS, onProgress = null) {
    const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    if (v.getUint32(0) !== 0x52494646 || v.getUint16(22, true) !== 2 || v.getUint16(34, true) !== 16) throw new Error('WAV stéréo 16 bits attendu');
    const n = Math.floor(Math.min(v.getUint32(40, true), wav.byteLength - 44) / 4);
    const enc = new lame.Mp3Encoder(2, v.getUint32(24, true), kbps);
    const L = new Int16Array(BLOCK);
    const R = new Int16Array(BLOCK);
    const parts = [];
    let size = 0;
    const keep = (b) => {
      if (!b.length) return;
      parts.push(new Uint8Array(b)); // l'encodeur réutilise son tampon
      size += b.length;
    };
    let told = 0;
    for (let i = 0; i < n; i += BLOCK) {
      const k = Math.min(BLOCK, n - i);
      for (let j = 0, o = 44 + i * 4; j < k; j++, o += 4) {
        L[j] = v.getInt16(o, true);
        R[j] = v.getInt16(o + 2, true);
      }
      keep(enc.encodeBuffer(k < BLOCK ? L.subarray(0, k) : L, k < BLOCK ? R.subarray(0, k) : R));
      if (onProgress && (i + k) / n - told >= 0.01) onProgress((told = (i + k) / n));
    }
    keep(enc.flush());
    const out = new Uint8Array(size);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  if (inWorker) {
    const me = /** @type {any} */ (globalThis);
    me.importScripts('../vendor/lamejs/lamejs.iife.js');
    me.onmessage = (/** @type {MessageEvent} */ e) => {
      const mp3 = run(me.lamejs, e.data.wav, e.data.kbps, (p) => me.postMessage({ p }));
      me.postMessage({ mp3 }, [mp3.buffer]);
    };
    return;
  }

  window.SS = window.SS || {};
  const SRC = typeof document !== 'undefined' && document.currentScript ? /** @type {HTMLScriptElement} */ (document.currentScript).src : '';

  /** @param {Uint8Array} wav @param {{ kbps?: number, onProgress?: (p: number) => void, signal?: AbortSignal }} [opts] */
  function encode(wav, { kbps = KBPS, onProgress, signal } = {}) {
    return new Promise((resolve, reject) => {
      const stopped = () => new DOMException('arrêté', 'AbortError');
      if (signal && signal.aborted) return reject(stopped());
      const w = new Worker(SRC);
      const end = (fn, x) => {
        w.terminate();
        if (signal) signal.removeEventListener('abort', stop);
        fn(x);
      };
      const stop = () => end(reject, stopped());
      if (signal) signal.addEventListener('abort', stop);
      w.onmessage = (e) => (e.data.mp3 ? end(resolve, e.data.mp3) : onProgress && onProgress(e.data.p));
      w.onerror = (e) => {
        e.preventDefault();
        end(reject, new Error(e.message || 'encodeur MP3 introuvable'));
      };
      w.postMessage({ wav, kbps });
    });
  }

  const bytes = (seconds, kbps = KBPS) => Math.round((seconds * kbps * 1000) / 8);

  window.SS.mp3 = { KBPS, encode, run, bytes };
})();
