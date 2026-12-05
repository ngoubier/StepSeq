# Boucles « French touch » de la bibliothèque de départ (famille french-touch).
# Lu par tools/sons-depart.py (exec dans ses variables : Mix, play, strum, drums, sound, I, K…) : ne se lance pas seul.
#
# Méthode des disques de l'époque, avec des compositions originales : on joue d'abord un « disque » disco complet
# (batterie, basse, cordes, cuivres, guitare, Rhodes enregistrés, sons libres), on l'« échantillonne » (son de
# vinyle, saturation de bande), puis on en tire des boucles : filtrées, pompées par la grosse caisse, découpées.
# Aucune note n'est tirée d'un disque existant.
from scipy import signal as _sig

FT_BPM = 122
_T = {}  # accordage fin mesuré des sons VSCO et libres (js/vsco.js, js/libre.js)
for _js in ('vsco.js', 'libre.js'):
    for _m in re.finditer(r'"((?:vsco|libre):[^"]+\.mp3)": (-?[\d.]+)', open(os.path.join(ROOT, 'js', _js)).read()):
        _T[_m.group(1)] = float(_m.group(2)) / 100


class LocalSampler(Sampler):
    """Instrument multi-échantillonné du dépôt (samples/vsco, samples/libre) : une note par fichier, une seule nuance."""

    def __init__(self, bank, key, octave=0, release=0.3, gain=1.0, attack=0.0):
        self.key, self.release, self.gain, self.fixed_len, self.tune = None, release, gain, None, 0.0
        self.attack = attack
        mp = json.load(open(os.path.join(ROOT, 'samples', bank, bank + '.json')))[key]
        self.files = {}
        for note, f in mp.items():
            mm = re.match(r'([A-G]#?)(-?\d)$', note)
            midi = (int(mm.group(2)) + 1) * 12 + NN[mm.group(1)] + octave
            self.files[midi] = (os.path.join(ROOT, 'samples', bank, f), _T.get(bank + ':' + f, 0.0))
        self.rr = 0

    def note(self, midi, vel=0.8, dur=1.0):
        keys = np.array(sorted(self.files))
        center = int(keys[np.argmin(np.abs(keys - midi))])
        path, cents = self.files[center]
        if path not in _cache:
            raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                                 check=True, capture_output=True).stdout
            _cache[path] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
        a = _cache[path]
        ratio = 2 ** ((midi - center - cents) / 12)
        n_ = int(min(len(a) / ratio, (dur + self.release) * SR))
        x = np.arange(n_) * ratio
        a = np.stack([np.interp(x, np.arange(len(a)), a[:, c]) for c in (0, 1)], 1).astype(np.float32)
        if self.attack:
            k = min(len(a), int(self.attack * SR))
            a[:k] *= np.linspace(0, 1, k)[:, None]
        hold = int(dur * SR)
        if hold < len(a):
            r = len(a) - hold
            a[hold:] *= np.exp(-np.arange(r) / (self.release * SR / 5))[:, None]
        return a * self.gain * (0.5 + 0.5 * vel)


def ft_instruments():
    I['violins'] = LocalSampler('vsco', 'violins', 12, release=0.4, gain=1.0, attack=0.03)
    I['violas'] = LocalSampler('vsco', 'violas', 12, release=0.4, gain=0.9, attack=0.03)
    I['cellos'] = LocalSampler('vsco', 'cellos', 12, release=0.4, gain=0.9, attack=0.03)
    I['violins_spic'] = LocalSampler('vsco', 'violins_spic', 12, release=0.12, gain=1.1)
    I['trumpet'] = LocalSampler('vsco', 'trumpet', 12, release=0.12, gain=1.0)
    I['trombone'] = LocalSampler('libre', 'trombone', 0, release=0.12, gain=1.0)
    I['tenor'] = LocalSampler('libre', 'sax_tenor', 0, release=0.1, gain=0.9)
    I['alto'] = LocalSampler('libre', 'sax_alto', 0, release=0.1, gain=0.8)
    # guitare funk : vraies notes staccato (Gretsch) et vrais grattages étouffés (Emily), quatre prises de chaque
    I['gt_stac'] = Sampler('gretsch', r'Samples/green/stac/(?P<layer>staccato)_(?P<note>[a-g]b?\d)_rr\d\.wav', ['staccato'],
                           octave_base=0, tune=0.12, release=0.05, gain=1.0)
    I['gt_mute'] = [p for p in tree('emily') if re.search(r'noises/muted[1-5]_rr\d\.wav', p)]


# ---------------------------------------------------------------------------------------------------------------
# Traitements : tout est calculé sur trois tours de boucle (on garde celui du milieu) pour qu'elle se raccorde sans clic
# ---------------------------------------------------------------------------------------------------------------
def _circ(a, fn):
    n_ = len(a)
    return fn(np.concatenate([a, a, a]))[n_:2 * n_].astype(np.float32)


def sos_filter(a, kind, f, order=2, loop=True):
    sos = _sig.butter(order, f, kind, fs=SR, output='sos')
    fn = lambda x: _sig.sosfilt(sos, x, axis=0)
    return _circ(a, fn) if loop else fn(a).astype(np.float32)


def peak_eq(a, f, gain_db, q=1.0, loop=True):
    A = 10 ** (gain_db / 40)
    w = 2 * math.pi * f / SR
    al = math.sin(w) / (2 * q)
    b = [1 + al * A, -2 * math.cos(w), 1 - al * A]
    aa = [1 + al / A, -2 * math.cos(w), 1 - al / A]
    fn = lambda x: _sig.lfilter(b, aa, x, axis=0)
    return _circ(a, fn) if loop else fn(a).astype(np.float32)


def reso_lowpass(a, f, q=2.5, loop=True):
    """Passe-bas résonant (le « filtre » des boucles filtrées)."""
    b, aa = _sig.iirfilter(2, f, btype='lowpass', ftype='butter', fs=SR)
    w = 2 * math.pi * f / SR
    al = math.sin(w) / (2 * q)
    c = math.cos(w)
    b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    aa = [1 + al, -2 * c, 1 - al]
    fn = lambda x: _sig.lfilter(b, aa, x, axis=0)
    return _circ(a, fn) if loop else fn(a).astype(np.float32)


def pump(a, bpm, depth_db=8.0, release=0.55):
    """Compression déclenchée par la grosse caisse (sidechain) : le son s'efface sur chaque temps et remonte.
    release : temps de remontée, en fraction de temps."""
    t = np.arange(len(a)) / SR
    ph = (t * bpm / 60) % 1
    down = 0.004 * bpm / 60
    floor = 10 ** (-depth_db / 20)
    up = floor + (1 - floor) * np.clip((ph - down) / release, 0, 1) ** 1.5
    g = np.where(ph < down, 1 - (1 - floor) * ph / down, up)
    return a * g[:, None].astype(np.float32)


def comp(a, thr_db=-18, ratio=4.0, att=0.005, rel=0.12, makeup=True, loop=True):
    """Compresseur simple (détection crête lissée, attaque/relâchement)."""
    def fn(x):
        lvl = np.abs(x).max(1)
        # lissage asymétrique : attaque rapide, relâchement lent (deux passes de filtre à un pôle)
        ka, kr = math.exp(-1 / (att * SR)), math.exp(-1 / (rel * SR))
        env = _sig.lfilter([1 - kr], [1, -kr], lvl)
        env = np.maximum(env, _sig.lfilter([1 - ka], [1, -ka], lvl))
        db = 20 * np.log10(env + 1e-9)
        over = np.maximum(0, db - thr_db)
        g = 10 ** (-(over - over / ratio) / 20)
        return x * g[:, None]
    out = _circ(a, fn) if loop else fn(a).astype(np.float32)
    return out


def tape(a, drive=1.6):
    """Saturation douce de bande."""
    return (np.tanh(a * drive) / math.tanh(drive)).astype(np.float32)


def width(a, w):
    m, s = (a[:, 0] + a[:, 1]) / 2, (a[:, 0] - a[:, 1]) / 2
    return np.stack([m + s * w, m - s * w], 1).astype(np.float32)


def phaser(a, bpm, bars_per_cycle=2, depth=0.6, mix=0.5, stages=4):
    """Phaser lent (filtres passe-tout balayés), calé sur la boucle : un tour en `bars_per_cycle` mesures."""
    n_ = len(a)
    t = np.arange(n_) / SR
    lfo = 0.5 - 0.5 * np.cos(2 * math.pi * t * bpm / 60 / (4 * bars_per_cycle))
    fc = 300 * (12 ** (lfo * depth))  # 300 Hz -> ~3 kHz
    k = ((np.tan(np.pi * fc / SR) - 1) / (np.tan(np.pi * fc / SR) + 1)).astype(np.float64)
    out = np.zeros_like(a, dtype=np.float64)
    blk = 256
    for c in (0, 1):
        x = np.concatenate([a[:, c], a[:, c]]).astype(np.float64)  # un tour de chauffe
        kk = np.concatenate([k, k])
        z = np.zeros(stages)
        y = np.empty_like(x)
        for s0 in range(0, len(x), blk):
            coef = kk[s0]
            b_, a_ = [coef, 1.0], [1.0, coef]
            seg = x[s0:s0 + blk]
            for st in range(stages):
                seg, zf = _sig.lfilter(b_, a_, seg, zi=[z[st]])
                z[st] = zf[0]
            y[s0:s0 + blk] = seg
        out[:, c] = y[n_:]
    return ((1 - mix) * a + mix * out).astype(np.float32)


def vinyl(n_, level=0.006, seed=11):
    rng = np.random.default_rng(seed)
    hiss = sos_filter(rng.standard_normal((n_, 2)).astype(np.float32), 'bandpass', [800, 6000]) * level * 0.4
    pops = np.zeros((n_, 2), np.float32)
    for _ in range(int(n_ / SR * 6)):
        p = rng.integers(0, n_ - 60)
        pops[p:p + 30] += (rng.uniform(0.2, 1) * (1 if rng.random() > 0.5 else -1) * np.exp(-np.arange(30) / 5))[:, None]
    return hiss + sos_filter(pops, 'highpass', 1500) * level * 2


def sampled(a, lp=11000, drive=1.5, w=0.8, crackle=True):
    """Le « disque » passé par une platine et un échantillonneur : bande passante réduite, bande, stéréo resserrée."""
    a = sos_filter(a, 'highpass', 35)
    a = sos_filter(a, 'lowpass', lp)
    a = tape(a * 0.9, drive)
    a = width(a, w)
    if crackle:
        a = a + vinyl(len(a)) * float(np.abs(a).max())
    return a


def master(a, lufs=-13.0, ceil_db=-1.0):
    """Niveau commun de la famille : sonie visée (LUFS) puis limiteur doux sous le plafond."""
    import pyloudnorm as _pyln
    meter = _pyln.Meter(SR)
    cur = meter.integrated_loudness(a.astype(np.float64))
    a = a * 10 ** ((lufs - cur) / 20)
    c = 10 ** (ceil_db / 20)
    for _ in range(4):  # limiteur : compresse ce qui dépasse, puis écrête doucement
        pk = float(np.abs(a).max())
        if pk <= c:
            break
        a = comp(a, 20 * math.log10(c) - 4, 8, 0.001, 0.06)
        a = c * np.tanh(a / c)
        cur = meter.integrated_loudness(a.astype(np.float64))
        a = a * 10 ** ((lufs - cur) / 20)
    return np.clip(a, -c, c).astype(np.float32)


def loop_len(bpm, bars):
    return int(round(bars * 4 * 60 / bpm * SR))


def stem(bpm, bars, fn, room=0.1):
    """Rend une piste du disque seule (boucle raccordée)."""
    m = Mix(bpm, bars)
    fn(m)
    a = m.render(room, peak=1.0)
    m_ = float(np.abs(a).max())
    return a[: loop_len(bpm, bars)] * (1 / m_ if m_ else 1)


def clap(vel=0.8, seed=0):
    """Clap fabriqué ici (bruit filtré en trois rafales, comme les boîtes à rythmes)."""
    rng = np.random.default_rng(seed)
    L = int(0.35 * SR)
    x = rng.standard_normal((L, 2)).astype(np.float32)
    x = sos_filter(x, 'bandpass', [900, 5000], loop=False)
    env = np.zeros(L, np.float32)
    for k, d in enumerate((0, 0.011, 0.022)):
        s = int(d * SR)
        env[s:s + int(0.009 * SR)] += np.exp(-np.arange(int(0.009 * SR)) / (0.002 * SR))
    s = int(0.03 * SR)
    env[s:] += 0.8 * np.exp(-np.arange(L - s) / (0.06 * SR))
    return x * env[:, None] * vel * 0.9


# ---------------------------------------------------------------------------------------------------------------
# Disque A : « Néon de minuit », disco en La mineur (dorien), Am9 | D9, 122 BPM, 2 mesures
# ---------------------------------------------------------------------------------------------------------------
A_CH = [('A1', 'E3 G3 B3 C4'), ('D2', 'F#3 A3 C4 E4')]


def a_drums(m, vel=0.8):
    drums(m, K, {'kick': 'X...x...X...x...', 'snare': '....X.......X..g', 'hh': 'x.x.x.x.x.x.x.x.',
                 'hh_open': '..x...x...x...x.', 'tight': '.x.x.x.x.x.x.x.x'}, vel=vel)


def a_bass(m, inst='ebass_stac', gain=1.0):
    # octaves disco avec une petite marche en fin de mesure
    for i, (r, _) in enumerate(A_CH):
        R = n(r)
        seq = [(0, R), (0.5, R + 12), (1, R), (1.5, R + 12), (2, R), (2.5, R + 12), (3, R + 10), (3.5, R + 12)]
        if i == 1:
            seq[-2:] = [(3, R + 12), (3.25, R + 10), (3.5, R + 7)]
        play(m, I[inst], [(i * 4 + b, x, 0.38, 0.9 if b % 1 == 0 else 0.7) for b, x in seq], gain=gain)


def a_strings(m, gain=1.0):
    # nappe qui gonfle sur chaque mesure + montée de violons en doubles croches à la fin
    for i, (_, c) in enumerate(A_CH):
        notes = ch(c)
        for k, x in enumerate(notes):
            inst = I['violas'] if k < 2 else I['violins']
            play(m, inst, [(i * 4, x + 12, 3.2, 0.7)], gain=0.55 * gain, pan=(-0.35 if k % 2 else 0.35))
    run = ['A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5', 'A5']
    play(m, I['violins_spic'], [(6 + k * 0.25, n(x), 0.25, 0.6 + 0.04 * k) for k, x in enumerate(run)], gain=0.7 * gain, pan=0.2)
    play(m, I['violins'], [(0, n('A5'), 1.2, 0.75)], gain=0.5 * gain, pan=0.2)


def a_brass(m, gain=1.0):
    # stabs de cuivres : contretemps du 2, et la fin de la 2e mesure qui anticipe le retour
    hits = [(1.5, 0.35), (3.5, 0.25), (3.75, 0.5), (5.5, 0.35), (7.0, 0.25), (7.5, 0.6)]
    voic = {0: ('E4', 'C4', 'G3'), 1: ('E4', 'C4', 'F#3')}
    for b, d in hits:
        tp, tb, sx = voic[int(b // 4) if b < 7.5 else 0]
        play(m, I['trumpet'], [(b, n(tp) + 12, d, 0.85)], gain=0.55 * gain, pan=0.25)
        play(m, I['tenor'], [(b, n(tb), d, 0.85)], gain=0.6 * gain, pan=-0.1)
        play(m, I['trombone'], [(b, n(sx), d, 0.85)], gain=0.6 * gain, pan=-0.3)


# guitare funk : une case par double croche ; X = accord étouffé par la main (staccato), x = grattage étouffé,
# g = grattage effleuré, . = la main passe sans toucher. Main qui va et vient : bas sur les cases paires, haut sinon.
GT_FUNK = ['xgXgxgXggxXgxgXg', 'xgXgxgXggxXgXgXX']
GT_VOIC = [ch('G4 B4 E5'), ch('F#4 C5 E5')]


def funk_stroke(m, beat, kind, down, notes, gain=1.0, pan=0.35):
    rng = random
    if kind == 'X':
        order = notes if down else notes[::-1]
        spread = rng.uniform(0.006, 0.010)
        for k, x in enumerate(order):
            v = rng.uniform(0.72, 0.85) * (1 if down else 0.9) * (1 - 0.05 * k)
            a = I['gt_stac'].note(x, v, rng.uniform(0.10, 0.14))
            m.add(a, beat + k * spread * m.bpm / 60, 0.9 * gain, pan, human=0.003)
        return
    # grattage étouffé : deux ou trois cordes mortes à quelques millisecondes d'écart
    lvl = 0.55 if kind == 'x' else 0.28
    for k in range(rng.choice((2, 3))):
        path = rng.choice(I['gt_mute'])
        a = load('emily', path) * lvl * rng.uniform(0.8, 1.1) * (1 if down else 0.85)
        m.add(a, beat + k * rng.uniform(0.004, 0.007) * m.bpm / 60, 0.8 * gain, pan + rng.uniform(-0.05, 0.05), human=0.003)


def a_guitar(m, gain=1.0):
    for i in range(2):
        for k, c in enumerate(GT_FUNK[i]):
            if c == '.':
                continue
            beat = i * 4 + k * 0.25 + (0.012 if k % 2 else 0)  # doubles croches à peine balancées
            funk_stroke(m, beat, c, k % 2 == 0, GT_VOIC[i], gain)


def a_rhodes(m, gain=1.0):
    for i, (_, c) in enumerate(A_CH):
        x = ch(c)
        play(m, I['rhodes'], [(i * 4 + 0.75, x, 0.5, 0.6), (i * 4 + 2.5, x, 1.2, 0.65)], gain=0.6 * gain, pan=-0.25)


def disque_a(parts=('drums', 'bass', 'strings', 'brass', 'guitar', 'rhodes')):
    m = Mix(FT_BPM, 2)
    if 'drums' in parts:
        a_drums(m)
    if 'bass' in parts:
        a_bass(m)
    if 'strings' in parts:
        a_strings(m)
    if 'brass' in parts:
        a_brass(m)
    if 'guitar' in parts:
        a_guitar(m)
    if 'rhodes' in parts:
        a_rhodes(m)
    return m.render(0.14, peak=1.0)[: loop_len(FT_BPM, 2)]


def house_kick(m, bars, vel=0.95, gain=1.0):
    drums(m, K, {'kick_close': 'x...x...x...x...'}, bars=bars, vel=vel, gain=gain)


def club_drums(bars, clap_gain=0.55, hats=True, open_hat=True):
    m = Mix(FT_BPM, bars)
    drums(m, K, {'kick_close': 'X...X...X...X...', 'kick': 'x...x...x...x...'}, vel=0.95)
    if hats:
        drums(m, K, {'tight': 'x.xxx.xxx.xxx.xx'}, vel=0.55, gain=0.6)
    if open_hat:
        drums(m, K, {'hh_open': '..x...x...x...x.'}, vel=0.6, gain=0.7)
    for bar in range(bars):
        for b in (1, 3):
            m.add(clap(0.9, seed=bar * 4 + b), bar * 4 + b, clap_gain, 0.0)
    return m


# ---------------------------------------------------------------------------------------------------------------
# Disque B : « Velours », disco lente et luxueuse en Fa mineur, Fm9 | B♭m9 | E♭9 | A♭maj7, 4 mesures
# ---------------------------------------------------------------------------------------------------------------
B_CH = [('F1', 'Ab3 C4 Eb4 G4'), ('Bb1', 'Ab3 Db4 F4 C5'), ('Eb2', 'G3 Db4 F4 Bb4'), ('Ab1', 'G3 C4 Eb4 G4')]


def b_strings(m, gain=1.0):
    for i, (_, c) in enumerate(B_CH):
        for k, x in enumerate(ch(c)):
            inst = I['violas'] if k < 2 else I['violins']
            play(m, inst, [(i * 4, x + 12, 3.9, 0.7)], gain=0.5 * gain, pan=(-0.4 if k % 2 else 0.4))
        play(m, I['cellos'], [(i * 4, n(B_CH[i][0]) + 24, 3.9, 0.7)], gain=0.45 * gain, pan=-0.1)
    # contre-chant de violons
    mel = [(0.5, 'C6', 1.5), (2, 'Bb5', 1), (3, 'Ab5', 1), (4.5, 'F5', 3), (8.5, 'G5', 1.5), (10, 'Ab5', 1), (11, 'Bb5', 1),
           (12, 'C6', 3.5)]
    play(m, I['violins'], [(b, n(x), d, 0.8) for b, x, d in mel], gain=0.55 * gain, pan=0.15)


def b_bass(m, gain=1.0):
    for i, (r, _) in enumerate(B_CH):
        R = n(r)
        seq = [(0, R, 0.7), (0.75, R + 12, 0.2), (1, R, 0.4), (1.5, R + 12, 0.4), (2.5, R, 0.4), (3, R + 7, 0.4), (3.5, R + 12, 0.4)]
        play(m, I['ebass'], [(i * 4 + b, x, d, 0.85 if b % 1 == 0 else 0.65) for b, x, d in seq], gain=gain)


def b_rhodes(m, gain=1.0):
    for i, (_, c) in enumerate(B_CH):
        x = ch(c)
        play(m, I['rhodes'], [(i * 4, x, 1.4, 0.55), (i * 4 + 1.5, x, 0.4, 0.45), (i * 4 + 2.5, x, 1.3, 0.55)], gain=0.65 * gain, pan=-0.2)


def b_piano(m, gain=1.0):
    # stabs de piano house (accords plaqués syncopés)
    for i, (_, c) in enumerate(B_CH):
        x = ch(c)
        play(m, I['piano'], [(i * 4 + b, x, 0.3, 0.85) for b in (0, 0.75, 1.5, 2.5, 3.25)], gain=0.75 * gain)


def b_drums(m, vel=0.8):
    drums(m, K, {'kick': 'X...x...X...x...', 'snare': '....X.......X...', 'hh': 'xxx.xxx.xxx.xxx.', 'hh_open': '...x...x...x...x'}, vel=vel)


def disque_b(parts=('drums', 'bass', 'strings', 'rhodes')):
    m = Mix(FT_BPM, 4)
    if 'drums' in parts:
        b_drums(m)
    if 'bass' in parts:
        b_bass(m)
    if 'strings' in parts:
        b_strings(m)
    if 'rhodes' in parts:
        b_rhodes(m)
    if 'piano' in parts:
        b_piano(m)
    return m.render(0.16, peak=1.0)[: loop_len(FT_BPM, 4)]


# ---------------------------------------------------------------------------------------------------------------
# Talkbox : synthé en dents de scie passé dans des formants de voyelles (fabriqué ici)
# ---------------------------------------------------------------------------------------------------------------
VOWEL_F = {'a': (730, 1090, 2440), 'e': (530, 1840, 2480), 'i': (300, 2200, 3000), 'o': (520, 860, 2410), 'u': (320, 800, 2240)}


def talk_note(midi, dur, v1, v2, vel=0.8, glide_from=None):
    L = int((dur + 0.12) * SR)
    t = np.arange(L) / SR
    f0 = 440 * 2 ** ((midi - 69) / 12)
    f = np.full(L, f0)
    if glide_from is not None:
        g0 = 440 * 2 ** ((glide_from - 69) / 12)
        k = min(L, int(0.06 * SR))
        f[:k] = g0 * (f0 / g0) ** (np.arange(k) / k)
    vib = 1 + 0.006 * np.sin(2 * math.pi * 5.5 * t) * np.clip((t - 0.15) / 0.2, 0, 1)
    ph = np.cumsum(f * vib) / SR
    nh = int(min(60, 9000 / f0))
    saw = sum(np.sin(2 * math.pi * h * ph) / h for h in range(1, nh + 1))
    saw = saw / 1.6
    out = np.zeros(L)
    mixv = np.clip(t / max(dur * 0.8, 0.05), 0, 1)  # glisse d'une voyelle à l'autre pendant la note
    for vw, wgt in ((v1, 1 - mixv), (v2, mixv)):
        for k, (F, gdb) in enumerate(zip(VOWEL_F[vw], (0, -6, -12))):
            bw = (80, 110, 160)[k]
            sos = _sig.butter(2, [F - bw, F + bw], 'bandpass', fs=SR, output='sos')
            out += _sig.sosfilt(sos, saw) * 10 ** (gdb / 20) * wgt * 3.2
    out += 0.08 * saw  # un peu de son direct, comme la bouche ouverte
    env = np.minimum(1, t / 0.012) * np.where(t > dur, np.exp(-(t - dur) / 0.03), 1)
    y = np.tanh(out * env * 1.4) * vel
    return np.stack([y, y], 1).astype(np.float32)


# ---------------------------------------------------------------------------------------------------------------
# Basse synthé « house » (dents de scie filtrée, fabriquée ici)
# ---------------------------------------------------------------------------------------------------------------
def synth_bass_note(midi, dur, vel=0.85, cutoff=900, env_amt=2.5):
    L = int((dur + 0.05) * SR)
    t = np.arange(L) / SR
    f0 = 440 * 2 ** ((midi - 69) / 12)
    ph = f0 * t
    nh = int(min(80, 12000 / f0))
    saw = sum(np.sin(2 * math.pi * h * ph) / h for h in range(1, nh + 1)) * 0.6
    sq = np.sign(np.sin(2 * math.pi * ph * 0.5)) * 0.25  # sous-octave
    x = saw + sq
    # filtre qui se ferme vite (par blocs)
    out = np.zeros(L)
    zi = None
    blk = 128
    for s0 in range(0, L, blk):
        fc = cutoff * (1 + env_amt * math.exp(-(s0 / SR) / 0.07))
        sos = _sig.butter(2, min(fc, 16000), 'lowpass', fs=SR, output='sos')
        if zi is None:
            zi = _sig.sosfilt_zi(sos) * 0
        out[s0:s0 + blk], zi = _sig.sosfilt(sos, x[s0:s0 + blk], zi=zi)
    env = np.minimum(1, t / 0.004) * np.where(t > dur, np.exp(-(t - dur) / 0.015), 1)
    y = np.tanh(out * env * 1.8) * vel
    return np.stack([y, y], 1).astype(np.float32)


# ---------------------------------------------------------------------------------------------------------------
# Les boucles
# ---------------------------------------------------------------------------------------------------------------
FT = 'french-touch'


def ft_disco_a():
    a = sampled(disque_a())
    a = comp(a, -16, 3, 0.01, 0.1)
    m = Mix(FT_BPM, 2)
    house_kick(m, 2, gain=0.9)
    k = m.render(0, peak=1.0)[: len(a)] * 0.5
    return pump(a, FT_BPM, 6, 0.6) + k


@sound('ft_disco_la', 'Disco échantillonnée « Néon de minuit » (La mineur)', FT, FT_BPM, 2, 'La mineur',
       src=['virt', 'ebass', 'gretsch', 'emily', 'rhodes', 'vsco', 'libre'])
def _():
    return master(ft_disco_a(), -12)


@sound('ft_disco_la_filtre', 'Disco filtrée « Néon de minuit » (La mineur)', FT, FT_BPM, 2, 'La mineur',
       src=['virt', 'ebass', 'gretsch', 'emily', 'rhodes', 'vsco', 'libre'])
def _():
    a = sampled(disque_a(('drums', 'bass', 'strings', 'brass', 'guitar', 'rhodes')))
    a = reso_lowpass(a, 650, 3.2) * 1.6
    a = comp(a, -18, 3)
    a = pump(a, FT_BPM, 9, 0.55)
    m = club_drums(2, clap_gain=0.5, hats=True, open_hat=True)
    d = m.render(0.05, peak=1.0)[: len(a)]
    return master(a * 0.9 + d * 0.55, -12)


@sound('ft_cordes_la', 'Cordes disco découpées (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['vsco'])
def _():
    a = sampled(stem(FT_BPM, 2, a_strings, 0.25), lp=12000)
    a = phaser(a, FT_BPM, 2, 0.6, 0.35)
    return master(pump(a, FT_BPM, 5, 0.6), -14)


@sound('ft_cuivres_la', 'Cuivres disco, stabs (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['vsco', 'libre'])
def _():
    a = sampled(stem(FT_BPM, 2, a_brass, 0.18), lp=11000)
    a = comp(a, -18, 3)
    return master(a, -14)


@sound('ft_guitare_la', 'Guitare funk grattée (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['gretsch', 'emily'])
def _():
    a = stem(FT_BPM, 2, a_guitar, 0.06)
    # petit ampli propre : passe-haut, compression, un peu de grain, présence, haut du spectre adouci
    a = sos_filter(a, 'highpass', 140)
    a = comp(a, -22, 3.5, 0.004, 0.09)
    a = tape(a * 1.3, 1.7)
    a = peak_eq(peak_eq(a, 2800, 3, 0.9), 400, -2, 1.0)
    a = sos_filter(a, 'lowpass', 9500)
    return master(a, -15)


@sound('ft_rhodes_la', 'Rhodes pompé (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['rhodes'])
def _():
    a = sampled(stem(FT_BPM, 2, a_rhodes, 0.2), lp=12000)
    a = peak_eq(sos_filter(a, 'highpass', 140), 2200, 5, 0.7)
    a = phaser(a, FT_BPM, 1, 0.5, 0.3)
    return master(pump(a, FT_BPM, 7, 0.55), -14)


@sound('ft_basse_la', 'Basse disco en octaves (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['ebass'])
def _():
    a = stem(FT_BPM, 2, a_bass, 0.02)
    a = comp(tape(a * 1.2, 2.0), -18, 4, 0.003, 0.08)
    return master(width(a, 0.0), -14)


@sound('ft_basse_house_la', 'Basse synthé house (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['fait'])
def _():
    m = Mix(FT_BPM, 2)
    seq = [(0.5, 'A1', 0.3), (1.5, 'A1', 0.3), (1.75, 'A2', 0.2), (2.5, 'A1', 0.3), (3.5, 'C2', 0.3),
           (4.5, 'D2', 0.3), (5.5, 'D2', 0.3), (5.75, 'D3', 0.2), (6.5, 'D2', 0.3), (7.25, 'E2', 0.2), (7.5, 'G1', 0.4)]
    for b, x, d in seq:
        m.add(synth_bass_note(n(x), d * 60 / FT_BPM, 0.9 if b % 1 == 0.5 else 0.7), b, 1.0, 0, human=0)
    a = m.render(0, peak=1.0)[: loop_len(FT_BPM, 2)]
    return master(pump(a, FT_BPM, 4, 0.4), -14)


@sound('ft_talkbox_la', 'Talkbox « ouah-ou » (La mineur)', FT, FT_BPM, 2, 'La mineur', src=['fait'])
def _():
    m = Mix(FT_BPM, 2)
    ph = [(0.5, 'E4', 0.45, 'u', 'a'), (1, 'G4', 0.7, 'a', 'o'), (2, 'A4', 0.45, 'o', 'a'), (2.5, 'G4', 0.45, 'a', 'e'),
          (3, 'E4', 0.9, 'e', 'u'), (4.5, 'D4', 0.45, 'u', 'a'), (5, 'E4', 0.45, 'a', 'o'), (5.5, 'F#4', 0.95, 'o', 'i'),
          (7, 'E4', 0.8, 'i', 'u')]
    prev = None
    for b, x, d, v1, v2 in ph:
        m.add(talk_note(n(x), d * 60 / FT_BPM, v1, v2, 0.8, prev), b, 0.8, 0, human=0.002)
        prev = n(x)
    a = m.render(0.0, peak=1.0)[: loop_len(FT_BPM, 2)]
    # chorus léger (deux copies décalées) et petit écho à la croche pointée
    d1, d2 = int(0.011 * SR), int(0.017 * SR)
    a = np.stack([a[:, 0] + 0.5 * np.roll(a[:, 0], d1), a[:, 1] + 0.5 * np.roll(a[:, 1], d2)], 1)
    dl = int(0.75 * 60 / FT_BPM * SR)
    a = a + 0.22 * np.roll(width(a, 0)[:, ::-1], dl, 0)
    a = sos_filter(a, 'highpass', 150)
    a = a + 0.12 * _circ(a, lambda x: reverb(x, 1.2))
    return master(comp(a, -18, 3), -15)


@sound('ft_disco_fa', 'Disco velours « Velours » (Fa mineur)', FT, FT_BPM, 4, 'Fa mineur',
       src=['virt', 'ebass', 'rhodes', 'vsco'])
def _():
    a = sampled(disque_b(), lp=12500)
    a = peak_eq(peak_eq(a, 300, -2.5, 0.9), 3000, 2.5, 0.8)
    a = comp(a, -16, 3)
    a = pump(a, FT_BPM, 6, 0.6)
    m = Mix(FT_BPM, 4)
    house_kick(m, 4, gain=0.9)
    k = m.render(0, peak=1.0)[: len(a)] * 0.45
    return master(a + k, -12)


@sound('ft_cordes_fa', 'Cordes en phaser (Fa mineur)', FT, FT_BPM, 4, 'Fa mineur', src=['vsco'])
def _():
    a = sampled(stem(FT_BPM, 4, b_strings, 0.3), lp=12000, crackle=False)
    a = phaser(a, FT_BPM, 4, 0.75, 0.5)
    return master(pump(a, FT_BPM, 4, 0.7), -15)


@sound('ft_piano_fa', 'Piano house en stabs (Fa mineur)', FT, FT_BPM, 4, 'Fa mineur', src=['piano'])
def _():
    a = sampled(stem(FT_BPM, 4, b_piano, 0.15), lp=10000, crackle=False)
    a = comp(sos_filter(a, 'highpass', 120), -18, 4, 0.003, 0.1)
    return master(a, -14)


@sound('ft_batterie_club', 'Batterie French touch compressée', FT, FT_BPM, 2, src=['virt', 'swirly', 'fait'])
def _():
    m = club_drums(2)
    a = m.render(0.06, peak=1.0)[: loop_len(FT_BPM, 2)]
    a = comp(a, -20, 4, 0.004, 0.09)
    a = tape(a * 1.4, 1.8)
    return master(a, -11)


@sound('ft_batterie_disco', 'Batterie disco échantillonnée', FT, FT_BPM, 2, src=['virt', 'swirly'])
def _():
    m = Mix(FT_BPM, 2)
    a_drums(m, 0.85)
    a = m.render(0.12, peak=1.0)[: loop_len(FT_BPM, 2)]
    a = sampled(a, lp=9000, drive=2.0)
    return master(comp(a, -18, 4, 0.004, 0.1), -11)
