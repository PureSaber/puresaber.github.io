import os
import tempfile
from pathlib import Path


def check(actual, expected):
    assert actual == expected, (actual, expected)


def lab():
    with tempfile.TemporaryDirectory() as root:
        directory = Path(root)
        dst, tmp = directory / 'state', directory / 'state.tmp'
        dst.write_bytes(b'old')
        fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
        try:
            with dst.open('rb') as old:
                with tmp.open('wb') as out:
                    out.write(b'new')
                    out.flush()
                    os.fsync(out.fileno())
                check(dst.read_bytes(), b'old')
                check(tmp.read_bytes(), b'new')
                os.replace(tmp, dst)
                check(dst.read_bytes(), b'new')
                check(old.read(), b'old')
                check(tmp.exists(), False)
                os.fsync(fd)
                check(dst.read_bytes(), b'new')
        finally:
            os.close(fd)
    print('file: 6/6 (visibility and successful sync calls; no power loss)')


if __name__ == '__main__':
    lab()
