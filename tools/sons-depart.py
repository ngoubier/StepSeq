#!/usr/bin/env python3
"""
Bibliothèque « Sons de départ » de l'échantillonneur (Mes sons) : une centaine de sons libres, rangés dans
samples/depart/<famille>/<id>.mp3, avec samples/depart/LICENSE.txt et js/depart.js (SS.DEPART : catalogue).

D'où viennent les sons (tous libres pour un dépôt public, voir LICENSE.txt) :
 - enregistrements CC0 de Karoryfer Samples (batteries, basses, guitares, sax baryton), Virtuosity Drums (CC0),
   Splendid Grand Piano (domaine public, Akai), Rhodes jRhodes3d (échantillons CC BY 4.0, à citer) ;
 - voix CC0 de Freesound, rassemblées par vladmihaiP/strudel-samples (auteurs cités) ;
 - effets fabriqués ici (bruit filtré).
Les boucles, extraits « type chanson », riffs et accords sont des compositions originales écrites dans ce script et
jouées avec ces enregistrements : aucune n'est tirée d'un disque.

Usage : python3 tools/sons-depart.py [dossier de téléchargement]   (défaut : /tmp/sons-depart)
        ONLY=disco_trio,jazz_trio python3 tools/sons-depart.py     (seulement ces sons ; le catalogue garde les autres)
Nécessite numpy, scipy, pyloudnorm (famille French touch), ffmpeg et git (les dépôts sont clonés sans leurs fichiers ; seuls les échantillons utilisés sont
téléchargés).
"""
import json, math, os, random, re, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'samples', 'depart')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/sons-depart'
SR = 44100
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))

REPOS = {
    'piano': ('sfzinstruments/SplendidGrandPiano', 'Splendid Grand Piano (Akai, domaine public)'),
    'rhodes': ('sfzinstruments/jlearman.jRhodes3d', 'jRhodes3d, Jeff Learman (échantillons CC BY 4.0)'),
    'upright': ('sfzinstruments/karoryfer.meatbass', 'Meatbass, Karoryfer Samples (CC0)'),
    'ebass': ('sfzinstruments/karoryfer.growlybass', 'Growlybass, Karoryfer Samples (CC0)'),
    'archtop': ('sfzinstruments/karoryfer.shinyguitar', 'Shinyguitar, Karoryfer Samples (CC0)'),
    'emily': ('sfzinstruments/karoryfer.emilyguitar', 'Emilyguitar, Karoryfer Samples (CC0)'),
    'gretsch': ('sfzinstruments/karoryfer.black-and-green-guitars', 'Black And Green Guitars, Karoryfer Samples (CC0)'),
    'bari': ('sfzinstruments/karoryfer.bear-sax', 'Bear Sax, Karoryfer Samples (CC0)'),
    'virt': ('sfzinstruments/virtuosity_drums', 'Virtuosity Drums (CC0)'),
    'rusty': ('sfzinstruments/karoryfer.big-rusty-drums', 'Big Rusty Drums, Karoryfer Samples (CC0)'),
    'swirly': ('sfzinstruments/karoryfer.swirly-drums', 'Swirly Drums, Karoryfer Samples (CC0)'),
    'cajon': ('sfzinstruments/karoryfer.gogodze-phu-vol-i', 'Gogodze Phu Vol. I, Karoryfer Samples (CC0)'),
    'voix': ('vladmihaiP/strudel-samples', 'Voix CC0 de Freesound (vladmihaiP/strudel-samples)'),
}

# ---------------------------------------------------------------------------------------------------------------
# Téléchargement et lecture
# ---------------------------------------------------------------------------------------------------------------
_trees = {}


def repo_dir(key):
    d = os.path.join(CACHE, key)
    if not os.path.isdir(os.path.join(d, '.git')):
        os.makedirs(CACHE, exist_ok=True)
        subprocess.run(['git', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout',
                        'https://github.com/' + REPOS[key][0], d], check=True)
    return d


def tree(key):
    if key not in _trees:
        out = subprocess.run(['git', '-C', repo_dir(key), 'ls-tree', '-r', '--name-only', 'HEAD'],
                             check=True, capture_output=True, text=True).stdout
        _trees[key] = [l for l in out.splitlines() if re.search(r'\.(wav|flac)$', l, re.I)]
    return _trees[key]


_cache = {}


def load(key, path):
    k = (key, path)
    if k in _cache:
        return _cache[k]
    d = repo_dir(key)
    f = os.path.join(d, path)
    if not os.path.exists(f):
        subprocess.run(['git', '-C', d, 'checkout', 'HEAD', '--', path], check=True, capture_output=True)
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    _cache[k] = a
    return a


PC = {'c': 0, 'c#': 1, 'db': 1, 'd': 2, 'd#': 3, 'eb': 3, 'e': 4, 'f': 5, 'f#': 6, 'gb': 6, 'g': 7, 'g#': 8,
      'ab': 8, 'a': 9, 'a#': 10, 'bb': 10, 'b': 11}


def note_midi(name, octave_base=-1):
    m = re.match(r'([a-gA-G](?:#|b)?)(-?\d)$', name)
    return (int(m.group(2)) - octave_base) * 12 + PC[m.group(1).lower()]


# ---------------------------------------------------------------------------------------------------------------
# Instruments à notes : (midi, couche, chemin) lus dans les noms de fichiers
# ---------------------------------------------------------------------------------------------------------------
class Sampler:
    def __init__(self, key, rx, layers, octave_base=-1, release=0.25, gain=1.0, fixed_len=None, tune=0.0):
        """rx : expression avec les groupes note, layer (et rr) ; layers : couches de la plus douce à la plus forte."""
        self.key, self.release, self.gain, self.fixed_len, self.tune = key, release, gain, fixed_len, tune
        self.zones = {}  # couche -> midi -> [chemins]
        for p in tree(key):
            m = re.search(rx, p)
            if not m:
                continue
            lay = m.group('layer')
            if lay not in layers:
                continue
            midi = note_midi(m.group('note'), octave_base)
            self.zones.setdefault(layers.index(lay), {}).setdefault(midi, []).append(p)
        assert self.zones, key
        self.rr = 0

    def note(self, midi, vel=0.8, dur=1.0):
        lays = sorted(self.zones)
        lay = lays[min(len(lays) - 1, int(vel * len(lays)))]
        keys = np.array(sorted(self.zones[lay]))
        center = int(keys[np.argmin(np.abs(keys - midi) + (keys < midi) * 0.1)])
        paths = self.zones[lay][center]
        self.rr += 1
        a = load(self.key, paths[self.rr % len(paths)])
        ratio = 2 ** ((midi - center - self.tune) / 12)
        n = int(min(len(a) / ratio, (dur + self.release) * SR))
        if abs(ratio - 1) > 1e-4:
            x = np.arange(n) * ratio
            a = np.stack([np.interp(x, np.arange(len(a)), a[:, c]) for c in (0, 1)], 1)
        else:
            a = a[:n].copy()
        hold = int(dur * SR)
        if hold < len(a):  # relâchement
            r = len(a) - hold
            a[hold:] *= np.exp(-np.arange(r) / (self.release * SR / 5))[:, None]
        g = self.gain * (0.55 + 0.45 * vel)
        return a * g


class Kit:
    """Batterie : nom -> (dépôt, expression des fichiers de la pièce, gain). Couche choisie selon la force."""

    def __init__(self, pieces):
        self.pieces = {}
        for name, (key, rx, gain) in pieces.items():
            files = [p for p in tree(key) if re.search(rx, p)]
            assert files, (name, rx)

            def vl(p):
                m = re.search(r'_vl(\d+)', p)
                return int(m.group(1)) if m else 1
            levels = sorted({vl(p) for p in files})
            self.pieces[name] = (key, {lv: [p for p in files if vl(p) == lv] for lv in levels}, gain)
        self.rr = 0

    def hit(self, name, vel=0.8):
        key, levels, gain = self.pieces[name]
        lv = sorted(levels)
        pick = lv[min(len(lv) - 1, int(vel * len(lv)))]
        self.rr += 1
        paths = levels[pick]
        return load(key, paths[self.rr % len(paths)]) * gain * (0.4 + 0.6 * vel)


def mk_instruments():
    I = {}
    I['piano'] = Sampler('piano', r'Samples/(?P<layer>PP|Mp|Mf|FF) (?P<note>[A-G]#?-?\d)\.flac', ['PP', 'Mp', 'Mf', 'FF'],
                         octave_base=-2, release=0.35, gain=0.9)
    I['rhodes'] = Sampler('rhodes', r'jRhodes3d-st/A_\d+__(?P<note>[A-G]#?\d)_(?P<layer>\d)-ST\.flac', ['1', '2', '3', '4', '5'],
                          release=0.3, gain=1.1)
    I['upright'] = Sampler('upright', r'Samples/pizz/(?P<note>[a-g]b?\d)_(?P<layer>vl\d)_rr\d\.wav', ['vl1', 'vl2', 'vl3', 'vl4'],
                           release=0.12, gain=1.3)
    I['arco'] = Sampler('upright', r'Samples/arco/(?P<note>[a-g]b?\d)_(?P<layer>vl\d)_down\.wav', ['vl2', 'vl3', 'vl4'],
                        release=0.3, gain=1.1)
    I['ebass'] = Sampler('ebass', r'sustain/(?P<note>[a-g]b?\d)_(?P<layer>pp|p|f|ff)_rr\d\.wav', ['pp', 'p', 'f', 'ff'], octave_base=0,
                         release=0.08, gain=1.2)
    I['ebass_stac'] = Sampler('ebass', r'staccato/(?P<note>[a-g]b?\d)_(?P<layer>staccato)_rr\d\.wav', ['staccato'], octave_base=0, tune=0.4,  # attaque un peu haute (mesuré)
                              release=0.05, gain=1.2)
    I['acoustic'] = Sampler('archtop', r'Samples/acoustic/(?P<note>[a-g]b?\d)_(?P<layer>vl\d)_rr\d_1\.wav',
                            ['vl1', 'vl2', 'vl3', 'vl4'], release=0.25, gain=1.0)
    I['archtop'] = Sampler('archtop', r'Samples/electric/(?P<note>[a-g]b?\d)_(?P<layer>vl\d)_rr\d_2\.wav',
                           ['vl1', 'vl2', 'vl3', 'vl4'], release=0.2, gain=1.0)
    I['emily'] = Sampler('emily', r'notes/(?P<note>[a-g]b?\d)_(?P<layer>p|mp|mf|f)_rr\d\.wav', ['p', 'mp', 'mf', 'f'],
                         release=0.08, gain=0.9)
    I['gretsch'] = Sampler('gretsch', r'Samples/green/ord/twang_(?P<note>[a-g]b?\d)_(?P<layer>p|mf|f)_rr\d\.wav',
                           ['p', 'mf', 'f'], octave_base=0, tune=0.12, release=0.2, gain=1.0)
    I['bari'] = Sampler('bari', r'Samples/(?P<note>[a-g]b?\d)_(?P<layer>vl\d)_rr\d\.wav', ['vl1', 'vl2', 'vl3', 'vl4'], octave_base=-2, tune=0.25,
                        release=0.12, gain=1.0)
    return I


def mk_kit():
    V = r'virtuosity_drums/'
    return Kit({
        # Virtuosity (micro « mid ») : la batterie de club
        'kick': ('virt', r'Samples/mid/kick/mid_kick_snon_vl', 1.3),
        'kick_close': ('virt', r'Samples/kickmic/kick/kickmic_kick_snoff_vl', 1.0),
        'snare': ('virt', r'Samples/mid/snare/mid_snare_center_vl', 1.0),
        'rim': ('virt', r'Samples/mid/snare/mid_snare_rimshot_vl', 0.9),
        'xstick': ('virt', r'Samples/mid/snare/mid_snare_crossstick_vl', 1.0),
        'ghost': ('virt', r'Samples/mid/snare/mid_snare_offcenter_vl[1-6]\.flac', 0.7),
        'hh': ('virt', r'Samples/mid/hh/mid_hh_closed_vl', 0.8),
        'hh_half': ('virt', r'Samples/mid/hh/mid_hh_half_vl', 0.8),
        'hh_open': ('virt', r'Samples/mid/hh/mid_hh_open_vl', 0.8),
        'hh_pedal': ('virt', r'Samples/mid/hh/mid_hh_pedal_vl', 0.8),
        'ride': ('virt', r'Samples/mid/flatride/mid_flatride_ride_vl', 0.8),
        'bell': ('virt', r'Samples/mid/ride/mid_ride_bell_vl', 0.7),
        'crash': ('virt', r'Samples/mid/crash/mid_crash_crash_vl', 0.8),
        'tom_hi': ('virt', r'Samples/mid/htom/mid_htom_center_vl', 1.0),
        'tom_lo': ('virt', r'Samples/mid/ltom/mid_ltom_center_vl', 1.0),
        # Big Rusty : grosse batterie rock, balais
        'rk_kick': ('rusty', r'Samples/kick_24/kick/kick/k_vl', 1.2),
        'rk_snare': ('rusty', r'Samples/snare_14/center/top/', 1.0),
        'br_snare': ('rusty', r'Samples/snare_14/brush/top/', 1.4),
        'br_hat': ('rusty', r'Samples/hihat_14/tc_brush/oh/', 1.2),
        'br_ride': ('rusty', r'Samples/ride_22/brush/oh/', 1.2),
        'china': ('rusty', r'Samples/china_18/cn/oh/', 0.8),
        'rk_crash': ('rusty', r'Samples/crash_17/cr/oh/', 0.8),
        # Swirly : percussions
        'cowbell': ('swirly', r'Samples/cowbell/cowbell_vl', 0.6),
        'bongo_hi': ('swirly', r'Samples/hbongo/hbongo_vl', 0.9),
        'bongo_lo': ('swirly', r'Samples/lbongo/lbongo_vl', 0.9),
        'djembe': ('swirly', r'Samples/djembe/djembe_vl', 0.9),
        'darbouka': ('swirly', r'Samples/darbouka/darbouka_vl', 0.9),
        'tight': ('swirly', r'Samples/hat_tight/hh_tight_vl', 0.8),
        # Cajón (Gogodze)
        'cajon_bass': ('cajon', r'Samples/cajon/cnd/cajon_sl1_vl', 1.3),
        'cajon_slap': ('cajon', r'Samples/cajon/cnd/cajon_sl5_vl', 1.1),
    })


# ---------------------------------------------------------------------------------------------------------------
# Mixage : pistes posées au temps, réverbe légère, normalisation
# ---------------------------------------------------------------------------------------------------------------
class Mix:
    def __init__(self, bpm, bars, beats=4, swing=0.0, tail=0.0):
        self.bpm, self.bars, self.beats, self.swing = bpm, bars, beats, swing
        self.len = bars * beats * 60 / bpm
        self.buf = np.zeros((int((self.len + tail + 6) * SR), 2), np.float32)
        self.tail = tail

    def t(self, beat):
        """Temps (s) d'un temps donné en noires ; le swing retarde les croches du contretemps."""
        b = beat
        frac = b % 1
        if self.swing and abs(frac - 0.5) < 1e-6:
            b += self.swing / 6  # 0 = droit, 1 = ternaire
        return b * 60 / self.bpm

    def add(self, a, beat, gain=1.0, pan=0.0, human=0.004):
        s = int((self.t(beat) + random.uniform(0, human)) * SR)
        if s >= len(self.buf):
            return
        a = a[: len(self.buf) - s]
        l, r = math.cos((pan + 1) * math.pi / 4) * 1.414, math.sin((pan + 1) * math.pi / 4) * 1.414
        self.buf[s:s + len(a), 0] += a[:, 0] * gain * l
        self.buf[s:s + len(a), 1] += a[:, 1] * gain * r

    def render(self, room=0.12, loop=True, lofi=False, peak=0.85):
        a = self.buf
        if room:
            a = a + room * reverb(a)
        n = int((self.len + self.tail) * SR)
        if loop and not self.tail:
            # boucle : la queue qui dépasse revient au début, pour une boucle sans trou
            out = a[:n].copy()
            rest = a[n:]
            k = min(len(rest), n)
            out[:k] += rest[:k]
        else:
            out = trim_tail(a[:max(n, 1)] if not self.tail else a[:n])
        if lofi:
            out = lowpass(out, 5500)
            out = out + 0.004 * np.random.randn(*out.shape).astype(np.float32) * np.abs(out).mean()
        return normalize(out, peak)


def reverb(a, dur=1.4):
    n = int(dur * SR)
    rng = np.random.default_rng(7)
    ir = rng.standard_normal((n, 2)).astype(np.float32) * np.exp(-np.arange(n) / (0.25 * SR))[:, None]
    ir[: int(0.01 * SR)] = 0
    ir = lowpass(ir, 6000)
    ir /= np.sqrt((ir ** 2).sum(0))
    L = 1 << int(math.ceil(math.log2(len(a) + n)))
    out = np.stack([np.fft.irfft(np.fft.rfft(a[:, c], L) * np.fft.rfft(ir[:, c], L), L)[: len(a)] for c in (0, 1)], 1)
    return out.astype(np.float32) * 0.5


def lowpass(a, f):
    """Passe-bas 12 dB/octave, appliqué dans le domaine fréquentiel (rapide pour quelques secondes de son)."""
    a = a.astype(np.float32)
    L = len(a)
    fr = np.fft.rfftfreq(L, 1 / SR)
    h = 1 / np.sqrt(1 + (fr / f) ** 4)
    return np.fft.irfft(np.fft.rfft(a, axis=0) * h[:, None], L, axis=0).astype(np.float32)


def highpass(a, f):
    return a - lowpass(a, f)


def normalize(a, peak=0.85):
    m = float(np.abs(a).max())
    return a * (peak / m) if m > 0 else a


def trim_tail(a, thr=10 ** (-60 / 20)):
    e = np.abs(a).max(1)
    idx = np.nonzero(e > thr * e.max())[0]
    end = min(len(a), (idx[-1] if len(idx) else len(a)) + int(0.05 * SR))
    a = a[:end].copy()
    f = min(len(a), int(0.03 * SR))
    a[-f:] *= np.linspace(1, 0, f)[:, None]
    return a


def trim_head(a, thr=10 ** (-50 / 20)):
    e = np.abs(a).max(1)
    idx = np.nonzero(e > thr * e.max())[0]
    return a[max(0, (idx[0] if len(idx) else 0) - int(0.002 * SR)):]


# ---------------------------------------------------------------------------------------------------------------
# Écriture musicale
# ---------------------------------------------------------------------------------------------------------------
NN = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8,
      'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def n(s):
    """'C4' -> 60."""
    m = re.match(r'([A-G](?:#|b)?)(-?\d)$', s)
    return (int(m.group(2)) + 1) * 12 + NN[m.group(1)]


def ch(s):
    """'C4 E4 G4' -> [60, 64, 67]."""
    return [n(x) for x in s.split()]


def drums(mix, kit, pattern, bars=None, vel=0.8, gain=1.0, steps=16):
    """pattern : {pièce: 'x...X...' (une case par double croche ; x normal, X accent, g fantôme)}."""
    bars = bars or mix.bars
    per = mix.beats * 4 if steps == 16 else steps
    for bar in range(bars):
        for piece, line in pattern.items():
            line = line.replace(' ', '')
            for i, c in enumerate(line):
                if c in '.-':
                    continue
                v = {'x': vel, 'X': min(1, vel + 0.2), 'g': 0.25, 'o': vel * 0.6}.get(c, vel)
                beat = bar * mix.beats + i * mix.beats / len(line)
                pan = {'hh': 0.25, 'hh_open': 0.25, 'hh_half': 0.25, 'ride': -0.3, 'bell': -0.3, 'tight': 0.3,
                       'br_hat': 0.25, 'br_ride': -0.3, 'cowbell': 0.4, 'bongo_hi': -0.35, 'bongo_lo': 0.35,
                       'tom_hi': -0.2, 'tom_lo': 0.25}.get(piece, 0)
                mix.add(kit.hit(piece, v), beat, gain, pan)


def play(mix, inst, notes, gain=1.0, pan=0.0, vel=0.75):
    """notes : [(temps, midi ou [midis], durée en temps, force?)]."""
    for ev in notes:
        beat, m, d = ev[:3]
        v = ev[3] if len(ev) > 3 else vel
        for k, mm in enumerate(m if isinstance(m, list) else [m]):
            a = inst.note(mm, v, d * 60 / mix.bpm)
            mix.add(a, beat + k * 0.0, gain, pan)


def strum(mix, inst, beat, notes, dur, down=True, vel=0.7, spread=0.018, gain=1.0, pan=0.0):
    order = notes if down else list(reversed(notes))
    for k, m in enumerate(order):
        a = inst.note(m, vel * (1 - 0.04 * k), dur * 60 / mix.bpm)
        s = beat + k * spread * mix.bpm / 60
        mix.add(a, s, gain, pan, human=0.002)


def walk(chords, octave_notes):
    """Basse marchante : une noire par temps ; chords = [(midi fondamentale, [3 notes d'approche])]."""
    out = []
    for i, (root, rest) in enumerate(chords):
        for k, m in enumerate([root] + rest):
            out.append((i * 4 + k, m, 0.95, 0.7 if k else 0.85))
    return out


# ---------------------------------------------------------------------------------------------------------------
# Catalogue : chaque son = (id, nom, famille, fonction qui rend le son, infos)
# ---------------------------------------------------------------------------------------------------------------
SOUNDS = []


def sound(sid, name, fam, bpm=None, bars=None, key=None, kind='loop', src=(), meter=None):
    def deco(fn):
        SOUNDS.append(dict(id=sid, name=name, fam=fam, bpm=bpm, bars=bars, key=key, kind=kind, src=list(src), fn=fn, meter=meter))
        return fn
    return deco


I = K = None

# --- Batterie, coups seuls (24) --------------------------------------------------------------------------------
ONESHOTS = [
    ('gc_club', 'Grosse caisse club', 'kick', 0.85, 'virt'), ('gc_seche', 'Grosse caisse sèche', 'kick_close', 0.9, 'virt'),
    ('gc_rock', 'Grosse caisse rock', 'rk_kick', 0.9, 'rusty'), ('cc_claire', 'Caisse claire', 'snare', 0.8, 'virt'),
    ('cc_rimshot', 'Caisse claire rimshot', 'rim', 0.9, 'virt'), ('cc_rock', 'Caisse claire rock', 'rk_snare', 0.95, 'rusty'),
    ('cc_balai', 'Caisse claire aux balais', 'br_snare', 0.8, 'rusty'), ('cross_stick', 'Cross-stick', 'xstick', 0.8, 'virt'),
    ('charley_ferme', 'Charley fermé', 'hh', 0.7, 'virt'), ('charley_mi', 'Charley mi-ouvert', 'hh_half', 0.7, 'virt'),
    ('charley_ouvert', 'Charley ouvert', 'hh_open', 0.8, 'virt'), ('charley_pied', 'Charley au pied', 'hh_pedal', 0.8, 'virt'),
    ('ride', 'Ride', 'ride', 0.7, 'virt'), ('ride_cloche', 'Cloche de ride', 'bell', 0.8, 'virt'),
    ('crash', 'Crash', 'crash', 0.85, 'virt'), ('china', 'China', 'china', 0.85, 'rusty'),
    ('tom_aigu', 'Tom aigu', 'tom_hi', 0.8, 'virt'), ('tom_grave', 'Tom grave', 'tom_lo', 0.8, 'virt'),
    ('cowbell', 'Cloche (cowbell)', 'cowbell', 0.8, 'swirly'), ('bongo_aigu', 'Bongo aigu', 'bongo_hi', 0.8, 'swirly'),
    ('bongo_grave', 'Bongo grave', 'bongo_lo', 0.8, 'swirly'), ('djembe', 'Djembé', 'djembe', 0.85, 'swirly'),
    ('cajon_basse', 'Cajón, basse', 'cajon_bass', 0.85, 'cajon'), ('cajon_slap', 'Cajón, slap', 'cajon_slap', 0.85, 'cajon'),
]
for sid, nm, piece, v, src in ONESHOTS:
    def _f(piece=piece, v=v):
        a = trim_tail(trim_head(K.hit(piece, v)))[: int(4 * SR)].copy()
        f = int(0.4 * SR)
        if len(a) >= 4 * SR - 1:  # cymbale coupée à 4 s : fondu
            a[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
        return normalize(a)
    sound(sid, nm, 'batterie', kind='oneshot', src=[src])(_f)

# --- Batterie, boucles (12) ---------------------------------------------------------------------------------------


@sound('bt_disco', 'Batterie disco', 'boucles-batterie', 120, 2, src=['virt'])
def _():
    m = Mix(120, 2)
    drums(m, K, {'kick': 'x...x...x...x...', 'snare': '....x.......x...', 'hh': 'x.x.x.x.x.x.x.x.',
                 'hh_open': '..x...x...x...x.'})
    return m.render(0.1)


@sound('bt_house', 'Batterie house', 'boucles-batterie', 124, 2, src=['virt', 'swirly'])
def _():
    m = Mix(124, 2)
    drums(m, K, {'kick': 'X...x...X...x...', 'rim': '....x.......x...', 'hh_open': '..x...x...x...x.',
                 'tight': 'xxxxxxxxxxxxxxxx', 'cowbell': '...........x....'}, vel=0.75)
    return m.render(0.08)


@sound('bt_funk', 'Batterie funk', 'boucles-batterie', 100, 2, src=['virt'])
def _():
    m = Mix(100, 2)
    drums(m, K, {'kick': 'x.x....x..x..x..', 'snare': '....X..g.g..X..g', 'hh': 'xxxxxxxxxxxxxx.x',
                 'hh_open': '..............x.'}, vel=0.8)
    return m.render(0.08)


@sound('bt_breakbeat', 'Breakbeat', 'boucles-batterie', 96, 2, src=['virt'])
def _():
    m = Mix(96, 2)
    drums(m, K, {'kick': 'x.x.......x..x..', 'snare': '....X..g.g..X...', 'hh': 'x.x.x.x.x.x.x.x.',
                 'crash': 'x...............'}, bars=1)
    drums(m, K, {'kick': 'x.x.......x.....', 'snare': '....X..g.g..X.xg', 'hh': 'x.x.x.x.x.x.x.o.'}, bars=1)
    m.bars = 2
    return m.render(0.12)


@sound('bt_boombap', 'Boom bap poussiéreux', 'boucles-batterie', 88, 2, src=['virt'])
def _():
    m = Mix(88, 2, swing=0.35)
    drums(m, K, {'kick': 'x......x.xx.....', 'snare': '....X.......X...', 'hh': 'x.x.x.x.x.x.x.x.'}, vel=0.85)
    return m.render(0.1, lofi=True)


@sound('bt_rock', 'Batterie rock', 'boucles-batterie', 112, 2, src=['rusty', 'virt'])
def _():
    m = Mix(112, 2)
    drums(m, K, {'rk_kick': 'x.....x.x.......', 'rk_snare': '....X.......X...', 'hh_half': 'x.x.x.x.x.x.x.x.'}, vel=0.85)
    return m.render(0.18)


@sound('bt_shuffle', 'Shuffle blues', 'boucles-batterie', 90, 2, src=['virt'])
def _():
    m = Mix(90, 2, swing=1.0)
    drums(m, K, {'kick': 'x.....x.x.......', 'snare': '....X.......X...', 'ride': 'x.x.x.x.x.x.x.x.'}, vel=0.75)
    return m.render(0.12)


@sound('bt_jazz_balais', 'Jazz aux balais', 'boucles-batterie', 140, 2, src=['rusty'])
def _():
    m = Mix(140, 2, swing=1.0)
    drums(m, K, {'br_ride': 'x...x.x.x...x.x.', 'br_snare': '....x.......x...', 'br_hat': '....x.......x...'}, vel=0.7)
    return m.render(0.15)


@sound('bt_bossa', 'Bossa nova', 'boucles-batterie', 132, 2, src=['virt'])
def _():
    m = Mix(132, 2)
    drums(m, K, {'kick': 'x..xx..xx..xx..x', 'xstick': 'x..x..x...x..x..', 'hh': 'xxxxxxxxxxxxxxxx'}, vel=0.6, bars=2)
    return m.render(0.1)


@sound('bt_reggae', 'Reggae one drop', 'boucles-batterie', 76, 2, src=['virt'])
def _():
    m = Mix(76, 2, swing=0.6)
    drums(m, K, {'kick': '........x.......', 'rim': '........x.......', 'hh': 'x.x.x.x.x.x.x.x.'}, vel=0.75)
    return m.render(0.12)


@sound('bt_ballade', 'Ballade', 'boucles-batterie', 72, 2, src=['virt'])
def _():
    m = Mix(72, 2)
    drums(m, K, {'kick': 'x.......x.x.....', 'xstick': '....x.......x...', 'hh': 'x.x.x.x.x.x.x.x.'}, vel=0.55)
    return m.render(0.2)


@sound('bt_cajon', 'Cajón folk', 'boucles-batterie', 100, 2, src=['cajon', 'swirly'])
def _():
    m = Mix(100, 2)
    drums(m, K, {'cajon_bass': 'x.....x.x.......', 'cajon_slap': '....x..g....x..g', 'tight': '..x...x...x...x.'}, vel=0.8)
    return m.render(0.1)


# --- Extraits type chanson (12) : compositions originales, plusieurs instruments -------------------------------
def ii_v_i_comp(m, piano, bar0, chords, vel=0.55):
    # accords « Charleston » : temps 1 et le « et » du 2
    for i, c in enumerate(chords):
        play(m, piano, [(bar0 * 4 + i * 4, c, 1.2, vel), (bar0 * 4 + i * 4 + 1.5, c, 0.8, vel - 0.1)], gain=0.8)


@sound('ch_jazz_trio', 'Jazz trio (Fa majeur)', 'extraits', 140, 4, 'Fa', src=['piano', 'upright', 'rusty'])
def _():
    m = Mix(140, 4, swing=1.0)
    chords = [ch('A3 C4 E4 G4'), ch('C4 Eb4 G4 Bb4'), ch('A3 C4 D4 F#4'), ch('Bb3 D4 F4 A4')]  # Fmaj7 Cm7(F7) D7 Gm7…
    chords = [ch('E3 A3 C4 G4'), ch('Eb3 A3 C4 F4'), ch('F3 A3 D4 G4'), ch('E3 G3 C4 D4')]  # Fmaj7 F7 Bbmaj7 C9
    ii_v_i_comp(m, I['piano'], 0, chords)
    play(m, I['upright'], walk([(n('F2'), [n('G2'), n('A2'), n('Ab2')]), (n('F2'), [n('A2'), n('C3'), n('B2')]),
                                (n('Bb1'), [n('D2'), n('F2'), n('D2')]), (n('C2'), [n('E2'), n('G2'), n('E2')])], None))
    drums(m, K, {'br_ride': 'x...x.x.x...x.x.', 'br_hat': '....x.......x...', 'br_snare': '..........g.....'}, vel=0.65)
    return m.render(0.18)


@sound('ch_jazz_ballade', 'Ballade jazz (Ré♭)', 'extraits', 66, 4, 'Ré♭', src=['piano', 'upright', 'rusty'])
def _():
    m = Mix(66, 4)
    P = I['piano']
    for i, (bass, c) in enumerate([('Db2', 'F3 Ab3 C4 Eb4'), ('Bb1', 'Ab3 Db4 F4 G4'), ('Eb2', 'Gb3 Bb3 Db4 F4'), ('Ab1', 'Gb3 C4 Eb4 F4')]):
        strum(m, P, i * 4, ch(c), 3.8, vel=0.4, spread=0.03, gain=0.85)
        play(m, I['upright'], [(i * 4, n(bass), 2, 0.7), (i * 4 + 2, n(bass) + 7, 1.8, 0.6)])
    mel = [(0.5, 'F5', 1), (1.5, 'Eb5', 0.5), (2, 'Db5', 1.5), (4.5, 'C5', 1), (5.5, 'Db5', 0.5), (6, 'F5', 2),
           (8.5, 'Ab5', 1), (9.5, 'Gb5', 0.5), (10, 'F5', 1), (11, 'Db5', 1), (12, 'Eb5', 3.5)]
    play(m, P, [(b, n(x), d, 0.55) for b, x, d in mel], gain=0.9, pan=0.1)
    drums(m, K, {'br_snare': 'x...x...x...x...', 'br_hat': '....x.......x...'}, vel=0.45)
    return m.render(0.25, loop=False)


@sound('ch_swing_sax', 'Swing au sax baryton (Si♭)', 'extraits', 160, 4, 'Si♭', src=['bari', 'upright', 'virt', 'piano'])
def _():
    m = Mix(160, 4, swing=1.0)
    riff = [(0, 'Bb2', 0.5), (0.5, 'D3', 0.5), (1, 'F3', 0.5), (1.5, 'G3', 1), (3, 'Ab3', 0.5), (3.5, 'G3', 0.5),
            (4, 'F3', 1.5), (6, 'D3', 0.5), (6.5, 'F3', 1.5)]
    for rep in (0, 8):
        play(m, I['bari'], [(b + rep, n(x), d, 0.75) for b, x, d in riff], gain=0.9, pan=-0.15)
    play(m, I['upright'], walk([(n('Bb1'), [n('D2'), n('F2'), n('E2')]), (n('Eb2'), [n('G2'), n('Bb2'), n('B2')]),
                                (n('Bb1'), [n('D2'), n('F2'), n('Ab2')]), (n('F2'), [n('Eb2'), n('D2'), n('C2')])], None))
    drums(m, K, {'ride': 'x...x.x.x...x.x.', 'hh_pedal': '....x.......x...', 'kick': 'x.......x.......'}, vel=0.6)
    for i, c in enumerate(['D3 Ab3 C4', 'Db3 G3 Bb3', 'D3 Ab3 C4', 'Eb3 A3 C4']):
        play(m, I['piano'], [(i * 4 + 1.5, ch(c), 0.4, 0.5), (i * 4 + 3, ch(c), 0.4, 0.45)], gain=0.6, pan=0.25)
    return m.render(0.15)


@sound('ch_disco', 'Disco (La mineur)', 'extraits', 120, 4, 'La mineur', src=['ebass', 'archtop', 'piano', 'virt'])
def _():
    m = Mix(120, 4)
    drums(m, K, {'kick': 'x...x...x...x...', 'snare': '....x.......x...', 'hh': 'x.x.x.x.x.x.x.x.', 'hh_open': '..x...x...x...x.'}, vel=0.8)
    prog = [('A1', 'A3 C4 E4 G4'), ('D2', 'A3 C4 D4 F#4'), ('F1', 'A3 C4 E4 F4'), ('E1', 'G#3 B3 D4 E4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, I['ebass_stac'], [(i * 4 + k * 0.5, r + (12 if k % 2 else 0), 0.4, 0.8) for k in range(8)], gain=1.0)
        # guitare « chicken scratch » : doubles croches étouffées sur la note haute de l'accord
        for k in range(16):
            if k % 4 in (1, 2, 3) or k % 8 == 6:
                strum(m, I['archtop'], i * 4 + k * 0.25, ch(c)[-2:], 0.12, vel=0.5 if k % 2 else 0.65, spread=0.006, gain=0.5, pan=0.4)
        play(m, I['piano'], [(i * 4 + 0.5, ch(c), 0.3, 0.7), (i * 4 + 2.5, ch(c), 0.3, 0.6)], gain=0.7, pan=-0.3)
    return m.render(0.1)


@sound('ch_disco_rhodes', 'Disco filtrée au Rhodes (Ré mineur)', 'extraits', 118, 4, 'Ré mineur', src=['rhodes', 'ebass', 'virt'])
def _():
    m = Mix(118, 4)
    drums(m, K, {'kick': 'x...x...x...x...', 'rim': '....x.......x...', 'hh_open': '..x...x...x...x.', 'tight': 'xxxxxxxxxxxxxxxx'}, vel=0.75)
    prog = [('D2', 'F3 A3 C4 E4'), ('G1', 'F3 A3 B3 E4'), ('C2', 'E3 G3 Bb3 D4'), ('A1', 'E3 G3 C#4 F4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, I['ebass_stac'], [(i * 4 + k * 0.5, r + (12 if k % 2 else 0), 0.35, 0.8) for k in range(8)])
        play(m, I['rhodes'], [(i * 4 + x, ch(c), 0.45, 0.65) for x in (0, 0.75, 1.5, 2.5, 3.25)], gain=0.8)
    a = m.render(0.12)
    return normalize(lowpass(a, 1800) * 0.8 + highpass(a, 1800) * 0.25)


@sound('ch_soul', 'Soul au Rhodes (Mi♭)', 'extraits', 92, 4, 'Mi♭', src=['rhodes', 'ebass', 'virt'])
def _():
    m = Mix(92, 4, swing=0.3)
    drums(m, K, {'kick': 'x......x..x.....', 'snare': '....X.......X..g', 'hh': 'x.x.x.x.x.x.x.x.'}, vel=0.7)
    prog = [('Eb2', 'G3 Bb3 D4 F4'), ('C2', 'G3 Bb3 Eb4 F4'), ('Ab1', 'G3 C4 Eb4 F4'), ('Bb1', 'Ab3 C4 D4 F4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, I['rhodes'], [(i * 4, ch(c), 1.4, 0.55), (i * 4 + 1.75, ch(c), 0.4, 0.45), (i * 4 + 2.5, ch(c), 1.3, 0.5)])
        play(m, I['ebass'], [(i * 4, r, 1.4, 0.75), (i * 4 + 1.75, r + 7, 0.25, 0.55), (i * 4 + 2.5, r + 12, 0.5, 0.6), (i * 4 + 3.25, r + 10, 0.6, 0.6)])
    return m.render(0.15)


@sound('ch_funk', 'Funk (Mi mineur)', 'extraits', 104, 2, 'Mi mineur', src=['gretsch', 'ebass', 'virt'])
def _():
    m = Mix(104, 2)
    drums(m, K, {'kick': 'x.x....x..x..x..', 'snare': '....X..g.g..X..g', 'hh': 'xxxxxxxxxxxxxx.x', 'hh_open': '..............x.'}, vel=0.8)
    for bar in range(2):
        b = bar * 4
        play(m, I['ebass_stac'], [(b + 0, n('E1'), 0.3, 0.9), (b + 0.75, n('E2'), 0.2, 0.7), (b + 1.5, n('G1'), 0.3, 0.8),
                                  (b + 2, n('A1'), 0.3, 0.8), (b + 2.75, n('B1'), 0.2, 0.7), (b + 3.5, n('D2'), 0.3, 0.8)])
        for k in range(16):
            if k in (0, 3, 6, 8, 10, 11, 14):
                strum(m, I['gretsch'], b + k * 0.25, ch('D4 G4 B4 E5'), 0.1, vel=0.7 if k in (0, 6, 10) else 0.45, spread=0.005, gain=0.55, pan=0.35)
    return m.render(0.1)


@sound('ch_bossa', 'Bossa (Ré majeur)', 'extraits', 132, 4, 'Ré', src=['archtop', 'upright', 'virt'])
def _():
    m = Mix(132, 4)
    drums(m, K, {'xstick': 'x..x..x...x..x..', 'hh': 'xxxxxxxxxxxxxxxx'}, vel=0.5)
    prog = [('D2', 'F#3 A3 C#4 E4'), ('E2', 'D3 G#3 B3 E4'), ('E2', 'D3 G3 B3 E4'), ('A1', 'C#3 G3 B3 E4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, I['upright'], [(i * 4, r, 1.4, 0.75), (i * 4 + 1.5, r + 7, 0.4, 0.6), (i * 4 + 2, r + 7, 1.8, 0.7)])
        guit = I['acoustic']
        play(m, guit, [(i * 4, r + 12, 0.9, 0.6)], gain=0.6, pan=-0.2)
        for x in (0.5, 1.5, 2.5, 3.0):
            strum(m, guit, i * 4 + x, ch(c), 0.35, vel=0.45, spread=0.01, gain=0.6, pan=-0.2)
    return m.render(0.15)


@sound('ch_blues', 'Blues shuffle (La)', 'extraits', 90, 4, 'La', src=['gretsch', 'ebass', 'virt'])
def _():
    m = Mix(90, 4, swing=1.0)
    drums(m, K, {'kick': 'x.....x.x.......', 'snare': '....X.......X...', 'ride': 'x.x.x.x.x.x.x.x.'}, vel=0.7)
    for i, root in enumerate(['A1', 'D2', 'A1', 'E2']):
        r = n(root)
        for k, off in enumerate([0, 0, 2, 2, 3, 3, 2, 2]):
            play(m, I['gretsch'], [(i * 4 + k * 0.5, [r + 12, r + 19 + off], 0.45, 0.6)], gain=0.55, pan=0.35)
        play(m, I['ebass'], [(i * 4 + k * 0.5, r + [0, 4, 7, 9, 10, 9, 7, 4][k], 0.45, 0.7) for k in range(8)])
    return m.render(0.15)


@sound('ch_folk', 'Folk (Sol majeur)', 'extraits', 100, 4, 'Sol', src=['archtop', 'upright', 'cajon'])
def _():
    m = Mix(100, 4)
    drums(m, K, {'cajon_bass': 'x.......x.......', 'cajon_slap': '....x.......x...'}, vel=0.7)
    shapes = {'G': 'G2 B2 D3 G3 B3 G4', 'D': 'D3 A3 D4 F#4', 'Em': 'E2 B2 E3 G3 B3 E4', 'C': 'C3 E3 G3 C4 E4'}
    for i, c in enumerate(['G', 'D', 'Em', 'C']):
        notes = ch(shapes[c])
        for x, dn in [(0, 1), (1, 1), (1.5, 0), (2.5, 0), (3, 1), (3.5, 0)]:
            strum(m, I['acoustic'], i * 4 + x, notes, 0.6, down=bool(dn), vel=0.6 if dn else 0.45, spread=0.012, gain=0.75)
        play(m, I['upright'], [(i * 4, notes[0] - 12 if notes[0] > 45 else notes[0], 1.8, 0.7), (i * 4 + 2, notes[0] + 7 - 12 if notes[0] > 45 else notes[0] + 7, 1.8, 0.6)])
    return m.render(0.15)


@sound('ch_gospel', 'Piano gospel (Do)', 'extraits', 72, 4, 'Do', src=['piano', 'upright'])
def _():
    m = Mix(72, 4, swing=0.6)
    P = I['piano']
    prog = [('C2', 'E3 G3 C4 E4'), ('A1', 'E3 G3 C4 E4'), ('F1', 'F3 A3 C4 E4'), ('G1', 'F3 G3 B3 D4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, P, [(i * 4, [r, r + 12], 2, 0.7)], gain=0.8)
        play(m, P, [(i * 4 + x, ch(c), 0.6, 0.55) for x in (0, 1, 1.5, 2, 3)], gain=0.75)
        play(m, P, [(i * 4 + 3.5, ch(c)[-1] + 2, 0.4, 0.5)], gain=0.7)
    return m.render(0.22)


@sound('ch_lofi', 'Lo-fi hip-hop (Ré mineur)', 'extraits', 84, 4, 'Ré mineur', src=['rhodes', 'upright', 'virt'])
def _():
    m = Mix(84, 4, swing=0.4)
    drums(m, K, {'kick': 'x......x.x......', 'snare': '....X.......X...', 'hh': 'x.x.x.x.x.x.x.x.'}, vel=0.75)
    prog = [('D2', 'F3 A3 C4 E4'), ('G1', 'F3 A3 B3 D4'), ('Bb1', 'F3 A3 C4 D4'), ('A1', 'G3 C#4 E4 F4')]
    for i, (root, c) in enumerate(prog):
        r = n(root)
        play(m, I['rhodes'], [(i * 4, ch(c), 1.8, 0.45), (i * 4 + 2.5, ch(c), 1.2, 0.4)], gain=0.9)
        play(m, I['upright'], [(i * 4, r, 1.6, 0.75), (i * 4 + 2.5, r + 7, 1.2, 0.6)])
    return m.render(0.15, lofi=True)


# --- Guitare (12) -----------------------------------------------------------------------------------------------
@sound('gt_folk_gratte', 'Grattage folk (Sol, Ré, Mi m, Do)', 'guitare', 100, 4, 'Sol', src=['archtop'])
def _():
    m = Mix(100, 4)
    shapes = ['G2 B2 D3 G3 B3 G4', 'D3 A3 D4 F#4', 'E2 B2 E3 G3 B3 E4', 'C3 E3 G3 C4 E4']
    for i, s in enumerate(shapes):
        for x, dn in [(0, 1), (1, 1), (1.5, 0), (2.5, 0), (3, 1), (3.5, 0)]:
            strum(m, I['acoustic'], i * 4 + x, ch(s), 0.6, down=bool(dn), vel=0.65 if dn else 0.45, spread=0.012)
    return m.render(0.12)


@sound('gt_folk_valse', 'Grattage folk en 3/4 (Do)', 'guitare', 96, 4, 'Do', src=['archtop'], meter='3/4')
def _():
    m = Mix(96, 4, beats=3)
    shapes = ['C3 E3 G3 C4 E4', 'A2 E3 A3 C4 E4', 'F2 C3 F3 A3 C4', 'G2 B2 D3 G3 B3']
    for i, s in enumerate(shapes):
        notes = ch(s)
        play(m, I['acoustic'], [(i * 3, notes[0], 1, 0.7)])
        strum(m, I['acoustic'], i * 3 + 1, notes[1:], 0.9, vel=0.5, spread=0.01)
        strum(m, I['acoustic'], i * 3 + 2, notes[1:], 0.9, vel=0.45, spread=0.01)
    return m.render(0.15)


@sound('gt_picking', 'Picking à la Travis (Do)', 'guitare', 90, 4, 'Do', src=['archtop'])
def _():
    m = Mix(90, 4)
    shapes = [('C3', 'G3', 'E4', 'C4'), ('A2', 'E3', 'C4', 'A3'), ('F2', 'C3', 'A3', 'F3'), ('G2', 'D3', 'B3', 'G3')]
    for i, (b1, b2, t1, t2) in enumerate(shapes):
        seq = [(0, b1), (0.5, t1), (1, b2), (1.5, t2), (2, b1), (2.5, t1), (3, b2), (3.5, t2)]
        play(m, I['acoustic'], [(i * 4 + x, n(p), 0.9 if p in (b1, b2) else 0.6, 0.6) for x, p in seq], gain=0.9)
    return m.render(0.15)


@sound('gt_arpeges_lam', 'Arpèges La m, Fa, Do, Sol', 'guitare', 80, 4, 'La mineur', src=['archtop'])
def _():
    m = Mix(80, 4)
    for i, s in enumerate(['A2 E3 A3 C4 E4', 'F2 C3 F3 A3 C4', 'C3 G3 C4 E4 G4', 'G2 D3 G3 B3 D4']):
        notes = ch(s)
        order = [0, 1, 2, 3, 4, 3, 2, 1]
        play(m, I['acoustic'], [(i * 4 + k * 0.5, notes[o], 1.2, 0.55) for k, o in enumerate(order)], gain=0.9)
    return m.render(0.18)


@sound('gt_arpeges_68', 'Arpèges de ballade en 6/8 (Mi)', 'guitare', 66, 4, 'Mi', src=['archtop'], meter='6/8')
def _():
    m = Mix(198, 4, beats=6)  # un temps = une croche (66 à la noire pointée)
    for i, s in enumerate(['E2 B2 E3 G#3 B3', 'C#3 G#3 C#4 E4 G#4', 'A2 E3 A3 C#4 E4', 'B2 F#3 B3 D#4 F#4']):
        notes = ch(s)
        order = [0, 1, 2, 3, 4, 2]
        play(m, I['acoustic'], [(i * 6 + k, notes[o], 1.5, 0.5) for k, o in enumerate(order)], gain=0.9)
    return m.render(0.2)


@sound('gt_classique', 'Guitare classique en arpèges (Ré mineur)', 'guitare', 76, 4, 'Ré mineur', src=['emily'])
def _():
    m = Mix(76, 4)
    for i, s in enumerate(['D3 A3 D4 F4', 'A2 E3 A3 C#4', 'Bb2 F3 Bb3 D4', 'A2 E3 A3 C#4']):
        notes = ch(s)
        trip = [0, 1, 2, 3, 2, 1] * 2
        play(m, I['emily'], [(i * 4 + k / 3, notes[o], 0.7, 0.5) for k, o in enumerate(trip)], gain=0.9)
    return m.render(0.2)


@sound('gt_funk', 'Guitare funk grattée (Mi9)', 'guitare', 104, 2, 'Mi', src=['gretsch'])
def _():
    m = Mix(104, 2)
    for bar in range(2):
        for k in range(16):
            mute = k not in (0, 6, 10, 14)
            strum(m, I['gretsch'], bar * 4 + k * 0.25, ch('E3 G#3 D4 F#4'), 0.06 if mute else 0.2,
                  down=k % 2 == 0, vel=0.35 if mute else 0.75, spread=0.004)
    return m.render(0.08)


@sound('gt_disco_octaves', 'Octaves disco (La mineur)', 'guitare', 120, 2, 'La mineur', src=['archtop'])
def _():
    m = Mix(120, 2)
    line = ['A3', 'A3', 'C4', 'A3', 'D4', 'A3', 'E4', 'G4'] * 2
    play(m, I['archtop'], [(k * 0.5, [n(x), n(x) + 12], 0.3, 0.65) for k, x in enumerate(line)], gain=0.8)
    return m.render(0.1)


@sound('gt_blues_riff', 'Riff de blues (La)', 'guitare', 92, 2, 'La', src=['gretsch'])
def _():
    m = Mix(92, 2, swing=1.0)
    riff = [(0, 'A2', 0.5), (0.5, 'C3', 0.5), (1, 'C#3', 0.5), (1.5, 'E3', 0.5), (2, 'F#3', 0.5), (2.5, 'E3', 0.5),
            (3, 'C3', 0.5), (3.5, 'A2', 0.5)]
    for rep in (0, 4):
        play(m, I['gretsch'], [(b + rep, n(x), d, 0.7) for b, x, d in riff])
    return m.render(0.12)


@sound('gt_arpeges_electrique', 'Arpèges électriques avec écho (Si mineur)', 'guitare', 110, 4, 'Si mineur', src=['gretsch'])
def _():
    m = Mix(110, 4)
    for i, s in enumerate(['B2 F#3 B3 D4', 'G2 D3 G3 B3', 'D3 A3 D4 F#4', 'A2 E3 A3 C#4']):
        notes = ch(s)
        for k in range(8):
            mm = notes[[0, 2, 1, 3, 2, 1, 3, 2][k]]
            for e, g in ((0, 1), (0.75, 0.4), (1.5, 0.16)):  # écho à la croche pointée
                play(m, I['gretsch'], [(i * 4 + k * 0.5 + e, mm, 0.45, 0.55)], gain=0.8 * g, pan=(-0.3, 0.3, 0)[[0, 0.75, 1.5].index(e)])
    return m.render(0.15)


@sound('gt_note_folk', 'Note de guitare folk (Mi3)', 'guitare', kind='note', key='Mi3', src=['archtop'])
def _():
    return normalize(trim_tail(I['acoustic'].note(n('E3'), 0.7, 3.0)))


@sound('gt_note_electrique', 'Note de guitare électrique (La2)', 'guitare', kind='note', key='La2', src=['gretsch'])
def _():
    return normalize(trim_tail(I['gretsch'].note(n('A2'), 0.7, 3.0)))


# --- Basse (10) -------------------------------------------------------------------------------------------------
@sound('bs_disco', 'Basse disco en octaves (La mineur)', 'basse', 120, 2, 'La mineur', src=['ebass'])
def _():
    m = Mix(120, 2)
    for i, r in enumerate(['A1', 'A1', 'D2', 'E1'] if False else ['A1', 'D2']):
        play(m, I['ebass_stac'], [(i * 4 + k * 0.5, n(r) + (12 if k % 2 else 0), 0.4, 0.85) for k in range(8)])
    return m.render(0.03)


@sound('bs_funk', 'Basse funk (Mi)', 'basse', 104, 2, 'Mi', src=['ebass'])
def _():
    m = Mix(104, 2)
    for bar in range(2):
        b = bar * 4
        play(m, I['ebass_stac'], [(b + 0, n('E1'), 0.3, 0.9), (b + 0.75, n('E2'), 0.2, 0.7), (b + 1.5, n('G1'), 0.3, 0.8),
                                  (b + 2, n('A1'), 0.3, 0.8), (b + 2.75, n('B1'), 0.2, 0.7), (b + 3.5, n('D2'), 0.3, 0.8)])
    return m.render(0.03)


@sound('bs_walking', 'Contrebasse marchante (Fa)', 'basse', 140, 4, 'Fa', src=['upright'])
def _():
    m = Mix(140, 4, swing=1.0)
    play(m, I['upright'], walk([(n('F2'), [n('G2'), n('A2'), n('Ab2')]), (n('G2'), [n('Bb2'), n('D3'), n('Db3')]),
                                (n('C2'), [n('E2'), n('G2'), n('E2')]), (n('F2'), [n('C2'), n('D2'), n('E2')])], None))
    return m.render(0.08)


@sound('bs_reggae', 'Basse reggae (Sol mineur)', 'basse', 76, 2, 'Sol mineur', src=['ebass'])
def _():
    m = Mix(76, 2, swing=0.6)
    for bar, r in enumerate(['G1', 'C2']):
        R = n(r)
        play(m, I['ebass'], [(bar * 4, R, 0.9, 0.8), (bar * 4 + 1.5, R + 3, 0.4, 0.6), (bar * 4 + 2, R + 7, 0.9, 0.7), (bar * 4 + 3.5, R + 5, 0.4, 0.6)])
    return m.render(0.05)


@sound('bs_house', 'Basse house à contretemps (Do mineur)', 'basse', 124, 2, 'Do mineur', src=['ebass'])
def _():
    m = Mix(124, 2)
    for bar, r in enumerate(['C2', 'Ab1']):
        play(m, I['ebass_stac'], [(bar * 4 + k + 0.5, n(r), 0.35, 0.85) for k in range(4)])
    return m.render(0.03)


@sound('bs_ballade', 'Contrebasse de ballade (Ré♭)', 'basse', 66, 2, 'Ré♭', src=['upright'])
def _():
    m = Mix(66, 2)
    play(m, I['upright'], [(0, n('Db2'), 2, 0.7), (2, n('Ab2'), 1.8, 0.6), (4, n('Bb1'), 2, 0.7), (6, n('F2'), 1.8, 0.6)])
    return m.render(0.1)


for sid, nm, inst, note, src in [('bs_note_contrebasse', 'Contrebasse pizzicato (La1)', 'upright', 'A1', 'upright'),
                                 ('bs_note_electrique', 'Basse électrique (Mi1)', 'ebass', 'E1', 'ebass'),
                                 ('bs_note_archet', "Contrebasse à l'archet (Ré2)", 'arco', 'D2', 'upright'),
                                 ('bs_note_courte', 'Basse électrique courte (La1)', 'ebass_stac', 'A1', 'ebass')]:
    def _f(inst=inst, note=note):
        return normalize(trim_tail(I[inst].note(n(note), 0.75, 2.5)))
    sound(sid, nm, 'basse', kind='note', key=note.replace('A', 'La').replace('E', 'Mi').replace('D', 'Ré'), src=[src])(_f)


# --- Accords et stabs (10) ---------------------------------------------------------------------------------------
STABS = [
    ('ac_piano_lam9', 'Piano La m9', 'piano', 'A2 E3 G3 B3 C4', 0.8, 2.0),
    ('ac_piano_do7m', 'Piano Do maj7', 'piano', 'C3 G3 B3 E4', 0.6, 2.5),
    ('ac_piano_house', 'Stab de piano house (Do m7)', 'piano', 'C3 G3 Bb3 Eb4 G4', 0.95, 0.35),
    ('ac_rhodes_rem9', 'Rhodes Ré m9', 'rhodes', 'D3 F3 A3 C4 E4', 0.6, 2.5),
    ('ac_rhodes_fa7m', 'Rhodes Fa maj7', 'rhodes', 'F2 A3 C4 E4', 0.5, 2.5),
    ('ac_rhodes_dom11', 'Rhodes Do m11 (French touch)', 'rhodes', 'C3 Bb3 Eb4 F4 G4', 0.75, 1.0),
    ('ac_guitare_mi9', 'Guitare électrique Mi9', 'gretsch', 'E2 G#3 D4 F#4 B4', 0.7, 1.5),
    ('ac_guitare_sol', 'Guitare folk Sol', 'acoustic', 'G2 B2 D3 G3 B3 G4', 0.7, 2.5),
    ('ac_sax_stab', 'Stab de sax baryton (Si♭7)', 'bari', 'Bb2 F3 Ab3 D4', 0.85, 0.4),
    ('ac_contrebasse_archet', "Quinte à l'archet (Ré)", 'arco', 'D2 A2', 0.7, 2.5),
]
for sid, nm, inst, chord, v, d in STABS:
    def _f(inst=inst, chord=chord, v=v, d=d):
        m = Mix(120, 1, tail=d + 1.5)
        if inst in ('gretsch', 'acoustic'):
            strum(m, I[inst], 0, ch(chord), d * 2, vel=v)
        else:
            play(m, I[inst], [(0, ch(chord), d * 2, v)])
        return m.render(0.15, loop=False)
    sound(sid, nm, 'accords', kind='oneshot', src=[{'acoustic': 'archtop', 'arco': 'upright'}.get(inst, inst)])(_f)


# --- Boucles mélodiques (8) ------------------------------------------------------------------------------------
@sound('ml_piano_house', 'Riff de piano house (Do mineur)', 'melodiques', 124, 2, 'Do mineur', src=['piano'])
def _():
    m = Mix(124, 2)
    c1, c2 = ch('G3 C4 Eb4 G4'), ch('F3 Ab3 C4 F4')
    play(m, I['piano'], [(x, c1, 0.3, 0.9) for x in (0, 0.75, 1.5, 2.5, 3.25)] + [(4 + x, c2, 0.3, 0.9) for x in (0, 0.75, 1.5, 2.5, 3.25)])
    return m.render(0.12)


@sound('ml_piano_jazz', 'Phrase de piano jazz (Fa)', 'melodiques', 140, 2, 'Fa', src=['piano'])
def _():
    m = Mix(140, 2, swing=1.0)
    ph = ['A4', 'C5', 'E5', 'G5', 'F#5', 'F5', 'D5', 'Bb4', 'A4', 'Ab4', 'G4', 'E4', 'F4']
    play(m, I['piano'], [(k * 0.5, n(x), 0.5, 0.6 + 0.1 * (k % 2 == 0)) for k, x in enumerate(ph)], gain=0.9)
    play(m, I['piano'], [(6.5, n('F4'), 1.5, 0.55)])
    return m.render(0.15)


@sound('ml_rhodes_soul', 'Riff de Rhodes soul (Mi♭)', 'melodiques', 92, 2, 'Mi♭', src=['rhodes'])
def _():
    m = Mix(92, 2, swing=0.3)
    ph = [(0, 'Bb4'), (0.5, 'G4'), (1, 'F4'), (1.75, 'Eb4'), (2.5, 'F4'), (3, 'G4'), (4, 'C5'), (4.5, 'Bb4'), (5, 'G4'), (6, 'Bb4'), (6.5, 'Ab4'), (7, 'G4')]
    play(m, I['rhodes'], [(b, n(x), 0.6, 0.6) for b, x in ph])
    return m.render(0.15)


@sound('ml_sax_phrase', 'Phrase de sax baryton (Do mineur)', 'melodiques', 100, 2, 'Do mineur', src=['bari'])
def _():
    m = Mix(100, 2, swing=0.5)
    ph = [(0, 'C3', 0.75), (1, 'Eb3', 0.5), (1.5, 'F3', 0.5), (2, 'G3', 1), (3.5, 'Bb3', 0.5), (4, 'G3', 0.5),
          (4.5, 'F3', 0.5), (5, 'Eb3', 0.5), (5.5, 'C3', 1.5)]
    play(m, I['bari'], [(b, n(x), d, 0.75) for b, x, d in ph])
    return m.render(0.15)


@sound('ml_sax_disco', 'Riff de sax disco (La mineur)', 'melodiques', 120, 2, 'La mineur', src=['bari'])
def _():
    m = Mix(120, 2)
    ph = [(0, 'A2'), (0.5, 'A2'), (1.5, 'C3'), (2, 'D3'), (2.75, 'E3'), (3.5, 'G3'), (4, 'A3'), (4.75, 'G3'), (5.5, 'E3'), (6, 'D3'), (6.5, 'C3')]
    play(m, I['bari'], [(b, n(x), 0.35, 0.85) for b, x in ph])
    return m.render(0.12)


@sound('ml_guitare_lead', 'Phrase de guitare blues (La)', 'melodiques', 92, 2, 'La', src=['gretsch'])
def _():
    m = Mix(92, 2, swing=1.0)
    ph = [(0, 'E4', 0.5), (0.5, 'G4', 0.5), (1, 'A4', 1), (2.5, 'C5', 0.5), (3, 'A4', 0.5), (3.5, 'G4', 0.5),
          (4, 'E4', 1), (5, 'D4', 0.5), (5.5, 'C4', 0.5), (6, 'A3', 2)]
    play(m, I['gretsch'], [(b, n(x), d, 0.7) for b, x, d in ph])
    return m.render(0.15)


@sound('ml_piano_arpege', 'Arpège de piano (Do)', 'melodiques', 80, 2, 'Do', src=['piano'])
def _():
    m = Mix(80, 2)
    for i, s in enumerate(['C3 G3 C4 E4 G4 E4 C4 G3', 'A2 E3 A3 C4 E4 C4 A3 E3']):
        play(m, I['piano'], [(i * 4 + k * 0.5, x, 1.5, 0.5) for k, x in enumerate(ch(s))], gain=0.9)
    return m.render(0.22)


@sound('ml_rhodes_lofi', 'Arpège de Rhodes lo-fi (Ré mineur)', 'melodiques', 84, 2, 'Ré mineur', src=['rhodes'])
def _():
    m = Mix(84, 2, swing=0.4)
    for i, s in enumerate(['D3 A3 C4 E4 F4 E4 C4 A3', 'G2 F3 A3 B3 D4 B3 A3 F3']):
        play(m, I['rhodes'], [(i * 4 + k * 0.5, x, 0.9, 0.45) for k, x in enumerate(ch(s))])
    return m.render(0.15, lofi=True)


# --- Voix (8) ---------------------------------------------------------------------------------------------------
# Puces de la famille Voix dans l'échantillonneur (champ « sous » des sons ; « voix » : femme, homme ou groupe)
VOIX_SOUS = [('phrases', 'Phrases'), ('chops', 'Chops'), ('tenues', 'Oh / Ah'), ('adlibs', 'Adlibs et cris'),
             ('chuchotements', 'Chuchotements'), ('choeurs', 'Chœurs'), ('beatbox', 'Beatbox')]
VOICES = [('vx_hey_grave', '« Hey » grave', 'hey/hey1.wav', 'metrostock99', 'https://freesound.org/people/metrostock99/sounds/345083/', 'adlibs', 'homme'),
          ('vx_hey_dj', '« Hey » de DJ', 'hey/hey2.wav', 'Sadiquecat', 'https://freesound.org/people/Sadiquecat/sounds/802501/', 'adlibs', 'homme'),
          ('vx_oh_yeah', '« Oh yeah »', 'yeah/yeah1.wav', 'metrostock99', 'https://freesound.org/people/metrostock99/sounds/345086/', 'adlibs', 'homme'),
          ('vx_ah_yeah', '« Ah yeah »', 'yeah/yeah2.wav', 'unfa', 'https://freesound.org/people/unfa/sounds/155864/', 'adlibs', 'homme'),
          ('vx_ooh', '« Ooh »', 'ooh/ooh1.wav', 'schroedel', 'https://freesound.org/people/schroedel/sounds/337727/', 'tenues', None),
          ('vx_woo', '« Woo » de groupe', 'woo/woo1.wav', 'jayfrosting', 'https://freesound.org/people/jayfrosting/sounds/333418/', 'adlibs', 'groupe'),
          ('vx_lets_go', "« Let's go »", 'letsgo/letsgo1.wav', 'dastudiospr', 'https://freesound.org/people/dastudiospr/sounds/529817/', 'adlibs', 'homme'),
          ('vx_chop', 'Voix découpée', 'chop/chop1.wav', 'wenter13', 'https://freesound.org/people/wenter13/sounds/161507/', 'chops', None)]
for sid, nm, path, who, url, sous, vx in VOICES:
    def _f(path=path):
        return normalize(trim_tail(trim_head(load('voix', path))))
    s = sound(sid, nm, 'voix', kind='oneshot', src=['voix'])(_f)
    SOUNDS[-1].update(credit=f'{who}, {url} (CC0)', sous=sous, voix=vx)


# --- Effets (6) -------------------------------------------------------------------------------------------------
@sound('fx_crash_envers', 'Crash à l’envers', 'effets', kind='oneshot', src=['rusty'])
def _():
    a = trim_tail(K.hit('rk_crash', 0.9))[: int(3 * SR)]
    return normalize(a[::-1].copy())


@sound('fx_impact', 'Impact (grosse caisse et crash)', 'effets', kind='oneshot', src=['rusty', 'virt'])
def _():
    m = Mix(120, 1, tail=4)
    m.add(K.hit('rk_kick', 1), 0, 1.2)
    m.add(K.hit('rk_crash', 1), 0, 0.8)
    m.add(K.hit('china', 0.9), 0, 0.5)
    return m.render(0.35, loop=False)


@sound('fx_montee', 'Montée de bruit (4 mesures à 120)', 'effets', 120, 4, kind='oneshot', src=['fait'])
def _():
    L = int(8 * SR)
    t = np.arange(L) / SR
    rng = np.random.default_rng(3)
    x = rng.standard_normal((L, 2)).astype(np.float32)
    out = np.zeros_like(x)
    y = np.zeros(2, np.float32)
    for i in range(L):  # passe-bas qui s'ouvre
        k = 0.004 + 0.5 * (t[i] / 8) ** 2.5
        y += k * (x[i] - y)
        out[i] = y
    return normalize(out * ((t / 8) ** 1.5)[:, None])


@sound('fx_vinyle', 'Craquements de vinyle (boucle)', 'effets', 90, 2, kind='loop', src=['fait'])
def _():
    L = int(2 * 4 * 60 / 90 * SR)
    rng = np.random.default_rng(5)
    hiss = lowpass(rng.standard_normal((L, 2)).astype(np.float32), 3000) * 0.03
    pops = np.zeros((L, 2), np.float32)
    for _ in range(90):
        p = rng.integers(0, L - 200)
        a = rng.uniform(0.2, 1) * (1 if rng.random() > 0.5 else -1)
        pops[p:p + 40] += (a * np.exp(-np.arange(40) / 6))[:, None]
    return normalize(hiss + highpass(pops, 1500), 0.6)


@sound('fx_china_envers', 'China à l’envers', 'effets', kind='oneshot', src=['rusty'])
def _():
    a = trim_tail(K.hit('china', 1))[: int(2.5 * SR)]
    return normalize(a[::-1].copy())


@sound('fx_arret_bande', 'Arrêt de bande (disco)', 'effets', kind='oneshot', src=['ebass', 'archtop', 'piano', 'virt'])
def _():
    src = render_one('ch_disco')[: int(2 * 4 * 60 / 120 * SR)]
    L = len(src)
    speed = np.linspace(1, 0, L) ** 0.7
    pos = np.cumsum(speed)
    pos = pos[pos < L - 1]
    out = np.stack([np.interp(pos, np.arange(L), src[:, c]) for c in (0, 1)], 1)
    return normalize(trim_tail(out))


# --- French touch (14) : tools/sons-french-touch.py ---------------------------------------------------------------
exec(open(os.path.join(ROOT, 'tools', 'sons-french-touch.py'), encoding='utf-8').read())

# ---------------------------------------------------------------------------------------------------------------
_rendered = {}


def render_one(sid):
    if sid not in _rendered:
        s = next(x for x in SOUNDS if x['id'] == sid)
        random.seed(sid)
        np.random.seed(abs(hash(sid)) % (2 ** 31))
        _rendered[sid] = s['fn']().astype(np.float32)
    return _rendered[sid]


def write_mp3(a, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    a = np.clip(a, -1, 1).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', '128k', path], input=a.tobytes(), check=True)


FAMILIES = [('boucles-batterie', 'Batterie, boucles'), ('batterie', 'Batterie, coups'), ('extraits', 'Extraits type chanson'),
            ('guitare', 'Guitare'), ('basse', 'Basse'), ('accords', 'Accords et stabs'), ('melodiques', 'Boucles mélodiques'),
            ('voix', 'Voix'), ('effets', 'Effets'), ('french-touch', 'French touch')]


def main():
    global I, K
    I, K = mk_instruments(), mk_kit()
    ft_instruments()
    cat_path = os.path.join(OUT, 'depart.json')
    old = {}
    if ONLY and os.path.exists(cat_path):
        old = {x['id']: x for x in json.load(open(cat_path))['sons']}
    out = []
    for s in SOUNDS:
        rel = f"{s['fam']}/{s['id']}.mp3"
        if ONLY and s['id'] not in ONLY and s['id'] in old:
            e = old[s['id']]
            for k in ('sous', 'voix'):  # rangement de la famille Voix : repris même sans recalculer le son
                if s.get(k):
                    e[k] = s[k]
            out.append(e)
            continue
        a = render_one(s['id'])
        write_mp3(a, os.path.join(OUT, rel))
        entry = {'id': s['id'], 'nom': s['name'], 'famille': s['fam'], 'fichier': rel, 'duree': round(len(a) / SR, 3),
                 'genre': s['kind']}
        if s['bpm']:
            entry['bpm'] = s['bpm']
        if s['bars']:
            entry['mesures'] = s['bars']
        if s['meter']:
            entry['mesure'] = s['meter']
        if s['key']:
            entry['tonalite'] = s['key']
        entry['sources'] = s['src']
        if s.get('credit'):
            entry['credit'] = s['credit']
        for k in ('sous', 'voix'):
            if s.get(k):
                entry[k] = s[k]
        out.append(entry)
        print(f"{s['id']:24s} {len(a) / SR:5.2f} s  {s['name']}")
    fams = [{'id': f, 'nom': nm} for f, nm in FAMILIES]
    srcs = {k: {'nom': v[1], 'url': 'https://github.com/' + v[0]} for k, v in REPOS.items()}
    srcs['vsco'] = {'nom': 'VSCO 2 Community Edition, Versilian Studios (CC0), samples/vsco', 'url': 'https://github.com/sgossner/VSCO-2-CE'}
    srcs['libre'] = {'nom': 'Instruments libres de StepSeq (samples/libre, voir son LICENSE.txt)', 'url': ''}
    srcs['fait'] = {'nom': 'Fabriqué par tools/sons-depart.py (CC0)', 'url': ''}
    cat = {'familles': fams, 'sous': [{'id': f, 'nom': nm} for f, nm in VOIX_SOUS], 'sources': srcs, 'sons': out}
    with open(cat_path, 'w') as f:
        json.dump(cat, f, ensure_ascii=False, indent=1)
    with open(os.path.join(ROOT, 'js', 'depart.js'), 'w') as f:
        f.write('/* Généré par tools/sons-depart.py : ne pas éditer à la main. Sons de départ de l\'échantillonneur\n'
                ' * (samples/depart, licences dans samples/depart/LICENSE.txt). */\n'
                'window.SS = window.SS || {};\nSS.DEPART = ' + json.dumps(cat, ensure_ascii=False) + ';\n')
    print(len(out), 'sons')


if __name__ == '__main__':
    main()
