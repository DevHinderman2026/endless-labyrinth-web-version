"""Makes the recordings of again1190.mjs (web 11.9.0), as record.py does; the one with a `cut` is made whole and cut where its
first word ends, at the hiss that begins the next one (Russell chose eighteen as it sounds in "18 shots left").

    python3 tools/voice/again1190.py <list.json> <kokoro-v1.0.onnx> <voices-v1.0.bin> <recordings folder>
"""
import importlib.util
import json
import os
import subprocess
import sys
import wave

import numpy as np
import onnxruntime as ort

spec = importlib.util.spec_from_file_location('record', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'record.py'))
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)


def hiss(y):
    """Where the first long hiss (the sh of shots) begins after the middle of the word: the samples before it are the word."""
    n = int(0.01 * R.RATE)
    hi = []
    for i in range(0, len(y) - n, n):
        f = np.abs(np.fft.rfft(y[i:i + n] * np.hanning(n))) ** 2
        fr = np.fft.rfftfreq(n, 1 / R.RATE)
        hi.append(f[fr > 2500].sum() / (f.sum() + 1e-12) if np.sqrt(np.mean(y[i:i + n] ** 2)) > 0.01 else 0.0)
    for i in range(30, len(hi) - 5):
        if all(h > 0.5 for h in hi[i:i + 5]):
            return i * n
    raise SystemExit('no hiss found')


def main():
    cat_path, model, voices, out = sys.argv[1:5]
    cat = json.load(open(cat_path, encoding='utf-8'))
    os.makedirs(out, exist_ok=True)
    sess = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
    table = np.load(voices)['af_bella']
    names = [i.name for i in sess.get_inputs()]
    for c in cat['bella']:
        if c.get('cut') and '|cut ' not in c['phonemes']:
            c['phonemes'] += '|cut ' + c['cut']             # (so that its fingerprint is its own)
        ids = c['ids']
        x = sess.run(None, {names[0]: np.array([[0] + ids + [0]], dtype=np.int64),
                            names[1]: table[min(len(ids), len(table) - 1)].reshape(1, -1).astype(np.float32),
                            names[2]: np.array([float(c.get('speed', 1.0))], dtype=np.float32)})[0].reshape(-1)
        y = R.shape(x, R.RMS['bella'])
        if c.get('cut'):
            at = hiss(y)
            y = y[:at].copy()
            edge = int(0.008 * R.RATE)
            y[-edge:] *= np.linspace(1, 0, edge)
        ogg = os.path.join(out, R.fingerprint('bella', c) + '.ogg')
        with wave.open(ogg + '.wav', 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(R.RATE)
            w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ogg + '.wav', '-c:a', 'libvorbis', '-q:a', R.QUALITY, '-map_metadata', '-1',
                        '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', ogg], check=True)
        os.remove(ogg + '.wav')
        print(f"{len(y) / R.RATE:.2f} s  {c['text']}")
    json.dump(cat, open(cat_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
