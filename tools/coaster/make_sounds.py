"""The roller coaster's recordings (web 9.1.28): cut, levelled and packed.

Run in Claude's workspace (Russell does not run it):

    python3 tools/coaster/make_sounds.py <folder of the original Pixabay download> <web repository folder>

All of them are parts of one recording, chosen by Russell on 19 December 2026: "roller coaster" by
freesound_community (https://pixabay.com/sound-effects/city-roller-coaster-48696/), kept as downloaded and
never changed. Its parts were found by measuring it: its low rumble before the lift, the steady clacking of
the lift (58 to 88 s), and three rushes, at their loudest near 96.4, 109.7 and 126.5 s. Made as the other
packs are (tools/cursed/make_sounds.py), into packs/coaster-<fingerprint>.elpack.
"""
import hashlib, json, os, re, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'

# name: (original, start s, end s, loop, rms dB, mono, crossfade s for a loop)
F = 'park_coaster_48696.mp3'
SOUNDS = {
    # The lift's chain, looped: the attraction's beacon, the climb, and the cursed coaster circling you.
    'wp_coaster_chain': (F, 60.2, 65.4, True, -20.0, True, 0.3),
    # The train rolling between the curves, looped, low.
    'wp_coaster_run': (F, 39.5, 46.0, True, -24.0, True, 0.6),
    # The first drop: the second rush, loudest 3.1 seconds in.
    'wp_coaster_drop': (F, 106.5, 112.4, False, -18.0, False, 0.0),
    # A curve: a rush swelling, at its loudest 1.5 seconds in (COASTER_SWELL). Two of them, used in turn.
    'wp_coaster_curve_1': (F, 94.7, 98.6, False, -18.5, True, 0.0),
    'wp_coaster_curve_2': (F, 124.8, 128.7, False, -18.5, True, 0.0),
}
FADE_OUT = 0.5


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def make(src, a, b, loop, rms_db, mono, xfade):
    x = decode(src)
    if loop:
        # The body is a to b; its opening is the recording just after b fading into the
        # opening at a, so its end runs on into its start without a seam.
        n = int((b - a) * RATE); f = int(xfade * RATE); s = int(a * RATE)
        seg = x[s:s + n + f].copy()
        if len(seg) < n + f:
            raise SystemExit('too short for its loop: ' + src)
        ramp = np.linspace(0, 1, f)[:, None]
        y = seg[:n].copy()
        y[:f] = seg[:f] * ramp + seg[n:n + f] * (1 - ramp)
    else:
        y = x[int(a * RATE):int(b * RATE)].copy()
        edge = int(FADE_OUT * RATE)
        y[-edge:] *= np.linspace(1, 0, edge)[:, None]
        rise = int(0.06 * RATE)
        y[:rise] *= np.linspace(0, 1, rise)[:, None]
    if mono:
        m = y.mean(axis=1)
        y = np.stack([m, m], axis=1)
    y = y * (10 ** (rms_db / 20) / np.sqrt(np.mean(y * y)))
    lim = 10 ** (-1.0 / 20)
    if np.abs(y).max() > lim:            # a soft limit: only the peaks are pressed down
        y = np.tanh(y / lim) * lim
    return y.astype(np.float32)


def to_ogg(y, out):
    tmp = out + '.raw'
    y.astype('<f4').tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', tmp, '-c:a', 'libvorbis',
                    '-q:a', '4', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', out], check=True)
    os.remove(tmp)


def main():
    src_dir, repo = sys.argv[1:3]
    work = '/tmp/coaster-finished'
    os.makedirs(work, exist_ok=True)
    entries = []; blobs = []; off = 0
    for name, (f, a, b, loop, rms, mono, xf) in SOUNDS.items():
        y = make(os.path.join(src_dir, f), a, b, loop, rms, mono, xf)
        ogg = os.path.join(work, name + '.ogg')
        to_ogg(y, ogg)
        data = open(ogg, 'rb').read()
        entries.append({'kind': 'dry', 'name': name, 'frames': len(y), 'loop': loop, 'offset': off, 'length': len(data)})
        blobs.append(data); off += len(data)
        print(f'{name}: {len(y) / RATE:.2f} s, {len(data)} bytes, {"loop" if loop else "one-shot"}, {"mono" if mono else "stereo"}')
    header = json.dumps({'pack': 'coaster', 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode('utf-8')
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    fname = 'coaster-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    packs = os.path.join(repo, 'packs')
    for old in os.listdir(packs):
        if re.fullmatch(r'coaster-[0-9a-f]{10}\.elpack', old) and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    # (The manifest is read and written at once, so another pack written meanwhile is kept.)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs']['coaster'] = {'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
