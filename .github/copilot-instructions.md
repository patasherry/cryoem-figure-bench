# Instructions for GitHub Copilot

Read `AGENTS.md` first and follow it exactly. This file only adds what matters most for Copilot.

## The project

Cryo-EM Processing Bench is one HTML file, `cryoem-processing-bench.html`, that a biochemistry graduate student uses with real, unpublished cryoSPARC projects to draw the processing workflow from micrographs to the final fitted map. A wrong number is worse than a missing feature. Read `docs/CODEMAP.md` to find code, `docs/DESIGN.md` for the plan and `docs/GOALS.md` for priorities.

## When you work on an issue

- Change only `cryoem-processing-bench.html` and files under `tests/`. Change `README.md` or `docs/` only when the issue asks or behavior changes.
- Never commit scratch scripts, logs, test results, `node_modules`, or any real cryoSPARC file, map or image.
- Never reformat or reindent the HTML file.
- Add a check that fails on the current main and passes with your change, in the suite it belongs to, driving the app only through its UI.
- New test inputs come from `tests/data/gen_synth.py`; change `expected.json` only by running it.
- Don't change the FSC math, the default FSC curve, the counts on arrows or the stage table unless the issue says Patrick approved it.
- The PR description follows `.github/pull_request_template.md`.

## When you review a pull request

1. **Numbers.** Wave number vs spatial frequency, Å vs 1/Å, box × pixel size, the consumed output group, percent denominators, off-by-one in shells.
2. **The test proves the fix.** It reads the exact number or text, fails on main and passes on the PR, and does not reach into internals.
3. **Nothing removed.** No check deleted or weakened.
4. **Backward compatibility.** `cfb-opt` settings and project JSON from older versions still load.
5. **Scope.** The PR does what its issue asks, adds no stray files, dependencies or network requests.
