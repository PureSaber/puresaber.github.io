import os


def trial():
    r, w = os.pipe()
    value = 7
    pid = os.fork()
    if pid == 0:
        os.close(r)
        value += 5
        os.write(w, str(value).encode())
        os.close(w)
        os._exit(23)
    os.close(w)
    child, status = os.waitpid(pid, 0)
    with os.fdopen(r, 'rb') as pipe:
        child_value = int(pipe.read())
    return value, child_value, child == pid, os.waitstatus_to_exitcode(status)


for _ in range(5):
    assert trial() == (7, 12, True, 23)
print('process API: 5/5')
