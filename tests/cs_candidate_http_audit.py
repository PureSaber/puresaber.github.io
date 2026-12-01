"""B-008: enumerate all resource and exercise URLs, record bounded HTTP evidence.
A 2xx response is transport evidence only, not a content/fragment/teaching PASS.
No credentials, cookies, media downloads, or non-catalog redirect hosts.
"""
import argparse
import json
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit, urldefrag
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
from urllib.error import HTTPError, URLError


def inventory(catalog):
    refs = defaultdict(set)
    for r in catalog["resources"]:
        for key in ("requested_url", "resolved_url"):
            if r.get(key):
                refs[r[key]].add(r["id"] + ":" + key)
    for n in catalog["nodes"]:
        for item in n["practice"] + n["review"]:
            for u in item["sources"]:
                refs[u].add(item["id"])
    return {u: sorted(ids) for u, ids in sorted(refs.items())}


def permitted(url, hosts):
    try:
        p = urlsplit(url)
        return (p.scheme == "https" and p.hostname in hosts and
                p.port in (None, 443) and p.username is None and p.password is None)
    except ValueError:
        return False


class Redirects(HTTPRedirectHandler):
    max_redirections = 4
    max_repeats = 2

    def __init__(self, hosts):
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not permitted(newurl, self.hosts):
            raise HTTPError(req.full_url, code, "redirect outside catalog hosts", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def probe(url, hosts):
    row = {"url": url, "status": "unverified"}
    if not permitted(url, hosts):
        return dict(row, status="outside_allowlist")
    opener = build_opener(ProxyHandler({}), Redirects(hosts))
    try:
        # GET rather than HEAD (often rejected); do not read/save response bodies.
        req = Request(url, headers={"User-Agent": "CS-Learning-Link-Audit/1.0"})
        with opener.open(req, timeout=8) as res:
            row.update(http_status=res.status, final_url=res.geturl(),
                       content_type=res.headers.get("Content-Type", "").split(";")[0])
            row["status"] = "http_2xx" if 200 <= res.status < 300 else "http_error"
    except HTTPError as exc:
        row.update(http_status=exc.code, reason=str(exc.reason)[:160],
                   status="redirect_unverified" if 300 <= exc.code < 400 else "http_error")
        exc.close()
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        row.update(status="network_unverified", reason=type(exc).__name__)
    return row


def self_test():
    data = {"resources": [{"id":"r","requested_url":"https://example.org/a",
                            "resolved_url":"https://example.org/a#b"}],
            "nodes":[{"practice":[{"id":"p","sources":["https://example.org/a#b"]}],
                      "review":[{"id":"q","sources":["https://example.org/a#b","https://example.org/c"]}]}]}
    i = inventory(data)
    assert len(i) == 3 and i["https://example.org/a#b"] == ["p","q","r:resolved_url"]
    assert len({urldefrag(u).url for u in i}) == 2
    hosts = {"example.org"}
    assert permitted("https://example.org/a", hosts)
    for u in ("http://example.org/a", "https://x@example.org/a",
              "https://example.org:444/a", "https://example.org.evil.test/a",
              "https://127.0.0.1/a"):
        assert not permitted(u, hosts)
    assert probe("http://example.org/a", hosts)["status"] == "outside_allowlist"
    print("Inventory, deduplication and URL policy self-tests PASS")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    self_test()
    refs = inventory(json.loads(args.catalog.read_text(encoding="utf-8")))
    urls = sorted({urldefrag(u).url for u in refs})
    assert urls
    # Scope is the already reviewed, pinned catalog's exact HTTPS hosts.
    hosts = {urlsplit(u).hostname for u in urls if urlsplit(u).scheme == "https"}
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda u: probe(u, hosts), urls))
    by_url = {row["url"]: row for row in results}
    links = [{"url": u, "refs": ids, "transport": by_url[urldefrag(u).url]["status"],
              "fragment": "unverified" if urlsplit(u).fragment else "not_applicable"}
             for u, ids in refs.items()]
    report = {"links": links, "transport": results,
              "counts": dict(Counter(row["status"] for row in results)),
              "unique_urls": len(refs), "unique_documents": len(urls),
              "fragment_count": sum(bool(urlsplit(u).fragment) for u in refs)}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    for row in results:
        print(json.dumps(row, ensure_ascii=False), flush=True)
    print(json.dumps({k:v for k,v in report.items() if k not in ("links","transport")}, ensure_ascii=False))
    # External failures are evidence requiring review; never imply all links pass.


if __name__ == "__main__":
    main()
