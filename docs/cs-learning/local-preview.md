# B-003: private frozen first-batch preview

This tool targets only the frozen candidate at `75979fccbb83eddef691ffa9e6a7f42cac931ce2` (catalog blob `fd1277a535cd7a21308759e47e60dba6fb726ea2`). It does not change catalog status, publish a site, collect progress, or claim independent acceptance.

## Run locally

Install Python 3.10+, Git and Docker (with Docker running). In a private terminal:

```sh
git clone --branch cs-learning/b003-local-preview https://github.com/PureSaber/puresaber.github.io.git cs-preview
cd cs-preview
python3 scripts/cs_local_preview.py
```

On Windows, `py -3 scripts/cs_local_preview.py` is equivalent. Open the loopback URL printed by the script. Use a new browser profile and synthetic progress. Stop with Ctrl+C; the temporary build is removed. Use `--port 0` for an available port; only 127.0.0.1 is bound. The script archives the exact frozen Git commit, not the working tree. It pulls the exact Pages image digest observed in V-079 Linux CI (`sha256:6791ebfd912185ed59bfb5fb102664fa872496b79f87ff8b9cfba292a7345041`), checks its local digest, mounts only temporary source/output, and uses no credential or network in the build container. For the offline build, only the disposable archived `_config.yml` receives explicit root URL/baseurl, title and description values so the GitHub metadata plugin does not need to resolve those settings over the network. The frozen source checkout and catalog are not modified. This is a local preview, not a production URL metadata check. On POSIX the container uses the invoking user's numeric UID/GID to write the private output directory without additional capabilities; Windows uses Docker Desktop's bind-mount permissions. After the first successful pull, run `python3 scripts/cs_local_preview.py --offline` (Windows: `py -3 scripts/cs_local_preview.py --offline`) to reuse the exact cached image without a registry pull. A missing or mismatched cached digest fails rather than falling back to a mutable tag; Docker run always uses `--pull=never`. The pinned digest is Linux CI evidence, not proof of Windows/macOS platform compatibility. A Docker permission or image/platform failure is a build blocker, not a reason to serve the source tree.

Already have a local build from the exact pinned Pages action? Use `python3 scripts/cs_local_preview.py --site /path/to/built-site`. The tool verifies every studio file against the frozen Git tree, not the provenance of unrelated pages in an externally supplied build. Never point it at a personal directory. The server rejects non-loopback Host, dot paths, traversal and directory listings. No port forwarding or public preview.

## Acceptance

Follow [the actual screen-reader checklist](../../tests/cs_screen_reader_acceptance.md). Record environment, exact source/catalog, image digest, observed speech and each scenario; do not include private progress or treat HTTP checks as speech evidence. The branch-only CI runs the pinned Pages action, the digest-pinned local Docker path and its cached offline repeat, verifies frozen studio bytes and executes the original 15 HTTP checks plus nine original learning/tools route and asset checks per build. It uploads no site and has no deployment job. CI and manual listening are separate evidence; Reviewer makes the independent disposition. Release remains BLOCKED until independent acceptance and explicit user authorization.
