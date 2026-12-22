"""Add a pack of a new character's recordings beside the ones the game has (web 10.0.2).

Run in Claude's workspace after tools/voice/record.py:

    python3 tools/voice/pack_cast.py <catalog.json> <recordings folder> <web repository folder> <pack name>

Every cast entry of the catalog with no recording in the game yet (tools/voice/recordings.json, by its line's id) goes into
one new pack, packs/<pack name>-*.elpack. The packs the game has are left as they are, so nobody downloads them again.
Adds the pack to packs/manifest.json and its lines to tools/voice/voice-lines.json and recordings.json.
"""
import json
import os
import sys

from pack import write_pack
from record import fingerprint


def main():
    cat_path, rec_dir, web, pack_name = sys.argv[1:5]
    at = lambda *p: os.path.join(web, *p)
    paths = [at('tools', 'voice', 'recordings.json'), at('tools', 'voice', 'voice-lines.json'), at('packs', 'manifest.json')]
    prints, lines, manifest = [json.load(open(p, encoding='utf-8')) for p in paths]
    if pack_name in manifest['packs']:
        raise SystemExit(f'{pack_name} is already a pack')
    new = [c for c in json.load(open(cat_path, encoding='utf-8'))['cast'] if f"vc_{c['id']}" not in prints]
    if not new:
        raise SystemExit('nothing new to pack')
    items = []
    for c in new:
        name = f"vc_{c['id']}"
        prints[name] = fingerprint('cast', c)
        items.append(({'name': name}, os.path.join(rec_dir, prints[name] + '.ogg')))
        lines['cast'].append({'name': name, 'voice': c['voice'], 'text': c['text']})
    fname, nbytes = write_pack(pack_name, items, at('packs'))
    manifest['packs'][pack_name] = {'file': fname, 'bytes': nbytes}
    for p, d, how in zip(paths, (prints, lines, manifest), ({'indent': 0, 'sort_keys': True}, {'indent': 0, 'ensure_ascii': False}, {'indent': 1})):
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(d, f, **how)
            f.write('\n')
    print(f'{fname}: {len(items)} recordings, {nbytes / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
