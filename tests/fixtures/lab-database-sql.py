"""CS Learning: eleven SQLite and database-system exercises.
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


CASES = {"constraints":constraints,"left-join":left_join,"normalization":normalization,
         "anti-join":anti_join,"windows":windows,
         "storage-pages":storage_pages,"leaf-split":leaf_split,"query-plans":query_plans,
         "buffer-pool":buffer_pool,"transactions":transactions,"wal-snapshot":wal_snapshot}
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=["all", *CASES], nargs="?", default="all")
    case = parser.parse_args().case
    print("SQLite", sqlite3.sqlite_version)
    for fn in (CASES.values() if case == "all" else [CASES[case]]):
        fn()
    print("PASS")
