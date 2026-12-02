"""B-008: enumerate all resource and exercise URLs, record bounded HTTP evidence.
A 2xx response is transport evidence only, not a content/fragment/teaching PASS.
No credentials, cookies, media downloads, or non-catalog redirect hosts.
Only fragment-bearing HTML documents are read, with a strict byte limit;
static source IDs are evidence, not rendered DOM or teaching acceptance.
"""
import argparse
import json
import time
from html.parser import HTMLParser
from http.client import HTTPException
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit, urldefrag, unquote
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


MAX_HTML_BYTES = 2 * 1024 * 1024
RETRYABLE = {502, 503, 504}


class AnchorParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.targets = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id"):
            self.targets.add(values["id"])
        if tag == "a" and values.get("name"):
            self.targets.add(values["name"])


def static_fragment(fragment, targets):
    # Text fragments require a browser; percent escapes are case-sensitive.
    if ":~:" in fragment or not fragment:
        return "static_unsupported"
    return "static_id_found" if unquote(fragment) in targets else "static_id_not_found"


def retry_delay(row):
    if row.get("http_status") not in RETRYABLE:
        return None
    value = row.get("retry_after")
    if value is None:
        return 1
    # Do not ignore a server's longer or date-form Retry-After.
    return int(value) if value.isascii() and value.isdecimal() and len(value) <= 2 and int(value) <= 5 else None


def read_static_anchors(res, row, fragments, capture=None):
    # Headers and a complete representation are distinct evidence. In particular,
    # bounded HTTPResponse.read(n) may return a short Content-Length body silently.
    if res.status == 206 or res.headers.get("Content-Range") is not None:
        row["anchor_note"] = "partial_html_response"
        return
    try:
        raw = res.read(MAX_HTML_BYTES + 1)
    except (HTTPException, OSError, ValueError) as exc:
        row.update(anchor_note="html_body_read_unverified",
                   anchor_reason=type(exc).__name__)
        return
    if len(raw) > MAX_HTML_BYTES:
        row["anchor_note"] = "html_size_limit"
        return
    # HTTPResponse.length tracks unread Content-Length bytes (None for
    # chunked/close-delimited responses). Never parse a known short body.
    remaining = res.length
    if remaining is not None and remaining > 0:
        row.update(anchor_note="html_body_incomplete",
                   anchor_reason="ContentLengthShortRead")
        return
    try:
        parser = AnchorParser()
        decoded = raw.decode(res.headers.get_content_charset() or "utf-8", errors="strict")
        parser.feed(decoded)
        parser.close()
        redirected = urlsplit(res.geturl()).fragment
        row["static_fragments"] = {
            f: ("static_redirect_fragment_unverified"
                if redirected and redirected != f
                else static_fragment(f, parser.targets))
            for f in fragments}
        if capture is not None and row["content_type"].lower() == "text/html":
            capture(row["url"], raw, decoded)
    except (UnicodeError, LookupError, ValueError):
        row["anchor_note"] = "html_parse_or_encoding_unverified"


def probe_once(url, hosts, fragments=(), *, capture=None):
    row = {"url": url, "status": "unverified"}
    if not permitted(url, hosts):
        return dict(row, status="outside_allowlist")
    opener = build_opener(ProxyHandler({}), Redirects(hosts))
    try:
        # GET rather than HEAD; read only bounded HTML for fragment evidence.
        req = Request(url, headers={"User-Agent": "CS-Learning-Link-Audit/1.0"})
        with opener.open(req, timeout=8) as res:
            row.update(http_status=res.status, final_url=res.geturl(),
                       content_type=res.headers.get("Content-Type", "").split(";")[0])
            row["status"] = "http_2xx" if 200 <= res.status < 300 else "http_error"
            if fragments and row["status"] == "http_2xx":
                row["static_fragments"] = {f: "static_unverified" for f in fragments}
                if row["content_type"].lower() not in ("text/html", "application/xhtml+xml"):
                    row["anchor_note"] = "non_html"
                elif res.headers.get("Content-Encoding", "identity").lower() != "identity":
                    row["anchor_note"] = "unsupported_content_encoding"
                else:
                    read_static_anchors(res, row, fragments, capture)
    except HTTPError as exc:
        row.update(http_status=exc.code, reason=str(exc.reason)[:160],
                   status="redirect_unverified" if 300 <= exc.code < 400 else "http_error")
        if exc.headers and exc.headers.get("Retry-After") is not None:
            row["retry_after"] = exc.headers.get("Retry-After")
        exc.close()
    except (URLError, TimeoutError, OSError, ValueError, HTTPException) as exc:
        row.update(status="network_unverified", reason=type(exc).__name__)
    return row


def probe(url, hosts, fragments=(), *, request=probe_once, sleep=time.sleep):
    first = request(url, hosts, fragments)
    delay = retry_delay(first)
    if delay is None:
        return dict(first, attempts=1)
    sleep(delay)
    second = request(url, hosts, fragments)
    return dict(second, attempts=2, first_attempt=first)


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
    parser = AnchorParser()
    parser.feed('<h2 id="a&amp;b">Heading</h2><a name="legacy"></a><p id="é">x</p>')
    parser.close()
    assert static_fragment("a%26b", parser.targets) == "static_id_found"
    assert static_fragment("legacy", parser.targets) == "static_id_found"
    assert static_fragment("%C3%A9", parser.targets) == "static_id_found"
    assert static_fragment("Legacy", parser.targets) == "static_id_not_found"
    assert static_fragment(":~:text=x", parser.targets) == "static_unsupported"
    assert retry_delay({"http_status": 503, "retry_after": "10"}) is None
    assert retry_delay({"http_status": 503, "retry_after": "2"}) == 2
    assert retry_delay({"http_status": 404}) is None
    assert retry_delay({"http_status": 429}) is None
    calls, delays = [], []
    def fake(url, hosts, fragments):
        calls.append((url, fragments))
        return {"url": url, "http_status": 503 if len(calls) == 1 else 200,
                "status": "http_error" if len(calls) == 1 else "http_2xx"}
    row = probe("https://example.org/a", hosts, ("b",), request=fake, sleep=delays.append)
    assert len(calls) == 2 and delays == [1] and row["attempts"] == 2
    assert row["status"] == "http_2xx" and row["first_attempt"]["http_status"] == 503
    self_test_http_bodies()
    print("Inventory, deduplication, URL policy, static anchor, bounded retry and HTTP body self-tests PASS")


def audit_report(refs, *, capture=None):
    urls = sorted({urldefrag(u).url for u in refs})
    assert urls
    # Scope is the already reviewed, pinned catalog's exact HTTPS hosts.
    hosts = {urlsplit(u).hostname for u in urls if urlsplit(u).scheme == "https"}
    fragments = defaultdict(set)
    for u in refs:
        if urlsplit(u).fragment:
            fragments[urldefrag(u).url].add(urlsplit(u).fragment)
    def request(url, allowed, parts):
        return probe_once(url, allowed, parts, capture=capture)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda u: probe(u, hosts, tuple(sorted(fragments[u])),
                                              request=request), urls))
    by_url = {row["url"]: row for row in results}
    links = [{"url": u, "refs": ids, "transport": by_url[urldefrag(u).url]["status"],
              "fragment": "unverified" if urlsplit(u).fragment else "not_applicable",
              "static_anchor": (by_url[urldefrag(u).url].get("static_fragments", {}).get(
                  urlsplit(u).fragment, "static_unverified") if urlsplit(u).fragment else "not_applicable")}
             for u, ids in refs.items()]
    report = {"links": links, "transport": results,
              "counts": dict(Counter(row["status"] for row in results)),
              "retry_documents": sum(row["attempts"] == 2 for row in results),
              "static_anchor_counts": dict(Counter(row["static_anchor"] for row in links)),
              "unique_urls": len(refs), "unique_documents": len(urls),
              "fragment_count": sum(bool(urlsplit(u).fragment) for u in refs)}
    return report


def write_report(report, output):
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")


def self_test_http_bodies():
    # Real stdlib HTTPResponse parsing, no external network or fake read result.
    from http.client import HTTPResponse
    from io import BytesIO
    from tempfile import TemporaryDirectory
    from unittest.mock import patch

    class Socket:
        def __init__(self, wire):
            self.wire = wire

        def makefile(self, *args, **kwargs):
            return BytesIO(self.wire)

    class Opener:
        def open(self, req, timeout):
            url = req.full_url
            response = HTTPResponse(Socket(wires[url]))
            response.url = url
            response.begin()
            return response

    root = "https://example.org/"
    prefix = b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n"
    html = b'<h1 id="a">A</h1>'
    chunk = f"{len(html):x}".encode() + b"\r\n" + html + b"\r\n"
    length = f"Content-Length: {len(html)}\r\n\r\n".encode()
    wires = {
        root + "chunk-complete": prefix + b"Transfer-Encoding: chunked\r\n\r\n" + chunk + b"0\r\n\r\n",
        root + "chunk-truncated": prefix + b"Transfer-Encoding: chunked\r\n\r\n" + chunk,
        root + "length-complete": prefix + length + html,
        root + "length-truncated": prefix + f"Content-Length: {len(html)+10}\r\n\r\n".encode() + html,
        root + "partial": b"HTTP/1.1 206 Partial Content\r\nContent-Type: text/html\r\nContent-Range: bytes 0-15/50\r\n" + length + html,
        root + "close-delimited": prefix + b"Connection: close\r\n\r\n" + html,
        root + "bad-status": b"not HTTP\r\n",
    }
    refs = {url + "#" + fragment: ["test"] for url in wires for fragment in ("a", "A")}
    with patch(__name__ + ".build_opener", return_value=Opener()):
        report = audit_report(refs)
    rows = {row["url"]: row for row in report["transport"]}
    assert report["unique_documents"] == len(wires)
    assert report["counts"] == {"http_2xx": 6, "network_unverified": 1}
    for name in ("chunk-complete", "length-complete", "close-delimited"):
        assert rows[root+name]["static_fragments"] == {"A": "static_id_not_found", "a": "static_id_found"}
    for name, note in (("chunk-truncated", "html_body_read_unverified"),
                       ("length-truncated", "html_body_incomplete"),
                       ("partial", "partial_html_response")):
        row = rows[root+name]
        assert row["status"] == "http_2xx" and row["anchor_note"] == note
        assert row["static_fragments"] == {"A": "static_unverified", "a": "static_unverified"}
    assert rows[root+"chunk-truncated"]["anchor_reason"] == "IncompleteRead"
    assert rows[root+"length-truncated"]["anchor_reason"] == "ContentLengthShortRead"
    assert rows[root+"bad-status"]["reason"] == "BadStatusLine"
    assert all(row["fragment"] == "unverified" for row in report["links"])
    assert report["static_anchor_counts"] == {
        "static_id_found": 3, "static_id_not_found": 3, "static_unverified": 8}
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / "nested" / "report.json"
        write_report(report, output)
        assert json.loads(output.read_text(encoding="utf-8")) == report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    self_test()
    report = audit_report(inventory(json.loads(args.catalog.read_text(encoding="utf-8"))))
    write_report(report, args.output)
    for row in report["transport"]:
        print(json.dumps(row, ensure_ascii=False), flush=True)
    print(json.dumps({k:v for k,v in report.items() if k not in ("links","transport")}, ensure_ascii=False))
    # External failures are evidence requiring review; never imply all links pass.


if __name__ == "__main__":
    main()
