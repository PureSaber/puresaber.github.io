"""Isolated Chromium checks of the actual built CS route (B-003/B-007)."""
import argparse
import functools
import hashlib
import json
import threading
import traceback
import re
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def server(root):
    handler = functools.partial(QuietHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        worker = threading.Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}"
        finally:
            http.shutdown()
            worker.join()


def run(browser, candidate, baseline, root, out, catalog, label, viewport):
    nodes = {n["id"]: n for n in catalog["nodes"]}
    node = catalog["nodes"][0]
    practice, review = node["practice"][0], node["review"][0]
    total_practice = sum(len(n["practice"]) for n in nodes.values())
    total_review = sum(len(n["review"]) for n in nodes.values())
    fixture = root / "learn/computer-science/studio"
    ctx = browser.new_context(viewport=viewport, accept_downloads=True)
    errors = []
    def attach(page):
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda res: errors.append(f"{res.status} {res.url}")
                if res.url.startswith((candidate + "/", baseline + "/")) and res.status >= 400
                and not res.url.endswith("/favicon.ico") else None)
    ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((candidate + "/", baseline + "/"))
              else route.abort())
    try:
        before = ctx.new_page()
        attach(before)
        assert before.goto(baseline + "/learn/computer-science/").ok
        expect(before.locator("h1")).to_contain_text("计算机学习路线")
        for anchor in ("math", "programming", "algorithms", "systems", "networks", "data", "software", "infra", "ai", "security", "graphics"):
            expect(before.locator("#" + anchor)).to_have_count(1)
        before.screenshot(path=out / f"{label}-before.png")
        before.close()

        page = ctx.new_page()
        attach(page)
        url = candidate + "/learn/computer-science/studio/"
        assert page.goto(candidate + "/learn/computer-science/").ok
        page.get_by_role("link", name="进入 CS Learning 学习工作台").click()
        expect(page).to_have_url(url)
        assert page.locator("h1").inner_text() == "CS Learning"
        # Reset focus before checking the skip link and recording the initial viewport.
        page.reload()
        for selector, count in (("#nodes", len(nodes)), ("#routes", len(catalog["routes"])),
                                ("#resources", len(catalog["resources"])), ("#labs", total_practice), ("#cards", total_review)):
            expect(page.locator(selector + " article")).to_have_count(count)
        expect(page.locator("#notice")).to_have_text("")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.screenshot(path=out / f"{label}-after.png")
        page.keyboard.press("Tab")
        expect(page.get_by_role("link", name="跳到正文")).to_be_focused()

        route_id = catalog["routes"][0]["node_refs"][0]
        href = "#node-" + route_id
        page.locator("#routes").locator(f'a[href="{href}"]').first.click()
        expect(page.locator(f'[id="node-{route_id}"]')).to_be_visible()
        assert page.evaluate("location.hash") == href
        page.screenshot(path=out / f"{label}-knowledge.png")

        def count_resources(n):
            expect(page.locator("#resources article")).to_have_count(n)
        def reset():
            page.get_by_role("button", name="清除筛选").click()
            count_resources(len(catalog["resources"]))
            for field in ("query", "type", "scene", "language", "difficulty", "topic", "route-filter"):
                expect(page.locator("#" + field)).to_have_value("")
            expect(page.locator("#resource-count")).to_have_text(f'{len(catalog["resources"])} 份资料')
        page.locator("#query").fill("zzzz-no-matching-resource-zzzz")
        count_resources(0)
        expect(page.locator("#resources")).to_contain_text("没有符合当前条件的资料")
        reset()
        page.locator("#scene").select_option("audio_only")
        count_resources(sum(r["audio_grade"] == "A" and "audio_only" in r["scenes"] for r in catalog["resources"]))
        page.locator("#scene").select_option("audio_b")
        count_resources(sum(r["audio_grade"] == "B" for r in catalog["resources"]))
        reset()
        route = catalog["routes"][0]
        ids = {ref["resource_id"] for id_ in route["node_refs"] for ref in nodes[id_]["resource_refs"]}
        page.locator("#route-filter").select_option(route["id"])
        count_resources(len(ids))
        page.locator("#topic").select_option(node["id"])
        ids &= {ref["resource_id"] for ref in node["resource_refs"]}
        count_resources(len(ids))
        assert ids, "fixture must exercise intersecting facets"
        resource = next(r for r in catalog["resources"] if r["id"] in ids)
        for field in ("type", "language", "difficulty"):
            if resource[field]:
                page.locator("#" + field).select_option(resource[field])
                ids = {r["id"] for r in catalog["resources"] if r["id"] in ids and r[field] == resource[field]}
                count_resources(len(ids))
        page.locator("#query").fill(resource["title"])
        count_resources(1)
        reset()
        page.locator("#library h2").scroll_into_view_if_needed()
        page.screenshot(path=out / f"{label}-library.png")

        done = page.locator(f'[id="done-{practice["id"]}"]')
        lab = done.locator("..")
        expect(lab.locator(".answer")).not_to_be_visible()
        lab.locator("summary").click()
        expect(lab.locator(".answer")).to_be_visible()
        download_link = lab.locator("a[download]")
        name = download_link.get_attribute("download")
        assert name and Path(name).name == name
        with page.expect_download() as download:
            download_link.click()
        target = out / f"{label}-{name}"
        download.value.save_as(target)
        assert hashlib.sha256(target.read_bytes()).digest() == hashlib.sha256((fixture / name).read_bytes()).digest()
        target.unlink()
        done.click()
        expect(done).to_have_text("取消完成")

        assert page.evaluate("Boolean(navigator.locks)"), "Web Locks unavailable"
        status = page.locator(f'[id="status-{node["id"]}"]')
        status.select_option("completed")
        page.locator(f'[id="save-{node["id"]}"]').click()
        completed = f"1 / {len(nodes)} 知识点已完成"
        expect(page.locator("#summary h3")).to_have_text(completed)
        peer = ctx.new_page()
        attach(peer)
        peer.goto(url)
        expect(peer.locator("#summary h3")).to_have_text(completed)
        card = page.locator("#cards article").first
        expect(card).to_contain_text(review["prompt"])
        expect(card.locator(".answer")).not_to_be_visible()
        card.locator("summary").click()
        expect(card.locator(".answer")).to_be_visible()
        card.get_by_role("button", name="独立答对").click()
        expect(page.locator("#cards article")).to_have_count(total_review - 1)
        expect(peer.locator("#cards article")).to_have_count(total_review - 1)
        page.locator("#due-only").uncheck()
        expect(page.locator("#cards article")).to_have_count(total_review)
        page.reload()
        expect(status).to_have_value("completed")
        expect(done).to_have_text("取消完成")
        expect(page.locator("#cards article")).to_have_count(total_review - 1)

        with page.expect_download() as exported:
            page.locator("#export").click()
        state_file = out / f"{label}-synthetic-progress.json"
        exported.value.save_as(state_file)
        state = json.loads(state_file.read_text(encoding="utf-8"))
        assert state["nodes"][node["id"]]["status"] == "completed"
        assert state["practice"][practice["id"]]["completed"] is True
        assert state["review"][review["id"]]["level"] == state["review"][review["id"]]["attempts"] == 1
        imp = page.locator("#import")
        imp.set_input_files({"name": "invalid.json", "mimeType": "application/json", "buffer": b"{"})
        expect(page.locator("#notice")).to_contain_text("原进度保留")
        expect(status).to_have_value("completed")
        empty = json.dumps({"version": 1, "nodes": {}, "practice": {}, "review": {}, "retired": {}}).encode()
        imp.set_input_files({"name": "empty.json", "mimeType": "application/json", "buffer": empty})
        expect(page.locator("#notice")).to_have_text("进度已导入。")
        expect(page.locator("#summary h3")).to_have_text(f"0 / {len(nodes)} 知识点已完成")
        imp.set_input_files(state_file)
        expect(page.locator("#summary h3")).to_have_text(completed)
        expect(done).to_have_text("取消完成")
        state_file.unlink()
        assert not errors, errors
        print(f"{label}: PASS — routes, facets, reset, reveal, download, progress, review, cross-tab, import/export, overflow")
    except Exception:
        try:
            if ctx.pages:
                ctx.pages[0].screenshot(path=out / f"{label}-failure.png", timeout=3000)
        except Exception as error:
            print(f"{label}: failure screenshot unavailable: {error}")
        raise
    finally:
        ctx.close()


def run_legacy(browser, baseline, candidate, label, viewport):
    """Compare selected real built old-site routes and exercise both search UIs."""
    paths = ("/", "/tools/", "/components/", "/resources/", "/projects/",
             "/mobile/", "/mobile/archive/", "/learn/", "/learn/computer-science/",
             "/learn/english/", "/learn/finance-investment/",
             "/learn/mathematics-statistics/", "/learn/quantitative-research/", "/career/")
    ctx = browser.new_context(viewport=viewport)
    ctx.route("**/*", lambda route: route.continue_()
              if route.request.url.startswith((candidate + "/", baseline + "/")) else route.abort())
    try:
        page = ctx.new_page()
        def inspect(origin, path):
            assert page.goto(origin + path).ok, (origin, path)
            return (page.title(), page.locator("h1").all_text_contents(),
                    page.locator("nav a").evaluate_all("(links) => links.map(a => [a.textContent, a.getAttribute('href')])"))
        for path in paths:
            original = inspect(baseline, path)
            assert original[0] and original[1], path
            assert inspect(candidate, path) == original, path
        def search(origin):
            assert page.goto(origin + "/").ok
            query = page.locator("#catalog-query")
            query.fill("Docker")
            expect(page.locator("#search-status")).to_have_text(re.compile(r"找到 [1-9][0-9]* 项"))
            count = page.locator("#search-results li").count()
            assert count > 0
            query.fill("zzzz-no-matching-resource-zzzz")
            expect(page.locator("#search-status")).to_have_text("没有匹配的条目")
            page.locator("#clear-search").click()
            expect(query).to_have_value("")
            expect(page.locator("#search-status")).to_have_text("")
            assert page.goto(origin + "/mobile/").ok
            mobile = page.locator("#app-search")
            status = page.locator(".result-count")
            expect(status).to_have_text(re.compile(r"^[1-9][0-9]* 个应用"))
            original = status.inner_text()
            mobile.fill("zzzz-no-matching-resource-zzzz")
            expect(status).to_have_text("0 个应用")
            mobile.fill("")
            expect(status).to_have_text(original)
            return count, original
        assert search(candidate) == search(baseline)
        print(f"{label}: PASS — built legacy {len(paths)} routes, navigation and home/mobile search")
    finally:
        ctx.close()


def main():
    parser = argparse.ArgumentParser()
    for name in ("candidate-root", "baseline-root", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    parser.add_argument("--candidate-site", type=Path, required=True, help="Actual candidate Pages build")
    args = parser.parse_args()
    root = args.candidate_root.resolve(strict=True)
    baseline = args.baseline_root.resolve(strict=True)
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((root / "learn/computer-science/studio/catalog.json").read_text(encoding="utf-8"))
    built = args.candidate_site.resolve(strict=True)
    with server(built) as candidate_url, server(baseline) as baseline_url, sync_playwright() as pw:
        browser = pw.chromium.launch()
        print("Chromium:", browser.version)
        failures = []
        viewports = (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844}))
        def attempt(label, fn):
            try:
                fn()
            except Exception:
                failures.append(label)
                print(f"{label}: FAIL", flush=True)
                traceback.print_exc()
        try:
            for label, viewport in viewports:
                attempt(label, lambda: run(browser, candidate_url, baseline_url, root, out, catalog, label, viewport))
            for label, viewport in viewports:
                attempt(label + "-legacy", lambda: run_legacy(browser, baseline_url, candidate_url, label, viewport))
        finally:
            browser.close()
        if failures:
            raise SystemExit("Failed: " + ", ".join(failures))


if __name__ == "__main__":
    main()
