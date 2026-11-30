"""B-002/B-006: version 0.2 learning item validation; isolated fixtures."""
import unittest
from test_cs_catalog import fixture
from scripts.validate_cs_catalog import validate


def catalog():
    d = fixture()
    d["schema_version"] = "0.2.0"
    d["nodes"][0]["practice"] = [dict(
        id="practice.fixture.one", title="Synthetic lab",
        prompt="Predict the result.",
        completion_criteria=["Explain the result."], solution="Synthetic answer.",
        sources=["https://example.invalid/lab"])]
    d["nodes"][0]["review"] = [dict(
        id="review.fixture.one", prompt="Recall the result.",
        answer="Synthetic answer.", sources=["https://example.invalid/lab"])]
    return d


class LearningItemTests(unittest.TestCase):
    def test_valid(self):
        self.assertTrue(validate(catalog()))

    def test_item_migration(self):
        d = catalog()
        d["migrations"]["practice.fixture.old"] = "practice.fixture.one"
        self.assertTrue(validate(d))

    def test_invalid(self):
        cases = [
            ("duplicate across nodes", lambda d: d["nodes"][1]["practice"].extend(d["nodes"][0]["practice"])),
            ("wrong prefix", lambda d: d["nodes"][0]["practice"][0].update(id="review.fixture.two")),
            ("missing solution", lambda d: d["nodes"][0]["practice"][0].pop("solution")),
            ("missing criteria", lambda d: d["nodes"][0]["practice"][0].update(completion_criteria=[])),
            ("empty prompt", lambda d: d["nodes"][0]["practice"][0].update(prompt=" ")),
            ("bad source", lambda d: d["nodes"][0]["review"][0].update(sources=["http://example.invalid"])),
            ("empty answer", lambda d: d["nodes"][0]["review"][0].update(answer="")),
            ("wrong list type", lambda d: d["nodes"][0].update(review={})),
            ("cross namespace migration", lambda d: d["migrations"].update({"review.fixture.old": "practice.fixture.one"})),
            ("live migration source", lambda d: d["migrations"].update({"practice.fixture.one": None})),
        ]
        for name, mutate in cases:
            with self.subTest(name=name):
                d = catalog()
                mutate(d)
                with self.assertRaises(ValueError):
                    validate(d)


if __name__ == "__main__":
    unittest.main()
