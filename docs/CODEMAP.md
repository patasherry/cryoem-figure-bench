# Cryo-EM Processing Bench Code Map (`cryoem-processing-bench.html`)

> **Note:** The line ranges in **Sections** are rewritten automatically after every merge that changes the app (`node tests/tools/codemap.js --write`, run by the Code map workflow), so they match `main`. On your own branch they drift as you edit: run `node tests/tools/codemap.js --plain` for your working copy. Keep the Purpose column in plain words; the tool keeps it when it rewrites the line numbers.

## Sections

<!-- sections:start -->
| Lines | Section | Purpose |
|---|---|---|
| 102–117 | `helpers` | `$` (getElementById), escaping, number and percent formatting, `jobPrefix` (the `Jxx_` in a file name), file readers, Okabe-Ito palette |
| 118–124 | `settings` | `DEF` defaults and `opt`, saved to `localStorage` under `cfb-opt` |
| 125–129 | `state` | `S`: jobs, `.cs` counts, map headers, FSC curves, images, fit statistics, final job, FSC options |
| 130–154 | `parsing: job.json` | `parseJobDoc` (trims a cryoSPARC job document), `connections` (which parent output fed which input), `param`, `outGroup` |
| 155–166 | `parsing: .cs (NumPy .npy)` | `npyRows`: row count from the `.npy` header only |
| 167–179 | `parsing: MRC header` | `mrcHeader`: grid size, mode and pixel size (cell length / sampling) |
| 180–230 | `parsing: FSC` | `parseFscText` (GUI `[txt]`), `parseFscXml` (EMDB XML), `defaultCurve`, `fscCross` (0.143 crossing), `fscScale`, `fscResolution` |
| 231–272 | `loading` | `loadFiles`: sorts dropped files by type and attaches them to jobs; `afterLoad` |
| 273–322 | `job graph` | `STAGES` (job type to stage), `stageOf`, `defaultFinal`, `pathTo` (final job and ancestors), `inflow` / `outflow` (counts on arrows), `PARAMS` (key parameters shown) |
| 323–327 | `figure: shared bits` | Text measuring, clipping and the `<text>` helper |
| 328–353 | `figure: FSC panel` | `fscPanel`: FSC curves, 0.143 line and the resolution label |
| 354–416 | `figure: workflow` | `buildFigure`: one card per job on the path, arrows with counts and percent kept, images, FSC, model-fit card, footnote |
| 417–462 | `UI` | Side panel: warnings, job list and details, FSC controls, image assignment, `render` |
| 463–472 | `export` | Save SVG and PNG (300/600/1200 dpi) |
| 473–482 | `projects` | Project JSON (`app`, `schemaVersion`), `openProject` |
| 483–497 | `example data` | The synthetic example set (same as `tests/data/synth`) |
| 498–529 | `events` | Buttons, inputs, drag and drop of files and folders |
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
| A new file type | `loadFiles` in `loading`, plus a parser section of its own |
| Card layout and sizes | `buildFigure` in `figure: workflow` |
| What a project file saves | `projectJson` and `openProject` in `projects` (keep old files loading) |

## Stored identifiers (never rename)

- `localStorage` key `cfb-opt`.
- Project JSON: `app: 'Cryo-EM Processing Bench'`, `schemaVersion` (raise it and upgrade old files when the format changes).
- Element ids used by the tests: `#fileIn`, `#dirIn`, `#exampleBtn`, `#finalSel`, `#jobList`, `#jobDetail`, `#warnings`, `#fscCurve`, `#fscBox`, `#fscApix`, `#fscRes`, `#fscNote`, `#imgList`, `#fitModel`, `#fitCC`, `#fitNote`, `#o-*`, `#saveSvg`, `#savePng`, `#projSave`, `#projOpen`, `#clearBtn`, `#paper`. Figure classes: `g.card[data-job]`, `text.flow[data-job]`, `g.fsc`, `text.fscLabel`, `text.footnote`.
