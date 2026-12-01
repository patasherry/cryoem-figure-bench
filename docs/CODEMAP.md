# Cryo-EM Processing Bench Code Map (`cryoem-processing-bench.html`)

> **Note:** The line ranges in **Sections** are rewritten automatically after every merge that changes the app (`node tests/tools/codemap.js --write`, run by the Code map workflow), so they match `main`. On your own branch they drift as you edit: run `node tests/tools/codemap.js --plain` for your working copy. Keep the Purpose column in plain words; the tool keeps it when it rewrites the line numbers.

## Sections

<!-- sections:start -->
| Lines | Section | Purpose |
|---|---|---|
| 113–128 | `helpers` | `$` (getElementById), escaping, number and percent formatting, `jobPrefix` (the `Jxx_` in a file name), file readers, Okabe-Ito palette |
| 129–135 | `settings` | `DEF` defaults and `opt`, saved to `localStorage` under `cfb-opt` |
| 136–140 | `state` | `S`: jobs, `.cs` counts, map headers, FSC curves, images, fit statistics, final job, FSC options |
| 141–166 | `parsing: job.json` | `parseJobDoc` (trims a cryoSPARC job document), `connections` (which parent output fed which input), `param`, `outGroup` |
| 167–222 | `parsing: .cs (NumPy .npy)` | `npyRows`: row count from the `.npy` header only |
| 223–235 | `parsing: MRC header` | `mrcHeader`: grid size, mode and pixel size (cell length / sampling) |
| 236–286 | `parsing: FSC` | `parseFscText` (GUI `[txt]`), `parseFscXml` (EMDB XML), `defaultCurve`, `fscCross` (0.143 crossing), `fscScale`, `fscResolution` |
| 287–344 | `parsing: PDB / mmCIF` | `parsePdb` and `parseCif`: model id, polymer chains, residue and non-H atom counts, ligands, mean B-factor and `CC_mask` |
| 345–465 | `loading` | `loadFiles`: sorts dropped files by type and attaches them to jobs (or standalone cards without `job.json`); `afterLoad` |
| 466–519 | `job graph` | `STAGES` (job type to stage), `stageOf`, `defaultFinal`, `pathTo` (final job and ancestors), `inflow` / `outflow` (counts on arrows), `PARAMS` (key parameters shown) |
| 520–524 | `figure: shared bits` | Text measuring, clipping and the `<text>` helper |
| 525–611 | `figure: FSC panel` | `fscPanel`: FSC curves, 0.143 line and the resolution label |
| 612–695 | `figure: workflow` | `buildFigure`: one card per job on the path, arrows with counts and percent kept, images, FSC, model-fit card, footnote |
| 696–753 | `UI` | Side panel: warnings, job list and details, FSC controls, image assignment, `render` |
| 754–763 | `export` | Save SVG and PNG (300/600/1200 dpi) |
| 764–775 | `projects` | Project JSON (`app`, `schemaVersion`), `openProject` |
| 776–790 | `example data` | The synthetic example set (same as `tests/data/synth`) |
| 791–858 | `events` | Buttons, inputs, drag and drop of files and folders |
<!-- sections:end -->

## Where to change X

| To change | Look at |
|---|---|
| Which stage a job type belongs to | `STAGES` in `job graph` (first match wins, so order matters) |
| The count on an arrow | `inflow` in `job graph` |
| The output groups listed on a card | `outflow` in `job graph` and the `lines` in `buildFigure` |
| Which parameters a card shows | `PARAMS` in `job graph` |
| The resolution number | `fscCross` and `fscResolution` in `parsing: FSC` (a reported number: needs Patrick's OK) |
| Which FSC curve is the default | `FSC_PREF` in `parsing: FSC` (a reported number: needs Patrick's OK) |
| Atomic model statistics on the fit card | `parsePdb` / `parseCif` in `parsing: PDB / mmCIF` (a reported number: needs Patrick's OK) |
| A new file type | `loadFiles` in `loading`, plus a parser section of its own |
| Card layout and sizes | `buildFigure` in `figure: workflow` |
| What a project file saves | `projectJson` and `openProject` in `projects` (keep old files loading) |

## Stored identifiers (never rename)

- `localStorage` key `cfb-opt`.
- Project JSON: `app: 'Cryo-EM Processing Bench'`, `schemaVersion` (raise it and upgrade old files when the format changes).
- Element ids used by the tests: `#fileIn`, `#dirIn`, `#exampleBtn`, `#finalSel`, `#jobList`, `#jobDetail`, `#stepBox`, `#stepToggle`, `#stepStage`, `#stepTitle`, `#stepCount`, `#stepUnit`, `#stepParams`, `#stepAdd`, `#stepSave`, `#stepDel`, `#warnings`, `#fscCurve`, `#fscBox`, `#fscApix`, `#fscRes`, `#fscNote`, `#imgList`, `#fitModel`, `#fitCC`, `#fitNote`, `#pdbNote`, `#o-*`, `#saveSvg`, `#savePng`, `#projSave`, `#projOpen`, `#clearBtn`, `#paper`. Figure classes: `g.card[data-job]`, `text.flow[data-job]`, `g.fsc`, `text.fscLabel`, `text.footnote`.
