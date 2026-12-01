import os
import tempfile
import threading
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer


def files():
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, 'sample')
        with open(path, 'wb') as f:
            f.write(b'abcdef')
        a = os.open(path, os.O_RDONLY)
        try:
            b = os.dup(a)
            try:
                c = os.open(path, os.O_RDONLY)
                try:
                    results = [os.read(a, 2), os.read(b, 2), os.read(c, 2)]
                    os.lseek(b, 1, os.SEEK_SET)
                    results += [os.read(a, 1), os.read(c, 1)]
                    os.close(a)
                    a = None
                    results += [os.read(b, 2)]
                    expected = [b'ab', b'cd', b'ab', b'b', b'c', b'cd']
                    for actual, want in zip(results, expected, strict=True):
                        assert actual == want, (actual, want)
                    print('files: 6/6', results)
                finally:
                    os.close(c)
            finally:
                os.close(b)
        finally:
            if a is not None:
                os.close(a)


class Server(HTTPServer):
    def __init__(self, address, handler):
        self.accepted = 0
        super().__init__(address, handler)

    def get_request(self):
        conn, addr = super().get_request()
        self.accepted += 1
        return conn, addr


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def do_GET(self):
        body = {'/one': b'abc', '/two': b'defg', '/three': b'hi'}[self.path]
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        if self.path != '/one':
            self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(body)


def http():
    with Server(('127.0.0.1', 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        client = HTTPConnection('127.0.0.1', server.server_port, timeout=3)
        try:
            trace = []
            for path in ('/one', '/two', '/three'):
                client.request('GET', path)
                response = client.getresponse()
                trace.append((response.status, response.read(), server.accepted, response.will_close))
            expected = [(200, b'abc', 1, False), (200, b'defg', 1, True), (200, b'hi', 2, True)]
            for actual, want in zip(trace, expected, strict=True):
                assert actual == want, (actual, want)
            print('http: 3/3', trace)
        finally:
            client.close()
            server.shutdown()
            thread.join(timeout=3)
            assert not thread.is_alive()


if __name__ == '__main__':
    files()
    http()
