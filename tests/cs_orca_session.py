"""Collect actual Orca speech-dispatch requests, not accessibility-tree surrogates.

Run in a fresh X11/DBus session with Orca and Speech Dispatcher installed.
The transcript is evidence for human review, never an automatic accessibility PASS.
"""
import argparse
import json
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    log = out / "orca-debug.log"
    rows = []
    report = {"status": "BLOCKED", "scope": "Orca speech requests; no manual speech or pronunciation verdict",
              "source_sha": os.environ.get("GITHUB_SHA"), "steps": rows}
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
                def capture(name, action):
                    start = log.stat().st_size if log.exists() else 0
                    row = {"step": name, "start_byte": start, "status": "BLOCKED"}
                    rows.append(row)
                    try:
                        action()
                        page.wait_for_timeout(2200)
                        assert proc.poll() is None, "Orca process exited"
                        row["interaction"] = "executed"
                    except Exception as exc:
                        row["interaction"] = "failed"
                        row["error"] = repr(exc)
                        page.wait_for_timeout(500)
                    end = log.stat().st_size if log.exists() else 0
                    row["end_byte"] = end
                    if end > start:
                        with log.open("rb") as source:
                            source.seek(start)
                            raw = source.read(end - start).decode("utf-8", errors="replace")
                        row["speech_lines"] = [line for line in raw.splitlines() if "SPEECH DISPATCHER: Speaking" in line]
                    else:
                        row["speech_lines"] = []
                    if row["interaction"] == "executed" and row["speech_lines"]:
                        row["status"] = "SPEECH_CAPTURED_REVIEW_REQUIRED"
                    persist()
                def open_page():
                    assert page.goto(url).ok
                    expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
                    page.keyboard.press("Tab")
                    expect(page.get_by_role("link", name="跳到正文")).to_be_focused()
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
