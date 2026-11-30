# Positive DNS cache only: monotonic integer seconds, canonical keys.
class Cache:
    def __init__(self):
        self.entries = {}
    def put(self, key, value, ttl, now):
        self.entries.pop(key, None)
        if ttl > 0:
            self.entries[key] = (value, now + ttl)
    def get(self, key, now):
        item = self.entries.get(key)
        if item is None:
            return None
        value, expiry = item
        if now >= expiry:
            del self.entries[key]
            return None
        return value, expiry - now

c = Cache()
a = ('host.example.', 'IN', 'A')
aaaa = ('host.example.', 'IN', 'AAAA')
assert c.get(a, 0) is None
c.put(a, '192.0.2.7', 5, 10)
assert c.get(a, 10) == ('192.0.2.7', 5)
assert c.get(a, 14) == ('192.0.2.7', 1)
assert c.get(aaaa, 14) is None
assert c.get(a, 15) is None
c.put(a, '192.0.2.8', 0, 16)
assert c.get(a, 16) is None
print('DNS cache: 6 PASS')

# One loop-free switch; valid unicast sources and destinations only.
class Switch:
    def __init__(self, ports):
        self.ports = set(ports)
        self.table = {}
    def receive(self, ingress, src, dst):
        self.table[src] = ingress
        out = self.table.get(dst)
        if out is None:
            return self.ports - {ingress}
        return set() if out == ingress else {out}

s = Switch([1, 2, 3])
assert s.receive(1, 'A', 'B') == {2, 3}
assert s.table == {'A': 1}
assert s.receive(2, 'B', 'A') == {1}
assert s.receive(2, 'C', 'B') == set()
assert s.receive(3, 'A', 'B') == {2}
assert s.receive(2, 'B', 'A') == {3}
print('Switch learning: 6 PASS')

# Simplified TCP new-data window budget, no sequence wrap or recovery.
def budget(cwnd, rwnd, flight):
    return max(0, min(cwnd, rwnd) - flight)

for args, expected in [((8000,3000,1000),2000),
                       ((3000,8000,1000),2000),
                       ((8000,0,0),0),
                       ((2000,4000,3000),0),
                       ((4000,4000,0),4000)]:
    assert budget(*args) == expected
print('TCP window budget: 5 PASS')
