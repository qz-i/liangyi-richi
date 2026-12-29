"""Verify or copy the saved Mahjong training checkpoint. No training is run."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import zipfile

HERE = Path(__file__).resolve().parent
SNAPSHOT = HERE.parent / 'review/study/v14'


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_bytes())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def path_at(root, key):
    p = PurePosixPath(key)
    check(key and not p.is_absolute() and '..' not in p.parts and ':' not in key
          and '\\' not in key and str(p) == key, f'Unsafe path {key}')
    target = root / p
    check(target.resolve().is_relative_to(root.resolve()), f'Outside checkpoint {key}')
    return target


def verify_model():
    state = read(SNAPSHOT / 'run15/progress.json')
    check(state == read(SNAPSHOT / 'run15/0026/complete.json'), 'Mismatched generation')
    check(state['bundle'] == 'focus15-0026' and state['iteration'] == 27, 'Unexpected bundle')
    bundle = SNAPSHOT / 'bundles' / state['bundle']
    for name, digest in read(bundle / 'lock.json').items():
        check(sha(path_at(bundle, name).read_bytes()) == digest, f'Weight mismatch {name}')
    for role in range(4):
        m = read(SNAPSHOT / f'models/{role}.json')
        check(m == state['leaders'][str(role)][0] and m['revision'] == 500 + role,
              f'Candidate mismatch {role}')
    for p in (SNAPSHOT / 'pivots').glob('*/info.json'):
        check(read(p)['hash'] == sha((p.parent / 'pivot.net').read_bytes()),
              f'Network mismatch {p.parent.name}')
    check([m['no'] for m in read(SNAPSHOT / 'pool.json')['pool']]
          == [381, 115, 352, 312, 48, 230, 141, 272], 'Opponent pool mismatch')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--restore', type=Path, metavar='NEW_DIRECTORY',
                        help='Also restore all training records to a new directory')
    args = parser.parse_args()
    dest = args.restore.resolve() if args.restore else None
    if dest is not None:
        check(not dest.exists(), f'Choose a new directory, {dest} already exists')
    index = read(HERE / 'index.json')
    check(index['format'] == 1, 'Unknown checkpoint format')
    hashes = dict(index['primary'])
    files = index['files']
    copies = index['copies']
    check(not (hashes.keys() & files.keys() or hashes.keys() & copies.keys()
               or files.keys() & copies.keys()), 'Overlapping names')
    for name, digest in hashes.items():
        check(sha(path_at(SNAPSHOT, name).read_bytes()) == digest, f'File mismatch {name}')
    verify_model()
    packed = {}
    for part, digest in index['volumes'].items():
        path = path_at(HERE / 'history', part)
        check(sha(path.read_bytes()) == digest, f'Archive mismatch {part}')
        with zipfile.ZipFile(path) as archive:
            for entry in archive.infolist():
                name = entry.filename
                check(name in files and name not in packed, f'Unexpected archive entry {name}')
                check(sha(archive.read(entry)) == files[name], f'Content mismatch {name}')
                path_at(SNAPSHOT, name)
                packed[name] = part
    check(packed.keys() == files.keys(), 'Archive entries missing')
    hashes.update(files)
    for name, original in copies.items():
        check(original in hashes and original not in copies, f'Missing original {original}')
        path_at(SNAPSHOT, name)
        hashes[name] = hashes[original]
    print(f'OK  {len(hashes)} files, {len(index["volumes"])} archives, 4 development candidates')
    if dest is None:
        return
    dest.mkdir(parents=True, exist_ok=False)
    for name in index['primary']:
        target = path_at(dest, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SNAPSHOT / name, target)
    for part in index['volumes']:
        with zipfile.ZipFile(HERE / 'history' / part) as archive:
            for entry in archive.infolist():
                target = path_at(dest, entry.filename)
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as src, target.open('xb') as dst:
                    shutil.copyfileobj(src, dst)
    for name, original in copies.items():
        target = path_at(dest, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(dest / original, target)
    for name, digest in hashes.items():
        check(sha((dest / name).read_bytes()) == digest, f'Restore mismatch {name}')
    print(f'Restored and verified {dest}')


if __name__ == '__main__':
    main()
