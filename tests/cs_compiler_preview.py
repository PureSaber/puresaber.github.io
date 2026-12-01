"""Build and test the later compiler catalog only in an isolated source/archive."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

STUDIO = Path("learn/computer-science/studio")
FROZEN = "fd1277a535cd7a21308759e47e60dba6fb726ea2"
LAB = "lab-compiler-front-end.mjs"
LABS = {
    "practice.compiler.pipeline.clang": LAB,
    "practice.compiler.lexical-analysis.scan": LAB,
    "practice.compiler.recursive-descent.ast": LAB,
    "practice.compiler.finite-automata.model": "lab-compiler-automata.mjs",
    "practice.compiler.predictive-parsing.model": "lab-compiler-automata.mjs",
    "practice.compiler.symbol-tables.model": "lab-compiler-semantics.mjs",
    "practice.compiler.static-type-checking.model": "lab-compiler-semantics.mjs",
    "practice.compiler.lr-parsing.model": "lab-compiler-ir.mjs",
    "practice.compiler.intermediate-representation.model": "lab-compiler-ir.mjs",
    "practice.compiler.control-flow-graphs.model": "lab-compiler-ir.mjs",
    "practice.compiler.dominance.model": "lab-compiler-dominance.mjs",
    "practice.compiler.ssa.model": "lab-compiler-dominance.mjs",
    "practice.compiler.live-variable-analysis.model": "lab-compiler-ssa-construction.mjs",
    "practice.compiler.ssa-construction.model": "lab-compiler-ssa-construction.mjs",
    "practice.compiler.constant-propagation.model": "lab-compiler-constant-propagation.mjs",
    "practice.compiler.dead-code-elimination.model": "lab-compiler-constant-propagation.mjs",
    "practice.compiler.sccp.model": "lab-compiler-sccp.mjs",
    "practice.compiler.unreachable-control-flow.model": "lab-compiler-sccp.mjs",
    "practice.compiler.natural-loops.model": "lab-compiler-licm.mjs",
    "practice.compiler.licm.model": "lab-compiler-licm.mjs",
    "practice.compiler.induction-variables.model": "lab-compiler-induction.mjs",
    "practice.compiler.strength-reduction.model": "lab-compiler-induction.mjs",
    "practice.compiler.instruction-selection.model": "lab-compiler-register-allocation.mjs",
    "practice.compiler.register-allocation.model": "lab-compiler-register-allocation.mjs",
    "practice.compiler.graph-coloring-allocation.model": "lab-compiler-ssa-destruction.mjs",
    "practice.compiler.ssa-destruction.model": "lab-compiler-ssa-destruction.mjs",
    "practice.compiler.calling-convention.model": "lab-compiler-calling-convention.mjs",
    "practice.compiler.stack-frames.model": "lab-compiler-calling-convention.mjs",
    "practice.compiler.closure-conversion.model": "lab-compiler-runtime.mjs",
    "practice.compiler.tracing-gc.model": "lab-compiler-runtime.mjs",
    "practice.compiler.bytecode-vm.model": "lab-compiler-bytecode.mjs",
    "practice.compiler.bytecode-verification.model": "lab-compiler-bytecode.mjs",
    "practice.compiler.tiered-jit.cost-model": "lab-compiler-jit.mjs",
    "practice.compiler.speculation-deoptimization.guard-model": "lab-compiler-jit.mjs",
    "practice.compiler.capstone-expression-language.pipeline": "lab-compiler-capstone.mjs",
}
PRACTICES = tuple(LABS)


def blob(raw):
    return hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def prepare(source, candidate, lab):
    studio = source / STUDIO
    original = (studio / "catalog.json").read_bytes()
    assert blob(original) == FROZEN
    data = load(candidate)
    assert data["status"] == "candidate"
    assert (len(data["nodes"]),len(data["resources"]),len(data["routes"])) == (70,58,6)
    ids = {p["id"] for n in data["nodes"] for p in n["practice"]}
    assert set(PRACTICES) <= ids
    code = (studio / "studio.mjs").read_text(encoding="utf-8")
    marker = "const labFiles={"
    assert code.count(marker) == 1 and all(p not in code for p in PRACTICES)
    mapping = ",".join(json.dumps(p)+":"+json.dumps(LABS[p]) for p in PRACTICES)
    # Candidate-only correction: .mjs labs are JavaScript, not Python.
    old_language = 'labFiles[p.id].endsWith(".js")'
    assert code.count(old_language) == 1
    code = code.replace(old_language, r'/\.m?js$/.test(labFiles[p.id])')
    (studio / "studio.mjs").write_text(code.replace(marker, marker+mapping+","), encoding="utf-8")
    intro = studio / "index.html"
    html = intro.read_text(encoding="utf-8")
    old = "编程基础、数字逻辑、计算机组成、操作系统与计算机网络"
    assert html.count(old) == 1
    intro.write_text(html.replace(old, "编程基础、数字逻辑、计算机组成、操作系统、计算机网络与编译原理"), encoding="utf-8")
    for name in set(LABS.values()):
        shutil.copyfile(lab.parent / name, studio / name)
    shutil.copyfile(candidate, studio / "catalog.json")
    print("Prepared candidate in isolated archive; tracked product source unchanged.")


def browser_test(site, output):
    from playwright.sync_api import sync_playwright, expect
    from cs_browser_smoke import server

    studio = site / STUDIO
    data = load(studio / "catalog.json")
    initial_review_count = sum(len(n["review"]) for n in data["nodes"])
    route = next(r for r in data["routes"] if r["id"] == "route.compiler.core")
    nodes = {n["id"]: n for n in data["nodes"]}
    resources = {r["id"]: r for r in data["resources"]}
    route_ids = set(route["node_refs"])
    related = {ref["resource_id"] for n in route_ids for ref in nodes[n]["resource_refs"]}
    assert len(route_ids) == 35 and len(related) == 38
    output.mkdir(parents=True, exist_ok=True)
    with server(site) as url, sync_playwright() as p:
        browser = p.chromium.launch()
        shared_failures = []
        for label, viewport in [("desktop",{"width":1440,"height":900}),("mobile",{"width":390,"height":844})]:
            ctx = browser.new_context(viewport=viewport, accept_downloads=True)
            errors = []
            ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page = ctx.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda res: errors.append(f"{res.status} {res.url}")
                    if res.url.startswith(url+"/") and res.status >= 400 and not res.url.endswith("/favicon.ico") else None)
            assert page.goto(url+"/learn/computer-science/studio/").ok
            for section,count in [("routes",6),("nodes",70),("resources",58),("labs",97),("cards",initial_review_count)]:
                expect(page.locator(f"#{section} article")).to_have_count(count)
            expect(page.locator(".preview")).to_contain_text("编译原理")
            expect(page.locator("#notice")).to_have_text("")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.screenshot(path=output/f"{label}-overview.png")
            # Keyboard focus and browser-computed accessible names, not speech output.
            page.keyboard.press("Tab")
            expect(page.get_by_role("link", name="跳到正文")).to_be_focused()
            page.keyboard.press("Enter")
            expect(page.locator("#main")).to_be_focused()
            expect(page.get_by_role("navigation", name="学习工作台")).to_be_visible()
            for field, name in [("query","搜索"),("type","类型"),("scene","场景"),
                                ("language","语言"),("difficulty","难度"),
                                ("topic","知识点"),("route-filter","路线")]:
                expect(page.locator("#"+field)).to_have_accessible_name(name)
            page.locator("#query").focus()
            page.keyboard.type("zzzz-no-matching-resource-zzzz")
            expect(page.locator("#resource-count")).to_have_text("0 份资料")
            for field in ("type","scene","language","difficulty","topic","route-filter"):
                page.keyboard.press("Tab")
                expect(page.locator("#"+field)).to_be_focused()
            page.keyboard.press("Tab")
            expect(page.get_by_role("button",name="清除筛选")).to_be_focused()
            page.keyboard.press("Enter")
            expect(page.locator("#resource-count")).to_have_text("58 份资料")
            print(f"{label}: skip link, landmark, accessible filter names and keyboard reset PASS")
            node = nodes[route["node_refs"][0]]
            href = "#node-"+node["id"]
            page.locator("#routes").locator(f'a[href="{href}"]').first.click()
            expect(page.locator(f'[id="node-{node["id"]}"]')).to_be_visible()
            assert page.evaluate("location.hash") == href
            page.screenshot(path=output/f"{label}-compiler-node.png")
            page.locator("#route-filter").select_option(route["id"])
            expect(page.locator("#resources article")).to_have_count(38)
            page.locator("#scene").select_option("audio_only")
            expect(page.locator("#resources article")).to_have_count(0)
            page.locator("#scene").select_option("")
            rid = node["resource_refs"][0]["resource_id"]
            page.locator("#query").fill(resources[rid]["title"])
            expect(page.locator("#resources article")).to_have_count(1)
            page.locator("#resources article").first.scroll_into_view_if_needed()
            page.screenshot(path=output/f"{label}-resource.png")
            for rid, hint in [("res.cornell.cs4120.2022sp.tiles","r8–r15"),("res.cornell.cs4120.2022sp.regalloc","rcx/rdx")]:
                page.locator("#query").fill(resources[rid]["title"])
                expect(page.locator("#resources article")).to_have_count(1)
                card = page.locator("#resources article").first
                expect(card).to_contain_text(hint)
                card.scroll_into_view_if_needed()
                page.screenshot(path=output/f"{label}-{rid.rsplit('.',1)[-1]}-hint.png")
            page.locator("#query").fill("")
            expect(page.locator("#resources article")).to_have_count(38)
            page.locator("#topic").select_option(node["id"])
            expect(page.locator("#resources article")).to_have_count(len(node["resource_refs"]))
            page.get_by_role("button", name="清除筛选").click()
            expect(page.locator("#resources article")).to_have_count(58)

            # Exercise repeated downloads on the original page first. If an event
            # times out, retain that failure and isolate the remaining links;
            # do not treat HTTP success or a retry as a shared-page PASS.
            from playwright.sync_api import TimeoutError as DownloadTimeout
            from urllib.parse import urljoin
            shared_failure = None
            verified = []
            def download_one(target, pid, mode):
                lab_name = LABS[pid]
                done = target.locator(f'[id="done-{pid}"]')
                card = done.locator("..")
                expect(card.locator(".answer")).not_to_be_visible()
                card.locator("summary").click()
                expect(card.locator(".answer")).to_be_visible()
                link = card.locator("a[download]")
                expect(link).to_have_count(1)
                expect(link).to_have_accessible_name("下载原创 JavaScript 验证脚本")
                href = urljoin(target.url, link.get_attribute("href"))
                assert href == url+"/learn/computer-science/studio/"+lab_name
                assert link.get_attribute("download") == lab_name
                # Separate HTTP probe, not evidence of a browser download.
                probe = target.request.get(href)
                print(f"{label} {mode} {pid} href={href} HTTP probe={probe.status}", flush=True)
                assert probe.ok and probe.body() == (studio/lab_name).read_bytes()
                probe.dispose()
                target.on("request", lambda req: print(f"{label} browser request {req.method} {req.url}", flush=True)
                          if lab_name in req.url else None)
                with target.expect_download(timeout=10000) as dl:
                    link.click()
                assert dl.value.url == href and dl.value.suggested_filename == lab_name
                assert Path(dl.value.path()).read_bytes() == (studio/lab_name).read_bytes()
                print(f"{label} {mode} {pid} browser event + exact bytes PASS", flush=True)
                card.locator("summary").click()

            for pid in PRACTICES:
                if shared_failure is None:
                    try:
                        download_one(page, pid, "shared-page")
                        verified.append(pid)
                        continue
                    except DownloadTimeout as error:
                        shared_failure = pid
                        print(f"{label} shared-page TIMEOUT {pid}: {error}", flush=True)
                isolated = browser.new_context(viewport=viewport, accept_downloads=True)
                try:
                    isolated.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url+"/") else r.abort())
                    retry = isolated.new_page()
                    retry.on("pageerror", lambda error: errors.append(str(error)))
                    retry.on("response", lambda res: errors.append(f"{res.status} {res.url}")
                             if res.url.startswith(url+"/") and res.status >= 400 and not res.url.endswith("/favicon.ico") else None)
                    assert retry.goto(url+"/learn/computer-science/studio/").ok
                    download_one(retry, pid, "isolated-context")
                    verified.append(pid)
                finally:
                    isolated.close()
            assert verified == list(PRACTICES)
            if shared_failure:
                shared_failures.append((label, shared_failure))
            print(f"{label}: {len(verified)} real downloads; first shared-page failure={shared_failure}", flush=True)
            done = page.locator(f'[id="done-{PRACTICES[0]}"]')
            done.click()
            expect(done).to_have_text("取消完成")
            status = page.locator(f'[id="status-{node["id"]}"]')
            status.select_option("completed")
            page.locator(f'[id="save-{node["id"]}"]').click()
            expect(page.locator("#summary h3")).to_have_text("1 / 70 知识点已完成")
            expect(page.locator("#notice")).to_have_text(f'进度已保存：{node["title"]} · 已完成。')
            review = node["review"][0]
            card = page.locator("#cards article").filter(has_text=review["prompt"])
            expect(card).to_have_count(1)
            expect(card.locator(".answer")).not_to_be_visible()
            card.locator("summary").click()
            expect(card.locator(".answer")).to_be_visible()
            card.get_by_role("button",name="独立答对").click()
            expect(page.locator("#cards article")).to_have_count(initial_review_count - 1)
            expect(card).to_have_count(0)
            page.reload()
            expect(status).to_have_value("completed")
            expect(done).to_have_text("取消完成")
            expect(page.locator("#cards article")).to_have_count(initial_review_count - 1)
            expect(card).to_have_count(0)
            with page.expect_download() as dl:
                page.locator("#export").click()
            exported = load(Path(dl.value.path()))
            assert exported["nodes"][node["id"]]["status"] == "completed"
            assert exported["practice"][PRACTICES[0]]["completed"] is True
            assert exported["review"][review["id"]]["attempts"] == 1
            assert not errors, errors
            print(f"{label}: counts, route, search, facets, 35 lab downloads, progress, review and export PASS")
            ctx.close()
        browser.close()
        assert not shared_failures, f'Unresolved shared-page download failures: {shared_failures}'


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="mode",required=True)
    a = commands.add_parser("prepare")
    for name in ("source","catalog","lab"):
        a.add_argument(name,type=Path)
    b = commands.add_parser("browser")
    b.add_argument("site",type=Path)
    b.add_argument("output",type=Path)
    args = parser.parse_args()
    if args.mode == "prepare":
        prepare(args.source,args.catalog,args.lab)
    else:
        browser_test(args.site,args.output)
