"""CS Learning: five small SQLite/relational-model exercises.
Run with Python 3 (standard library only): python lab-database-sql.py
All databases are in memory; no existing files or network are used.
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


CASES = {"constraints":constraints,"left-join":left_join,"normalization":normalization,
         "anti-join":anti_join,"windows":windows}
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=["all", *CASES], nargs="?", default="all")
    case = parser.parse_args().case
    print("SQLite", sqlite3.sqlite_version)
    for fn in (CASES.values() if case == "all" else [CASES[case]]):
        fn()
    print("PASS")
