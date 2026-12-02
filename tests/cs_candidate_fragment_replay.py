"""B-005/B-008: replay bounded, decoded HTTP HTML in a real Chromium parser.

No live external browser navigation, external scripts, assets or credentials.
This is evidence of fragment targeting in isolated replay, not live DOM,
external visual/scroll fidelity, or teaching acceptance. Never persist HTML.
"""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
from threading import Lock
from urllib.parse import urldefrag, unquote, urlsplit

from playwright.sync_api import Error, sync_playwright
from cs_candidate_http_audit import audit_report, inventory, self_test, write_report

REPLAY = "http://127.0.0.1:8765/cs-fragment-replay"
CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


def replay(browser, html, fragment):
    # Only fulfill one synthetic main document. Every other request is aborted,
    # including same-URL reloads, frames, refresh and subresources.
    with browser.new_context(java_script_enabled=False, service_workers="block",
                             accept_downloads=False) as context:
        page = context.new_page()
        served = False

        def route_request(route):
            nonlocal served
            req = route.request
            if (not served and req.url == REPLAY and req.is_navigation_request()
                    and req.frame == page.main_frame and req.method == "GET"):
                served = True
                route.fulfill(status=200, headers={
                    "Content-Type": "text/html; charset=utf-8",
                    "Content-Security-Policy": CSP,
                    "X-Content-Type-Options": "nosniff",
                }, body=html.encode("utf-8"))
            else:
                route.abort()

        context.route("**/*", route_request)
        try:
            page.goto(REPLAY + "#" + fragment, wait_until="domcontentloaded", timeout=8000)
            if not served or urldefrag(page.url).url != REPLAY:
                return "replay_navigation_unverified"
            observed = page.evaluate("""() => {
                const t = document.querySelector(':target');
                return {hash: location.hash.slice(1),
                        id: t?.getAttribute('id') ?? null,
                        name: t?.localName === 'a' ? t.getAttribute('name') : null};
            }""")
            expected = unquote(fragment, errors="strict")
            if unquote(observed["hash"], errors="strict") != expected:
                return "replay_navigation_unverified"
            return ("replay_target_found" if expected in (observed["id"], observed["name"])
                    else "replay_target_not_found")
        except (Error, UnicodeError, ValueError):
            return "replay_navigation_unverified"


def browser_self_test(browser):
    html = ('<!doctype html><h1 id="real">Visible</h1>'
            '<h2 id="a&amp;b">Escaped</h2><a name="legacy">Named</a>'
            '<template><p id="inert">Inert</p></template>'
            '<script>document.body.innerHTML=\'<p id="injected">Injected</p>\'</script>'
            '<img src="https://example.invalid/no-request.png">')
    cases = {
        "real": "replay_target_found",
        "%72eal": "replay_target_found",
        "a%26b": "replay_target_found",
        "legacy": "replay_target_found",
        "Real": "replay_target_not_found",
        "missing": "replay_target_not_found",
        "inert": "replay_target_not_found",
        "injected": "replay_target_not_found",
    }
    for fragment, expected in cases.items():
        actual = replay(browser, html, fragment)
        if actual != expected:
            raise AssertionError((fragment, actual, expected))
    print(f"Chromium isolated fragment replay: {len(cases)} fixture checks PASS", flush=True)


def replay_report(browser, report, captured):
    rows = []
    for link in report["links"]:
        doc, fragment = urldefrag(link["url"])
        if not fragment:
            continue
        row = {"url": link["url"], "static_anchor": link["static_anchor"],
               "transport": link["transport"], "browser_replay": "replay_unverified"}
        if link["static_anchor"] in ("static_id_found", "static_id_not_found") and doc in captured:
            digest, html = captured[doc]
            row["html_sha256"] = digest
            row["browser_replay"] = replay(browser, html, fragment)
        rows.append(row)
    return {"scope": "bounded decoded HTML; synthetic-origin Chromium fragment navigation; no external scripts or assets",
            "browser_version": browser.version, "live_dom": "not_tested",
            "fragment_count": len(rows), "counts": dict(Counter(r["browser_replay"] for r in rows)),
            "links": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("http_output", type=Path)
    parser.add_argument("replay_output", type=Path)
    args = parser.parse_args()
    self_test()
    captured = {}
    lock = Lock()

    def capture(url, raw, decoded):
        with lock:
            captured[url] = (hashlib.sha256(raw).hexdigest(), decoded)

    report = audit_report(inventory(json.loads(args.catalog.read_text(encoding="utf-8"))),
                          capture=capture)
    write_report(report, args.http_output)
    for row in report["transport"]:
        print(json.dumps(row, ensure_ascii=False), flush=True)
    print(json.dumps({k: v for k, v in report.items() if k not in ("links", "transport")},
                     ensure_ascii=False), flush=True)
    with sync_playwright() as playwright:
        with playwright.chromium.launch() as browser:
            browser_self_test(browser)
            result = replay_report(browser, report, captured)
    write_report(result, args.replay_output)
    print(json.dumps({k: v for k, v in result.items() if k != "links"}, ensure_ascii=False))
    # Missing/unverified external fragments remain evidence for independent review.


if __name__ == "__main__":
    main()
