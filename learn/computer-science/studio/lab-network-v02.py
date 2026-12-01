import socket
from ipaddress import ip_address, ip_network

# Loopback only, two destination ports, no external traffic.
with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as a, socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as b, socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sender:
    for s in (a,b):
        s.bind(('127.0.0.1',0)); s.settimeout(2)
    sender.bind(('127.0.0.1',0))
    for target,data in [(a,b'ab'),(b,b'xyz'),(a,b'')]:
        sender.sendto(data,target.getsockname())
        got,peer=target.recvfrom(1024)
        assert (got,peer)==(data,sender.getsockname())
print('UDP: 3 datagrams PASS')

# Body framing only: assume one already validated Content-Length, ordinary 200 response.
def body(chunks,n):
    buf=b''.join(chunks)
    if len(buf)<n:
        raise EOFError('incomplete body')
    return buf[:n],buf[n:]
assert body([b'ab',b'cde'],3)==(b'abc',b'de')
assert body([b'abc'],3)==(b'abc',b'')
assert body(['\u4e2d'.encode()],3)==('中'.encode(),b'')
assert body([b'next'],0)==(b'',b'next')
try:
    body([b'ab'],3)
except EOFError:
    pass
else:
    raise AssertionError('short body accepted')
print('HTTP framing: 5 cases PASS')

# Single-interface IPv4 host model: one connected subnet and default gateway.
def next_hop(dst):
    d=ip_address(dst)
    return str(d) if d in ip_network('192.0.2.0/24') else '192.0.2.1'
def resolve(dst,cache):
    hop=next_hop(dst)
    return hop,cache.get(hop)
cache={'192.0.2.20':'02:00:00:00:00:20','192.0.2.1':'02:00:00:00:00:01'}
assert resolve('192.0.2.20',cache)==('192.0.2.20','02:00:00:00:00:20')
assert resolve('198.51.100.8',cache)==('192.0.2.1','02:00:00:00:00:01')
assert resolve('192.0.2.99',cache)==('192.0.2.99',None)
assert resolve('198.51.100.8',{})==('192.0.2.1',None)
print('ARP next-hop model: 4 cases PASS')
