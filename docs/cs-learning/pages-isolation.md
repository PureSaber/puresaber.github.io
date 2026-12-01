# V-030-01 — isolated Pages build verification

Builder, B-001/B-003. This is a proposed local build recipe, not a production configuration or a release approval. The existing repository uses Jekyll templates and data; do not serve the raw checkout as a substitute for a Pages build.

Observed main ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26; candidate parent 0046a4ba5daf0166ef4cd21512815ac4a7e964c1. Main has no `tests/`, `scripts/` or `docs/cs-learning/` files. Candidate tree contains these development paths. The actual Pages source setting is not readable through the available GitHub interface. Do not infer the published output from navigation visibility.

On an isolated checkout of the reviewed exact SHA, using the repository's Pages-compatible Jekyll environment:
```sh
out="$(mktemp -d)"
bundle exec jekyll build --source . --destination "$out/site" --config tests/cs-pages-isolation.yml
node scripts/check_cs_pages_artifact.mjs "$out/site"
node tests/test_cs_pages_artifact.mjs
```
Use the current site configuration as the first config if one is introduced later; verify exclusions do not replace required existing settings. The checker requires existing entry pages and rejects internal paths, symlinks and relocated candidate/fixture catalog JSON. It is a focused isolation check, not a complete link, privacy or security audit. Retain the actual build log, artifact inventory and checker output for independent review. The fixture is excluded from this build by design; preview it separately from an isolated local HTTP server. No public preview/deploy action.

Before production approval: establish actual Pages source and build configuration; reconcile the stacked branch with latest main; integrate only reviewed content at the intended learning route; verify isolation against the exact proposed production artifact and test desktop/mobile interaction and old routes. A root config or workflow change, if needed, requires separate review and authorization. This overlay by itself does not affect GitHub Pages.

Current evidence: local direct git checkout failed DNS; Jekyll executable/bundler unavailable; connector tree manifest was read. The artifact checker path rules were exercised in isolated V8 on synthetic path sets and exact source tree manifests. On parent 3dc04ff331b9b05fb9d9b641e89ba177fb1f44d2, Node 22.16.0 ran `node tests/test_cs_pages_artifact.mjs` (13 assertions, exit 0); independent Reviewer V-032 also ran five CLI cases on actual temporary filesystem trees (see issue #16, comment 7269091093). No real Jekyll output has been checked; actual build and production isolation evidence remain required.
