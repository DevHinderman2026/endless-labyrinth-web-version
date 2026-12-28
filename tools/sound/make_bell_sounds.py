"""The flying bell's two sounds (web 9.1.2): packed as the small events4 pack.

(28 December 2026: the bell no longer flies, by Russell's decision, so the game plays neither sound. The pack stays.)

Run in Claude's workspace (Russell does not run it):

    python3 tools/sound/make_bell_sounds.py <folder holding the two finished WAV files> <web repository folder>

In a decoys event (Call of Fate) a rung real bell flies to its new place: a high laugh
travels through the air for BELL_FLIGHT seconds (js/modes/events/engine.js) and the bell
lands with a thump. The folder holds the two finished recordings, already cut:

    evt_bell_laugh.wav    the laugh in the air
    evt_bell_thump.wav    the bell landing

Each is read as it is and never changed. Its copy for the pack is made mono (both channels
the same: the game places it in the room), brought under -1 dB only if its peaks are over
that, and written as Ogg Vorbis, two channels, 44,100 a second, like every other pack. Each
is listed the way the event library's recordings are (lazy: unpacked only when a decoys
event starts). Then packs/events4-<fingerprint>.elpack is written in the packs' own format
(js/packs.js) and packs/manifest.json names it (any older events4 pack removed; no other
pack's entry is touched). The game uses these names when they are there, and recordings
already in the event library otherwise (engine.js BELL_LAUGH, BELL_THUMP).
"""
import hashlib, json, os, re, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'
PACK = 'events4'
SOUNDS = ['evt_bell_laugh', 'evt_bell_thump']
FADE_OUT = 0.02


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def make(src):
    m = decode(src)
    if not len(m):
        raise SystemExit('nothing in ' + src)
    m = m.copy()
    edge = min(len(m), int(FADE_OUT * RATE))
    m[-edge:] *= np.linspace(1, 0, edge)             # never a click at its end
    lim = 10 ** (-1.0 / 20)
    peak = np.abs(m).max()
    if peak > lim:
        m *= lim / peak
    return np.stack([m, m], axis=1).astype(np.float32)


def to_ogg(y, out):
    tmp = out + '.raw'
    y.astype('<f4').tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', tmp, '-c:a', 'libvorbis',
                    '-q:a', '4', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', out], check=True)
    os.remove(tmp)


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    src_dir, repo = sys.argv[1:3]
    missing = [n for n in SOUNDS if not os.path.isfile(os.path.join(src_dir, n + '.wav'))]
    if missing:
        raise SystemExit('not there yet: ' + ', '.join(n + '.wav' for n in missing) + ' (nothing was written)')
    work = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'finished')
    os.makedirs(work, exist_ok=True)
    entries = []; blobs = []; off = 0
    for name in SOUNDS:
        y = make(os.path.join(src_dir, name + '.wav'))
        ogg = os.path.join(work, name + '.ogg')
        to_ogg(y, ogg)
        data = open(ogg, 'rb').read()
        os.remove(ogg)
        entries.append({'kind': 'dry', 'name': name, 'frames': len(y), 'loop': False, 'lazy': True, 'offset': off, 'length': len(data)})
        blobs.append(data); off += len(data)
        print(f'{name}: {len(y) / RATE:.2f} s, {len(data)} bytes, one-shot, mono')
    try:
        os.rmdir(work)
    except OSError:
        pass
    header = json.dumps({'pack': PACK, 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode('utf-8')
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    fname = PACK + '-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    packs = os.path.join(repo, 'packs')
    for old in os.listdir(packs):
        if re.fullmatch(PACK + r'-[0-9a-f]{10}\.elpack', old) and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    # (The manifest is read and written at once, so another pack written meanwhile is kept.)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs'][PACK] = {'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
