# Cryo-EM Processing Bench

Cryo-EM Processing Bench is a single-file browser application that turns a cryoSPARC project into a publication-quality figure of the processing workflow: from the imported micrographs, through motion correction, CTF estimation, curation, picking, extraction, 2D classification, ab-initio and heterogeneous refinement, to the final refinements, sharpening and the map with its fitted model. Every step shows the number of micrographs or particles that went into it, the percentage kept, its key parameters and, where you load them, images and the FSC curve.

Nothing is uploaded. Every file is read in your browser.

## How to use

Double-click `cryoem-processing-bench.html` to open it in a web browser (Chrome or Edge recommended). Click **Load example data** to see a synthetic project, or add `#example` to the address.

**1. Load your project**

Click **Add a project folder** and choose your cryoSPARC project directory (or a few `Jxx` job folders, or an **Export job** folder), or drag folders onto the page. The app reads every `job.json` it finds. Only the small files are read in full: maps and `.cs` files are read only up to their headers, so large folders load quickly.

**2. Choose the final job**

The **Final job** menu starts at the newest completed refinement or post-processing job. The figure shows that job and every job that led to it, oldest first. Other jobs (dead ends, test runs) are hidden and counted in a footnote; tick **Show side branches** to see them dashed and grey.

**3. Add the extras**

- **FSC**: download the curve from the final iteration of a refinement (the `[txt]` link above the FSC plot) or the EMDB-friendly `.xml`, and drop it on the page. A `[txt]` curve is in wave numbers, so the app needs the box size and pixel size: drop the map `.mrc` from the same job, or type them under **FSC**. The resolution at FSC = 0.143 appears on the job's card and under **FSC**. If the app cannot work it out, it says why and reports nothing.
- **Images**: drop PNG or JPEG files. A file whose name starts with a job id (`J7_2D_classes.png`) goes on that job's card. A file with `chimera`, `fit` or `model` in its name goes on the **Model fit** card. Change where any image goes under **Images**.
- **Model fit**: type the model name or PDB code and the map-model correlation.
- **`.cs` files**: optional. Their row counts are checked against the counts in the job documents, and any disagreement is listed under the drop area.

**4. Export**

**Save SVG** or **Save PNG** (300, 600 or 1200 dpi) at single-column (89 mm) or double-column (183 mm) width. **Export project** saves everything in one `.json` file that **Open project** reopens later, without the cryoSPARC server.

## Where the numbers come from

- **Counts on the arrows**: the `num_items` that cryoSPARC recorded for the exact output group the next job consumed (for example `particles_class_0` of a heterogeneous refinement), read from the job documents. When a job takes particles from several groups, they are added. **Percent kept** is that count divided by the count on the previous arrow of the same kind (particles or micrographs).
- **Resolution**: the first shell where the chosen FSC curve falls below 0.143, interpolated linearly. For a `[txt]` curve, resolution = box size × pixel size / wave number. The default curve is the corrected one (`fsc_noisesub` or a column named "corrected"), then tight, loose and no mask.
- **Box and pixel size**: typed values first, otherwise the MRC header of a map from the same job (cell length / grid size).

## Supported files

| File | What is read |
|---|---|
| `job.json` (cryoSPARC job document) | Job id, type, title, status, parents, input connections, output groups and their counts, user-set parameters |
| `.cs` | Row count from the NumPy header |
| `.mrc`, `.map` | Header: grid size, mode, pixel size |
| FSC `.txt` (GUI download) | Wave number and every FSC column |
| FSC `.xml` (EMDB format) | Spatial frequency (1/Å) and FSC |
| `.png`, `.jpg`, `.gif`, `.webp` | Shown on a job card or the model-fit card |
| `.json` project | A project saved by this app |

## Storage

Figure settings are kept in your browser (`localStorage`, key `cfb-opt`). Projects are kept only as the `.json` files you export.

## Repository layout

- `cryoem-processing-bench.html`: the application.
- `docs/DESIGN.md`: the plan. `docs/ROADMAP.md`: milestones and job cards. `docs/GOALS.md`: priorities.
- `AGENTS.md` / `CLAUDE.md`: rules for coding agents.
- `tests/`: browser test suite and the synthetic data generator.
- `.github/`: issue forms, pull request template and workflows.

**Your data stays private.** This repository is public. Never commit cryoSPARC files, maps or images from your projects. The test suite uses only synthetic files made by `tests/data/gen_synth.py`.
