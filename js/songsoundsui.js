/*
 * Une chanson avec ses sons (js/songsounds.js), côté ordinateur :
 *   - askSave(p) : fenêtre « Enregistrer sous… » quand la chanson utilise des sons de « Mes sons » : case « Joindre mes
 *     sons » (décochée d'office : on ne partage que des sons qu'on a le droit de partager) -> { sounds } ou null ;
 *   - afterOpen(p, refresh) : sons absents de ce navigateur -> message « Son absent » avec Retrouver… ;
 *   - retrouver(p, key, refresh) : choisir le fichier (plusieurs possibles : les autres sons absents de même nom
 *     sont rebranchés aussi).
 */
window.SS = window.SS || {};

SS.songSoundsUi = (() => {
  const SD = () => SS.songSounds;
  let dlg = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'gd-dialog sndsave-dialog';
    dlg.setAttribute('aria-labelledby', 'sndSaveTitle');
    dlg.innerHTML = `<form method="dialog">
      <h2 id="sndSaveTitle">Enregistrer sous…</h2>
      <div class="amb-muted" id="sndSaveSub"></div>
      <label class="sndsave-chk" id="sndSaveRow"><input type="checkbox" id="sndSaveJoin"><span><b>Joindre mes sons</b> <span id="sndSaveQ"></span><small id="sndSaveInfo"></small></span></label>
      <div class="sndsave-file"><span class="amb-muted">Fichier</span> <span id="sndSaveName" class="selectable"></span></div>
      <div class="dlg-footer"><span class="spacer"></span><button type="submit" value="cancel" class="btn">Annuler</button><button type="submit" value="ok" class="btn btn-accent" autofocus>Enregistrer</button></div>
    </form>`;
    document.body.append(dlg);
    dlg.querySelector('#sndSaveQ').append(SS.helpTip('Coché : un seul fichier .stepseq.zip avec la chanson et tes sons, pour l’ouvrir sur un autre ordinateur ou l’envoyer à quelqu’un. Ne joins que des sons que tu as le droit de partager. Décoché : la chanson seule (.stepseq.json) ; ailleurs, ces pistes diront « Son absent ».', 'Joindre mes sons'));
  }
  /** Fenêtre « Enregistrer sous… » : { sounds } ou null (annulé). Sans son de l'utilisateur : { sounds: false } d'office. */
  async function askSave(p) {
    if (!SD().soundsOf(p).length) return { sounds: false };
    const sum = await SD().summary(p);
    if (!sum.count) return { sounds: false };
    if (!dlg) build();
    const $ = (s) => dlg.querySelector(s);
    $('#sndSaveSub').textContent = `« ${p.title || 'Sans titre'} » utilise ${sum.count} de tes sons`;
    $('#sndSaveInfo').textContent = `${sum.names.slice(0, 4).join(' · ')}${sum.names.length > 4 ? ' …' : ''} · ${SD().mb(sum.bytes)}`;
    const join = $('#sndSaveJoin');
    join.checked = false;
    const name = () => ($('#sndSaveName').textContent = join.checked ? SD().fileName(p) : SS.fileName(p));
    join.onchange = () => ($('#sndSaveRow').classList.toggle('on', join.checked), name());
    $('#sndSaveRow').classList.remove('on');
    name();
    dlg.returnValue = '';
    return new Promise((resolve) => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok' ? { sounds: join.checked } : null), { once: true });
      dlg.showModal();
    });
  }

  /** Fichiers choisis (plusieurs possibles). */
  function pick() {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.multiple = true;
      inp.accept = 'audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aif,.aiff';
      inp.onchange = () => resolve([...inp.files]);
      inp.click();
    });
  }
  const base = (n) => String(n || '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase();
  /**
   * Retrouver… : le fichier choisi remplace le son absent `key` ; les autres fichiers choisis remplacent les sons
   * absents de même nom. -> nombre de sons retrouvés.
   */
  async function retrouver(p, key, refresh) {
    const files = await pick();
    if (!files.length) return 0;
    const miss = await SD().missing(p);
    const target = miss.find((s) => s.key === key);
    let n = 0;
    const used = new Set();
    for (const s of miss) {
      const f = s.key === key ? files.find((x) => base(x.name) === base(s.name)) || files[0] : files.find((x) => !used.has(x) && base(x.name) === base(s.name));
      if (!f) continue;
      try {
        await SD().relink(p, s.key, f);
        used.add(f);
        n++;
      } catch (e) {
        console.warn(e);
        SS.ui.toast(`« ${f.name} » : son illisible par le navigateur.`);
      }
    }
    if (n) {
      refresh && refresh();
      SS.ui.toast(n > 1 ? `${n} sons retrouvés.` : `Son retrouvé : « ${target ? target.name : files[0].name} ».`);
    }
    return n;
  }
  /** Après l'ouverture d'une chanson : les sons absents de ce navigateur, signalés une fois. */
  async function afterOpen(p, refresh) {
    const miss = await SD().missing(p).catch(() => []);
    if (!miss.length) return miss;
    const names = miss.map((s) => s.name.replace(/\.[a-z0-9]{2,5}$/i, ''));
    SS.ui.toast(`Son absent${miss.length > 1 ? 's' : ''} : ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}`, 8000, { label: 'Retrouver…', run: () => retrouver(p, miss[0].key, refresh) });
    return miss;
  }
  return { askSave, afterOpen, retrouver, esc };
})();
