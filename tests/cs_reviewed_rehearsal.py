"""CI-only status rehearsal; never modifies the original candidate checkout."""
import argparse
import hashlib
import json
from pathlib import Path

CATALOG = Path('learn/computer-science/studio/catalog.json')


def read_catalog(path):
    return json.loads(path.read_text(encoding='utf-8'))


def reviewed_copy(data):
    if data['status'] != 'candidate':
        raise ValueError('Expected a candidate catalog')
    return {**data, 'status': 'reviewed'}


def prepare(source, rehearsal):
    if source.resolve() == rehearsal.resolve():
        raise ValueError('Rehearsal must use a separate checkout')
    original = source / CATALOG
    target = rehearsal / CATALOG
    before = original.read_bytes()
    if target.read_bytes() != before:
        raise ValueError('Rehearsal input differs from candidate')
    data = reviewed_copy(read_catalog(original))
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if original.read_bytes() != before or read_catalog(target) != data:
        raise ValueError('Status-only rehearsal failed')


def inventory(root):
    return {p.relative_to(root) for p in root.rglob('*') if p.is_file()}


def verify(candidate, rehearsal, source):
    a, b = inventory(candidate), inventory(rehearsal)
    if a != b or CATALOG not in a:
        raise ValueError('Rehearsal artifact paths differ or catalog missing')
    changed = sorted(str(p) for p in a if (candidate / p).read_bytes() != (rehearsal / p).read_bytes())
    if changed != [str(CATALOG)]:
        raise ValueError(f'Unexpected artifact changes: {changed}')
    original = read_catalog(candidate / CATALOG)
    if (candidate / CATALOG).read_bytes() != (source / CATALOG).read_bytes():
        raise ValueError('Candidate artifact differs from source')
    if read_catalog(rehearsal / CATALOG) != reviewed_copy(original):
        raise ValueError('Rehearsal catalog differs beyond status')
    return {'mode': 'ci_only_reviewed_rehearsal', 'release_authorized': False,
            'file_count': len(a), 'changed_paths': changed,
            'candidate_catalog_sha256': hashlib.sha256((candidate / CATALOG).read_bytes()).hexdigest(),
            'rehearsal_catalog_sha256': hashlib.sha256((rehearsal / CATALOG).read_bytes()).hexdigest()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    for command, names in [('prepare', ('source', 'rehearsal')), ('verify', ('candidate', 'rehearsal', 'source'))]:
        p = sub.add_parser(command)
        for name in names:
            p.add_argument(name, type=Path)
    args = parser.parse_args()
    if args.command == 'prepare':
        prepare(args.source, args.rehearsal)
    else:
        print(json.dumps(verify(args.candidate, args.rehearsal, args.source), indent=2))


if __name__ == '__main__':
    main()
