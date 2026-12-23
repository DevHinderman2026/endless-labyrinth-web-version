"""The Monastery's second pack: its background as a safe zone (web 10.0.2), and three more men for its choir (web 10.0.14).

Run in Claude's workspace (Russell does not run it):

    python3 tools/monastery/make_zone.py <web repository folder>

Everything is made from the monks the Monastery already has (Russell's Pixabay recording 144968 and the two men made of it,
make_sounds.py), read from the monastery pack, whose recordings are not changed.

mk_monk_4, 5 and 6: three more copies of him, made as make_sounds.py makes the others: the voice's own colour moved, the notes
kept, and a timing of each man's own, wandering a little more than theirs. One channel each, as they are only heard from a place.

evt_amb_monastery: nine monks singing together in a great stone church, as one loop with two sides. (10.0.14, Russell: the
chant must move round you as you turn, and must not sound squashed together.) Until then the men stood evenly from the left side
to the right, and both sides were as loud as each other: turning changed nothing. A background's left side is heard from the
world's north and west, and its right side from the south and east (js/audio.js _widen), so the choir now stands on the left, with
one of its men and the church's echo on the right: the chant has a place, and turns with the world. Each man comes in at a moment
of his own, up to a third of a second after the first (it was at most 81 thousandths). The church's long echo is laid round the
loop (it runs from the end back into the start), so there is no seam, and it fills the breaths between phrases.
"""
import hashlib, json, os, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'
NAME = 'evt_amb_monastery'
MONKS = ['mk_monk_1', 'mk_monk_2', 'mk_monk_3']
MORE = [('mk_monk_4', 0.89, 41), ('mk_monk_5', 1.035, 53), ('mk_monk_6', 0.96, 67)]      # name, colour, seed
WANDER = 0.030              # seconds a man's timing strays, either way
LATE = [0.000, 0.231, 0.094, 0.316, 0.048, 0.182, 0.274, 0.139, 0.352]      # when each man of the zone comes in
RIGHT = (7,)                # the man who stands on the other side
ECHO_SECONDS = 3.6          # for the echo to fall by 60 decibels
ECHO_SHARE = 0.75           # its strength beside the voices
RMS_DB = -24.0              # as loud as the other holy places' backgrounds


def monks(repo):
    m = json.load(open(os.path.join(repo, 'packs', 'manifest.json')))['packs']['monastery']['file']
    b = open(os.path.join(repo, 'packs', m), 'rb').read()
    n = struct.unpack('<I', b[8:12])[0]
    out = []
    for name in MONKS:
        e = next(x for x in json.loads(b[12:12 + n])['entries'] if x['name'] == name)
        ogg = b[12 + n + e['offset']:12 + n + e['offset'] + e['length']]
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], input=ogg, capture_output=True, check=True).stdout
        out.append(np.frombuffer(raw, np.float32).astype(np.float64)[:e['frames']])
    size = min(len(x) for x in out)
    return [x[:size] for x in out]


def man(x, colour, seed):
    """Another man, singing what x sings: his voice's colour moved, his notes kept, his timing his own (make_sounds.py monk)."""
    n = len(x)
    af = f'asetrate={int(RATE * colour)},aresample={RATE},rubberband=pitch={1 / colour:.6f}:tempo={1 / colour:.6f}:formant=preserved:pitchq=quality'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', af, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         input=x.astype('<f4').tobytes(), capture_output=True, check=True).stdout
    y = np.frombuffer(raw, np.float32).astype(np.float64)
    y = np.pad(y, (0, max(0, n - len(y))))[:n]
    rng = np.random.default_rng(seed); t = np.arange(n)
    knots = np.linspace(0, n - 1, int(n / RATE / 2.5) + 2)
    off = rng.uniform(-WANDER, WANDER, len(knots)); off[0] = off[-1] = 0.0
    k = np.clip(np.searchsorted(knots, t, side='right') - 1, 0, len(knots) - 2)
    u = (t - knots[k]) / (knots[k + 1] - knots[k]); u = u * u * (3 - 2 * u)
    y = np.interp(np.clip(t + (off[k] * (1 - u) + off[k + 1] * u) * RATE, 0, n - 1), t, y)
    e = int(0.02 * RATE); y[:e] *= np.linspace(0, 1, e); y[-e:] *= np.linspace(1, 0, e)
    loud = lambda z: np.sqrt(np.mean(z[np.abs(z) > 0.01 * np.abs(z).max()] ** 2))
    y *= loud(x) / loud(y)                                      # as loud as the man he is made of
    lim = 10 ** (-1 / 20)
    return np.tanh(y / lim) * lim if np.abs(y).max() > lim else y


def build(men):
    n = len(men[0])
    dry = np.zeros((n, 2))
    for i, late in enumerate(LATE):
        dry[:, 1 if i in RIGHT else 0] += np.roll(men[i % len(men)], int(RATE * late))
    rng = np.random.default_rng(1022)
    length = int(ECHO_SECONDS * 1.2 * RATE)
    t = np.arange(length) / RATE
    fall = 10 ** (-3 * t / ECHO_SECONDS) * np.minimum(1, t / 0.03)
    echo = rng.standard_normal((length, 2)) * fall[:, None]
    F = np.fft.rfft(echo, axis=0)
    f = np.fft.rfftfreq(length, 1 / RATE)
    F *= (1 / (1 + (f / 2600.0) ** 2) * (f > 70))[:, None]       # stone dulls the high notes
    echo = np.fft.irfft(F, length, axis=0)
    echo /= np.sqrt((echo ** 2).sum(axis=0))
    pad = np.zeros((n, 2)); pad[:length] = echo
    mid = dry.mean(axis=1)
    wet = np.fft.irfft(np.fft.rfft(mid)[:, None] * np.fft.rfft(pad, axis=0), n, axis=0)     # round the loop
    y = dry + wet * ECHO_SHARE * np.sqrt((dry ** 2).mean() / (wet ** 2).mean())
    y *= 10 ** (RMS_DB / 20) / np.sqrt((y ** 2).mean())
    lim = 10 ** (-1 / 20)
    return np.tanh(y / lim) * lim if np.abs(y).max() > lim else y


def ogg_of(y):
    y = y.reshape(len(y), -1)
    out = '/tmp/mk_make.ogg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(y.shape[1]), '-i', '-', '-c:a', 'libvorbis', '-q:a', '4',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', out], input=y.astype('<f4').tobytes(), check=True)
    return open(out, 'rb').read()


def main():
    repo = sys.argv[1]
    three = monks(repo)
    more = [(name, man(three[0], colour, seed)) for name, colour, seed in MORE]
    zone = build(three + [y for _, y in more])
    entries = []; blobs = []; off = 0
    for name, y in [(NAME, zone), *more]:
        data = ogg_of(y)
        entries.append({'kind': 'dry', 'name': name, 'frames': len(y), 'loop': True, 'offset': off, 'length': len(data)})
        blobs.append(data); off += len(data)
        z = y.reshape(len(y), -1); print(name, f'{len(y) / RATE:.2f} s', len(data), 'bytes', 'level', [round(float(10 * np.log10((z[:, c] ** 2).mean())), 1) for c in range(z.shape[1])])
    header = json.dumps({'pack': 'monastery2', 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode()
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    packs = os.path.join(repo, 'packs')
    fname = 'monastery2-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    for old in os.listdir(packs):
        if old.startswith('monastery2-') and old.endswith('.elpack') and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs']['monastery2'] = {**m['packs'].get('monastery2', {}), 'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
