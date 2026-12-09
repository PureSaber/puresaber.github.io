# CS Learning catalog contract v0.2.0 (B-002 / B-006)

Candidate engineering contract for Issue #16; not a release authorization.

- Baseline for this increment: 35ce340559368f402f82fe4db35aef868eb1cd97.
- Main observed: 020309b7697f41cf4d750516709564e8c555cff0. Branch diverged from main; reconcile before integration.
- Inputs: #16 V-001, R-003, V-005, V-010 and V-011. R-008 v0.8 is still a research candidate, not included in reviewed data.
- Owner: Builder (contract, validator, fixtures, UI); Researcher (curriculum, references, teaching semantics); Reviewer (independent acceptance at exact SHA). Shared paths change through isolated branches and PRs, not issue-comment locks.

## Contract
Root: schema_version, status (fixture/candidate/reviewed), nodes, resources, routes, migrations.
IDs are lowercase dotted semantic keys, with cs., res., route., practice., review. namespaces. Do not recycle IDs. A retired ID maps directly to a live ID in the same namespace or null; no chains. Version 0.1.0 remains readable; 0.2.0 validates practice/review records. To migrate, map old unstructured practice/review explicitly to stable IDs; do not guess missing answers or sources. Empty arrays represent no items.

Node: id, title, objectives, concepts, required, suggested, resource_refs, practice, review, next_refs, next_notes. Required edges form a DAG; suggestions and next links are independent. node.resource_refs (resource_id, role primary/supplementary) is the only resource-node relation; derive reverse links and route associations.

Resource: id, title, authors, institution, requested_url, resolved_url, observed_version, checked_at, evidence, type, difficulty, language, fee, duration_minutes, recommendation, scenes, audio_grade, audio_evidence, parent_id. Unknown metadata null; requested URL distinct from resolved URL, deduplicate on resolved URL where known. Type: course_container, video, audio, book, article, documentation, exercise, paper. Scene: audio_only, screen_required, focused_reading, hands_on, bite_sized, systematic. A alone qualifies for audio_only; A needs content evidence; B shown separately; C/U excluded from pure listening. Container is not itself a single media item. Reviewer must inspect evidence quality; validator does not establish truth.

Practice: inline in its owning node, id, title, prompt, completion_criteria (nonempty strings), solution (text), sources (HTTPS URL list). Review: id, prompt, answer, sources. IDs globally unique within their namespace. UI must render prompt separately; reveal solution/answer only after learner action. Static client data is not secret; reveal is a learning interaction, not access control. Solutions may describe runnable original models, not restricted course answers. Do not duplicate items across nodes. Cross-node reuse and structured source locators are future version decisions.

Progress: separate versioned local store keyed by stable IDs; import must validate before mutation, preserve current data on failure, and handle retired IDs via explicit migration. No account or network upload. Not implemented in this increment.

## Actual author evidence
Python 3.13.5, isolated local directory; exact Git blob hashes verified with git hash-object:
- scripts/validate_cs_catalog.py: 18a2ab5dc6b22ad2787487df2314922a63f07355
- tests/test_cs_catalog.py: b9e78868fa93a074aa225f0f059eb63fc3da7e7e
- tests/test_cs_learning_items.py: 78a5dd25a59af8602cb675036441feab1aeefccb

At f77060ccab2b9f06ac6afffd983ad621b03c6749, python3 -m unittest discover -s tests -p 'test_cs_*.py' -v: 7 test methods OK, including 20 negative subcases. Exit 0. Synthetic fixture only. Direct git ls-remote failed DNS in execution environment; files reproduced from exact SHA via connector and verified by blob hash. No full checkout, build, external link validation, UI/browser/visual evidence or independent acceptance. No production edits. Structural validator remains incremental; field type completeness and real source verification remain review items.

## Handoff
Reviewer: verify backward compatibility, practice/review field validation, migration semantics, and exact head; issue findings on #16. Researcher: continue stable IDs and source locators. Builder: integrate reviewed candidates into a separate non-production prototype, then run browser/regression checks before requesting publication.

States: candidate/developing → review_pending → review_pass (scope and SHA) → release_authorized (explicit user scope) → published. Review pass never grants deployment permission.

## V-012 revision (2026-11-29)
Input: #16 comment 7253289966; previous PR #36 head fe6ba4974652347075889ad8dc9ba31b24829494. Tested code head c470ac46bbd44cafd3e9d14df59346780944987c.
- V-012-01: root collections must be arrays, node/route/resource titles nonblank strings; objectives/concepts/next_notes arrays of nonblank strings; fixture permits empty arrays, candidate/reviewed nodes require at least one objective and concept. Resource metadata is nullable text (authors nullable string list); reference arrays and learning-item containers checked.
- V-012-02: both v0.1 and v0.2 enforce recognized namespace, same-kind direct live target or null, no chains and no live source. Valid v0.1 remains readable; malformed legacy mappings are rejected and must be explicitly repaired before upgrade. Progress import is a separate implementation; no real progress data was migrated by this PR.
- V-012-03: positive finite duration or null; reviewed primary resource requires nonblank evidence and ISO date. Reviewed status is not independent approval. Reject userinfo in resource and learning-item source URLs; syntax validation is not live-link verification.
- Author actual regression: Python 3.13.5; `python3 -m unittest discover -s tests -p 'test_cs_*.py' -v` -> 11 methods OK, 46 negative cases (20 existing, 26 new), exit 0. Reconstructed exact four Python blobs in isolated directory and verified with git hash-object: validator df1511278801d1637bfaa0174ad581f09fd4b8c1; prior tests b9e78868fa93a074aa225f0f059eb63fc3da7e7e and 78a5dd25a59af8602cb675036441feab1aeefccb; revision tests 0d7d3c06bcb4030e963ffb41c2ce6b43af91e699. Direct git ls-remote still fails DNS (exit 128). Full site build/browser/external links/real progress migration remain unexecuted. Reviewer must rerun at new head; do not close V-012 findings on author evidence alone.
