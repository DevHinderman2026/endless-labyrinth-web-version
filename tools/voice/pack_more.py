"""Add a pack of new Bella recordings beside the ones the game has (web 9.0.0).

Run in Claude's workspace after tools/voice/catalog.mjs and tools/voice/record.py:

    python3 tools/voice/pack_more.py <catalog.json> <recordings folder> <web repository folder> <pack name> <name prefix>

    e.g. ... voice-bella4 vb_u9_

Every Bella entry of the catalog that has no recording in the game yet (by record.py's
fingerprint, tools/voice/recordings.json) goes into one new pack, packs/<pack name>-*.elpack,
named <prefix>1, <prefix>2, ... The packs the game has are left as they are, so nobody downloads
them again; a full rebuild (tools/voice/pack.py) would rename their recordings and drop the ones
only they hold (8.4.42). The prefix must hold an underscore after "vb_", which a name of the
first pack (base 36) never has, and no name may be in use. Entries named in SKIP (texts, one a
line, in an optional file given last) are left out.

Adds the pack to packs/manifest.json, its recordings to tools/voice/voice-lines.json and
tools/voice/recordings.json.
"""
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    cat_path, rec_dir, web, pack_name, prefix = sys.argv[1:6]
    skip = set(open(sys.argv[6], encoding='utf-8').read().split('\n')) if len(sys.argv) > 6 else set()
    if not prefix.startswith('vb_') or '_' not in prefix[3:]:
        raise SystemExit('the prefix must be vb_<something>_')
    rec = load('record_voice', 'record.py')
    pack = load('pack_voice', 'pack.py')
    cat = json.load(open(cat_path, encoding='utf-8'))
    prints_path = os.path.join(web, 'tools', 'voice', 'recordings.json')
    lines_path = os.path.join(web, 'tools', 'voice', 'voice-lines.json')
    manifest_path = os.path.join(web, 'packs', 'manifest.json')
    prints = json.load(open(prints_path, encoding='utf-8'))
    lines = json.load(open(lines_path, encoding='utf-8'))
    manifest = json.load(open(manifest_path))
    if pack_name in manifest['packs']:
        raise SystemExit(f'{pack_name} is already a pack')
    have = set(prints.values())
    new = [c for c in cat['bella'] if rec.fingerprint('bella', c) not in have and c['text'] not in skip]
    if not new:
        raise SystemExit('nothing new to pack')
    items = []
    for n, c in enumerate(new, 1):
        name = f'{prefix}{n}'
        if name in prints:
            raise SystemExit(f'the name {name} is in use')
        path = os.path.join(rec_dir, rec.fingerprint('bella', c) + '.ogg')
        if not os.path.exists(path):
            raise SystemExit(f'no recording for {c["text"]}')
        items.append(({'name': name, 'key': c['key'], 'end': c['end'], 'k': c['kind']}, path))
        prints[name] = rec.fingerprint('bella', c)
        lines['bella'].append({'name': name, 'kind': c['kind'], 'end': c['end'], 'text': c['text'], 'from': c['from']})
    fname, nbytes = pack.write_pack(pack_name, items, os.path.join(web, 'packs'))
    manifest['packs'][pack_name] = {'file': fname, 'bytes': nbytes}
    with open(manifest_path, 'w') as f:
        json.dump(manifest, f, indent=1)
        f.write('\n')
    with open(lines_path, 'w', encoding='utf-8') as f:
        json.dump(lines, f, indent=0, ensure_ascii=False)
        f.write('\n')
    with open(prints_path, 'w', encoding='utf-8') as f:
        json.dump(prints, f, indent=0, sort_keys=True)
        f.write('\n')
    print(f'{fname}: {len(items)} recordings, {nbytes / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
