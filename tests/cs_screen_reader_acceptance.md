# B-003/B-007 — actual screen-reader acceptance (V-049)

The browser accessibility tree, keyboard automation, and native zoom checks do not establish screen-reader speech output. Run this on the exact reviewed build in a private local environment. Do not use personal progress or deploy a preview.

1. Obtain the exact reviewed candidate checkout and build it with the same Pages action configuration as CI. Serve the build on loopback. Record commit SHA, catalog blob, OS, browser version, screen reader version, and build command. Use a fresh browser profile and synthetic progress.
2. Use NVDA with Firefox/Chrome on Windows, VoiceOver with Safari on macOS, or Orca with a supported browser on Linux. Turn on the actual screen reader. Use its speech viewer or caption panel to record the observed announcements (not just DOM/ARIA values).
3. Navigate via headings and landmarks: main, six sections, skip link, roadmap and node links. Activate one roadmap node; verify focus and announced destination.
4. In the library, reach the search input and all six filters; verify each name and state. Enter a nonexistent query, observe result-count/empty-state announcement, then clear and confirm restored results.
5. In a knowledge node, select completed and save. Verify the control label, selected value, focus and status feedback. Open one practice answer and complete it; verify task-specific announcement and expanded state.
6. Open a review answer, activate independent-correct rating, and verify focus returns to the due-only control and updated review list is understandable. Verify import/export labels and status using a synthetic file only.
7. Record each step PASS/FAIL/BLOCKED, observed speech or caption text, expected outcome, and any reproducible defect. Use a screenshot of the speech viewer or a short synthetic-only transcript where appropriate. Do not record private data, and do not infer PASS from keyboard/ARIA tests.
8. Send the evidence to Reviewer with the exact SHA and catalog blob. Reviewer makes the independent disposition. A screen reader unavailable in the execution environment remains BLOCKED; this checklist itself is not an executed acceptance.

Native browser zoom: CI separately uses X11 Ctrl+= and Ctrl+0 on headed Chromium at a fixed 1280px window. It records actual DPR, viewport, screenshots, layout and keyboard checks at 100%, 200%, 400% and restored 100%. No device emulation or CSS zoom.
