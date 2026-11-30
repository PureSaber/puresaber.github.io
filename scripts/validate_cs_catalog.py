"""B-002 catalog validator (V-012 revision); standard library only."""
import json
import math
import re
import sys
from datetime import date
from urllib.parse import urlsplit

TYPES = set("course_container video audio book article documentation exercise paper".split())
SCENES = set("audio_only screen_required focused_reading hands_on bite_sized systematic".split())
ROLES = {"primary", "supplementary"}
ID = re.compile(r"[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+\Z")

NAMESPACES = {"cs", "res", "route", "practice", "review"}


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def strings(value):
    return isinstance(value, list) and all(nonempty(v) for v in value)


def url(value):
    if not nonempty(value) or any(c.isspace() or ord(c) < 32 for c in value):
        return False
    try:
        parsed = urlsplit(value)
        return (parsed.scheme == "https" and bool(parsed.hostname)
                and parsed.username is None and parsed.password is None
                and (parsed.port is None or 0 < parsed.port <= 65535))
    except ValueError:
        return False


def validate_learning_items(nodes):
    """v0.2 inline practice/review contract. Each ID has one owning node."""
    seen = set()
    def require(ok, msg):
        if not ok:
            raise ValueError(msg)
    def nonempty(value):
        return isinstance(value, str) and bool(value.strip())
    def strings(value):
        return isinstance(value, list) and bool(value) and all(nonempty(v) for v in value)
    for node in nodes.values():
        for kind, required in (
            ("practice", ("id", "title", "prompt", "completion_criteria", "solution", "sources")),
            ("review", ("id", "prompt", "answer", "sources")),
        ):
            require(isinstance(node[kind], list), kind + " must be a list")
            for item in node[kind]:
                require(isinstance(item, dict) and set(required) <= item.keys(), "missing " + kind + " fields")
                key = item["id"]
                require(nonempty(key) and ID.fullmatch(key) and key.startswith(kind + "."), "invalid " + kind + " ID")
                require(key not in seen, "duplicate learning item ID: " + key)
                seen.add(key)
                require(nonempty(item["prompt"]), "empty prompt")
                require(strings(item["sources"]) and all(url(v) for v in item["sources"]), "learning item sources")
                if kind == "practice":
                    require(nonempty(item["title"]) and nonempty(item["solution"]) and strings(item["completion_criteria"]), "practice content")
                else:
                    require(nonempty(item["answer"]), "empty answer")
    return seen

def validate(d):
    def require(ok, msg):
        if not ok:
            raise ValueError(msg)
    def fields(obj, keys):
        require(isinstance(obj, dict) and set(keys) <= obj.keys(), "missing fields: " + str(keys))
    def index(items, prefix):
        require(isinstance(items, list), prefix + " collection must be a list")
        out = {}
        for item in items:
            fields(item, ["id"])
            key = item["id"]
            require(isinstance(key, str) and ID.fullmatch(key) and key.startswith(prefix), "invalid ID")
            require(key not in out, "duplicate ID: " + key)
            out[key] = item
        return out
    def refs(values, target):
        require(strings(values) and len(values) == len(set(values)), "duplicate or invalid references")
        require(all(v in target for v in values), "dangling reference")
    fields(d, ["schema_version","status","nodes","resources","routes","migrations"])
    require(d["schema_version"] in {"0.1.0", "0.2.0"} and d["status"] in {"fixture","candidate","reviewed"}, "version/status")
    require(isinstance(d["migrations"], dict), "migrations must be an object")
    n = index(d["nodes"], "cs.")
    r = index(d["resources"], "res.")
    routes = index(d["routes"], "route.")
    seen = set()
    for key, x in r.items():
        fields(x, "id title authors institution requested_url resolved_url observed_version checked_at evidence type difficulty language fee duration_minutes recommendation scenes audio_grade audio_evidence parent_id".split())
        require(nonempty(x["title"]), "resource title")
        require(x["authors"] is None or strings(x["authors"]), "resource authors")
        for field in ("institution", "observed_version", "evidence", "difficulty", "language", "fee", "recommendation", "audio_evidence"):
            require(x[field] is None or nonempty(x[field]), "resource " + field)
        require(nonempty(x["type"]) and x["type"] in TYPES and nonempty(x["audio_grade"]) and x["audio_grade"] in {"A","B","C","U"}, "resource enum")
        require(strings(x["scenes"]) and set(x["scenes"]) <= SCENES and len(x["scenes"]) == len(set(x["scenes"])), "scene enum")
        require(url(x["requested_url"]) and (x["resolved_url"] is None or url(x["resolved_url"])), "URL")
        canonical = x["resolved_url"] or x["requested_url"]
        require(canonical not in seen, "duplicate resource URL")
        seen.add(canonical)
        if x["checked_at"] is not None:
            require(nonempty(x["checked_at"]) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", x["checked_at"]), "checked_at date")
            date.fromisoformat(x["checked_at"])
        require(x["duration_minutes"] is None or (type(x["duration_minutes"]) in (int,float) and x["duration_minutes"] > 0 and (type(x["duration_minutes"]) is int or math.isfinite(x["duration_minutes"]))), "duration")
        if x["audio_grade"] == "A":
            require(x["type"] in {"audio","video"} and isinstance(x["audio_evidence"], str) and bool(x["audio_evidence"].strip()), "A requires content evidence")
        require("audio_only" not in x["scenes"] or x["audio_grade"] == "A", "audio_only requires A")
        if x["parent_id"] is not None:
            require(x["parent_id"] in r and x["parent_id"] != key and r[x["parent_id"]]["type"] == "course_container" and r[x["parent_id"]]["parent_id"] is None, "invalid container")
    for key,x in n.items():
        fields(x, "id title objectives concepts required suggested resource_refs practice review next_refs next_notes".split())
        require(nonempty(x["title"]), "node title")
        for field in ("objectives", "concepts", "next_notes"):
            require(strings(x[field]), "node " + field)
        if d["status"] != "fixture":
            require(bool(x["objectives"]) and bool(x["concepts"]), "node requires objectives and concepts")
        for field in ("practice", "review"):
            require(isinstance(x[field], list), field + " must be a list")
        require(isinstance(x["resource_refs"], list), "resource_refs must be a list")
        for item in x["resource_refs"]:
            fields(item, ["resource_id", "role"])
            require(nonempty(item["resource_id"]) and nonempty(item["role"]) and item["role"] in ROLES, "teaching role")
        for k in ("required","suggested","next_refs"):
            refs(x[k],n)
            require(key not in x[k], "self reference")
        refs([v["resource_id"] for v in x["resource_refs"]],r)
        if d["status"] == "reviewed":
            for link in x["resource_refs"]:
                if link["role"] == "primary":
                    resource = r[link["resource_id"]]
                    require(nonempty(resource["evidence"]) and resource["checked_at"] is not None, "reviewed primary resource requires evidence and date")
    visiting, done = set(), set()
    def visit(k):
        require(k not in visiting, "hard prerequisite cycle")
        if k in done:
            return
        visiting.add(k)
        for p in n[k]["required"]:
            visit(p)
        visiting.remove(k)
        done.add(k)
    for k in n:
        visit(k)
    for x in routes.values():
        fields(x, ["id","title","node_refs"])
        require(nonempty(x["title"]), "route title")
        refs(x["node_refs"],n)
    live = set(n)|set(r)|set(routes)
    if d["schema_version"] == "0.2.0":
        live |= validate_learning_items(n)
    for old,new in d["migrations"].items():
        require(nonempty(old) and ID.fullmatch(old) and old.split(".")[0] in NAMESPACES and old not in live, "invalid migration source")
        require(new is None or (nonempty(new) and new in live), "invalid migration target")
        require(new is None or old.split(".")[0] == new.split(".")[0], "cross-namespace migration")
    return True

if __name__ == "__main__":
    try:
        with open(sys.argv[1], encoding="utf-8") as f:
            validate(json.load(f))
        print("catalog validation passed")
    except (ValueError, KeyError, TypeError, IndexError) as e:
        sys.exit("catalog validation failed: " + str(e))
