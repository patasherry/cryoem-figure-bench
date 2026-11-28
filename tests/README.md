# Test suite for Cryo-EM Processing Bench

Browser tests that drive the app through its UI (choosing files, clicking, typing) and check what it displays and exports. They run in headless Chromium through Playwright.

Before writing or editing a test, read [docs/AGENT_TIPS.md](../docs/AGENT_TIPS.md).

## Run it

```
cd tests
npm install                        # once
npx playwright install chromium    # once (or set CHROME_PATH to an installed Chrome)
node run.js                        # every suite against the app in the repository root
node run.js 20_fsc                 # one suite
ONLY=fsc node run.js               # by pattern
node failures.js                   # only the failed checks of the last run
node quick.js                      # before a PR: compare the suites your change can affect with origin/main
node compare.js                    # every suite, this branch vs origin/main (BASE=<ref or file> to change)
```

- `APP=/path/to/other.html node run.js` tests a different build.
- Results go to `results/` (not committed). `results/compare.md` is the comparison.
- The map from app sections to suites is at the top of `quick.js`: add a line when you add a suite or a section.

## Suites

| File | What it checks |
|---|---|
| `00_smoke.js` | The page loads with no errors, starts empty, and draws the example data (also from `#example`). |
| `01_name.js` | The app name, the `cfb-opt` settings key and the project file header (stored identifiers). |
| `10_jobgraph.js` | Default final job, the path of cards, hidden side branches and the footnote, counts and percent kept on the arrows, the consumed output group, choosing another final job, a missing parent named in a warning. |
| `20_fsc.js` | Resolution at FSC 0.143 against the generator's answers for every curve, from `[txt]` + map header, typed pixel size, withheld without box and pixel size, and from EMDB XML. |
| `30_cs_mrc.js` | `.cs` row counts, the mismatch warning, counts on the figure unchanged by `.cs` files, MRC header values, a non-NumPy file refused. |
| `40_export.js` | SVG (14 cards, width at 89 mm), PNG pixel width at 300 dpi, project JSON round trip gives the identical figure. |
| `50_images.js` | Images placed by `Jxx_` prefix, ChimeraX render on the model-fit card, aspect ratio kept, reassigning, fit statistics. |
| `55_local_files.js` | Standalone `.mrc`, FSC and image uploads without `job.json`, and `.pdb` / `.cif` atomic model statistics on the model-fit card. |

## Test data

Everything in `data/synth/` is made by `data/gen_synth.py` with fixed numbers (no randomness): a 16-job cryoSPARC-shaped project (two side branches), `.cs` files, a 64³ map, FSC `[txt]` and XML, synthetic `.pdb` and `.cif` atomic models, and two small PNGs. `data/synth/expected.json` holds the answers, computed by the generator with its own implementation, never by the app. To add a case, extend the generator and run `python3 data/gen_synth.py`.

**Never commit real cryoSPARC files, maps, micrographs or images.**

## Rules

- Drive the app only through its UI and DOM.
- Every check has a stable ID. A thrown error is a failed check, not a crashed suite.
- Keep every existing check. Do not weaken one to make a change pass.
- A user-visible numerical fix adds one synthetic UI-level case that fails on `main` and passes on the branch.
