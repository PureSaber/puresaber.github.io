# Candidate verification, B-001 / B-003 / B-007

First-batch freeze: 35 nodes, 20 resources, 5 routes, 62 practices, 61 review cards. V-036 (#16, comment 7273216188) accepted the integrated programming increment; subsequent curriculum proposals remain deferred. Parent 9a3269e4f45c96bb5cd8267e83d374d01b862474; observed main ba3bc376b7d1cfd47c69d1ee7fa66817ec702a26.

This test-only increment adds an isolated loopback Chromium runner and proposes a non-deploying branch-scoped Actions workflow. Baseline is explicitly pinned to the observed main; candidate SHA is checked against the workflow event. The github-pages gem 233 is a chosen build environment, not a claim about production Pages settings. The candidate is still a fixture; a local overlay excludes development files from the proposed Pages artifact. Comparison to current main may reveal drift and does not reconcile it.

Local browser command (Playwright/Chromium installed):
```sh
python tests/cs_browser_smoke.py --candidate-root . --baseline-root /path/to/exact-main-checkout --output /tmp/cs-evidence
```
The browser runner uses only localhost, synthetic progress and real downloaded bytes. Screenshots are taken at 1440x900 and 390x844. Baseline may be a built site or exact static checkout (record which). Workflow retains logs, inventories, screenshots, dependency versions and exact commit IDs, not a hosted site. No secrets, deployment jobs, or repository settings changes. The workflow is restricted to the Builder branch; its token is read-only. It must be removed from any production integration PR unless separately approved.

Author evidence before change: 640 catalog integration assertions ran against exact parent data and studio source in isolated V8, with existence verified against the complete parent Git tree. Local git checkout still fails DNS; no full Jekyll build or real fixture browser run has been performed by this author at submission time. Workflow result is not assumed. Full external-link/audio verification, visual inspection and Reviewer acceptance remain outstanding; V-030-01 remains open. No release authorization.

## V-037 revision (2026-11-30)
First real workflow run 46391192292: catalog CLI, 11 Python tests, 640 catalog assertions, 83 progress assertions, 13 isolation assertions and 26 labs passed; both Jekyll builds succeeded, but candidate lacked 41 baseline paths and desktop reset timed out (0 rather than 20 resources). Artifact 15363776193 records the failure, not a release preview.

V-037-01: schedule resource rendering after the native reset action; verify all seven controls, resource count and single/combined filters in each viewport. Run each viewport independently and preserve failure screenshots. V-037-02: reconcile the exact main tree into this Builder-only branch using a two-parent commit. Three-way comparison from a0d1e3370068bc126d64abda706b1e4f1ebc0529 found 69 main-only file changes and zero overlapping changes; preserve all main blob IDs and modes, retain candidate-only files. The schema draft remains untouched; #37 is stacked on #36, so main history imported into #37 may appear in its diff until the stack is reconciled. The workflow additionally checks actual built old-site routes, navigation and home/mobile search against the baseline. Explicit Bash pipefail and per-lab success markers retain useful evidence.

The first-batch catalog is unchanged. This revision must be re-run in non-deploying CI; passing tests under the isolation overlay do not establish production Pages settings or release authorization.
