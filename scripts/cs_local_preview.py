"""Private, frozen CS Learning preview. No deployment or credentials."""
import argparse
import hashlib
import http.client
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit
import zipfile

FROZEN = "75979fccbb83eddef691ffa9e6a7f42cac931ce2"
CATALOG = "fd1277a535cd7a21308759e47e60dba6fb726ea2"
STUDIO = "learn/computer-science/studio"
# Digest observed in the successful V-079 Linux CI, not a mutable tag.
IMAGE = "ghcr.io/actions/jekyll-build-pages@sha256:6791ebfd912185ed59bfb5fb102664fa872496b79f87ff8b9cfba292a7345041"


def resolve_image(offline=False):
    if not offline:
        subprocess.run(["docker", "pull", IMAGE], check=True)
    try:
        digests = json.loads(subprocess.check_output(
            ["docker", "image", "inspect", "--format", "{{json .RepoDigests}}", IMAGE]))
    except subprocess.CalledProcessError as exc:
        raise RuntimeError("Pinned Pages image is unavailable; run once without --offline") from exc
    if not isinstance(digests, list) or IMAGE not in digests:
        raise RuntimeError("Local image does not match the reviewed Pages digest")
    print("Local Pages image:", IMAGE, flush=True)
    return IMAGE


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def blob(path):
    data = path.read_bytes()
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def verify(site, repo):
    if site.is_symlink() or not site.is_dir():
        raise ValueError("Site must be a real build directory")
    site = site.resolve()
    for path in site.rglob("*"):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError(f"Unexpected symlink or special file: {path.relative_to(site)}")
    for name in ("index.html", "learn/index.html", "learn/computer-science/index.html", "assets/sections.css"):
        if not (site / name).is_file():
            raise ValueError(f"Missing built page/asset: {name}")
    if any((site / name).exists() for name in ("tests", "scripts", "docs/cs-learning", ".git")):
        raise ValueError("Build contains development material")
    tree = git(repo, "ls-tree", "-r", "-z", FROZEN, "--", STUDIO)
    expected = {}
    for item in tree.split(b"\0"):
        if not item:
            continue
        meta, name = item.split(b"\t", 1)
        mode, kind, sha = meta.decode().split()
        if kind != "blob" or mode not in ("100644", "100755"):
            raise ValueError("Unexpected frozen tree entry")
        expected[name.decode()] = sha
    actual = {str(p.relative_to(site).as_posix()): blob(p)
              for p in (site / STUDIO).rglob("*") if p.is_file()}
    if expected != actual or actual.get(STUDIO + "/catalog.json") != CATALOG:
        raise ValueError("Built studio files differ from the frozen Git tree")
    if json.loads((site / STUDIO / "catalog.json").read_text(encoding="utf-8"))["status"] != "candidate":
        raise ValueError("Expected frozen candidate, not a release")
    print(f"Frozen source {FROZEN}; catalog {CATALOG}; {len(actual)} studio files verified", flush=True)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.serve(True)

    def do_HEAD(self):
        self.serve(False)

    def serve(self, body):
        if self.headers.get_all("Host") != [f"127.0.0.1:{self.server.server_port}"]:
            self.send_error(403)
            return
        try:
            if not self.path.startswith("/") or self.path.startswith("//"):
                raise ValueError()
            parsed = urlsplit(self.path)
            if parsed.scheme or parsed.netloc:
                raise ValueError()
            decoded = unquote(parsed.path, errors="strict")
            parts = decoded.strip("/").split("/") if decoded.strip("/") else []
            if any(not p or p.startswith(".") or any(c in p for c in ("\\", ":", "\0")) for p in parts):
                raise ValueError()
            path = self.server.root.joinpath(*parts)
            if path.is_dir():
                if not decoded.endswith("/"):
                    self.send_response(308)
                    self.send_header("Location", parsed.path + "/" + ("?" + parsed.query if parsed.query else ""))
                    self.end_headers()
                    return
                path = path / "index.html"
            if not path.is_file() or not path.resolve().is_relative_to(self.server.root):
                raise ValueError()
            if any(p.is_symlink() for p in [path, *path.parents] if p != self.server.root):
                raise ValueError()
            with path.open("rb") as stream:
                self.send_response(200)
                mime = "text/javascript" if path.suffix == ".mjs" else mimetypes.guess_type(path.name)[0]
                self.send_header("Content-Type", mime or "application/octet-stream")
                self.send_header("Content-Length", str(os.fstat(stream.fileno()).st_size))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if body:
                    shutil.copyfileobj(stream, self.wfile)
        except (ValueError, UnicodeError, OSError):
            self.send_error(404)


def server_for(site, port):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.root = site.resolve()
    return server


def smoke(server):
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    def request(path, status, method="GET", host=None):
        conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
        try:
            conn.request(method, path, headers={"Host": host} if host else {})
            response = conn.getresponse()
            data = response.read()
            assert response.status == status, (path, response.status, status)
            return data, response.getheader("Content-Type")
        finally:
            conn.close()
    try:
        for path in ("/", "/learn/", "/" + STUDIO + "/", "/" + STUDIO + "/catalog.json",
                     "/" + STUDIO + "/studio.mjs", "/" + STUDIO + "/progress.mjs"):
            data, mime = request(path, 200)
            assert data
            if path.endswith(".mjs"):
                assert mime == "text/javascript"
        data, _ = request("/" + STUDIO + "/catalog.json", 200, "HEAD")
        assert not data
        request("/" + STUDIO, 308)
        for path in ("/.git/config", "/%2e%2e/etc/passwd", "/%5cetc/passwd",
                     "/C%3a/Windows", "/scripts/cs_local_preview.py", "/no-such-file"):
            request(path, 404)
        request("/", 403, host="example.invalid")
        print("15 HTTP checks passed (loopback, routes, MIME, HEAD, redirect, traversal, Host)", flush=True)
        # Exercise the Liquid relative_url path that previously failed offline.
        from html.parser import HTMLParser

        class Links(HTMLParser):
            def __init__(self):
                super().__init__()
                self.links = set()

            def handle_starttag(self, tag, attrs):
                for key, value in attrs:
                    if key in ("href", "src") and value:
                        self.links.add(value)

        for route, targets in (
            ("/tools/archive/", ("/", "/tools/", "/assets/catalog.css", "/assets/site-toolbox-icon.png")),
            ("/learn/", ("../tools/", "../assets/sections.css", "../assets/learning-subject.css")),
        ):
            html, _ = request(route, 200)
            links = Links()
            links.feed(html.decode("utf-8"))
            for target in targets:
                assert target in links.links, (route, target)
                from urllib.parse import urljoin
                data, _ = request(urljoin(route, target), 200)
                assert data
        print("9 additional original-site route/link HTTP checks passed", flush=True)
    finally:
        server.shutdown()
        thread.join()


def build(repo, workspace, offline=False):
    if not shutil.which("docker"):
        raise RuntimeError("Docker is required for the local Pages build")
    source, out = workspace / "source", workspace / "site"
    source.mkdir()
    out.mkdir()
    archive = workspace / "source.zip"
    subprocess.run(["git", "-C", str(repo), "archive", "--format=zip",
                    "--output=" + str(archive), FROZEN], check=True)
    with zipfile.ZipFile(archive) as z:
        for entry in z.infolist():
            target = (source / entry.filename).resolve()
            if not target.is_relative_to(source) or (entry.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError("Unsafe archive entry")
        z.extractall(source)
    # github-metadata 2.16.1 resolves missing site settings via the API.
    # Only modify the disposable archived config, never the frozen checkout.
    config = source / "_config.yml"
    original = config.read_text(encoding="utf-8")
    # Bind to the known frozen config to avoid silently overriding future settings.
    expected = "# CS Learning: exclude development-only material from the Pages source root.\nexclude:\n  - tests\n  - scripts\n  - docs/cs-learning\n"
    if original != expected:
        raise ValueError("Unexpected frozen Jekyll config")
    config.write_text(original + '\nurl: "http://127.0.0.1"\nbaseurl: ""\ntitle: "Kurage"\ndescription: ""\n',
                      encoding="utf-8")
    image = resolve_image(offline)
    env = {"GITHUB_WORKSPACE": "/preview", "INPUT_SOURCE": "source", "INPUT_DESTINATION": "site",
           "INPUT_BUILD_REVISION": FROZEN, "INPUT_VERBOSE": "false", "INPUT_FUTURE": "false",
           "INPUT_TOKEN": "", "GITHUB_REPOSITORY": "PureSaber/puresaber.github.io",
           "GITHUB_API_URL": "https://api.github.com"}
    command = ["docker", "run", "--rm", "--pull=never", "--network", "none", "--cap-drop", "ALL",
               "--security-opt", "no-new-privileges", "--mount",
               f"type=bind,source={source},target=/preview/source,readonly", "--mount",
               f"type=bind,source={out},target=/preview/site"]
    # On POSIX, write as the owner of the temporary bind mount rather than
    # relying on root's DAC override (intentionally dropped above).
    if hasattr(os, "getuid") and hasattr(os, "getgid"):
        command += ["--user", f"{os.getuid()}:{os.getgid()}"]
    env["HOME"] = "/tmp"
    for key, value in env.items():
        command += ["-e", key + "=" + value]
    subprocess.run(command + [image], check=True)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--site", type=Path, help="Existing exact frozen Pages build instead of Docker")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--check", action="store_true", help="Run HTTP smoke test then exit")
    parser.add_argument("--offline", action="store_true", help="Use only the cached, pinned Pages image")
    args = parser.parse_args()
    if args.offline and args.site is not None:
        parser.error("--offline is only for the Docker build path")
    if not 0 <= args.port <= 65535:
        parser.error("Invalid port")
    with tempfile.TemporaryDirectory(prefix="cs-preview-") as directory:
        site = args.site if args.site is not None else build(args.repo, Path(directory), args.offline)
        verify(site, args.repo)
        with server_for(site, args.port) as server:
            if args.check:
                smoke(server)
            else:
                print(f"Open http://127.0.0.1:{server.server_port}/{STUDIO}/ (Ctrl+C to stop)", flush=True)
                try:
                    server.serve_forever()
                except KeyboardInterrupt:
                    pass


if __name__ == "__main__":
    main()
