"""Read-only browser evidence for public teaching-document fragments; not a release gate."""
import argparse
import json
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright, Error

HOSTS = {'www.rfc-editor.org', 'docs.python.org', 'cs50.harvard.edu'}
TARGET = """id => {
  const e = document.getElementById(id) || Array.from(document.getElementsByName(id)).find(x => x.tagName === 'A');
  if (!e) return null;
  const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  return {tag: e.tagName, id: e.id, name: e.getAttribute('name'),
    top: r.top, bottom: r.bottom, left: r.left, right: r.right,
    viewport: innerHeight, width: innerWidth, scrollY,
    visible: e.getClientRects().length > 0 && s.visibility === 'visible' && s.display !== 'none',
    text: (e.innerText || e.textContent || '').trim().slice(0, 160)};
}"""


def probe(page, url):
    row = {'requested_url': url, 'status': 'navigation_error'}
    anchor = unquote(urlsplit(url).fragment)
    try:
        response = page.goto(url, wait_until='domcontentloaded', timeout=12000)
        row['http_status'] = response.status if response else None
        row['final_url'] = page.url
        if response is None or not 200 <= response.status < 300:
            row['status'] = 'http_error'
            return row
        if unquote(urlsplit(page.url).fragment) != anchor:
            row['status'] = 'fragment_changed'
            return row
        # Wait for native navigation/layout, never scroll the element ourselves.
        try:
            page.wait_for_function("id => { const e = document.getElementById(id) || document.getElementsByName(id)[0]; if (!e) return false; const r = e.getBoundingClientRect(); return r.bottom >= 0 && r.top < innerHeight; }", arg=anchor, timeout=2500)
        except Error:
            pass
        target = page.evaluate(TARGET, anchor)
        row['target'] = target
        if target is None:
            row['status'] = 'target_missing'
        elif not target['visible'] or target['bottom'] < 0 or target['top'] >= target['viewport'] or target['right'] < 0 or target['left'] >= target['width']:
            row['status'] = 'target_not_in_view'
        else:
            row['status'] = 'pass'
    except Error as exc:
        row.update(final_url=page.url, error=str(exc)[:500])
    return row


def permitted(url):
    p = urlsplit(url)
    return p.scheme == 'https' and p.hostname in HOSTS and p.port in (None, 443) and p.username is None and p.password is None


def fragments(catalog):
    return sorted({u for n in catalog['nodes'] for p in n['practice'] + n['review'] for u in p['sources'] if urlsplit(u).fragment})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('catalog', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--chromium')
    args = parser.parse_args()
    urls = fragments(json.loads(args.catalog.read_text(encoding='utf-8')))
    rows = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block', accept_downloads=False)
        context.route('**/*', lambda route: route.continue_() if permitted(route.request.url) else route.abort())
        for url in urls:
            if not permitted(url):
                rows.append({'requested_url': url, 'status': 'outside_allowlist'})
                continue
            page = context.new_page()
            try:
                rows.append(probe(page, url))
            finally:
                page.close()
            print(rows[-1]['status'], url, flush=True)
        context.close()
        version = browser.version
        browser.close()
    counts = dict(Counter(row['status'] for row in rows))
    report = {'browser': version, 'total': len(urls), 'counts': counts, 'all_pass': bool(urls) and counts.get('pass', 0) == len(urls), 'results': rows}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if k != 'results'}))


if __name__ == '__main__':
    main()
