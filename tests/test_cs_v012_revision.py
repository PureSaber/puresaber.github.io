"""V-012 independent counterexamples as author regression fixtures."""
import unittest
from test_cs_learning_items import catalog
from test_cs_catalog import fixture
from scripts.validate_cs_catalog import validate


class RevisionTests(unittest.TestCase):
    def test_types(self):
        cases = [
            *[(k, lambda d, k=k: d.update({k: {}})) for k in ("nodes", "resources", "routes")],
            ("bad node", lambda d: d["nodes"][0].update(title=None)),
            ("objectives string", lambda d: d["nodes"][0].update(objectives="abc")),
            ("concepts wrong type", lambda d: d["nodes"][0].update(concepts=[1])),
            ("next notes wrong type", lambda d: d["nodes"][0].update(next_notes=None)),
            ("route title", lambda d: d["routes"][0].update(title=" ")),
            ("resource title", lambda d: d["resources"][0].update(title=None)),
            ("resource authors", lambda d: d["resources"][0].update(authors="Author")),
            ("resource refs object", lambda d: d["nodes"][0].update(resource_refs={})),
            ("candidate empty goals", lambda d: d.update(status="candidate")),
        ]
        for label, mutate in cases:
            with self.subTest(label=label):
                d = catalog()
                mutate(d)
                with self.assertRaises(ValueError):
                    validate(d)

    def test_migrations(self):
        for make in (fixture, catalog):
            for old, new in (("unknown.old", None), ("res.retired", "cs.fixture.one"),
                             ("cs.retired", "cs.older"), ("cs.fixture.one", None)):
                with self.subTest(version=make()["schema_version"], old=old, new=new):
                    d = make()
                    d["migrations"].update({"cs.older": "cs.fixture.one", old: new})
                    with self.assertRaises(ValueError):
                        validate(d)
            d = make()
            d["migrations"].update({"cs.retired": None, "cs.older": "cs.fixture.one"})
            self.assertTrue(validate(d))

    def test_evidence_and_urls(self):
        for label, mutate in (
            ("infinite", lambda d: d["resources"][0].update(duration_minutes=float("inf"))),
            ("nan", lambda d: d["resources"][0].update(duration_minutes=float("nan"))),
            ("userinfo", lambda d: d["resources"][0].update(requested_url="https://user:secret@example.invalid/one")),
            ("item userinfo", lambda d: d["nodes"][0]["practice"][0].update(sources=["https://user@example.invalid/lab"])),
            ("bad date", lambda d: d["resources"][0].update(checked_at="20261129")),
        ):
            with self.subTest(label=label):
                d = catalog()
                mutate(d)
                with self.assertRaises(ValueError):
                    validate(d)
        d = catalog()
        for node in d["nodes"]:
            node.update(objectives=["Synthetic objective"], concepts=["Synthetic concept"])
        d["status"] = "candidate"
        self.assertTrue(validate(d))
        d["status"] = "reviewed"
        with self.assertRaises(ValueError):
            validate(d)
        d["resources"][0].update(evidence="Synthetic evidence", checked_at="2026-11-29")
        self.assertTrue(validate(d))

    def test_empty_fixture(self):
        d = catalog()
        d.update(nodes=[], resources=[], routes=[])
        self.assertTrue(validate(d))


if __name__ == "__main__":
    unittest.main()
