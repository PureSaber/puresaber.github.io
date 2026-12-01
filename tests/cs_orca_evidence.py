"""Offline V-057-01 replay of the frozen first-batch Orca evidence ZIP.

No browser, no new speech, no acceptance verdict. Reads full logs, not the
capture byte slices. Run: python3 cs_orca_evidence.py evidence.zip --sha SHA
"""
import argparse
import json
import re
import zipfile

DAY = 86400_000000
SPEAK = re.compile(r"^(\d\d:\d\d:\d\d\.\d{6}) - SPEECH DISPATCHER: Speaking '(.*)' as string\s*$")


def micros(stamp):
    h, m, sec = stamp.split(":")
    s, us = sec.split(".")
    return ((int(h)*60 + int(m))*60 + int(s))*1_000000 + int(us)


def window(log, start, duration=5_000000):
    origin = micros(start)
    rows = []
    for line in log.splitlines():
        match = SPEAK.fullmatch(line)
        if match:
            stamp, payload = match.groups()
            delta = (micros(stamp) - origin) % DAY
            if delta < duration:
                rows.append((delta, stamp, payload))
    return sorted(rows)


def compact(text):
    return re.sub(r"\s+", "", text).casefold()


def evidence(rows, phrase, adjacent=False):
    target = compact(phrase)
    for i, row in enumerate(rows):
        if target in compact(row[2]):
            return [row[1:]]
        if adjacent and i+1 < len(rows) and rows[i+1][0]-row[0] <= 2_000000:
            nxt = rows[i+1]
            if target in compact(row[2]+nxt[2]):
                return [row[1:], nxt[1:]]
    return []


def replay(archive, sha):
    if archive.read("versions.txt").decode().splitlines()[0] != sha:
        raise ValueError("artifact source SHA mismatch")
    results = {}
    for case in ("save", "practice", "review"):
        prefix = f"orca/{case}/"
        report = json.loads(archive.read(prefix+"session.json"))
        if report.get("source_sha") != sha or report.get("mode") != case:
            raise ValueError(f"{case}: session source or mode mismatch")
        log = archive.read(prefix+"orca-debug.log").decode("utf-8")
        steps = {s["step"]: s for s in report["steps"]}
        trace = report["native_trace"]
        def check(step, phrase, key, *, adjacent=False, focus=None):
            row = steps[step]
            if row.get("interaction") != "executed" or not row.get("action_at"):
                return []
            start = row["action_at"]
            # Answer reading records the window immediately before the first Down.
            actions = [a for a in trace if a.get("action_at") and
                       (micros(a["action_at"])-micros(start)) % DAY < 100_000]
            action = next((a for a in actions if a["key"] == key), None)
            if not action:
                return []
            if focus and any(action[side].get("id") != focus for side in ("before", "after")):
                return []
            return evidence(window(log, action["action_at"]), phrase, adjacent)
        if case == "save":
            focus = "save-cs.digital-logic.gates"
            results["save-completed"] = check("save-isolated", "进度已保存：逻辑门 · 已完成。", "Return", focus=focus)
            results["save-reset"] = check("save-repeat", "进度已保存：逻辑门 · 未开始。", "Return", focus=focus)
        else:
            mode = check("native-browse-mode", "Browse mode", "a")
            # Require an actual disclosure action before the recorded mode switch.
            mode_at = steps["native-browse-mode"].get("action_at")
            opened = steps["native-answer-expand"].get("interaction") == "executed" and mode_at and any(
                a.get("key") == "Return" and a.get("before", {}).get("tag") == "SUMMARY"
                and a.get("action_at") and 0 < (micros(mode_at)-micros(a["action_at"])) % DAY < 10_000000
                and evidence(window(log, a["action_at"], 2_000000), "expanded") for a in trace)
            results[case+"-mode"] = mode
            phrase = "输出 NAND(NAND(a,n),NAND(b,n))；运行 lab" if case == "practice" else "按本练习约定为00。"
            results[case+"-answer"] = check("native-answer-read", phrase, "Down", adjacent=True) if mode and opened else []
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact")
    parser.add_argument("--sha", required=True)
    args = parser.parse_args()
    with zipfile.ZipFile(args.artifact) as archive:
        results = replay(archive, args.sha)
    print(json.dumps({"scope": "speech request replay only; no human listening verdict", "source_sha": args.sha,
                      "matches": results}, ensure_ascii=False, indent=2))
    return 0 if all(results.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
