"""The Cursed Park's recordings, and the Water Park token machine's (web 8.3.0): cut, levelled and packed.

Run in Claude's workspace (Russell does not run it):

    python3 tools/cursed/make_sounds.py <folder of the original Pixabay downloads> <web repository folder>

Each original is the MP3 exactly as downloaded from Pixabay on 6 December 2026 (kept on
Russell's computer in Downloads\\cursed-park-pixabay); they are never changed. Each finished
sound is cut, set to a loudness, limited under -1 dB, and written as Ogg Vorbis, two
channels, 44,100 a second, like every other pack. A sound placed somewhere in the park (the
wizard's aura, steps, cries, scream and cracks of magic, his incantation, the token machine)
is mono (both channels the same); the pistol, a shot gained, a coin and a reward are yours,
and keep their stereo. Then packs/cursed-<fingerprint>.elpack is written in the packs' own
format (js/packs.js) and packs/manifest.json names it (any older cursed pack removed).
The game uses these names when they are there (js/modes/cursedpark.js CP_*, js/modes/park.js
PK_MACHINE, PK_COIN, PK_REWARD), and its stand-ins otherwise.
"""
import hashlib, json, os, re, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'

# name: (original, start s, end s, loop, rms dB, mono, crossfade s for a loop)
SOUNDS = {
    # The lightning pistol: "Short electric zap" by biww (Pixabay 561890), its zap (0.08 to 0.62 s).
    'cp_crackle':     ('cursed_crackle_561890.mp3', 0.08, 0.62, False, -19.0, False, 0.0),
    # A lightning shot gained: "energy charge (4)" by Yodguard (Pixabay 482504), all of it.
    'cp_charge':      ('cursed_charge_482504.mp3', 0.05, 2.95, False, -21.0, False, 0.0),
    # The wizard's incantation, looped (its level is set by the game, rising): "wizard spell
    # chant" by castlegardener (Pixabay 378259), the chant from 1.0 to 11.4 s.
    'cp_incantation': ('cursed_incantation_378259.mp3', 1.0, 11.4, True, -20.0, True, 0.4),
    # A crack of magic: "Spell Casting" by Universfield (Pixabay 229208), 0.08 to 1.9 s.
    'cp_crack':       ('cursed_crack_229208.mp3', 0.08, 1.9, False, -20.0, True, 0.0),
    # The wizard where he stands, looped: "Holy Aura Resonance - Magical Energy Loop" by
    # TommasoMotteran (Pixabay 533856), eight of its swells (1.3 to 11.7 s).
    'cp_aura':        ('cursed_aura_533856.mp3', 1.3, 11.7, True, -22.0, True, 0.5),
    # His steps: "Heavy Walking Footsteps" by Universfield (Pixabay 352771), three of its steps.
    'cp_step_1':      ('cursed_steps_352771.mp3', 0.08, 0.95, False, -20.0, True, 0.0),
    'cp_step_2':      ('cursed_steps_352771.mp3', 1.08, 1.95, False, -20.0, True, 0.0),
    'cp_step_3':      ('cursed_steps_352771.mp3', 2.08, 2.95, False, -20.0, True, 0.0),
    # His cries when hit: "Man Pain Scream" and "Man Pain Scream 02" by Universfield (Pixabay 567203, 567205),
    # and "AHAHAUGH!" by u_kxuja9v6zu (Pixabay 257174).
    'cp_cry_1':       ('cursed_cry1_567203.mp3', 0.0, 1.95, False, -18.0, True, 0.0),
    'cp_cry_2':       ('cursed_cry2_567205.mp3', 0.0, 1.85, False, -18.0, True, 0.0),
    'cp_cry_3':       ('cursed_cry3_257174.mp3', 0.08, 1.12, False, -18.0, True, 0.0),
    # His last: "Male Horror Scream 08" by Universfield (Pixabay 352438), 0.08 to 5.0 s.
    'cp_scream':      ('cursed_scream_352438.mp3', 0.08, 5.0, False, -18.0, True, 0.0),
    # The Water Park's token machine, looped where it stands: "8 bit Melody Loop" (Pixabay
    # 37872), its melody (0.1 to 8.1 s).
    # (8.4.7, Russell: too quiet) Raised to the duck stand organ's loudness (-22 until then).
    'wp_machine':     ('park_machine_37872.mp3', 0.1, 8.1, True, -18.7, True, 0.03),
    # A token going in: "Coin Inserting Sound" by Alex_Jauk (Pixabay 197622), its first coin.
    'wp_coin':        ('park_coin_197622.mp3', 0.05, 0.62, False, -21.0, False, 0.0),
    # The reward given: "Bonus Earned" by Universfield (Pixabay 142268), all of it.
    'wp_reward':      ('park_reward_142268.mp3', 0.08, 2.0, False, -19.0, False, 0.0),
}
FADE_OUT = 0.03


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
    work = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'finished')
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
    header = json.dumps({'pack': 'cursed', 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode('utf-8')
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    fname = 'cursed-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'
    packs = os.path.join(repo, 'packs')
    # (Only an older cursed-<fingerprint>.elpack: never the wizard's cursed-voice pack.)
    for old in os.listdir(packs):
        if re.fullmatch(r'cursed-[0-9a-f]{10}\.elpack', old) and old != fname:
            os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    # (The manifest is read and written at once, so another pack written meanwhile is kept.)
    mpath = os.path.join(packs, 'manifest.json')
    m = json.load(open(mpath))
    m['packs']['cursed'] = {'file': fname, 'bytes': len(body)}
    with open(mpath, 'w') as fh:
        json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
