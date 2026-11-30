"""Actual Chromium browser zoom via X11 native shortcuts, not viewport emulation.

Run on isolated built site with xvfb-run; never deploy. Screenshots are synthetic progress only.
"""
import argparse
import base64
import ctypes as C
from ctypes.util import find_library
from contextlib import contextmanager
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect
from cs_browser_smoke import server


@contextmanager
def native_keys():
    x = C.CDLL(find_library("X11"))
    t = C.CDLL(find_library("Xtst"))
    x.XOpenDisplay.argtypes = [C.c_char_p]
    x.XOpenDisplay.restype = C.c_void_p
    x.XStringToKeysym.argtypes = [C.c_char_p]
    x.XStringToKeysym.restype = C.c_ulong
    x.XKeysymToKeycode.argtypes = [C.c_void_p, C.c_ulong]
    x.XKeysymToKeycode.restype = C.c_ubyte
    x.XSync.argtypes = [C.c_void_p, C.c_int]
    x.XCloseDisplay.argtypes = [C.c_void_p]
    t.XTestFakeKeyEvent.argtypes = [C.c_void_p, C.c_uint, C.c_int, C.c_ulong]
    d = x.XOpenDisplay(None)
    assert d, "X11 display unavailable"

    def chord(key):
        codes = [x.XKeysymToKeycode(d, x.XStringToKeysym(k.encode()))
                 for k in ("Control_L", key)]
        assert all(codes), codes
        for code, pressed in [(codes[0], 1), (codes[1], 1), (codes[1], 0), (codes[0], 0)]:
            assert t.XTestFakeKeyEvent(d, code, pressed, 0)
        x.XSync(d, 0)

    try:
        yield chord
    finally:
        x.XCloseDisplay(d)


def metrics(page):
    return page.evaluate("""() => ({
        width: innerWidth, height: innerHeight, outer: outerWidth,
        dpr: devicePixelRatio, scale: visualViewport.scale,
        scrollWidth: document.documentElement.scrollWidth
    })""")


def capture_viewport(page, cdp, path, target=None):
    """Capture the real physical viewport, without Playwright's CSS-sized clip."""
    bounds = None
    if target is not None:
        target.evaluate("el => el.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'})")
        bounds = target.evaluate("el => el.getBoundingClientRect().toJSON()")
        assert target.evaluate("el => document.activeElement === el"), bounds
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    observed = page.evaluate("() => ({width: innerWidth, height: innerHeight, dpr: devicePixelRatio})")
    if bounds:
        assert bounds["left"] >= -1 and bounds["right"] <= observed["width"] + 1, bounds
        assert bounds["top"] >= -1 and bounds["bottom"] <= observed["height"] + 1, bounds
    encoded = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True,
                                                  "captureBeyondViewport": False})["data"]
    path.write_bytes(base64.b64decode(encoded))
    pixels = page.evaluate("""async ({encoded, bounds, dpr}) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], {type:'image/png'}));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d', {willReadFrequently:true});
        ctx.drawImage(bitmap, 0, 0); bitmap.close();
        function region(x, y, w, h) {
            const data = ctx.getImageData(x,y,w,h).data;
            let min=255, max=0, different=0;
            for(let i=0;i<data.length;i+=4) {
                const gray=(data[i]+data[i+1]+data[i+2])/3;
                min=Math.min(min,gray); max=Math.max(max,gray);
                if(data[i]!==data[0] || data[i+1]!==data[1] || data[i+2]!==data[2]) different++;
            }
            return {x,y,w,h,range:max-min,different};
        }
        let crop=null;
        if(bounds) {
            const x=Math.max(0,Math.floor(bounds.left*dpr)), y=Math.max(0,Math.floor(bounds.top*dpr));
            const right=Math.min(canvas.width,Math.ceil(bounds.right*dpr)), bottom=Math.min(canvas.height,Math.ceil(bounds.bottom*dpr));
            crop=region(x,y,right-x,bottom-y);
        }
        return {width:canvas.width,height:canvas.height,viewport:region(0,0,canvas.width,canvas.height),target:crop};
    }""", {"encoded": encoded, "bounds": bounds, "dpr": observed["dpr"]})
    for dimension in ("width", "height"):
        assert abs(pixels[dimension] - observed[dimension]*observed["dpr"]) <= observed["dpr"]+1, pixels
    for region in (pixels["viewport"], pixels["target"]):
        if region is not None:
            assert region["range"] >= 16 and region["different"] >= 20, (path.name, region)
    return {"file": path.name, "capture": "CDP viewport without clip", "metrics": observed,
            "target_bounds": bounds, "pixels": pixels}


def run(site, out):
    catalog = json.loads((site / "learn/computer-science/studio/catalog.json").read_text())
    assert catalog["status"] == "reviewed", "use reviewed rehearsal build"
    out.mkdir(parents=True, exist_ok=True)
    evidence = []
    with server(site) as origin, TemporaryDirectory() as profile, sync_playwright() as p, native_keys() as chord:
        ctx = p.chromium.launch_persistent_context(
            profile, executable_path=p.chromium.executable_path,
            headless=False, no_viewport=True,
            args=["--window-size=1280,1000", "--force-device-scale-factor=1"])
        try:
            ctx.route("**/*", lambda route: route.continue_()
                      if route.request.url.startswith(origin + "/") else route.abort())
            page = ctx.pages[0]
            cdp = ctx.new_cdp_session(page)
            assert page.goto(origin + "/learn/computer-science/studio/").ok
            expect(page.locator("#nodes article")).to_have_count(len(catalog["nodes"]))
            page.bring_to_front()
            initial = metrics(page)
            assert initial["width"] == 1280 and initial["dpr"] == 1, initial
            for level, steps in [(1, 0), (2, 5), (4, 3), (1, -1)]:
                page.bring_to_front()
                if steps == -1:
                    chord("0")
                else:
                    for _ in range(steps):
                        before = metrics(page)["dpr"]
                        chord("equal")
                        page.wait_for_function("before => devicePixelRatio > before + .01", arg=before)
                page.wait_for_function("level => Math.abs(devicePixelRatio - level) < .01 && Math.abs(innerWidth - 1280/level) <= 1", arg=level)
                observed = metrics(page)
                record = {"target": level, "metrics": observed, "checks": [], "screenshots": []}
                evidence.append(record)
                name = f"zoom-{len(evidence)}-{level*100}"
                page.evaluate("scrollTo(0,0)")
                record["screenshots"].append(capture_viewport(page, cdp, out / f"{name}-top.png"))
                assert observed["outer"] == initial["outer"] and observed["scale"] == 1, observed
                assert observed["scrollWidth"] <= observed["width"] + 1, observed
                record["checks"].append("native zoom and no horizontal document overflow")
                query = page.locator("#query")
                query.focus()
                page.keyboard.type("zzzz-no-matching-resource-zzzz")
                expect(page.locator("#resources article")).to_have_count(0)
                record["screenshots"].append(capture_viewport(page, cdp, out / f"{name}-query.png", query))
                for field in ("type", "scene", "language", "difficulty", "topic", "route-filter"):
                    page.keyboard.press("Tab")
                    expect(page.locator("#" + field)).to_be_focused()
                    if field == "route-filter":
                        record["screenshots"].append(capture_viewport(page, cdp, out / f"{name}-route.png", page.locator("#" + field)))
                page.keyboard.press("Tab")
                reset = page.get_by_role("button", name="清除筛选")
                expect(reset).to_be_focused()
                record["screenshots"].append(capture_viewport(page, cdp, out / f"{name}-filters.png", reset))
                page.keyboard.press("Enter")
                expect(page.locator("#resources article")).to_have_count(len(catalog["resources"]))
                record["checks"].append("keyboard search, facets and reset")
                file_input = page.locator("#import")
                file_input.focus()
                expect(file_input).to_be_focused()
                bounds = file_input.bounding_box()
                assert bounds and bounds["x"] >= -1 and bounds["x"] + bounds["width"] <= observed["width"] + 1, bounds
                record["screenshots"].append(capture_viewport(page, cdp, out / f"{name}-import.png", file_input))
                record["checks"].append("file input focus and horizontal bounds")
                assert metrics(page)["scrollWidth"] <= observed["width"] + 1
                print(name, json.dumps(record, ensure_ascii=False), flush=True)
        finally:
            (out / "native-zoom.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2))
            ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    run(args.site.resolve(), args.output.resolve())
