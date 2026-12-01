"""Build and test the later database catalog only in an isolated source/archive."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

STUDIO = Path("learn/computer-science/studio")
FROZEN = "fd1277a535cd7a21308759e47e60dba6fb726ea2"
LAB = "lab-database-sql.py"
PRACTICES = (
    "practice.database.relational-model.constraints",
    "practice.database.sql-query.left-join",
    "practice.database.normalization.decompose",
    "practice.database.subqueries.anti-join",
    "practice.database.window-functions.peers",
    "practice.database.storage-pages.inspect",
    "practice.database.bplus-tree.leaf-split",
    "practice.database.query-plans.covering",
    "practice.database.buffer-pool.lru",
    "practice.database.transactions.atomic",
    "practice.database.isolation.wal-snapshot",
)
HINTS = {
    "res.cmu.15445.2025fall.notes01": "集合并使用 UNION 去重；投影若采用集合语义，应使用 DISTINCT。",
    "res.cmu.15445.2025fall.notes02": "COUNT(列) 只计非 NULL 值。",
}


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
    assert (len(data["nodes"]),len(data["resources"]),len(data["routes"])) == (53,47,6)
    ids = {p["id"] for n in data["nodes"] for p in n["practice"]}
    assert set(PRACTICES) <= ids
    code = (studio / "studio.mjs").read_text(encoding="utf-8")
    marker = "const labFiles={"
    assert code.count(marker) == 1 and all(p not in code for p in PRACTICES)
    mapping = ",".join(json.dumps(p)+":"+json.dumps(LAB) for p in PRACTICES)
    (studio / "studio.mjs").write_text(code.replace(marker, marker+mapping+","), encoding="utf-8")
    intro = studio / "index.html"
    html = intro.read_text(encoding="utf-8")
    old = "编程基础、数字逻辑、计算机组成、操作系统与计算机网络"
    assert html.count(old) == 1
    intro.write_text(html.replace(old, "编程基础、数字逻辑、计算机组成、操作系统、计算机网络与数据库系统"), encoding="utf-8")
    shutil.copyfile(lab, studio / LAB)
    shutil.copyfile(candidate, studio / "catalog.json")
    print("Prepared candidate in isolated archive; tracked product source unchanged.")


def browser_test(site, output):
    from playwright.sync_api import sync_playwright, expect
    from cs_browser_smoke import server

    studio = site / STUDIO
    data = load(studio / "catalog.json")
    route = next(r for r in data["routes"] if r["id"] == "route.database.core")
    nodes = {n["id"]: n for n in data["nodes"]}
    resources = {r["id"]: r for r in data["resources"]}
    route_ids = set(route["node_refs"])
    related = {ref["resource_id"] for n in route_ids for ref in nodes[n]["resource_refs"]}
    assert len(route_ids) == 18 and len(related) == 27
    output.mkdir(parents=True, exist_ok=True)
    with server(site) as url, sync_playwright() as p:
        browser = p.chromium.launch()
        for label, viewport in [("desktop",{"width":1440,"height":900}),("mobile",{"width":390,"height":844})]:
            ctx = browser.new_context(viewport=viewport, accept_downloads=True)
            errors = []
            ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url+"/") else r.abort())
            page = ctx.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda res: errors.append(f"{res.status} {res.url}")
                    if res.url.startswith(url+"/") and res.status >= 400 and not res.url.endswith("/favicon.ico") else None)
            assert page.goto(url+"/learn/computer-science/studio/").ok
            for section,count in [("routes",6),("nodes",53),("resources",47),("labs",80),("cards",79)]:
                expect(page.locator(f"#{section} article")).to_have_count(count)
            expect(page.locator(".preview")).to_contain_text("数据库系统")
            expect(page.locator("#notice")).to_have_text("")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            page.screenshot(path=output/f"{label}-overview.png")
            node = nodes[route["node_refs"][0]]
            href = "#node-"+node["id"]
            page.locator("#routes").locator(f'a[href="{href}"]').first.click()
            expect(page.locator(f'[id="node-{node["id"]}"]')).to_be_visible()
            assert page.evaluate("location.hash") == href
            page.screenshot(path=output/f"{label}-database-node.png")
            page.locator("#route-filter").select_option(route["id"])
            expect(page.locator("#resources article")).to_have_count(27)
            page.locator("#scene").select_option("audio_only")
            expect(page.locator("#resources article")).to_have_count(0)
            page.locator("#scene").select_option("")
            for rid,hint in HINTS.items():
                page.locator("#query").fill(resources[rid]["title"])
                cards = page.locator("#resources article")
                expect(cards).to_have_count(1)
                expect(cards.first).to_contain_text(hint)
                cards.first.scroll_into_view_if_needed()
                page.screenshot(path=output/f"{label}-{rid.split('.')[-1]}-hint.png")
            page.locator("#query").fill("")
            expect(page.locator("#resources article")).to_have_count(27)
            page.locator("#topic").select_option(node["id"])
            expect(page.locator("#resources article")).to_have_count(len(node["resource_refs"]))
            page.get_by_role("button", name="清除筛选").click()
            expect(page.locator("#resources article")).to_have_count(47)

            for pid in PRACTICES:
                done = page.locator(f'[id="done-{pid}"]')
                card = done.locator("..")
                expect(card.locator(".answer")).not_to_be_visible()
                card.locator("summary").click()
                expect(card.locator(".answer")).to_be_visible()
                link = card.locator("a[download]")
                expect(link).to_have_count(1)
                assert link.get_attribute("download") == LAB
                with page.expect_download() as dl:
                    link.click()
                assert Path(dl.value.path()).read_bytes() == (studio/LAB).read_bytes()
            done = page.locator(f'[id="done-{PRACTICES[0]}"]')
            done.click()
            expect(done).to_have_text("取消完成")
            status = page.locator(f'[id="status-{node["id"]}"]')
            status.select_option("completed")
            page.locator(f'[id="save-{node["id"]}"]').click()
            expect(page.locator("#summary h3")).to_have_text("1 / 53 知识点已完成")
            expect(page.locator("#notice")).to_have_text(f'进度已保存：{node["title"]} · 已完成。')
            review = node["review"][0]
            card = page.locator("#cards article").filter(has_text=review["prompt"])
            expect(card).to_have_count(1)
            expect(card.locator(".answer")).not_to_be_visible()
            card.locator("summary").click()
            expect(card.locator(".answer")).to_be_visible()
            card.get_by_role("button",name="独立答对").click()
            expect(page.locator("#cards article")).to_have_count(78)
            page.reload()
            expect(status).to_have_value("completed")
            expect(done).to_have_text("取消完成")
            expect(page.locator("#cards article")).to_have_count(78)
            with page.expect_download() as dl:
                page.locator("#export").click()
            exported = load(Path(dl.value.path()))
            assert exported["nodes"][node["id"]]["status"] == "completed"
            assert exported["practice"][PRACTICES[0]]["completed"] is True
            assert exported["review"][review["id"]]["attempts"] == 1
            assert not errors, errors
            print(f"{label}: counts, route, hints, facets, eleven lab downloads, progress, review and export PASS")
            ctx.close()
        browser.close()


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
