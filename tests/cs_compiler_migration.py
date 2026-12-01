"""B-007/B-008: old-catalog to expanded-catalog browser compatibility.
The frozen response uses exact tracked bytes; both versions share the same
studio shell and progress implementation. No real user storage is accessed.
"""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from cs_browser_smoke import server
from cs_compiler_preview import STUDIO, FROZEN, blob, load

KEY = "cs-learning.studio.candidate.v1"
KINDS = ("nodes", "practice", "review")
FUTURE = 4070908800000


def old_state(catalog):
    state = {"version": 1, "nodes": {}, "practice": {}, "review": {}, "retired": {}}
    for n in catalog["nodes"]:
        state["nodes"][n["id"]] = {"status": "completed"}
        for p in n["practice"]:
            state["practice"][p["id"]] = {"completed": True}
        for q in n["review"]:
            state["review"][q["id"]] = {"level": 3, "due": FUTURE, "attempts": 4}
    assert tuple(len(state[k]) for k in KINDS) == (35, 62, 61)
    return state


def run(site, frozen):
    raw = frozen.read_bytes()
    assert blob(raw) == FROZEN
    old = json.loads(raw)
    expanded = load(site / STUDIO / "catalog.json")
    assert old["migrations"] == expanded["migrations"] == {}
    assert expanded["nodes"][:35] == old["nodes"]
    state = old_state(old)
    added = expanded["nodes"][35:]
    assert len(added) == 34
    new = added[0]
    nid, pid, qid = new["id"], new["practice"][0]["id"], new["review"][0]["id"]
    with server(site) as url, sync_playwright() as p:
        browser = p.chromium.launch()
        for label, size in [("desktop", {"width": 1440, "height": 900}),
                            ("mobile", {"width": 390, "height": 844})]:
            ctx = browser.new_context(viewport=size, accept_downloads=True)
            try:
                ctx.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(url + "/") else route.abort())
                path = url + "/learn/computer-science/studio/"
                def old_response(route):
                    route.fulfill(status=200, content_type="application/json", body=raw)
                ctx.route(path + "catalog.json", old_response)
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))

                def stored():
                    return page.evaluate("(key) => localStorage.getItem(key)", KEY)

                def upload(value):
                    page.locator("#import").set_input_files({
                        "name": "synthetic-progress.json", "mimeType": "application/json",
                        "buffer": json.dumps(value).encode("utf-8")})

                def exported():
                    with page.expect_download() as event:
                        page.locator("#export").click()
                    return load(Path(event.value.path()))

                assert page.goto(path).ok
                expect(page.locator("#nodes article")).to_have_count(35)
                expect(page.locator("#summary h3")).to_have_text("0 / 35 知识点已完成")
                upload(state)
                expect(page.locator("#notice")).to_have_text("进度已导入。")
                expect(page.locator("#summary h3")).to_have_text("35 / 35 知识点已完成")
                expect(page.locator("#cards article")).to_have_count(0)
                old_export = exported()
                assert old_export == state
                before = stored()
                assert json.loads(before) == state

                # Same origin and localStorage, new exact built catalog; no seed
                # script or storage mutation on the transition.
                ctx.unroute(path + "catalog.json", old_response)
                assert page.reload().ok
                expect(page.locator("#nodes article")).to_have_count(69)
                expect(page.locator("#summary h3")).to_have_text("35 / 69 知识点已完成")
                expect(page.locator("#cards article")).to_have_count(34)
                expect(page.locator("#notice")).to_have_text("")
                assert stored() == before, "catalog expansion wrote old storage on boot"
                for old_id in state["nodes"]:
                    expect(page.locator(f'[id="status-{old_id}"]')).to_have_value("completed")
                for old_id in state["practice"]:
                    expect(page.locator(f'[id="done-{old_id}"]')).to_have_text("取消完成")
                for node in added:
                    expect(page.locator(f'[id="status-{node["id"]}"]')).to_have_value("")
                print(f"{label}: same-origin upgrade retained all 158 records; 34 new nodes unstarted", flush=True)

                status = page.locator(f'[id="status-{nid}"]')
                done = page.locator(f'[id="done-{pid}"]')
                status.select_option("completed")
                page.locator(f'[id="save-{nid}"]').click()
                expect(page.locator("#summary h3")).to_have_text("36 / 69 知识点已完成")
                done.click()
                expect(done).to_have_text("取消完成")
                card = page.locator("#cards article").filter(has_text=new["review"][0]["prompt"])
                expect(card).to_have_count(1)
                card.locator("summary").click()
                card.get_by_role("button", name="独立答对").click()
                expect(page.locator("#cards article")).to_have_count(33)
                page.reload()
                expect(status).to_have_value("completed")
                expect(done).to_have_text("取消完成")
                expect(page.locator("#cards article")).to_have_count(33)
                new_export = exported()
                for kind in KINDS:
                    assert all(new_export[kind][k] == v for k, v in state[kind].items())
                    assert len(new_export[kind]) == len(state[kind]) + 1
                assert new_export["nodes"][nid] == {"status": "completed"}
                assert new_export["practice"][pid] == {"completed": True}
                assert new_export["review"][qid]["attempts"] == 1
                assert new_export["review"][qid]["level"] == 1
                assert new_export["version"] == 1 and new_export["retired"] == {}
                before_invalid = stored()
                bad = json.loads(json.dumps(old_export))
                bad["nodes"]["cs.unknown.migration-fixture"] = {"status": "completed"}
                upload(bad)
                expect(page.locator("#notice")).to_contain_text("原进度保留")
                assert stored() == before_invalid
                expect(status).to_have_value("completed")

                # Existing import is explicit replacement, not a merge.
                upload(old_export)
                expect(page.locator("#notice")).to_have_text("进度已导入。")
                expect(page.locator("#summary h3")).to_have_text("35 / 69 知识点已完成")
                expect(status).to_have_value("")
                expect(page.locator("#cards article")).to_have_count(34)
                assert json.loads(stored()) == old_export
                page.reload()
                expect(page.locator("#summary h3")).to_have_text("35 / 69 知识点已完成")
                assert json.loads(stored()) == old_export
                assert not errors, errors
                print(f"{label}: new record save/reload/export, invalid import atomicity, old export replacement PASS", flush=True)
            finally:
                ctx.close()
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("site", type=Path)
    parser.add_argument("frozen", type=Path)
    args = parser.parse_args()
    run(args.site, args.frozen)
