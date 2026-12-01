"""Isolated Chromium checks of the actual built CS route (B-003/B-007)."""
import argparse
import functools
import hashlib
import json
import threading
import traceback
from time import perf_counter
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
        # V-053-01: retain actual DOM nodes and expanded answers during progress changes.
        page.evaluate("""() => {
          window.csStable = Object.fromEntries(["#nodes article", "#labs article",
            "#summary h3", "#summary progress", "#cards article"].map(sel=>[sel,document.querySelector(sel)]));
          window.csMutations = [];
          new MutationObserver(records => window.csMutations.push(...records.map(r=>({
            removed:[...r.removedNodes].reduce((n,x)=>n+(x.nodeType===1?(x.matches("article")?1:0)+x.querySelectorAll("article").length:0),0)
          })))).observe(document.querySelector("#main"),{childList:true,subtree:true});
        }""")
        assert page.locator("#notice").evaluate("el => getComputedStyle(el).display !== 'none'")
        done.click()
        expect(done).to_have_text("取消完成")
        expect(lab.locator(".answer")).to_be_visible()
        assert page.evaluate("Object.entries(window.csStable).every(([sel,el])=>document.querySelector(sel)===el)")
        assert page.evaluate("window.csMutations.every(m=>m.removed===0)")

        assert page.evaluate("Boolean(navigator.locks)"), "Web Locks unavailable"
        status = page.locator(f'[id="status-{node["id"]}"]')
        status.select_option("completed")
        page.locator(f'[id="save-{node["id"]}"]').click()
        completed = f"1 / {len(nodes)} 知识点已完成"
        expect(page.locator("#summary h3")).to_have_text(completed)
        expect(page.locator("#notice")).to_have_text(f'进度已保存：{node["title"]} · 已完成。')
        save = page.locator(f'[id="save-{node["id"]}"]')
        expect(save).to_be_focused()
        status.select_option("")
        save.click()
        expect(page.locator("#notice")).to_have_text(f'进度已保存：{node["title"]} · 未开始。')
        expect(page.locator("#summary h3")).to_have_text(f"0 / {len(nodes)} 知识点已完成")
        expect(save).to_be_focused()
        status.select_option("completed")
        save.click()
        expect(page.locator("#notice")).to_have_text(f'进度已保存：{node["title"]} · 已完成。')
        expect(page.locator("#summary h3")).to_have_text(completed)
        expect(save).to_be_focused()
        assert page.evaluate("Object.entries(window.csStable).every(([sel,el])=>document.querySelector(sel)===el)")
        assert page.evaluate("window.csMutations.every(m=>m.removed===0)")
        expect(lab.locator(".answer")).to_be_visible()
        peer = ctx.new_page()
        attach(peer)
        peer.goto(url)
        expect(peer.locator("#summary h3")).to_have_text(completed)
        card = page.locator("#cards article").first
        expect(card).to_contain_text(review["prompt"])
        expect(card.locator(".answer")).not_to_be_visible()
        card.locator("summary").click()
        expect(card.locator(".answer")).to_be_visible()
        second = page.locator("#cards article").nth(1).element_handle()
        card.get_by_role("button", name="独立答对").click()
        expect(page.locator("#cards article")).to_have_count(total_review - 1)
        assert second.evaluate("el => el === document.querySelector('#cards article')")
        assert page.evaluate("window.csMutations.reduce((n,m)=>n+m.removed,0)===1")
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
        page.evaluate("""() => {
          window.csImportStable = [...document.querySelectorAll("#nodes article,#labs article,#cards article")];
        }""")
        imp.focus()
        imp.set_input_files({"name": "empty.json", "mimeType": "application/json", "buffer": empty})
        expect(page.locator("#notice")).to_have_text("进度已导入。")
        expect(page.locator("#summary h3")).to_have_text(f"0 / {len(nodes)} 知识点已完成")
        expect(imp).to_be_focused()
        assert page.evaluate("window.csImportStable.every(el=>el.isConnected)")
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


def run_keyboard_and_lifecycle(browser, candidate, catalog, label, viewport, out):
    """Real built route, isolated storage. Status variants are response-only fixtures."""
    url = candidate + "/learn/computer-science/studio/"
    ctx = browser.new_context(viewport=viewport)
    ctx.route("**/*", lambda route: route.continue_()
              if route.request.url.startswith(candidate + "/") else route.abort())
    try:
        page = ctx.new_page()
        start = perf_counter()
        assert page.goto(url).ok
        expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
        ready_ms = (perf_counter() - start) * 1000
        timing = page.evaluate("""() => {
          const nav = performance.getEntriesByType("navigation")[0];
          const resources = performance.getEntriesByType("resource");
          return {domContentLoaded_ms:nav.domContentLoadedEventEnd,
                  load_ms:nav.loadEventEnd, dom_elements:document.querySelectorAll("*").length,
                  local_encoded_bytes:nav.encodedBodySize + resources.reduce((n,r)=>n+r.encodedBodySize,0)};
        }""")
        # Native fragment navigation: skip header, enter route, then reach node.
        page.keyboard.press("Tab")
        expect(page.get_by_role("link", name="跳到正文")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#main")).to_be_focused()
        page.keyboard.press("Tab")
        expect(page.locator('nav a[href="#roadmap"]')).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#roadmap")).to_be_focused()
        page.keyboard.press("Tab")
        first = page.locator("#routes article a").first
        expect(first).to_be_focused()
        href = first.get_attribute("href")
        page.keyboard.press("Enter")
        expect(page.locator(f'[id="{href[1:]}"]')).to_be_focused()
        # Search and reset with keyboard; traverse all six facet controls.
        query = page.locator("#query")
        # V-041-01: inspect actual rendered colors, not static CSS tokens.
        query.scroll_into_view_if_needed()
        def search_contrast():
            return query.evaluate("""el => {
              const s = getComputedStyle(el);
              const rgb = value => value.match(/[0-9.]+/g).slice(0, 3).map(Number);
              const luminance = value => rgb(value).map(v => v / 255)
                .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
                .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
              const ratio = (a,b) => (Math.max(luminance(a), luminance(b)) + .05) /
                (Math.min(luminance(a), luminance(b)) + .05);
              let parent = el.parentElement;
              while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)")
                parent = parent.parentElement;
              const outer = getComputedStyle(parent || document.body).backgroundColor;
              return {border:s.borderTopColor, inner:s.backgroundColor, outer,
                border_width:parseFloat(s.borderTopWidth), border_style:s.borderTopStyle,
                border_inner:ratio(s.borderTopColor,s.backgroundColor),
                border_outer:ratio(s.borderTopColor,outer),
                outline:s.outlineColor, outline_width:parseFloat(s.outlineWidth),
                outline_style:s.outlineStyle, outline_outer:ratio(s.outlineColor,outer),
                focus_visible:el.matches(":focus-visible")};
            }""")
        unfocused = search_contrast()
        assert not unfocused["focus_visible"], unfocused
        page.screenshot(path=out / f"{label}-search-default.png")
        query.focus()
        expect(query).to_be_focused()
        focused = search_contrast()
        for result in (unfocused, focused):
            assert result["border_width"] >= 1 and result["border_style"] == "solid", result
            assert min(result["border_inner"], result["border_outer"]) >= 3, result
        assert focused["focus_visible"] and focused["outline_width"] >= 2, focused
        assert focused["outline_style"] == "solid" and focused["outline_outer"] >= 3, focused
        (out / f"{label}-search-contrast.json").write_text(
            json.dumps({"default": unfocused, "focused": focused}, indent=2), encoding="utf-8")
        page.screenshot(path=out / f"{label}-search-focused.png")
        print(f"{label}: PASS — computed search boundary and focus contrast >= 3:1")
        page.keyboard.type("zzzz-no-matching-resource-zzzz")
        expect(page.locator("#resources article")).to_have_count(0)
        for field in ("type", "scene", "language", "difficulty", "topic", "route-filter"):
            page.keyboard.press("Tab")
            expect(page.locator("#" + field)).to_be_focused()
        page.keyboard.press("Tab")
        reset = page.get_by_role("button", name="清除筛选")
        expect(reset).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
        expect(reset).to_be_focused()
        samples = []
        for i in range(5):
            for term, count in (("zzzz-no-matching-resource-zzzz", 0), ("", len(catalog["resources"]))):
                start = perf_counter()
                query.fill(term)
                expect(page.locator("#resources article")).to_have_count(count)
                samples.append(round((perf_counter() - start) * 1000, 2))
        node = catalog["nodes"][0]
        p, q = node["practice"][0], node["review"][0]
        status = page.locator(f'[id="status-{node["id"]}"]')
        status.focus()
        page.keyboard.press("End")
        expect(status).to_have_value("completed")
        page.keyboard.press("Tab")
        save = page.locator(f'[id="save-{node["id"]}"]')
        expect(save).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#summary h3")).to_have_text(f'1 / {len(catalog["nodes"])} 知识点已完成')
        expect(save).to_be_focused()
        done = page.locator(f'[id="done-{p["id"]}"]')
        lab = done.locator("..")
        lab.locator("summary").focus()
        page.keyboard.press("Enter")
        expect(lab.locator(".answer")).to_be_visible()
        done.focus()
        page.keyboard.press("Enter")
        expect(done).to_have_text("取消完成")
        expect(done).to_be_focused()
        card = page.locator("#cards article").first
        expect(card).to_contain_text(q["prompt"])
        card.locator("summary").focus()
        page.keyboard.press("Enter")
        expect(card.locator(".answer")).to_be_visible()
        page.keyboard.press("Tab")
        expect(card.get_by_role("button", name="没想起来")).to_be_focused()
        page.keyboard.press("Tab")
        expect(card.get_by_role("button", name="独立答对")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#due-only")).to_be_focused()
        timing.update({"ready_observed_ms":round(ready_ms,2), "filter_observed_ms":samples,
                       "viewport":viewport, "scope":"local Chromium, no external network; observed wall times include Playwright"})
        (out / f"{label}-performance.json").write_text(json.dumps(timing, indent=2), encoding="utf-8")
        print(f"{label}: PASS — keyboard skip/fragment, facets/reset, save, reveal, review focus; local timing recorded")
        # Keep the actual catalog untouched. Replace only HTTP response in this test.
        for variant in ("reviewed", "fixture"):
            page.route("**/catalog.json", lambda route: route.fulfill(
                json={**catalog, "status":variant}))
            page.goto(url)
            if variant == "reviewed":
                expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
                expect(page.locator(f'[id="status-{node["id"]}"]')).to_have_value("completed")
            else:
                expect(page.locator("#notice")).to_contain_text("Unsupported catalog status")
                expect(page.locator("#nodes article")).to_have_count(0)
            page.unroute("**/catalog.json")
        print(f"{label}: PASS — reviewed-response boot and retained progress; fixture response rejected")
    finally:
        ctx.close()


def run_filter_layout(browser, candidate, catalog, label, viewport, out):
    """V-042-01: detect overlapping controls even without page overflow."""
    ctx = browser.new_context(viewport=viewport)
    ctx.route("**/*", lambda route: route.continue_()
              if route.request.url.startswith(candidate + "/") else route.abort())
    try:
        page = ctx.new_page()
        assert page.goto(candidate + "/learn/computer-science/studio/").ok
        expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
        form = page.locator("#filters")
        controls = form.locator("input, select, button")
        expect(controls).to_have_count(8)
        bounds = controls.evaluate_all("""els => els.map(el => {
          const r = el.getBoundingClientRect();
          const cell = (el.closest("label") || el).getBoundingClientRect();
          const form = el.closest("form").getBoundingClientRect();
          return {id:el.id || "reset", left:r.left, right:r.right,
                  top:r.top, bottom:r.bottom, width:r.width, height:r.height,
                  cellLeft:cell.left, cellRight:cell.right,
                  formLeft:form.left, formRight:form.right};
        })""")
        (out / f"{label}-filter-geometry.json").write_text(
            json.dumps({"viewport": viewport, "controls": bounds}, indent=2), encoding="utf-8")
        form.screenshot(path=out / f"{label}-filters-default.png")
        for i, a in enumerate(bounds):
            assert a["width"] > 0 and a["height"] > 0, a
            assert a["left"] >= max(a["cellLeft"], a["formLeft"]) - .5, a
            assert a["right"] <= min(a["cellRight"], a["formRight"]) + .5, a
            for b in bounds[i + 1:]:
                overlap_x = min(a["right"], b["right"]) - max(a["left"], b["left"])
                overlap_y = min(a["bottom"], b["bottom"]) - max(a["top"], b["top"])
                assert overlap_x <= .5 or overlap_y <= .5, (label, a["id"], b["id"], overlap_x, overlap_y)
        for control in controls.all():
            control.scroll_into_view_if_needed()
            assert control.evaluate("""el => {
              const r = el.getBoundingClientRect();
              return [r.left + 8, (r.left + r.right) / 2, r.right - 8]
                .every(x => {const hit = document.elementFromPoint(x, (r.top + r.bottom) / 2);
                             return hit === el || el.contains(hit);});
            }"""), (label, control.get_attribute("id"))
            control.click(trial=True)
        for field in ("topic", "route-filter"):
            select = page.locator("#" + field)
            select.focus()
            expect(select).to_be_focused()
            select.press("End")
            last = select.locator("option").last.get_attribute("value")
            assert last, field
            expect(select).to_have_value(last)
            longest = select.locator("option").evaluate_all(
                "opts => opts.filter(o => o.value).sort((a,b) => b.text.length-a.text.length)[0].value")
            select.select_option(longest)
            expect(select).to_have_value(longest)
        form.screenshot(path=out / f"{label}-filters-selected.png")
        form.get_by_role("button", name="清除筛选").click()
        expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
        for field in ("query", "type", "scene", "language", "difficulty", "topic", "route-filter"):
            expect(page.locator("#" + field)).to_have_value("")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        print(f"{label}: PASS — eight filter boundaries, hit testing, keyboard and long options, reset")
    finally:
        ctx.close()


def run_accessible_names(browser, candidate, catalog, label, viewport, out):
    """Chapter links retain section identity; repeated controls name their task."""
    from urllib.parse import urlsplit
    ctx = browser.new_context(viewport=viewport)
    ctx.route("**/*", lambda route: route.continue_()
              if route.request.url.startswith(candidate + "/") else route.abort())
    try:
        page = ctx.new_page()
        assert page.goto(candidate + "/learn/computer-science/studio/").ok
        expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
        chapters = []
        for node in catalog["nodes"]:
            card = page.locator(f'[id="node-{node["id"]}"]')
            expect(card.locator(f'[id="save-{node["id"]}"]')).to_have_accessible_name(
                "保存状态 · " + node["title"])
            urls = list(dict.fromkeys(u for item in node["practice"] + node["review"] for u in item["sources"]))
            if not urls:
                continue
            links = card.get_by_text("章节与规范", exact=True).locator("xpath=following-sibling::ul[1]").get_by_role("link")
            expect(links).to_have_count(len(urls))
            records = []
            for link, url in zip(links.all(), urls):
                parts = urlsplit(url)
                name = parts.hostname + parts.path.removesuffix("/") + ("?" + parts.query if parts.query else "") + ("#" + parts.fragment if parts.fragment else "")
                expect(link).to_have_text(name)
                expect(link).to_have_accessible_name(name)
                expect(link).to_have_attribute("href", url)
                records.append({"name": name, "href": url})
            assert len({r["name"] for r in records}) == len(records), node["id"]
            chapters.extend(records)
        node = catalog["nodes"][0]
        practice = node["practice"][0]
        done = page.locator(f'[id="done-{practice["id"]}"]')
        expect(done).to_have_accessible_name("标记完成 · " + practice["title"])
        lab = done.locator("..")
        reveal = lab.locator("summary")
        expect(reveal).to_have_accessible_name("核对答案与验证脚本 · " + practice["title"])
        reveal.click()
        for i, url in enumerate(practice["sources"], 1):
            source = lab.get_by_role("link", name=f"来源 {i} · {practice['title']}", exact=True)
            expect(source).to_have_attribute("href", url)
        done.click()
        expect(done).to_have_accessible_name("取消完成 · " + practice["title"])
        q = node["review"][0]
        review = page.locator("#cards article").first
        expect(review).to_contain_text(q["prompt"])
        reveal = review.locator("summary")
        expect(reveal).to_have_accessible_name("回忆后查看答案 · " + q["prompt"])
        reveal.click()
        for action in ("没想起来", "独立答对"):
            expect(review.get_by_role("button", name=action + " · " + q["prompt"], exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        (out / f"{label}-accessible-names.json").write_text(
            json.dumps({"viewport": viewport, "chapter_links": chapters,
                        "save_controls": len(catalog["nodes"]), "practice": practice["id"],
                        "review": q["id"]}, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{label}: PASS — {len(chapters)} section links, contextual save/practice/review names")
    finally:
        ctx.close()


def run_reflow(browser, candidate, catalog, label, viewport, out):
    """CSS-pixel reflow equivalents; not native browser zoom or screen reader testing."""
    ctx = browser.new_context(viewport=viewport)
    ctx.route("**/*", lambda route: route.continue_()
              if route.request.url.startswith(candidate + "/") else route.abort())
    try:
        page = ctx.new_page()
        assert page.goto(candidate + "/learn/computer-science/studio/").ok
        expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
        expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
        geometry = page.evaluate("""() => ({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
          offenders:[...document.querySelectorAll('main *')].filter(e=>{
            const r=e.getBoundingClientRect(),s=getComputedStyle(e);
            return r.width>0 && r.height>0 && s.position!=='fixed' && (r.right>innerWidth+1 || r.left< -1);
          }).slice(0,20).map(e=>({tag:e.tagName,id:e.id,className:String(e.className).slice(0,100)}))})""")
        (out / f"{label}-reflow.json").write_text(json.dumps(geometry, indent=2), encoding="utf-8")
        page.screenshot(path=out / f"{label}-reflow.png")
        assert geometry["scrollWidth"] <= geometry["width"] + 1, geometry
        file_input = page.locator("#import")
        file_input.focus()
        expect(file_input).to_be_focused()
        bounds = file_input.bounding_box()
        assert bounds and bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= viewport["width"] + 1, bounds
        # Browser accessibility-tree snapshots are machine evidence, not a screen reader session.
        sections = ("#routes", "#nodes", "#library", "#labs", "#cards")
        snapshot = {selector:page.locator(selector).aria_snapshot() for selector in sections}
        (out / f"{label}-aria.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
        page.locator("#query").fill("zzzz-no-matching-resource-zzzz")
        expect(page.locator("#resources article")).to_have_count(0)
        page.get_by_role("button", name="清除筛选").click()
        expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
        node = catalog["nodes"][0]
        status = page.locator(f'[id="status-{node["id"]}"]')
        status.focus()
        page.keyboard.press("End")
        expect(status).to_have_value("completed")
        page.keyboard.press("Tab")
        save = page.locator(f'[id="save-{node["id"]}"]')
        expect(save).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#summary h3")).to_have_text(f'1 / {len(catalog["nodes"])} 知识点已完成')
        print(f"{label}: PASS — CSS-pixel reflow, search/reset, keyboard save, accessibility snapshots")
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
                attempt(label + "-keyboard-lifecycle", lambda: run_keyboard_and_lifecycle(browser, candidate_url, catalog, label, viewport, out))
            for label, viewport in viewports:
                attempt(label + "-legacy", lambda: run_legacy(browser, baseline_url, candidate_url, label, viewport))
            for label, viewport in viewports:
                attempt(label + "-accessible-names", lambda: run_accessible_names(browser, candidate_url, catalog, label, viewport, out))
            for width in (320, 720):
                label = f'reflow-{width}'
                viewport = {'width':width, 'height':900}
                attempt(label, lambda: run_reflow(browser, candidate_url, catalog, label, viewport, out))
            for width in (390, 600, 768, 1024, 1440):
                label = f"filter-{width}"
                viewport = {"width": width, "height": 900}
                attempt(label, lambda: run_filter_layout(browser, candidate_url, catalog, label, viewport, out))
        finally:
            browser.close()
        if failures:
            raise SystemExit("Failed: " + ", ".join(failures))


if __name__ == "__main__":
    main()
