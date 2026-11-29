import os
import subprocess
import sys
import threading


def exec_check():
    child = r'''
import os, sys
print('before', os.getpid(), flush=True)
code = "import os,sys; print('after',os.getpid(),sys.argv[1],os.environ['CS_LAB']); sys.exit(17)"
os.execve(sys.executable, [sys.executable, '-I', '-c', code, 'hello'], {'CS_LAB': 'new'})
print('unreachable', flush=True)
'''
    with subprocess.Popen([sys.executable, '-I', '-c', child], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as p:
        try:
            out, err = p.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.communicate()
            raise
        lines = out.splitlines()
        assert len(lines) == 2 and not err
        assert lines[0] == f'before {p.pid}'
        assert lines[1] == f'after {p.pid} hello new'
        assert p.returncode == 17
    print('exec: 4/4')


def condition_check():
    cv = threading.Condition()
    items, received = [], []
    waiting, rechecked = threading.Event(), threading.Event()

    def consumer():
        with cv:
            waiting.set()
            while not items:
                cv.wait()
                if not items:
                    rechecked.set()
            received.append(items.pop(0))

    t = threading.Thread(target=consumer, daemon=True)
    t.start()
    try:
        assert waiting.wait(3)
        with cv:
            cv.notify()
        assert rechecked.wait(3)
        with cv:
            assert not received and not items
            items.append(42)
            cv.notify()
        t.join(3)
        assert not t.is_alive()
        assert received == [42] and not items
    finally:
        if t.is_alive():
            with cv:
                items.append(42)
                cv.notify()
            t.join(3)
    print('condition: 5/5')


if __name__ == '__main__':
    exec_check()
    condition_check()
