import socket
from contextlib import contextmanager

@contextmanager
def connected():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.settimeout(2)
        listener.bind(('127.0.0.1', 0))
        listener.listen(1)
        with socket.create_connection(listener.getsockname(), timeout=2) as sender:
            peer, _ = listener.accept()
            with peer:
                peer.settimeout(2)
                yield sender, peer

def exact(sock, n):
    data = bytearray()
    while len(data) < n:
        chunk = sock.recv(min(2, n - len(data)))
        if not chunk:
            raise EOFError('incomplete record')
        data.extend(chunk)
    return bytes(data)

def record(sock):
    n = exact(sock, 1)[0]
    return exact(sock, n)

with connected() as (a, b):
    a.sendall(b'\x03abc\x00')
    a.sendall(b'\x04defg')
    a.shutdown(socket.SHUT_WR)
    results = [record(b), record(b), record(b), b.recv(1)]
    b.sendall(b'OK')
    b.shutdown(socket.SHUT_WR)
    results += [exact(a, 2), a.recv(1)]
assert results == [b'abc', b'', b'defg', b'', b'OK', b'']
with connected() as (a, b):
    a.sendall(b'\x03ab')
    a.shutdown(socket.SHUT_WR)
    try:
        record(b)
    except EOFError:
        incomplete = True
    else:
        incomplete = False
assert incomplete
print('tcp: 7/7', results, incomplete)
