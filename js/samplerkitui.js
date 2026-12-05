/*
 * Fenêtre « Un kit de N sons » (js/samplerkit.js) : un .zip de sons courts ouvert (Ouvrir un fichier…, glissé sur la
 * Grille, Importer de la fenêtre du Sampler) devient une piste Tranches, un son par pad. On choisit les sons pris
 * (un son de plus de 4 s est décoché), leur rangement (Par type d'après le nom, Par nom), on échange deux pads en les
 * glissant, on écoute un pad au clic ; « Garder aussi chaque son dans Mes sons ».
 * SS.samplerKitUi.init({ addTrack(src, name) }) ; open(fileName, bytes, { onDone(src, name) }) -> true si c'est un kit.
 */
window.SS = window.SS || {};

SS.samplerKitUi = (() => {
  const K = () => SS.samplerKit;
  let host = null;
  let dlg = null;
  let st = null; // { kit, by, slots, bank, done, keep }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const mb = (n) => `${(n / 1048576).toFixed(1).replace('.', ',')} Mo`;

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'smp-dialog smpkit-dialog';
    dlg.innerHTML = `<form method="dialog">
      <div class="smp-top"><h2 id="skTitle"></h2><span id="skHelp"></span><span class="spacer"></span></div>
      <div class="amb-muted" id="skSub"></div>
      <div class="smp-row"><span class="smp-lab">Ranger</span><span class="smp-seg" id="skBy"><button type="button" data-by="type">Par type</button><button type="button" data-by="nom">Par nom</button></span><span id="skByHelp"></span><span class="spacer"></span><label class="smp-lab" for="skName">Nom de la piste</label><input id="skName" maxlength="60"></div>
      <div class="smpkit-body"><div class="smpkit-files" id="skFiles"></div><div><div class="smp-row" id="skBanks"></div><div class="smp-pads-grid" id="skPads"></div></div></div>
      <label class="smpkit-keep"><input type="checkbox" id="skKeep"> Garder aussi chaque son dans Mes sons</label>
      <div class="dlg-footer"><span class="spacer"></span><button type="button" class="btn" id="skCancel">Annuler</button><button type="button" class="btn btn-accent" id="skOk"></button></div>
    </form>`;
    document.body.append(dlg);
    const $ = (s) => dlg.querySelector(s);
    $('#skHelp').append(SS.helpTip('Un .zip de sons courts (grosse caisse, caisse claire…) devient une piste Tranches : un son par pad, comme un programme Drum de la MPC. Les sons restent dans ce navigateur (Mes sons). Clic sur un pad : l’écouter ; glisser un pad sur un autre : les échanger. Un .zip de projet Ableton s’ouvre toujours comme un projet.', 'Kit'));
    $('#skByHelp').append(SS.helpTip('Par type : d’après le nom du fichier (kick, snare, hat, open, clap, tom, perc…), la grosse caisse sur le pad 1, la caisse claire sur le 2, la charleston fermée sur le 3, le clap sur le 4… Par nom : dans l’ordre des fichiers. Plus de 16 sons : une banque B (32 au plus).', 'Ranger'));
    $('#skBy').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-by]');
      if (!b) return;
      st.by = b.dataset.by;
      relayout();
    });
    $('#skFiles').addEventListener('change', (e) => {
      const i = +e.target.dataset.i;
      if (!Number.isInteger(i)) return;
      st.kit.items[i].on = e.target.checked;
      relayout();
    });
    $('#skBanks').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-b]');
      if (b) (st.bank = +b.dataset.b), render();
    });
    const pads = $('#skPads');
    let from = -1;
    pads.addEventListener('dragstart', (e) => (from = +e.target.closest('.smp-pad').dataset.p));
    pads.addEventListener('dragover', (e) => e.preventDefault());
    pads.addEventListener('drop', (e) => {
      e.preventDefault();
      const p = e.target.closest('.smp-pad');
      if (!p || from < 0) return;
      st.slots = K().swap(st.slots, from, +p.dataset.p);
      from = -1;
      render();
    });
    pads.addEventListener('click', (e) => {
      const p = e.target.closest('.smp-pad');
      const i = p ? st.slots[+p.dataset.p] : -1;
      if (i == null || i < 0) return;
      const ctx = SS.audio.ensureCtx();
      const s = ctx.createBufferSource();
      s.buffer = st.kit.items[i].buf;
      const g = ctx.createGain();
      g.gain.value = 0.8;
      s.connect(g).connect(ctx.destination);
      s.onended = () => g.disconnect();
      s.start();
      p.classList.add('hit');
      setTimeout(() => p.classList.remove('hit'), 120);
    });
    $('#skCancel').addEventListener('click', () => dlg.close());
    $('#skOk').addEventListener('click', create);
  }
  function relayout() {
    st.slots = K().layout(st.kit.items, st.by);
    if (st.bank && st.slots.length <= 16) st.bank = 0;
    render();
  }
  const count = () => st.slots.filter((i) => i >= 0).length;
  function render() {
    const $ = (s) => dlg.querySelector(s);
    const items = st.kit.items;
    const bytes = items.reduce((a, x) => a + x.bytes.length, 0);
    $('#skTitle').textContent = `Un kit de ${items.length} son${items.length > 1 ? 's' : ''}`;
    $('#skSub').textContent = `« ${st.file} » · ${items.length} fichier${items.length > 1 ? 's' : ''} · ${mb(bytes)}`;
    dlg.querySelectorAll('#skBy button').forEach((b) => b.classList.toggle('on', b.dataset.by === st.by));
    const padOf = new Map(st.slots.map((i, p) => [i, p]));
    $('#skFiles').innerHTML = items
      .map((x, i) => {
        const p = padOf.get(i);
        const pad = p == null ? '—' : `Pad ${p > 15 ? 'B' + (p - 15) : p + 1}`;
        return `<label class="smpkit-file${x.on === false ? ' off' : ''}"><input type="checkbox" data-i="${i}"${x.on !== false ? ' checked' : ''}><span class="nm">${esc(x.name)}</span><span class="ty">${esc(K().typeLabel(x.type))}${x.dur > K().LONG ? ` · ${x.dur.toFixed(1).replace('.', ',')} s` : ''}</span><span class="to">${pad}</span></label>`;
      })
      .join('');
    $('#skBanks').innerHTML = st.slots.length > 16 ? `<span class="smp-seg">${['A', 'B'].map((b, k) => `<button type="button" data-b="${k}" class="${st.bank === k ? 'on' : ''}">${b}</button>`).join('')}</span>` : '';
    const names = K().padNames(st.slots, items.map((x) => x.name));
    const html = [];
    for (let row = 3; row >= 0; row--)
      for (let c = 0; c < 4; c++) {
        const p = st.bank * 16 + row * 4 + c;
        const i = p < st.slots.length ? st.slots[p] : -1;
        html.push(`<button type="button" class="smp-pad${i < 0 ? ' empty' : ''}" data-p="${p}" draggable="${i >= 0}"><span class="n">${(p % 16) + 1}</span><span class="t">${esc(names[p] || '')}</span><span class="smpkit-ty">${i >= 0 ? esc(K().typeLabel(items[i].type)) : ''}</span></button>`);
      }
    $('#skPads').innerHTML = html.join('');
    const n = count();
    $('#skOk').textContent = `Créer la piste (${n} pad${n > 1 ? 's' : ''})`;
    $('#skOk').disabled = !n;
  }
  async function create() {
    const b = dlg.querySelector('#skOk');
    b.disabled = true;
    b.textContent = 'Un instant…';
    try {
      const name = dlg.querySelector('#skName').value.trim() || st.kit.name;
      const out = await K().save({ ...st.kit, name }, st.slots, { keepEach: dlg.querySelector('#skKeep').checked });
      dlg.close();
      await st.done(out.src, name);
    } catch (e) {
      console.warn(e);
      SS.ui.toast('Kit impossible : ' + e.message);
      render();
    }
  }
  /** Ouvre la fenêtre si le zip est un kit (true), sinon false (projet Ableton, zip sans sons). */
  async function open(file, bytes, { onDone } = {}) {
    let kit;
    try {
      kit = await K().read(bytes, file);
    } catch (e) {
      console.warn(e);
      SS.ui.toast(`« ${file} » : zip illisible.`);
      return true;
    }
    if (!kit) return false;
    if (!dlg) build();
    st = { kit, file, by: 'type', bank: 0, slots: [], done: onDone || ((src, name) => host.addTrack(src, name)) };
    dlg.querySelector('#skName').value = kit.name;
    dlg.querySelector('#skKeep').checked = false;
    relayout();
    dlg.showModal();
    return true;
  }
  /** Le zip ressemble-t-il à un kit (des sons, pas de .als) ? Lecture des noms seulement. */
  function looksLikeKit(bytes) {
    try {
      return K().isKitNames(SS.scoreRead.unzip(bytes).names);
    } catch (e) {
      return false;
    }
  }
  return { init: (h) => (host = h), open, looksLikeKit, addTrack: (src, name) => host.addTrack(src, name) };
})();
