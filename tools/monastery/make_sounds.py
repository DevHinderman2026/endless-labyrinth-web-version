"""The Monastery's recordings (web 10.0.0): cut, levelled and packed.

Run in Claude's workspace (Russell does not run it):

    python3 tools/monastery/make_sounds.py <folder of the original Pixabay downloads> <web repository folder>

Each original is the MP3 exactly as Russell downloaded it from Pixabay on 22 December 2026 (mk_<Pixabay number>.mp3);
they are never changed. Each finished sound is cut, set to a loudness, limited under -1 dB, and written as Ogg Vorbis, two
channels, 44,100 a second, like every other pack; the ones placed where they happen are mono (both channels the same).

The choir. The monk sings alone, in phrases with a breath of silence between them, so a stretch from one breath to another
loops with no seam. The other two monks are copies of him: the voice's own colour moved a little (a bigger man, a smaller
one) with its notes left as they are, and the timing wandering by up to about a fiftieth of a second, as singers
together do. Without that, several copies of one recording sound like one man in a pipe.
"""
import hashlib, json, os, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'
CHANT = (1.60, 30.00)          # seconds of the monk's singing: from the breath before a phrase to the breath after one
FADE_OUT = 0.03


def decode(path, af=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *(['-af', af] if af else []), '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def level(y, rms_db=None, peak_db=None, loud_only=False):
    if peak_db is not None:
        return y * (10 ** (peak_db / 20) / np.abs(y).max())
    m = y[np.abs(y).max(axis=1) > 0.01 * np.abs(y).max()] if loud_only else y
    y = y * (10 ** (rms_db / 20) / np.sqrt(np.mean(m * m)))
    lim = 10 ** (-1.0 / 20)
    return np.tanh(y / lim) * lim if np.abs(y).max() > lim else y


def mono(y):
    m = y.mean(axis=1)
    return np.stack([m, m], axis=1)


def cut(src, a, b, fade=FADE_OUT):
    x = decode(src)
    y = x[int(a * RATE):int(b * RATE)].copy()
    e = max(1, int(fade * RATE)); s = int(0.004 * RATE)
    y[-e:] *= np.linspace(1, 0, e)[:, None]
    y[:s] *= np.linspace(0, 1, s)[:, None]
    return y


def monk(src, colour, seed):
    """The chant, as sung (colour 1) or by another man (his voice's colour moved, his notes kept, his timing his own)."""
    if colour == 1.0:
        y = cut(src, *CHANT)
    else:
        # Played faster or slower, which moves notes and colour together; then the notes and the time are put back alone.
        af = f'asetrate={int(44100 * colour)},aresample=44100,rubberband=pitch={1 / colour:.6f}:tempo={1 / colour:.6f}:formant=preserved:pitchq=quality'
        x = decode(src, 'aresample=44100,' + af)
        y = x[int(CHANT[0] * RATE):int(CHANT[1] * RATE)].copy()
        rng = np.random.default_rng(seed)
        n = len(y); t = np.arange(n)
        knots = np.linspace(0, n - 1, int(n / RATE / 2.5) + 2)
        off = rng.uniform(-0.018, 0.018, len(knots)); off[0] = off[-1] = 0.0
        k = np.clip(np.searchsorted(knots, t, side='right') - 1, 0, len(knots) - 2)
        u = (t - knots[k]) / (knots[k + 1] - knots[k]); u = u * u * (3 - 2 * u)
        at = np.clip(t + (off[k] * (1 - u) + off[k + 1] * u) * RATE, 0, n - 1)
        y = np.stack([np.interp(at, t, y[:, c]) for c in (0, 1)], axis=1)
    e = int(0.02 * RATE)
    y[:e] *= np.linspace(0, 1, e)[:, None]; y[-e:] *= np.linspace(1, 0, e)[:, None]
    return level(mono(y), rms_db=-20.0, loud_only=True)


def build(d):
    p = lambda n: os.path.join(d, f'mk_{n}.mp3')
    jingle = cut(p(199749), 25.52, 26.50, 0.05)
    key = np.zeros((int(1.7 * RATE), 2)); key[:len(jingle)] = jingle      # one shake of the keys, then quiet
    return {
        # name: (sound, loop)
        'mk_monk_1': (monk(p(144968), 1.0, 0), True),
        'mk_monk_2': (monk(p(144968), 0.93, 11), True),
        'mk_monk_3': (monk(p(144968), 1.07, 23), True),
        'mk_key': (level(mono(key), rms_db=-19.0, loud_only=True), True),
        'mk_key_taken': (level(mono(cut(p(199749), 0.30, 1.00, 0.08)), rms_db=-20.0), False),
        'mk_cell': (level(mono(cut(p(515258), 0.0, 2.05, 0.2)), rms_db=-19.0), False),
        'mk_bell': (level(cut(p(70975), 0.0, 11.0, 4.0), peak_db=-3.0), False),
        'mk_low': (level(mono(cut(p(83889), 0.0, 12.6, 1.0)), rms_db=-23.0), False),
        'mk_high': (level(mono(cut(p(83888), 0.0, 8.3, 0.6)), rms_db=-23.0), False),
    }


def to_ogg(y, out):
    tmp = out + '.raw'
    y.astype('<f4').tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', tmp, '-c:a', 'libvorbis',
                    '-q:a', '4', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', out], check=True)
    os.remove(tmp)


def main():
    src_dir, repo = sys.argv[1:3]
    work = '/tmp/monastery-finished'
    os.makedirs(work, exist_ok=True)
    entries = []; blobs = []; off = 0
    for name, (y, loop) in build(src_dir).items():
        ogg = os.path.join(work, name + '.ogg')
        to_ogg(y, ogg)
        data = open(ogg, 'rb').read()
        entries.append({'kind': 'dry', 'name': name, 'frames': len(y), 'loop': loop, 'offset': off, 'length': len(data)})
        blobs.append(data); off += len(data)
        print(f'{name}: {len(y) / RATE:.2f} s, {len(data)} bytes, {"loop" if loop else "one-shot"}, peak {20 * np.log10(np.abs(y).max()):.1f} dB')
    header = json.dumps({'pack': 'monastery', 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode('utf-8')
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    fname = 'monastery-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    packs = os.path.join(repo, 'packs')
    for old in os.listdir(packs):
        if old.startswith('monastery-') and old.endswith('.elpack') and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs']['monastery'] = {'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
