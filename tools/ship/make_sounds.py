"""The Ship's own sounds (web 11.0.0), into packs/ship-*.elpack.

    python3 tools/ship/make_sounds.py <web repository folder>

Every one but the steam is cut from a recording the game already has (credits.html), read out of its packs: the engine is
the captain's ship safe zone, whole and untouched but for its seam and its loudness (Russell: "one engine that I really,
really like in one of the safe zones"). The steam is made here: noise, through a filter that flutters.
"""
import hashlib, json, os, re, struct, subprocess, sys
import numpy as np

RATE = 44100
MAGIC = b'ELPACK1\n'


def library(repo):
    idx = {}
    m = json.load(open(os.path.join(repo, 'packs', 'manifest.json')))
    for k, p in m['packs'].items():
        if k == 'ship': continue
        b = open(os.path.join(repo, 'packs', p['file']), 'rb').read(); n = struct.unpack('<I', b[8:12])[0]
        for e in json.loads(b[12:12 + n])['entries']:
            if e['kind'] == 'dry': idx.setdefault(e['name'], b[12 + n + e['offset']:12 + n + e['offset'] + e['length']])
    return idx


def mono(data):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'], input=data, capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(np.float64)


def loop(x, a, b, f=0.4):
    n = int((b - a) * RATE); k = int(f * RATE); s = int(a * RATE); seg = x[s:s + n + k]
    if len(seg) < n + k: raise SystemExit('too short for its loop')
    r = np.linspace(0, 1, k); y = seg[:n].copy(); y[:k] = seg[:k] * np.sqrt(r) + seg[n:] * np.sqrt(1 - r)
    return y


def cut(x, a, b, rise=0.003, fall=0.06):
    y = x[int(a * RATE):int(b * RATE)].copy(); r, f = int(rise * RATE), int(fall * RATE)
    y[:r] *= np.linspace(0, 1, r); y[-f:] *= np.linspace(1, 0, f)
    return y


def slower(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)


def level(y, rms_db, peak=0.89):
    y = y * (10 ** (rms_db / 20) / np.sqrt(np.mean(y * y)))
    return np.tanh(y / peak) * peak if np.abs(y).max() > peak else y


def dull(y, hz, lp):
    """The copy heard through a deck, under water or behind you: only what is below about `hz`."""
    pad = 0 if lp else len(y); F = np.fft.rfft(np.concatenate([y, np.zeros(pad)])); f = np.fft.rfftfreq(len(y) + pad, 1 / RATE)
    return np.fft.irfft(F / np.sqrt(1 + (f / hz) ** 4), len(y) + pad)[:len(y)]


def steam():
    """Four seconds of steam from a burst pipe, a loop with no seam (made in the frequency domain, so its end is its start)."""
    n = 4 * RATE; g = np.random.default_rng(1912); f = np.fft.rfftfreq(n, 1 / RATE)
    def band(lo, hi, slope): 
        s = np.where((f > 40), np.clip(f / lo, 0, 1) ** 2 * np.clip(hi / np.maximum(f, 1), 0, 1) ** slope, 0)
        return np.fft.irfft(s * np.exp(2j * np.pi * g.random(len(f))), n)
    t = np.arange(n) / n
    flutter = 1 + 0.16 * sum(np.sin(2 * np.pi * (k * t + g.random())) for k in (9, 14, 23, 37)) / 2
    y = band(3200, 9000, 1.2) * flutter; low = band(500, 1200, 2)
    return y / y.std() + 0.22 * low / low.std()


def main():
    repo = sys.argv[1]; lib = library(repo); get = lambda n: mono(lib[n])
    knock = get('evt_door_knock'); chain = get('evt_chains'); door = get('evt_creaky_door'); boom = get('vc_boom'); bridge = get('evt_drawbridge')
    engine = get('evt_amb_ship_creak')
    i = int(0.45 * RATE) + np.argmax(np.abs(knock[int(0.45 * RATE):int(0.75 * RATE)])); one = max(0, i / RATE - 0.012)      # its clearest single knock
    crash = boom[:int(2.4 * RATE)].copy(); wood = slower(cut(bridge, 0.7, 2.3), 0.8)[:len(crash)]; crash[:len(wood)] += 0.7 * wood * np.abs(boom).max() / np.abs(wood).max()
    sounds = {     # name: (sound, loudness, loop)
        'sh_engine': (loop(engine, 0.0, len(engine) / RATE - 0.45), -19, True),
        'sh_leak': (loop(get('lab_08_waterflow_2'), 2.0, 11.0), -20, True),
        'sh_steam': (steam(), -21, True),
        'sh_fire': (loop(get('evt_amb_campfire'), 5.0, 17.0), -20, True),
        'sh_hammer': (cut(knock, one, one + 0.26), -14, False),
        'sh_clamp': (cut(chain, 0.86, 1.36, fall=0.2), -15, False),
        'sh_coal': (cut(slower(get('vc_rock'), 1.35), 0.0, 0.42, fall=0.2), -17, False),
        'sh_sand': (cut(np.concatenate([get('step_sand_1')[:int(0.3 * RATE)], get('step_sand_2')]), 0.0, 0.6, fall=0.25), -20, False),
        'sh_wheel': (cut(door, 0.18, 1.1, rise=0.02, fall=0.3), -18, False),
        'sh_crash': (cut(crash, 0.0, 2.3, fall=0.8), -13, False),
        'sh_bell': (cut(get('evt_bell_real_3'), 0.0, 2.6, fall=0.8), -17, False),
        'sh_surf': (loop(get('island_09_waves_breaking'), 4.0, 20.0), -20, True),
        'sh_wave': (cut(slower(get('wp_wave'), 0.4), 0.0, 3.9, rise=0.05, fall=0.9), -15, False),
        'sh_storm_below': (dull(loop(get('evt_amb_storm'), 6.0, 22.0), 260, True), -24, True),
    }
    muffle = {'sh_engine': 170, 'sh_steam': 1500, 'sh_bell': 1300, 'sh_clamp': 900, 'sh_surf': 420, 'sh_wave': 420, 'sh_leak': 600}      # (the rest at 520)
    entries = []; blobs = []; off = 0
    for name, (y, db, lp) in sounds.items():
        y = level(y, db)
        for kind, z in (('dry', y), ('dull', dull(y, muffle.get(name, 520), lp) * 1.25)):
          if kind == 'dull' and name in ('sh_storm_below', 'sh_wheel'): continue
          z = np.clip(z, -0.95, 0.95); st = np.stack([z, z], 1).astype('<f4')
          data = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', '-map_metadata', '-1',
                               '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-'], input=st.tobytes(), capture_output=True, check=True).stdout
          entries.append({'kind': kind, 'name': name, 'frames': len(z), 'loop': lp, 'offset': off, 'length': len(data)}); blobs.append(data); off += len(data)
          print(f'{name} {kind}: {len(z) / RATE:.2f} s, peak {np.abs(z).max():.2f}, {len(data)} bytes')
    header = json.dumps({'pack': 'ship', 'rate': RATE, 'entries': entries}, separators=(',', ':')).encode()
    body = MAGIC + struct.pack('<I', len(header)) + header + b''.join(blobs)
    fname = 'ship-' + hashlib.sha1(body).hexdigest()[:10] + '.elpack'; packs = os.path.join(repo, 'packs')
    for old in os.listdir(packs):
        if re.fullmatch(r'ship-[0-9a-f]{10}\.elpack', old) and old != fname: os.remove(os.path.join(packs, old))
    open(os.path.join(packs, fname), 'wb').write(body)
    mp = os.path.join(packs, 'manifest.json'); m = json.load(open(mp)); m['packs']['ship'] = {'file': fname, 'bytes': len(body)}
    with open(mp, 'w') as fh: json.dump(m, fh, indent=1)
    print(fname, len(body))


if __name__ == '__main__':
    main()
