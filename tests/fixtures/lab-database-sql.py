"""CS Learning: eighteen SQLite and database-system exercises.
Run with Python 3 (standard library only): python lab-database-sql.py
Databases use memory or self-created temporary files; no existing files or network are used.
"""
import argparse
import sqlite3
from contextlib import closing


def course_db():
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys=ON")
    assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)
    db.executescript("""
        CREATE TABLE module(id INTEGER PRIMARY KEY,title TEXT NOT NULL);
        CREATE TABLE lesson(id INTEGER PRIMARY KEY,
          module_id INTEGER NOT NULL REFERENCES module(id),minutes INTEGER);
        INSERT INTO module VALUES(1,'OS'),(2,'Network'),(3,'Database');
        INSERT INTO lesson VALUES(1,1,10),(2,1,NULL),(3,2,10);
    """)
    return db


def constraints():
    with closing(course_db()) as db:
        for row in [(1,1,20),(4,999,20),(4,None,20)]:
            try:
                db.execute("INSERT INTO lesson VALUES(?,?,?)", row)
            except sqlite3.IntegrityError:
                pass
            else:
                raise AssertionError(f"invalid row accepted: {row}")
        assert db.execute("SELECT count(*) FROM lesson").fetchone() == (3,)
        assert db.execute("SELECT id FROM lesson WHERE minutes IS NULL").fetchall() == [(2,)]
        print("constraints: duplicate PK, missing FK and NULL FK rejected; NULL minutes allowed")


def left_join():
    with closing(course_db()) as db:
        rows = db.execute("""
            SELECT m.id,COUNT(l.id),COUNT(l.minutes),SUM(l.minutes)
            FROM module m LEFT JOIN lesson l ON l.module_id=m.id
            GROUP BY m.id ORDER BY m.id
        """).fetchall()
        assert rows == [(1,2,1,10),(2,1,1,10),(3,0,0,None)]
        assert db.execute("SELECT minutes FROM lesson WHERE minutes=10").fetchall() == [(10,),(10,)]
        assert db.execute("SELECT DISTINCT minutes FROM lesson WHERE minutes=10").fetchall() == [(10,)]
        assert db.execute("SELECT 1 UNION SELECT 1").fetchall() == [(1,)]
        assert db.execute("SELECT 1 UNION ALL SELECT 1").fetchall() == [(1,),(1,)]
        print("left-join:", rows)


def closure(attributes, dependencies):
    out = set(attributes)
    while True:
        before = out.copy()
        for lhs, rhs in dependencies:
            if set(lhs) <= out:
                out.update(rhs)
        if out == before:
            return out


def normalization():
    fds = [("LC","G"),("C","T")]
    assert closure("LC",fds) == set("LCGT")
    assert closure("C",fds) == set("CT")
    assert closure("L",fds) == {"L"}
    rows = {(1,"OS",90,"A"),(2,"OS",80,"A"),(1,"DB",95,"B")}
    lcg = {(l,c,g) for l,c,g,t in rows}
    ct = {(c,t) for l,c,g,t in rows}
    assert {(l,c,g,t) for l,c,g in lcg for c2,t in ct if c == c2} == rows
    bad = {(1,0,7),(2,0,8)}
    ab = {(a,b) for a,b,c in bad}
    bc = {(b,c) for a,b,c in bad}
    assert len({(a,b,c) for a,b in ab for b2,c in bc if b == b2}) == 4
    print("normalization: LC is minimal; example rejoins exactly; lossy counterexample has 4 rows")
    # The sample is illustrative; the FD-based reasoning establishes the general result.


def nullable_lessons():
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE module(id INTEGER PRIMARY KEY);
        CREATE TABLE lesson(id INTEGER PRIMARY KEY,module_id INTEGER,minutes INTEGER);
        INSERT INTO module VALUES(1),(2),(3);
        INSERT INTO lesson VALUES(1,1,2),(2,1,2),(3,NULL,5);
    """)
    return db


def anti_join():
    with closing(nullable_lessons()) as db:
        queries = [
            "NOT EXISTS (SELECT 1 FROM lesson l WHERE l.module_id=m.id)",
            "m.id NOT IN (SELECT module_id FROM lesson)",
            "m.id NOT IN (SELECT module_id FROM lesson WHERE module_id IS NOT NULL)",
        ]
        def results():
            return [[r[0] for r in db.execute("SELECT m.id FROM module m WHERE "+q+" ORDER BY m.id")] for q in queries]
        assert results() == [[2,3],[],[2,3]]
        db.execute("DELETE FROM lesson")
        assert results() == [[1,2,3]]*3
        print("anti-join: NOT IN with NULL differs from NOT EXISTS; empty subquery checked")


def windows():
    with closing(nullable_lessons()) as db:
        rows = db.execute("""
            SELECT id,module_id,
              ROW_NUMBER() OVER(PARTITION BY module_id ORDER BY minutes,id),
              RANK() OVER(PARTITION BY module_id ORDER BY minutes),
              SUM(minutes) OVER(PARTITION BY module_id ORDER BY minutes,id
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW),
              SUM(minutes) OVER(PARTITION BY module_id ORDER BY minutes)
            FROM lesson ORDER BY module_id,minutes,id
        """).fetchall()
        assert rows == [(3,None,1,1,5,5),(1,1,1,1,2,4),(2,1,2,1,4,4)]
        print("windows:", rows)



def storage_pages():
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        for size in (512, 1024, 4096, 65536):
            path = Path(tmp) / f"pages-{size}.db"
            with closing(sqlite3.connect(path)) as db:
                db.execute(f"PRAGMA page_size={size}")
                db.execute("CREATE TABLE sample(id INTEGER PRIMARY KEY,payload TEXT)")
                db.executemany("INSERT INTO sample VALUES(?,?)",
                               ((i, "x"*100) for i in range(1, 501)))
                db.commit()
                actual = db.execute("PRAGMA page_size").fetchone()[0]
                count = db.execute("PRAGMA page_count").fetchone()[0]
                root = db.execute("SELECT rootpage FROM sqlite_schema WHERE name='sample'").fetchone()[0]
            raw = path.read_bytes()
            encoded = int.from_bytes(raw[16:18], "big")
            assert raw[:16] == b"SQLite format 3\0"
            assert actual == size == (65536 if encoded == 1 else encoded)
            assert len(raw) == count * size
            assert raw[100] in (5, 13)
            assert raw[(root-1)*size + (100 if root == 1 else 0)] in (5, 13)
            print("storage-pages:", size, "pages", count, "root", root)


def leaf_split():
    from bisect import bisect_left, bisect_right
    leaves = [[]]

    def separators():
        return [leaf[0] for leaf in leaves[1:]]

    def insert(key):
        p = bisect_right(separators(), key)
        leaf = leaves[p]
        i = bisect_left(leaf, key)
        if i < len(leaf) and leaf[i] == key:
            return
        leaf.insert(i, key)
        if len(leaf) > 3:
            leaves[p:p+1] = [leaf[:2], leaf[2:]]

    def scan(lo, hi):
        out = []
        for leaf in leaves[bisect_right(separators(), lo):]:
            for key in leaf:
                if key > hi:
                    return out
                if key >= lo:
                    out.append(key)
        return out

    keys = [1, 3, 5, 7]
    for key in keys:
        insert(key)
    assert leaves == [[1, 3], [5, 7]] and separators() == [5]
    assert scan(3, 6) == [3, 5]
    for key in (5, -10, 4, 9, 0, -1, 7, 8, 2):
        keys.append(key)
        insert(key)
        assert [k for leaf in leaves for k in leaf] == sorted(set(keys))
        assert all(1 <= len(leaf) <= 3 for leaf in leaves)
        for lo in range(-12, 11):
            for hi in range(lo, 11):
                assert scan(lo, hi) == [k for k in sorted(set(keys)) if lo <= k <= hi]
    print("leaf-split:", leaves, "separators", separators(),
          "(logical leaf model, no recursive internal pages)")


def query_plans():
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("CREATE TABLE lesson(id INTEGER PRIMARY KEY,module_id INTEGER,minutes INTEGER,payload TEXT)")
        db.executemany("INSERT INTO lesson VALUES(?,?,?,?)",
                       ((i, i%97, i%31, "p"+str(i)) for i in range(1, 5001)))
        q = "SELECT minutes FROM lesson WHERE module_id=4 AND minutes>=10 ORDER BY minutes"
        before = db.execute(q).fetchall()
        plan_before = db.execute("EXPLAIN QUERY PLAN "+q).fetchall()
        db.execute("CREATE INDEX ix_lesson_module_minutes ON lesson(module_id,minutes)")
        after = db.execute(q).fetchall()
        plan_after = db.execute("EXPLAIN QUERY PLAN "+q).fetchall()
        expected = sorted((i%31,) for i in range(1, 5001) if i%97 == 4 and i%31 >= 10)
        assert before == after == expected and len(expected) == 35
        assert db.execute(q.replace("FROM lesson", "FROM lesson NOT INDEXED")).fetchall() == expected
        print("query-plans:", len(after), "rows; before", plan_before, "after", plan_after)
        # EQP descriptions and optimizer choices vary by SQLite version.


def buffer_pool():
    from collections import OrderedDict
    import random

    class Pool:
        def __init__(self, capacity):
            self.capacity = capacity
            self.pages = OrderedDict()
            self.disk = {k: k*10 for k in range(6)}

        def fetch(self, k):
            if k not in self.pages:
                if len(self.pages) == self.capacity:
                    victim = next((v for v, p in self.pages.items() if p[1] == 0), None)
                    if victim is None:
                        return False
                    value, _, dirty = self.pages.pop(victim)
                    if dirty:
                        self.disk[victim] = value
                self.pages[k] = [self.disk[k], 0, False]
            self.pages[k][1] += 1
            self.pages.move_to_end(k)
            return True

        def unpin(self, k):
            if k not in self.pages or not self.pages[k][1]:
                return False
            self.pages[k][1] -= 1
            return True

        def write(self, k, value):
            if k not in self.pages or not self.pages[k][1]:
                return False
            self.pages[k][0] = value
            self.pages[k][2] = True
            return True

        def flush(self):
            for k, p in self.pages.items():
                if p[2]:
                    self.disk[k] = p[0]
                    p[2] = False

    rng = random.Random(123)
    for cap in range(1, 5):
        pool = Pool(cap)
        logical = pool.disk.copy()
        pins = {}
        order = []
        for _ in range(500):
            k, op, value = rng.randrange(6), rng.randrange(4), rng.randrange(10000)
            if op == 0:
                possible = k in pins or len(order) < cap or any(pins[x] == 0 for x in order)
                assert pool.fetch(k) == possible
                if possible:
                    if k in order:
                        order.remove(k)
                    elif len(order) == cap:
                        victim = next(x for x in order if pins[x] == 0)
                        order.remove(victim)
                        del pins[victim]
                        assert pool.disk[victim] == logical[victim]
                    pins[k] = pins.get(k, 0)+1
                    order.append(k)
            elif op == 1:
                expected = pins.get(k, 0) > 0
                assert pool.unpin(k) == expected
                if expected:
                    pins[k] -= 1
            elif op == 2:
                expected = pins.get(k, 0) > 0
                assert pool.write(k, value) == expected
                if expected:
                    logical[k] = value
            else:
                pool.flush()
                assert pool.disk == logical
            assert list(pool.pages) == order and len(order) <= cap
            for x, p in pool.pages.items():
                assert p[:2] == [logical[x], pins[x]]
            assert all(pool.disk[x] == logical[x] for x in logical if x not in pins)
        pool.flush()
        assert pool.disk == logical
    print("buffer-pool: 2000 seeded operations, LRU/pin/value oracle matched")


def transactions():
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "atomic.db"
        with closing(sqlite3.connect(path, isolation_level=None)) as a, \
             closing(sqlite3.connect(path, isolation_level=None)) as b:
            a.executescript("CREATE TABLE task(id INTEGER PRIMARY KEY,v INTEGER CHECK(v>=0));"
                            "INSERT INTO task VALUES(1,10),(2,20);")
            q = "SELECT v FROM task ORDER BY id"
            a.execute("BEGIN")
            a.execute("UPDATE task SET v=11 WHERE id=1")
            try:
                a.execute("UPDATE task SET v=-1 WHERE id=2")
            except sqlite3.IntegrityError:
                assert a.in_transaction
            else:
                raise AssertionError("CHECK accepted invalid row")
            assert a.execute(q).fetchall() == [(11,), (20,)]
            assert b.execute(q).fetchall() == [(10,), (20,)]
            a.execute("ROLLBACK")
            assert a.execute(q).fetchall() == b.execute(q).fetchall() == [(10,), (20,)]
            a.execute("BEGIN")
            a.execute("UPDATE task SET v=v+1")
            assert b.execute(q).fetchall() == [(10,), (20,)]
            a.execute("COMMIT")
            assert b.execute(q).fetchall() == [(11,), (21,)]
    print("transactions: statement ABORT, explicit rollback, commit visibility")


def wal_snapshot():
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "snapshot.db"
        with closing(sqlite3.connect(path, isolation_level=None)) as a, \
             closing(sqlite3.connect(path, isolation_level=None, timeout=0)) as b:
            assert a.execute("PRAGMA journal_mode=WAL").fetchone()[0] == "wal"
            a.executescript("CREATE TABLE task(v INTEGER); INSERT INTO task VALUES(10);")
            q = "SELECT v FROM task"
            b.execute("BEGIN")
            assert b.execute(q).fetchone() == (10,)
            a.execute("UPDATE task SET v=20")
            assert a.execute(q).fetchone() == (20,)
            assert b.execute(q).fetchone() == (10,)
            try:
                b.execute("UPDATE task SET v=30")
            except sqlite3.OperationalError as error:
                assert error.sqlite_errorcode == sqlite3.SQLITE_BUSY_SNAPSHOT, error
                print("wal-snapshot:", error.sqlite_errorname)
            else:
                raise AssertionError("stale read snapshot unexpectedly upgraded")
            b.execute("ROLLBACK")
            assert b.execute(q).fetchone() == (20,)
    print("wal-snapshot: old read, rejected write upgrade, fresh read")



def locking():
    from itertools import product
    class Locks:
        def __init__(self):
            self.held = {}
            self.shrinking = set()
            self.waits = {}
        def acquire(self, t, obj, mode):
            if t in self.shrinking:
                return False
            owners = self.held.setdefault(obj, {})
            old = owners.get(t)
            blockers = {u for u, m in owners.items()
                        if u != t and (mode == "X" or m == "X")}
            if blockers:
                self.waits[t] = blockers
                return False
            self.waits.pop(t, None)
            owners[t] = "X" if old == "X" else mode
            return True
        def release(self, t, obj):
            if t not in self.held.get(obj, {}):
                return False
            del self.held[obj][t]
            self.shrinking.add(t)
            return True
    def cycle(g):
        visiting, done = set(), set()
        def dfs(t):
            if t in visiting:
                return True
            if t in done:
                return False
            visiting.add(t)
            if any(dfs(u) for u in g[t]):
                return True
            visiting.remove(t)
            done.add(t)
            return False
        return any(dfs(t) for t in g)
    m = Locks()
    assert m.acquire(0,"a","S") and m.acquire(1,"a","S")
    assert not m.acquire(0,"a","X") and m.waits[0] == {1}
    assert m.release(1,"a") and m.acquire(0,"a","X")
    assert m.acquire(0,"a","S") and m.held["a"][0] == "X"
    assert not m.release(2,"a") and m.acquire(2,"b","X")
    assert m.release(0,"a") and not m.acquire(0,"b","S")
    assert not m.acquire(1,"a","S")
    edges = [(i,j) for i in range(3) for j in range(3) if i != j]
    for bits in product((False,True), repeat=len(edges)):
        g = {i:set() for i in range(3)}
        for (i,j),bit in zip(edges,bits):
            if bit: g[i].add(j)
        reach = [set(g[i]) for i in range(3)]
        for k in range(3):
            for i in range(3):
                if k in reach[i]: reach[i].update(reach[k])
        assert cycle(g) == any(i in reach[i] for i in range(3))
    print("locking: S/X, upgrade, no downgrade, shrinking phase, 64 wait graphs")
    # Waiting entries record the most recent blocked request, not a live scheduler.


def mvcc():
    class Store:
        def __init__(self):
            self.clock = 0
            self.versions = {k:[(0,1)] for k in ("a","b")}
        def begin(self):
            return self.clock, {}
        def read(self, tx, k):
            snap, writes = tx
            return writes[k] if k in writes else next(
                v for ts,v in reversed(self.versions[k]) if ts <= snap)
        def commit(self, tx):
            snap,writes = tx
            if any(self.versions[k][-1][0] > snap for k in writes):
                return False
            self.clock += 1
            for k,v in writes.items():
                self.versions[k].append((self.clock,v))
            return True
    db=Store()
    t,u=db.begin(),db.begin()
    assert [db.read(t,k) for k in ("a","b")] == [1,1]
    assert [db.read(u,k) for k in ("a","b")] == [1,1]
    t[1]["a"]=0
    u[1]["b"]=0
    assert db.read(t,"a")==0 and db.commit(t)
    assert db.read(u,"a")==1 and db.commit(u)
    fresh=db.begin()
    assert [db.read(fresh,k) for k in ("a","b")] == [0,0]
    t,u=db.begin(),db.begin()
    t[1]["a"]=2
    u[1]["a"]=3
    assert db.commit(t) and not db.commit(u)
    assert db.read(db.begin(),"a")==2
    print("mvcc: snapshot, read-own-writes, write skew and write-write rejection (SI model)")


def wal_recovery():
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"recovery.db"
        with closing(sqlite3.connect(path,isolation_level=None)) as a, \
             closing(sqlite3.connect(path,isolation_level=None)) as b:
            assert a.execute("PRAGMA journal_mode=WAL").fetchone()[0]=="wal"
            a.execute("PRAGMA wal_autocheckpoint=0")
            a.executescript("CREATE TABLE task(v INTEGER);INSERT INTO task VALUES(1);")
            a.execute("PRAGMA wal_checkpoint(TRUNCATE)")
            b.execute("BEGIN")
            q="SELECT v FROM task"
            assert b.execute(q).fetchone()==(1,)
            a.execute("UPDATE task SET v=2")
            assert a.execute(q).fetchone()==(2,) and b.execute(q).fetchone()==(1,)
            passive=a.execute("PRAGMA wal_checkpoint(PASSIVE)").fetchone()
            assert passive[1]>passive[2],passive
            b.execute("COMMIT")
            truncate=a.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
            assert truncate==(0,0,0) and Path(str(path)+"-wal").stat().st_size==0
            print("wal-recovery: passive",passive,"truncate",truncate)
    log=[("begin",1),("set","a",3),("commit",1),("begin",2),
         ("set","b",7),("set","a",9),("commit",2)]
    def replay(state, records):
        out=state.copy()
        pending={}
        for record in records:
            if record[0]=="begin": pending={}
            elif record[0]=="set": pending[record[1]]=record[2]
            elif record[0]=="commit": out.update(pending); pending={}
        return out
    for cut in range(len(log)+1):
        expected={"a":9 if cut>=7 else 3 if cut>=3 else 0,
                  "b":7 if cut>=7 else 0}
        got=replay({"a":0,"b":0},log[:cut])
        assert got==expected and replay(got,log[:cut])==got
    print("wal-recovery: 8 complete-record prefixes, assignment redo idempotence; not ARIES")


def join_algorithms():
    from collections import defaultdict
    from itertools import groupby,product
    import random
    def nested(a,b):
        return sorted((i,j) for i,x in enumerate(a) for j,y in enumerate(b)
                      if x is not None and x==y)
    def hashed(a,b):
        index=defaultdict(list)
        for j,y in enumerate(b):
            if y is not None: index[y].append(j)
        return sorted((i,j) for i,x in enumerate(a) if x is not None for j in index[x])
    def groups(xs):
        rows=sorted((x,i) for i,x in enumerate(xs) if x is not None)
        return [(k,[i for _,i in group]) for k,group in groupby(rows,key=lambda r:r[0])]
    def merged(a,b):
        left,right=groups(a),groups(b)
        i=j=0
        out=[]
        while i<len(left) and j<len(right):
            x,l=left[i]; y,r=right[j]
            if x==y: out.extend(product(l,r)); i+=1; j+=1
            elif x<y: i+=1
            else: j+=1
        return sorted(out)
    rng=random.Random(31)
    for _ in range(300):
        a,b=([rng.choice([None,-1,0,1,2]) for _ in range(rng.randrange(12))]
             for side in range(2))
        assert nested(a,b)==hashed(a,b)==merged(a,b)
    assert nested([1,1,None],[1,1,None])==[(0,0),(0,1),(1,0),(1,1)]
    print("join-algorithms: 300 seeded nested/hash/merge row-pair comparisons")


def query_optimization():
    import random
    rng=random.Random(19)
    for _ in range(200):
        a,b=([rng.choice([None,-1,0,1,2]) for _ in range(10)] for side in range(2))
        pred=lambda x:x is not None and x>=1
        after=[(i,j) for i,x in enumerate(a) for j,y in enumerate(b)
               if x is not None and x==y and pred(x)]
        before=[(i,j) for i,x in enumerate(a) if pred(x)
                for j,y in enumerate(b) if x==y]
        assert before==after
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript("CREATE TABLE a(k);CREATE TABLE b(k,v);"
                         "INSERT INTO a VALUES(1),(2);INSERT INTO b VALUES(1,0);")
        on=db.execute("SELECT a.k,b.v FROM a LEFT JOIN b ON a.k=b.k AND b.v=1 ORDER BY a.k").fetchall()
        where=db.execute("SELECT a.k,b.v FROM a LEFT JOIN b ON a.k=b.k WHERE b.v=1").fetchall()
        assert on==[(1,None),(2,None)] and where==[]
    keys=[0]*90+list(range(1,11))
    assert len(keys)==100 and len(set(keys))==11 and keys.count(0)==90
    print("query-optimization: 200 pushdowns; outer join differs; uniform estimate",100/11,"actual",90)


def execution_models():
    import random
    def execute(xs, threshold, k, b, mode):
        out=[]; rows=calls=0
        if k==0: return out,rows,calls
        stride={"row":1,"batch":b,"materialize":max(1,len(xs))}[mode]
        for start in range(0,len(xs),stride):
            chunk=xs[start:start+stride]
            rows+=len(chunk);calls+=1
            out.extend(2*x for x in chunk if x is not None and x>=threshold)
            if len(out)>=k: break
        return out[:k],rows,calls
    xs=[0,None,1,4,5,6,7,8]
    assert [execute(xs,4,2,4,m) for m in ("row","batch","materialize")]==[
        ([8,10],5,5),([8,10],8,2),([8,10],8,1)]
    rng=random.Random(17)
    for _ in range(500):
        xs=[rng.choice([None,-1,0,1,2,3]) for _ in range(rng.randrange(25))]
        threshold,k,b=rng.randrange(-2,5),rng.randrange(12),rng.randrange(1,9)
        row,batch,mat=[execute(xs,threshold,k,b,m) for m in ("row","batch","materialize")]
        expected=[2*x for x in xs if x is not None and x>=threshold][:k]
        assert row[0]==batch[0]==mat[0]==expected
        assert row[1]<=batch[1]<=row[1]+b-1
        assert mat[1]==(len(xs) if k else 0)
    print("execution-models: 500 ordered input/limit comparisons; counts, not CPU timing")


def external_sort():
    import random
    from math import ceil
    def sort_pages(records,p,b):
        pages=[records[i:i+p] for i in range(0,len(records),p)]
        if not pages:return [],[],0
        n=len(pages); reads=writes=0; runs=[]
        def pack(rows): return [rows[i:i+p] for i in range(0,len(rows),p)]
        for start in range(0,n,b):
            chunk=pages[start:start+b];reads+=len(chunk)
            run=pack(sorted(x for page in chunk for x in page))
            writes+=len(run);runs.append(run)
        counts=[len(runs)]
        while len(runs)>1:
            next_runs=[]
            for start in range(0,len(runs),b-1):
                group=runs[start:start+b-1]
                pos=[[0,0] for _ in group];reads+=len(group)
                output=[];buf=[]
                while True:
                    candidates=[(run[pg][idx],i) for i,(run,(pg,idx)) in
                                enumerate(zip(group,pos)) if pg<len(run)]
                    if not candidates:break
                    value,i=min(candidates);buf.append(value)
                    pg,idx=pos[i];idx+=1
                    if idx==len(group[i][pg]):
                        pg+=1;idx=0
                        if pg<len(group[i]):reads+=1
                    pos[i]=[pg,idx]
                    if len(buf)==p:output.append(buf);buf=[];writes+=1
                if buf:output.append(buf);writes+=1
                next_runs.append(output)
            runs=next_runs;counts.append(len(runs))
        return [x for page in runs[0] for x in page],counts,reads+writes
    rng=random.Random(7)
    for _ in range(300):
        p,b=rng.randrange(1,8),rng.randrange(3,8)
        records=[(rng.randrange(5),i) for i in range(rng.randrange(100))]
        before=records.copy()
        got,counts,io=sort_pages(records,p,b)
        n=ceil(len(records)/p)
        expected=[]
        if n:
            expected=[ceil(n/b)]
            while expected[-1]>1:expected.append(ceil(expected[-1]/(b-1)))
        assert got==sorted(before) and records==before and counts==expected
        assert io==2*n*len(counts)
    assert sort_pages([(i%3,i) for i in range(20)],2,3)[1:]==([4,2,1],60)
    print("external-sort: 300 seeded logical page cases, 10 pages/B=3 -> 60 I/Os")


CASES = {"constraints":constraints,"left-join":left_join,"normalization":normalization,
         "anti-join":anti_join,"windows":windows,
         "storage-pages":storage_pages,"leaf-split":leaf_split,"query-plans":query_plans,
         "buffer-pool":buffer_pool,"transactions":transactions,"wal-snapshot":wal_snapshot,
         "locking":locking,"mvcc":mvcc,"wal-recovery":wal_recovery,
         "join-algorithms":join_algorithms,"query-optimization":query_optimization,
         "execution-models":execution_models,"external-sort":external_sort}
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=["all", *CASES], nargs="?", default="all")
    case = parser.parse_args().case
    print("SQLite", sqlite3.sqlite_version)
    for fn in (CASES.values() if case == "all" else [CASES[case]]):
        fn()
    print("PASS")
