"""Collect actual Orca speech-dispatch requests, not accessibility-tree surrogates.

Run in a fresh X11/DBus session with Orca and Speech Dispatcher installed.
The transcript is evidence for human review, never an automatic accessibility PASS.
"""
import argparse
import ctypes as C
from ctypes.util import find_library
import html
import json
import re
import os
from pathlib import Path
import subprocess
import time
import traceback

from playwright.sync_api import sync_playwright, expect
from cs_browser_smoke import server


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def speech_lines(log, start):
    if not log.exists():
        return [], 0
    end = log.stat().st_size
    with log.open("rb") as source:
        source.seek(start)
        raw = source.read(end - start).decode("utf-8", errors="replace")
    return [line for line in raw.splitlines() if "SPEECH DISPATCHER: Speaking" in line], end


def matches_speech(lines, phrase):
    """Match actual speaking payload, not other AT-SPI events or 20 vs 0."""
    def compact(value):
        return re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]*>", "", value))).casefold()
    term = compact(phrase)
    pattern = (r"(?<!\d)" if term[0].isdigit() else "") + re.escape(term)
    if term[-1].isdigit():
        pattern += r"(?!\d)"
    return any(re.search(pattern, compact(line.split("SPEECH DISPATCHER: Speaking", 1)[1]))
               for line in lines)


def native_key(key):
    """Send a physical X11 keyboard event so Orca, not CDP, sees the shortcut."""
    x, t = C.CDLL(find_library("X11")), C.CDLL(find_library("Xtst"))
    x.XOpenDisplay.argtypes = [C.c_char_p]
    x.XOpenDisplay.restype = C.c_void_p
    x.XStringToKeysym.argtypes = [C.c_char_p]
    x.XStringToKeysym.restype = C.c_ulong
    x.XKeysymToKeycode.argtypes = [C.c_void_p, C.c_ulong]
    x.XKeysymToKeycode.restype = C.c_ubyte
    x.XSync.argtypes = [C.c_void_p, C.c_int]
    x.XCloseDisplay.argtypes = [C.c_void_p]
    t.XTestFakeKeyEvent.argtypes = [C.c_void_p, C.c_uint, C.c_int, C.c_ulong]
    display = x.XOpenDisplay(None)
    assert display, "X11 display unavailable"
    try:
        code = x.XKeysymToKeycode(display, x.XStringToKeysym(key.encode()))
        assert code, key
        for pressed in (1, 0):
            assert t.XTestFakeKeyEvent(display, code, pressed, 0)
        x.XSync(display, 0)
    finally:
        x.XCloseDisplay(display)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--full", action="store_true", help="repeat initial broad name/interaction checks")
    parser.add_argument("--case", choices=("save","import"), help="isolated fresh dynamic-feedback session")
    args = parser.parse_args()
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    log = out / "orca-debug.log"
    rows = []
    report = {"status": "BLOCKED", "scope": "Orca speech requests; no manual speech or pronunciation verdict",
              "source_sha": os.environ.get("GITHUB_SHA"), "mode": args.case or ("full" if args.full else "V-053-01-focused"), "steps": rows}
    def persist():
        (out / "session.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    persist()
    catalog = json.loads((args.site / "learn/computer-science/studio/catalog.json").read_text())
    assert catalog["status"] == "reviewed", "expected isolated reviewed build"
    node = catalog["nodes"][0]
    practice = node["practice"][0]
    proc = None
    try:
        with (out / "orca-process.log").open("w") as process_log:
            proc = subprocess.Popen(["orca", "--enable=speech", "--disable=braille",
                                     "--debug", "--debug-file=" + str(log)],
                                    stdout=process_log, stderr=subprocess.STDOUT)
            time.sleep(4)
            assert proc.poll() is None, "Orca exited during startup"
            with server(args.site.resolve()) as origin, sync_playwright() as p:
                browser = p.chromium.launch(headless=False, args=["--force-renderer-accessibility", "--no-first-run"])
                report["browser"] = browser.version
                ctx = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
                ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
                page = ctx.new_page()
                page.bring_to_front()
                url = origin + "/learn/computer-science/studio/"
                def settle():
                    # Wait for a quiet request interval before attributing later speech.
                    # This is not proof that the audio playback queue is empty.
                    offset = log.stat().st_size if log.exists() else 0
                    deadline = time.monotonic() + 7
                    last = time.monotonic()
                    while time.monotonic() < deadline:
                        page.wait_for_timeout(250)
                        lines, offset = speech_lines(log, offset)
                        if lines:
                            last = time.monotonic()
                        if time.monotonic() - last >= 1.75:
                            return True
                    return False

                def capture(name, action, expected=()):
                    quiet = settle() if not args.full else None
                    start = log.stat().st_size if log.exists() else 0
                    row = {"step": name, "start_byte": start, "quiet_before": quiet,
                           "status": "BLOCKED", "expected_speech": list(expected)}
                    rows.append(row)
                    try:
                        action()
                        # Wait for the specific announcement instead of advancing after 2.2s.
                        deadline = time.monotonic() + (14 if expected else 3)
                        while time.monotonic() < deadline:
                            page.wait_for_timeout(350)
                            current, _ = speech_lines(log, start)
                            if expected and all(matches_speech(current, word) for word in expected):
                                page.wait_for_timeout(1750)
                                break
                        assert proc.poll() is None, "Orca process exited"
                        row["interaction"] = "executed"
                    except Exception as exc:
                        row["interaction"] = "failed"
                        row["error"] = repr(exc)
                    lines, end = speech_lines(log, start)
                    row["end_byte"] = end
                    row["speech_lines"] = lines
                    row["matched_speech"] = {word: matches_speech(lines, word) for word in expected}
                    if row["interaction"] == "executed" and lines and all(row["matched_speech"].values()):
                        row["status"] = "SPEECH_CAPTURED_REVIEW_REQUIRED"
                    persist()

                def open_page():
                    assert page.goto(url).ok
                    expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
                    page.keyboard.press("Tab")
                    expect(page.get_by_role("link", name="跳到正文")).to_be_focused()
                if args.case:
                    assert page.goto(url).ok
                    expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
                    status = page.locator(f'[id="status-{node["id"]}"]')
                    save = page.locator(f'[id="save-{node["id"]}"]')
                    upload = page.locator("#import")
                    if args.case == "save":
                        status.select_option("completed")
                        save.focus()
                        settle()
                        def save_isolated():
                            native_key("Return")
                            expect(page.locator("#notice")).to_have_text("进度已保存。")
                            expect(save).to_be_focused()
                            expect(page.locator("#summary h3")).to_contain_text("1 / ")
                        capture("save-isolated", save_isolated, ("进度已保存",))
                    else:
                        upload.focus()
                        settle()
                        def import_isolated():
                            data = {"version": 1, "nodes": {node["id"]: {"status": "completed"}},
                                    "practice": {}, "review": {}, "retired": {}}
                            upload.set_input_files({"name": "synthetic.json", "mimeType": "application/json",
                                                    "buffer": json.dumps(data).encode()})
                            expect(page.locator("#notice")).to_have_text("进度已导入。")
                            expect(upload).to_be_focused()
                            expect(status).to_have_value("completed")
                        capture("import-isolated", import_isolated, ("进度已导入",))
                elif not args.full:
                    capture("load-and-skip-link", open_page, ("跳到正文",))
                    def enter_main():
                        page.keyboard.press("Enter")
                        expect(page.locator("#main")).to_be_focused()
                    capture("enter-main", enter_main)
                    capture("native-next-heading-h", lambda: native_key("h"), ("学习路线",))
                    query = page.locator("#query")
                    capture("search-focus", lambda: query.focus(), ("搜索",))
                    def no_results():
                        # One input event, avoiding a burst of intermediate live-region updates.
                        page.keyboard.insert_text("zzzz-no-matching-resource")
                        expect(page.locator("#resource-count")).to_have_text("0 份资料")
                    capture("search-no-results", no_results, ("0 份资料",))
                    reset = page.get_by_role("button", name="清除筛选")
                    capture("reset-focus", lambda: reset.focus(), ("清除筛选",))
                    def reset_results():
                        page.keyboard.press("Enter")
                        expect(page.locator("#resource-count")).to_have_text(f'{len(catalog["resources"])} 份资料')
                    capture("reset-results", reset_results, (f'{len(catalog["resources"])} 份资料',))
                    facet = page.locator("#type")
                    capture("type-focus", lambda: facet.focus(), ("类型",))
                    option = facet.locator("option").nth(1)
                    selected_value, selected_label = option.get_attribute("value"), option.inner_text()
                    def select_type():
                        page.keyboard.press("Home")
                        page.keyboard.press("ArrowDown")
                        expect(facet).to_have_value(selected_value)
                    capture("type-value", select_type, (selected_label,))
                    capture("restore-filter", lambda: reset.click())
                    status = page.locator(f'[id="status-{node["id"]}"]')
                    save = page.locator(f'[id="save-{node["id"]}"]')
                    capture("status-focus", lambda: status.focus(), ("学习状态",))
                    def select_completed():
                        page.keyboard.press("End")
                        expect(status).to_have_value("completed")
                    # The selected option label is derived from the actual completed option.
                    label = status.locator('option[value="completed"]').inner_text()
                    capture("status-value", select_completed, (label,))
                    capture("save-focus", lambda: save.focus(), ("保存",))
                    def save_status():
                        page.keyboard.press("Enter")
                        expect(page.locator("#notice")).to_have_text("进度已保存。")
                    capture("save-status", save_status, ("进度已保存",))
                    def read_answer(container, prefix, phrases):
                        summary = container.locator("summary")
                        capture(prefix + "-focus", lambda: summary.focus())
                        def reveal():
                            page.keyboard.press("Enter")
                            expect(container.locator(".answer")).to_be_visible()
                        capture(prefix + "-expand", reveal)
                        def read_down():
                            for _ in range(3):
                                native_key("Down")
                                page.wait_for_timeout(2500)
                        capture(prefix + "-native-read", read_down, phrases)
                    lab = page.locator(f'[id="done-{practice["id"]}"]').locator("..")
                    read_answer(lab, "practice-answer", ("输出 NAND", "运行 lab"))
                    review = next(q for n in catalog["nodes"] for q in n["review"]
                                  if re.search(r"[\u4e00-\u9fff]{6,}", q["answer"]))
                    card = page.locator("#cards article").filter(
                        has=page.get_by_text(review["prompt"], exact=True)).first
                    answer_phrase = re.search(r"[\u4e00-\u9fff]{6,}", review["answer"]).group()[:10]
                    read_answer(card, "review-answer", (answer_phrase,))
                    # Import is measured separately from download/history notifications.
                    upload = page.locator("#import")
                    capture("import-focus", lambda: upload.focus(), ("导入并替换",))
                    def import_progress():
                        empty = json.dumps({"version": 1, "nodes": {}, "practice": {}, "review": {}, "retired": {}}).encode()
                        upload.set_input_files({"name": "synthetic.json", "mimeType": "application/json", "buffer": empty})
                        expect(page.locator("#notice")).to_have_text("进度已导入。")
                    capture("import-synthetic", import_progress, ("进度已导入",))
                else:
                    capture("load-and-skip-link", open_page)
                    def skip():
                        page.keyboard.press("Enter")
                        expect(page.locator("#main")).to_be_focused()
                    capture("skip-to-main", skip)
                    for section in ("roadmap", "knowledge", "library", "practice", "progress", "review"):
                        def navigate(section=section):
                            page.locator(f'nav a[href="#{section}"]').focus()
                            page.keyboard.press("Enter")
                            expect(page.locator("#" + section)).to_be_focused()
                        capture("section-" + section, navigate)
                    def route_node():
                        link = page.locator("#routes article a").first
                        href = link.get_attribute("href")
                        link.focus()
                        page.keyboard.press("Enter")
                        expect(page.locator(f'[id="{href[1:]}"]')).to_be_focused()
                    capture("route-node", route_node)
                    query = page.locator("#query")
                    capture("search-name", lambda: query.focus())
                    def no_results():
                        query.focus()
                        page.keyboard.type("zzzz-no-matching-resource")
                        expect(page.locator("#resource-count")).to_have_text("0 份资料")
                    capture("search-no-results", no_results)
                    for field in ("type", "scene", "language", "difficulty", "topic", "route-filter"):
                        def facet(field=field):
                            page.keyboard.press("Tab")
                            expect(page.locator("#" + field)).to_be_focused()
                        capture("filter-" + field, facet)
                    def reset():
                        page.keyboard.press("Tab")
                        expect(page.get_by_role("button", name="清除筛选")).to_be_focused()
                        page.keyboard.press("Enter")
                        expect(page.locator("#resource-count")).to_have_text(f'{len(catalog["resources"])} 份资料')
                    capture("reset-results", reset)
                    status = page.locator(f'[id="status-{node["id"]}"]')
                    capture("node-status-name", lambda: status.focus())
                    def save():
                        page.keyboard.press("End")
                        expect(status).to_have_value("completed")
                        page.keyboard.press("Tab")
                        expect(page.locator(f'[id="save-{node["id"]}"]')).to_be_focused()
                        page.keyboard.press("Enter")
                        expect(page.locator("#notice")).to_have_text("进度已保存。")
                    capture("save-status", save)
                    done = page.locator(f'[id="done-{practice["id"]}"]')
                    lab = done.locator("..")
                    def reveal(container):
                        container.locator("summary").focus()
                        page.keyboard.press("Enter")
                        expect(container.locator(".answer")).to_be_visible()
                    capture("practice-answer", lambda: reveal(lab))
                    def complete():
                        done.focus()
                        page.keyboard.press("Enter")
                        expect(done).to_have_text("取消完成")
                    capture("practice-complete", complete)
                    card = page.locator("#cards article").first
                    capture("review-answer", lambda: reveal(card))
                    def rate():
                        card.get_by_role("button", name="独立答对").focus()
                        page.keyboard.press("Enter")
                        expect(page.locator("#due-only")).to_be_focused()
                    capture("review-rate", rate)
                    def export():
                        page.locator("#export").focus()
                        with page.expect_download():
                            page.keyboard.press("Enter")
                    capture("export", export)
                    capture("import-name", lambda: page.locator("#import").focus())
                    def import_progress():
                        empty = json.dumps({"version": 1, "nodes": {}, "practice": {}, "review": {}, "retired": {}}).encode()
                        page.locator("#import").set_input_files({"name": "synthetic.json", "mimeType": "application/json", "buffer": empty})
                        expect(page.locator("#notice")).to_have_text("进度已导入。")
                    capture("import-synthetic", import_progress)
                ctx.close()
                browser.close()
        report["status"] = ("SPEECH_CAPTURED_REVIEW_REQUIRED" if rows and all(
            row["status"] == "SPEECH_CAPTURED_REVIEW_REQUIRED" for row in rows) else "BLOCKED_OR_PARTIAL")
    except Exception:
        report["error"] = traceback.format_exc()
    finally:
        if proc is not None:
            stop(proc)
        persist()
    print(json.dumps(report, ensure_ascii=False, indent=2))
    # No speech or missing interaction is an explicit incomplete evidence run.
    return 0 if report["status"] == "SPEECH_CAPTURED_REVIEW_REQUIRED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
