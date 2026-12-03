# Cryo-EM Processing Bench

**Live demo:** [patasherry.github.io/cryoem-figure-bench](https://patasherry.github.io/cryoem-figure-bench/) · [Open synthetic `#example`](https://patasherry.github.io/cryoem-figure-bench/#example) *(direct single-file URL: [`cryoem-processing-bench.html#example`](https://patasherry.github.io/cryoem-figure-bench/cryoem-processing-bench.html#example))*

Cryo-EM Processing Bench is a single-file browser application that turns a cryoSPARC project into a publication-quality figure of the processing workflow: from the imported micrographs, through motion correction, CTF estimation, curation, picking, extraction, 2D classification, ab-initio and heterogeneous refinement, to the final refinements, sharpening and the map with its fitted model. Every step shows the number of micrographs or particles that went into it, the percentage kept, its key parameters and, where you load them, images and the FSC curve.

Nothing is uploaded. Every file is read in your browser.

![Cryo-EM Processing Bench interface loaded with the synthetic #example dataset](docs/interface-example.png)

*Interface loaded with the built-in synthetic `#example` dataset (`J1`–`J14`, 2.64 Å at FSC = 0.143).*

![Example cryo-EM processing workflow figure exported as SVG from the synthetic #example dataset](docs/example-workflow.svg)

*Publication-ready workflow figure (`docs/example-workflow.svg`) exported directly from the synthetic `#example` dataset.*

## How to use

Double-click `cryoem-processing-bench.html` to open it in a web browser (Chrome or Edge recommended). Click **Load example data** to see a synthetic project, or add `#example` to the address.

**1. Load your files or add steps (no cryoSPARC server required)**

Click **Add files** (or drag files onto the page) to upload local `.mrc`/`.map` volumes, `.pdb`/`.cif` atomic models, FSC `.txt`/`.xml` curves (including gzipped `.gz` EMDB/wwPDB downloads), `.cs` files and PNG/JPEG renders directly from your computer — even without `job.json` files from the server; maps (and `.map.gz` streams) are read only up to their 1,024-byte header. Under **Jobs**, open **+ Add step** to enter, edit, reorder or remove manual workflow steps (stage, title, micrograph or particle count, and key parameters) with automatic percent-kept arrows. When you do have a cryoSPARC project directory (`Pxx/`, an outer wrapper folder containing `Pxx/Jyy/job.json`, or `Jxx` / **Export job** folders), click **Add a project folder** and the app reads every `job.json` (plus top-level FSC, model and image files) while skipping nested `.mrc` and `.cs` binaries so large folders load in seconds — use **Add files** to attach specific `.mrc` maps, `.cs` files or nested plots.

**2. Choose the final job**

The **Final job** menu starts at the newest completed refinement or post-processing job. The figure shows that job and every job that led to it, oldest first. Other jobs (dead ends, test runs) are hidden and counted in a footnote; tick **Show side branches** to see them dashed and grey. Type a short label next to any job in the **Jobs** list (for example `C2, masked`) to replace its title on the card while keeping the job id; clear the box to restore the default title.

**3. Add the extras**

- **FSC**: download the curve from the final iteration of a refinement (the `[txt]` link above the FSC plot) or the EMDB-friendly `.xml` (or `.gz`), and drop it on the page. Files prefixed with a job id (`J13_fsc.txt`, `P1_J13_fsc.txt`, or `cryosparc_P1_J13_...`) attach to that job automatically (otherwise to the final job), and under **FSC** you can reassign any loaded curve to another job (or `(not shown)`) and click a curve to set its own curve choice, box size and pixel size independently (disambiguated by filename stem when multiple FSCs share a card). A `[txt]` curve is in wave numbers, so the app needs the box size and pixel size: drop the map `.mrc` from the same job, or type them under **FSC**. The panel draws a top resolution (Å) axis when the spatial-frequency scale is known and a legend for the plotted curves (tick **Show default curve only** under **FSC** to plot just the selected curve); the resolution at FSC = 0.143 appears on the job's card and under **FSC**, and if the app cannot work it out, it says why and reports nothing.
- **Images**: drop PNG or JPEG files. A file whose name starts with a job id (`J7_2D_classes.png`, `P1_J7_2D_classes.png`, or `cryosparc_P1_J7_...`) goes on that job's card. A file with `chimera`, `fit` or `model` in its name goes on the **Model fit** card. Change where any image goes under **Images**.
- **Atomic model (`.pdb` / `.cif`) & fit**: drop a refined `.pdb`, `.ent` or `.cif` (`.mmcif`, including `.gz`) file to populate the **Model fit** card with its model/PDB ID, polymer chains, residue and non-H atom counts, non-water ligands, mean isotropic B-factor (Å²) and header `CC_mask` (if recorded), or type the model name and map-model correlation under **Model fit**.
- **`.cs` files**: optional. Versioned metafiles (`J8_002_particles_selected.cs`, `P1_J8_...`, or `cryosparc_P1_J8_002_particles_selected.cs`) and files listed in `output_results` are matched to their output group so their row counts can be checked against the job documents, and any disagreement (with the file's version) is listed under the drop area.

**4. Export**

**Save SVG** or **Save PNG** (300, 600 or 1200 dpi) at single-column (89 mm) or double-column (183 mm) width. **Export project** saves everything in one `.json` file that **Open project** reopens later, without the cryoSPARC server.

**Browser compatibility.** Chrome and Edge (Chromium) are recommended and are what the automated Playwright test suite checks (including `<canvas>` `Arial` `measureText` card layout). Modern Chrome, Edge, desktop Firefox and Safari all support opening `cryoem-processing-bench.html` offline, **Load example data** (`#example`), **Add files** and individual file drag-and-drop (`job.json`, `.mrc`/`.map`, `.pdb`/`.cif`, FSC `.txt`/`.xml`, `.gz`, `.cs`, and PNG/JPEG/GIF/WebP images), **Open project**, **Export project** and **Save SVG**, with three caveats where Chromium is recommended: (1) **Add a project folder** (`webkitdirectory`) and folder drag-and-drop (`webkitGetAsEntry` directory readers across nested `Jxx/` directories) are unsupported on iOS/iPadOS Safari (use **Add files** there) and can be slower or symlink-sensitive on large cryoSPARC folders in desktop Safari and Firefox; (2) **Save PNG** rasterizes the SVG onto a `<canvas>` (`toBlob`), where Safari/WebKit can omit embedded base64 card images on the first draw or hit canvas pixel-area limits at 1200 dpi (use **Save SVG** or 300/600 dpi there); and (3) when opened directly via `file://`, Safari or strict privacy modes may restrict `blob:` download filenames or `localStorage` (`cfb-opt`) persistence across reloads (handled safely via `try/catch` with session defaults).

## Where the numbers come from

- **Counts on the arrows**: the `num_items` that cryoSPARC recorded for the exact output group the next job consumed (for example `particles_class_0` of a heterogeneous refinement), read from the job documents. When a job takes particles from several groups, they are added. **Percent kept** is that count divided by the count on the previous arrow of the same kind (particles or micrographs).
- **Resolution**: the first shell where the chosen FSC curve falls below 0.143, interpolated linearly. For a `[txt]` curve, resolution = box size × pixel size / wave number. The default curve is the corrected one (`fsc_noisesub` or a column named "corrected"), then tight, loose and no mask.
- **Box and pixel size**: per-FSC typed values first, otherwise the MRC header of a map from the same job (cell length / grid size).
- **Atomic model statistics**: from the first model in a loaded `.pdb` or `.cif` file (primary conformer only, excluding solvent waters and hydrogens for non-H atom and B-factor counts).
- **CTF fit and defocus**: median of `ctf/ctf_fit_to_A` (Å) and 5th–95th percentile of mean defocus `(ctf/df1_A + ctf/df2_A) / 2` (µm, falling back to `ctf/df1_A` if `ctf/df2_A` is absent) read from an accepted exposures `.cs` file and shown on the CTF estimation or exposure curation card.

## Supported files

| File | What is read |
|---|---|
| `job.json` (cryoSPARC job document, optional) | Job id, type, title, status, parents, input connections, output groups and their counts, user-set parameters |
| `.mrc`, `.mrcs`, `.map` (also `.gz`) | Header (first 1,024 uncompressed bytes): grid size, mode, pixel size (creates a standalone card when loaded without `job.json`) |
| `.pdb`, `.ent`, `.cif`, `.mmcif` (also `.gz`) | Model/entry id, polymer chains, residue and non-H atom counts, ligands, mean B-factor (Å²), header `CC_mask` |
| FSC `.txt`, `.csv`, `.tsv`, `.dat` (also `.gz`) | Wave number or spatial frequency and every FSC column |
| FSC `.xml` (EMDB format, also `.gz`) | Spatial frequency (1/Å) and FSC |
| `.cs` | Row count from the NumPy header; median CTF fit (Å) and 5th–95th percentile defocus range (µm) from accepted exposure `.cs` files |
| `.png`, `.jpg`, `.gif`, `.webp` | Shown on a job card or the model-fit card |
| `.json` project | A project saved by this app |

## Storage

Figure settings are kept in your browser (`localStorage`, key `cfb-opt`). Projects are kept only as the `.json` files you export.

## Repository layout

- `cryoem-processing-bench.html`: the application (standalone download on the [Releases](https://github.com/patasherry/cryoem-figure-bench/releases) page).
- `docs/DESIGN.md`: the plan. `docs/ROADMAP.md`: milestones and job cards. `docs/GOALS.md`: priorities.
- `AGENTS.md` / `CLAUDE.md`: rules for coding agents.
- `tests/`: browser test suite and the synthetic data generator.
- `.github/`: issue forms, pull request template and workflows.

**Your data stays private.** This repository is public. Never commit cryoSPARC files, maps or images from your projects. The test suite uses only synthetic files made by `tests/data/gen_synth.py`.

## How to cite

If you use Cryo-EM Processing Bench to make figures for a publication, please cite it using [`CITATION.cff`](CITATION.cff) (GitHub shows a **Cite this repository** button for it) and name the version (`v0.1.0`) or commit of the copy you used:

> patasherry (2026). *Cryo-EM Processing Bench* (v0.1.0) [Computer software]. https://github.com/patasherry/cryoem-figure-bench
