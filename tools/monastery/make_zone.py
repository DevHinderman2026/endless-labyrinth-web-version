"""The Monastery as a safe zone (web 10.0.2): its background, made from the monks the Monastery already has.

Run in Claude's workspace (Russell does not run it):

    python3 tools/monastery/make_zone.py <web repository folder>

evt_amb_monastery: eight monks singing together at the far end of a great stone church, as one loop with two sides. The
three monks of the monastery pack (Russell's Pixabay recording 144968 and the two men made of it, make_sounds.py) are
read from the pack, whose recordings are not changed. The eight stand in a half circle, each a few hundredths of a second
from the others, and the church's long echo is laid round the loop (it runs from the end back into the start), so there
is no seam, and the breaths between phrases are filled by the echo and never fall silent. The echo differs on the two sides,
as every background's must for the four-speaker sound (web 9.1.9).
"""
import hashlib, json, os, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'
NAME = 'evt_amb_monastery'
MONKS = ['mk_monk_1', 'mk_monk_2', 'mk_monk_3']
MEN = 8
ECHO_SECONDS = 3.6          # for the echo to fall by 60 decibels
ECHO_SHARE = 1.5            # its strength beside the voices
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


def build(men):
    n = len(men[0])
    dry = np.zeros((n, 2))
    for i in range(MEN):
        side = -0.85 + 1.7 * i / (MEN - 1)                       # from the left to the right
        late = int(RATE * (0.004 + 0.011 * ((i * 5) % MEN)))     # no two sing at the very same moment
        x = np.roll(men[i % 3], late)
        a = (side + 1) * np.pi / 4
        dry[:, 0] += x * np.cos(a)
        dry[:, 1] += x * np.sin(a)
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


def main():
    repo = sys.argv[1]
    y = build(monks(repo))
    ogg = '/tmp/' + NAME + '.ogg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4',
                    '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', ogg], input=y.astype('<f4').tobytes(), check=True)
    data = open(ogg, 'rb').read()
    header = json.dumps({'pack': 'monastery2', 'rate': RATE, 'entries': [{'kind': 'dry', 'name': NAME, 'frames': len(y), 'loop': True, 'offset': 0, 'length': len(data)}]}, separators=(',', ':')).encode()
    body = MAGIC + struct.pack('<I', len(header)) + header + data
    packs = os.path.join(repo, 'packs')
    fname = 'monastery2-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    for old in os.listdir(packs):
        if old.startswith('monastery2-') and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs']['monastery2'] = {'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
        fh.write('\n')
    print(fname, len(body), f'{len(y) / RATE:.2f} s')


if __name__ == '__main__':
    main()
