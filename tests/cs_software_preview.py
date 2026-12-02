"""Build and test the later software catalog only in an isolated source/archive."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

STUDIO = Path("learn/computer-science/studio")
FROZEN = "fd1277a535cd7a21308759e47e60dba6fb726ea2"
LAB = "lab-software-clamp.mjs"
LABS = {
    "practice.software.specifications.clamp": LAB,
    "practice.software.systematic-testing.clamp-mutations": LAB,
    "practice.software.abstract-data-types.small-set": "lab-software-adt.mjs",
    "practice.software.representation-invariants.aliasing": "lab-software-adt.mjs",
    "practice.software.interfaces-modularity.task-repository": "lab-software-modularity.mjs",
    "practice.software.behavior-preserving-refactoring.task-report": "lab-software-modularity.mjs",
    "practice.software.git-snapshots.index": "lab-software-git.py",
    "practice.software.git-branching-merging.three-way": "lab-software-git.py",
    "practice.software.build-systems.make": "lab-software-build.py",
    "practice.software.package-management.npm-ci": "lab-software-build.py",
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
    assert (len(data["nodes"]),len(data["resources"]),len(data["routes"])) == (45,31,6)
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
    # V-083-01: prototype only; use exact existing per-node source URLs, not arbitrary prose links.
    note_renderer = r'''export function chapterNoteParts(note,sources){
  const approved=new Set(sources), parts=[];
  let offset=0;
  // Exact complete tokens only: never turn an approved prefix of another URL into a link.
  const pattern=/(?<![A-Za-z0-9_:/@])https:\/\/[^\s，。；：！？、（）【】《》()<>"'\\]+/gu;
  for(const match of note.matchAll(pattern)){
    const url=match[0];
    if(!approved.has(url))continue;
    if(match.index>offset)parts.push({text:note.slice(offset,match.index)});
    parts.push({text:url,url});
    offset=match.index+url.length;
  }
  if(offset<note.length)parts.push({text:note.slice(offset)});
  return parts;
}
export function renderChapterNote(note,sources){
  const p=el("p",undefined,"muted chapter-note");
  for(const part of chapterNoteParts(note,sources)){
    if(part.url){
      let href;
      try{href=safeURL(part.url);}catch{}
      if(href){p.append(link(part.text,href));continue;}
    }
    p.append(document.createTextNode(part.text));
  }
  return p;
}'''
    note_marker = 'const nodeHref=id=>"#node-"+id;'
    old_note = 'for(const note of node.next_notes)x.append(el("p",note,"muted"));'
    assert code.count(note_marker) == code.count(old_note) == 1
    code = code.replace(note_marker, note_renderer+"\n"+note_marker)
    code = code.replace(old_note, 'for(const note of node.next_notes)x.append(renderChapterNote(note,[...node.practice,...node.review].flatMap(item=>item.sources)));')
    (studio / "studio.mjs").write_text(code.replace(marker, marker+mapping+","), encoding="utf-8")
    intro = studio / "index.html"
    html = intro.read_text(encoding="utf-8")
    old = "编程基础、数字逻辑、计算机组成、操作系统与计算机网络"
    assert html.count(old) == 1
    intro.write_text(html.replace(old, "编程基础、数字逻辑、计算机组成、操作系统、计算机网络与软件工程"), encoding="utf-8")
    # Reuse the old Git route, not a duplicate course.
    old_git = source / 'learn/index.html'
    assert 'id="git"' in old_git.read_text(encoding="utf-8")
    marker = '</p>\n</div></header>'
    html = intro.read_text(encoding="utf-8")
    assert html.count(marker) == 1
    intro.write_text(html.replace(marker, '</p>\n<p><a href="../../#git">Git 协作实践路线</a></p>\n</div></header>'), encoding="utf-8")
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
    route = next(r for r in data["routes"] if r["id"] == "route.software.core")
    nodes = {n["id"]: n for n in data["nodes"]}
    resources = {r["id"]: r for r in data["resources"]}
    route_ids = set(route["node_refs"])
    related = {ref["resource_id"] for n in route_ids for ref in nodes[n]["resource_refs"]}
    assert len(route_ids) == 10 and len(related) == 11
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
            for section,count in [("routes",6),("nodes",45),("resources",31),("labs",72),("cards",initial_review_count)]:
                expect(page.locator(f"#{section} article")).to_have_count(count)
            expect(page.locator(".preview")).to_contain_text("软件工程")
            expect(page.locator("#notice")).to_have_text("")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.screenshot(path=output/f"{label}-overview.png")
            git_link = page.get_by_role("link", name="Git 协作实践路线")
            expect(git_link).to_have_attribute("href", "../../#git")
            legacy = ctx.new_page()
            assert legacy.goto(url+"/learn/#git").ok
            expect(legacy.locator("#git")).to_be_visible()
            legacy.close()
            # Candidate-only chapter notes: expected exact destinations from the frozen catalog.
            expected_notes = {
                "cs.net.http": [
                    "https://www.rfc-editor.org/rfc/rfc9112.html",
                    "https://www.rfc-editor.org/rfc/rfc9112.html#section-9.3",
                ],
                "cs.os.paging": [
                    "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf",
                    "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf",
                    "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf",
                ],
                "cs.os.files": [
                    "https://pages.cs.wisc.edu/~remzi/OSTEP/file-intro.pdf",
                    "https://pages.cs.wisc.edu/~remzi/OSTEP/file-implementation.pdf",
                ],
                "cs.os.process": [
                    "https://docs.python.org/3.13/library/os.html#os.execve",
                    "https://pdos.csail.mit.edu/6.1810/2024/labs/cow.html",
                ],
                "cs.os.concurrency": [
                    "https://docs.python.org/3.13/library/threading.html#condition-objects",
                ],
            }
            for node_id, data_node in nodes.items():
                card = page.locator(f'[id="node-{node_id}"]')
                notes = card.locator(".chapter-note")
                assert notes.all_text_contents() == data_node["next_notes"]
                anchors = notes.locator("a")
                expected = expected_notes.get(node_id, [])
                expect(anchors).to_have_count(len(expected))
                for idx, href in enumerate(expected):
                    anchor = anchors.nth(idx)
                    expect(anchor).to_have_attribute("href", href)
                    expect(anchor).to_have_accessible_name(href)
                    anchor.focus()
                    page.keyboard.press("Shift+Tab")
                    page.keyboard.press("Tab")
                    expect(anchor).to_be_focused()
            # Exercise the actual DOM renderer with synthetic data, without network navigation.
            fixture = page.evaluate("""async () => {
                const {renderChapterNote}=await import('./studio.mjs');
                const good='https://example.org/a#b', bad='https://user:pass@example.org/a';
                const note='<img src=x onerror=alert(1)>（'+good+'）；'+good+
                    'evil；not'+good+'；http://example.org/a#b；https://example.org/unknown；'+bad;
                const p=renderChapterNote(note,[good,bad]);
                return {text:p.textContent, note, links:[...p.querySelectorAll('a')].map(a=>a.href),
                    markup:p.querySelectorAll('img,script').length};
            }""")
            assert fixture["text"] == fixture["note"] and fixture["markup"] == 0
            assert fixture["links"] == ["https://example.org/a#b"]
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.screenshot(path=output/f"{label}-chapter-note.png")
            # Reset focus before the original skip-link keyboard sequence.
            page.reload()
            expect(page.locator("#nodes article")).to_have_count(45)
            print(f"{label}: 10 exact chapter-note destinations, unchanged prose, keyboard focus and unsafe fixture PASS")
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
            expect(page.locator("#resource-count")).to_have_text("31 份资料")
            print(f"{label}: skip link, landmark, accessible filter names and keyboard reset PASS")
            node = nodes[route["node_refs"][0]]
            href = "#node-"+node["id"]
            page.locator("#routes").locator(f'a[href="{href}"]').first.click()
            expect(page.locator(f'[id="node-{node["id"]}"]')).to_be_visible()
            assert page.evaluate("location.hash") == href
            page.screenshot(path=output/f"{label}-software-node.png")
            page.locator("#route-filter").select_option(route["id"])
            expect(page.locator("#resources article")).to_have_count(len(related))
            page.locator("#scene").select_option("audio_only")
            expect(page.locator("#resources article")).to_have_count(0)
            page.locator("#scene").select_option("")
            rid = node["resource_refs"][0]["resource_id"]
            page.locator("#query").fill(resources[rid]["title"])
            expect(page.locator("#resources article")).to_have_count(1)
            page.locator("#resources article").first.scroll_into_view_if_needed()
            page.screenshot(path=output/f"{label}-resource.png")
            page.locator("#query").fill("")
            expect(page.locator("#resources article")).to_have_count(len(related))
            page.locator("#topic").select_option(node["id"])
            expect(page.locator("#resources article")).to_have_count(len(node["resource_refs"]))
            page.get_by_role("button", name="清除筛选").click()
            expect(page.locator("#resources article")).to_have_count(31)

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
                if pid == "practice.software.specifications.clamp":
                    expect(card.locator(".answer")).to_contain_text("契约比较的是数学整数值（JS ===）")
                    expect(card.locator(".answer")).to_contain_text("Object.is可区分")
                    expect(card.locator(".answer")).not_to_contain_text("V-072")
                    expect(card.locator(".answer")).not_to_contain_text("此处仅澄清")
                if pid == "practice.software.abstract-data-types.small-set":
                    expect(card.locator(".answer")).to_contain_text("显式undefined")
                link = card.locator("a[download]")
                expect(link).to_have_count(1)
                language = "Python" if lab_name.endswith(".py") else "JavaScript"
                expect(link).to_have_accessible_name(f"下载原创 {language} 验证脚本")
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
            expect(page.locator("#summary h3")).to_have_text("1 / 45 知识点已完成")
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
            print(f"{label}: counts, route, search, facets, 10 lab downloads, progress, review and export PASS")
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
