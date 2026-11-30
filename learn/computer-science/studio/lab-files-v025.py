import os
import stat
import tempfile
from pathlib import Path


def links():
    with tempfile.TemporaryDirectory() as d:
        a, b, s = (Path(d) / name for name in ('a', 'b', 's'))
        a.write_bytes(b'old')
        os.link(a, b)
        os.symlink('a', s)
        with a.open('rb') as f:
            identity = lambda st: (st.st_dev, st.st_ino)
            checks = []
            checks.append((identity(a.stat()) == identity(b.stat()), a.stat().st_nlink))
            checks.append((stat.S_ISLNK(s.lstat().st_mode), os.readlink(s), s.read_bytes()))
            b.write_bytes(b'new')
            checks.append((a.read_bytes(), s.read_bytes()))
            a.unlink()
            checks.append((b.stat().st_nlink, s.is_symlink(), s.exists(), b.read_bytes()))
            a.write_bytes(b'other')
            checks.append((s.read_bytes(), b.read_bytes(), identity(a.stat()) != identity(b.stat())))
            b.unlink()
            checks.append((os.fstat(f.fileno()).st_nlink, f.read(), s.read_bytes()))
            expected = [(True, 2), (True, 'a', b'old'), (b'new', b'new'),
                        (1, True, False, b'new'), (b'other', b'new', True),
                        (0, b'new', b'other')]
            for actual, want in zip(checks, expected, strict=True):
                assert actual == want, (actual, want)
            print('links: 6/6', checks)


def blocks():
    # 16-byte blocks; 2 direct pointers; 4 entries in a single indirect block.
    direct, indirect, index_block, size = [9, 3], [14, 6, 18, None], 11, 69

    def locate(offset):
        if not 0 <= offset < size:
            return None
        logical, within = divmod(offset, 16)
        if logical < len(direct):
            return logical, direct[logical], within, []
        return logical, indirect[logical - len(direct)], within, [index_block]

    cases = [(0, (0, 9, 0, [])), (15, (0, 9, 15, [])),
             (16, (1, 3, 0, [])), (31, (1, 3, 15, [])),
             (32, (2, 14, 0, [11])), (63, (3, 6, 15, [11])),
             (68, (4, 18, 4, [11])), (69, None), (95, None), (-1, None)]
    for offset, want in cases:
        assert locate(offset) == want, offset
    assert (len(direct) + len(indirect)) * 16 == 96
    assert (size + 15) // 16 == 5
    print('blocks: 12/12')


if __name__ == '__main__':
    links()
    blocks()
