# Roadmap

Milestones from a working first version (M0, done) to the full figure, text and automation. Every coding job below is a job card in the form of `.github/ISSUE_TEMPLATE/job.md`, ready to file as an issue: `python3 tools/file_roadmap.py` creates the labels and files them (see the end of this page). Patrick owns the order. The lead (Claude) adds cards when a request is planned.

**Who does what** follows hplc-figure-bench: `for-antigravity` is the default coding worker, `for-codex` takes what Antigravity hands back, and `for-claude-code` is kept for foundations where a wrong start is expensive and for changes to reported numbers. Any card marked `needs-owner` waits for Patrick's **OK** on the issue before a worker starts it.

## Patrick's to-do (only you can do these)

These unblock the cards marked "Waits for". Answer on the issue each one becomes (no real numbers needed, and nothing attached).

- **O-1. cryoSPARC version and job document keys.** Which version runs on the cluster? Open one `job.json` from a refinement and list its top-level key names (no values). Unblocks C-01.
- **O-2. FSC `[txt]` header.** Download the FSC text from one refinement and copy only its first line (the column names). Unblocks C-04.
- **O-3. Job types you use.** In a terminal on the project directory: `grep -h '"type"' J*/job.json | sort | uniq -c`. Paste the list. Unblocks C-05 and checks the `STAGES` table.
- **O-4. Default layout.** Tall (one column, for a supplementary page) or wide (rows, for slides)? Decides the default of C-08.
- **O-5. Try v0 on a real project.** Open it locally on a real project and file anything wrong with the Request form, in your own words.

## M0. First version (done, 2026-11-27)

The app reads `job.json` files, draws the path to the final job with counts and percent kept, reads FSC `[txt]` and XML, `.cs` row counts, MRC headers, images and fit statistics, and exports SVG, PNG and project JSON. 7 suites, 49 checks, all synthetic.

## M1. Real files load

### C-01: Read job documents from every cryoSPARC version Patrick uses
Labels: m1-data, for-antigravity, parked
Waits for: O-1

**Change.** `parseJobDoc` accepts the job document shape of Patrick's cryoSPARC version and of an Export job folder (`job_document_*.json` file names, `job_type` instead of `type`, connections stored differently), so the same figure is drawn from either.

**Check.** `10_jobgraph`: `gen_synth.py` writes a second copy of the project in the newer shape (`synth/P1v5/`); loading it gives the same cards and the same arrow counts as `synth/P1`. Fails on main because the new shape is not read.

**Where.** `parsing: job.json` (`parseJobDoc`, `connections`), `loading` (file name filter).

**Rules.** The v4 shape keeps loading. No reported number changes.

### C-02: Load a whole project folder quickly
Labels: m1-data, for-antigravity

**Change.** Adding a project folder with hundreds of jobs reads only `Jxx/job.json`, top-level FSC, image and small files, skips everything else without reading it, and shows "Read N jobs" progress. A folder with 300 jobs and 3000 other files loads in under 3 seconds.

**Check.** New suite `15_folder`: the generator builds (in memory in the suite, not committed) a 300-job folder with junk files; time from `setInputFiles('#dirIn')` to the figure is under 3 s and the job count is 300.

**Where.** `loading` (`loadFiles`).

**Rules.** No reported number changes. Do not read `.mrc`, `.cs` or image files beyond what is read today.

### C-03: Match versioned .cs files to their output group
Labels: m1-data, for-antigravity

**Change.** A `.cs` file named like cryoSPARC's versioned metafiles (`J8_002_particles_selected.cs`) or listed in `output_results[].metafiles` of the job document is compared with the right output group, and the warning names the version.

**Check.** `30_cs_mrc`: a generated `J8_002_particles_selected.cs` with the right count gives no warning; one with a wrong count gives a warning naming `particles_selected` and version 002.

**Where.** `UI` (`renderWarnings`), `parsing: job.json` (keep `output_results` in `JOB_KEEP`).

**Rules.** The figure still takes counts from the job document only.

### C-04: Confirm the FSC column names and label curves in plain words
Labels: m1-data, for-antigravity, needs-owner
Waits for: O-2

**Change.** `FSC_PREF` matches the real column names of Patrick's version. The FSC menu and the card show plain names ("Corrected", "Tight mask", "Loose mask", "No mask") while the file's column name stays in the note.

**Check.** `20_fsc`: the generator writes the FSC text with the real header from O-2; the default curve is the corrected one and the resolution matches `expected.json`.

**Where.** `parsing: FSC` (`FSC_PREF`, `defaultCurve`), `figure: workflow` (card line), `UI` (`renderFsc`).

**Rules.** Changes which curve is reported by default: Patrick's OK first. The crossing rule does not change.

### C-05: CTF statistics on the CTF and curation cards
Labels: m1-data, for-antigravity, needs-owner
Waits for: O-3

**Change.** Reading an exposures `.cs` (structured NumPy array) gives the median CTF fit resolution and the defocus range of the accepted micrographs, shown on the CTF estimation or curation card.

**Check.** New suite `35_ctf_stats`: the generator writes an exposures `.cs` with known `ctf/ctf_fit_to_A` and `ctf/df1_A` columns and their median and range in `expected.json`; the card shows them.

**Where.** `parsing: .cs (NumPy .npy)` (parse the dtype and read two columns), `figure: workflow`.

**Rules.** New reported numbers: Patrick's OK on the field names and statistics first. Read only the columns needed.

### C-23: Upload local PDB/mmCIF, MRC, FSC and image files without job.json
Labels: from-patrick, m1-data, for-antigravity, needs-owner, owner-approved

**Change.** Support uploading `.pdb` and `.cif`/`.mmcif` atomic model files (parsing entry/model ID, polymer chains, residue count, non-H atom count, ligands, mean B-factor in Å², and header map-model CC onto the **Model fit** card and sidebar), and allow drawing and exporting a figure from standalone local files (`.mrc`/`.map`, FSC `.txt`/`.xml`, `.pdb`/`.cif`, images) without requiring any `job.json` files from a cryoSPARC server.

**Check.** New suite `55_local_files`: loading standalone `J13_map_sharp.mrc`, `J13_fsc.txt`, `J7_2D_classes.png` and `model_fit.pdb` without `job.json` draws the 2D classification, Refinement and Model fit cards and round-trips through project JSON; loading `model_fit.cif` alone draws the Model fit card with the exact model statistics in `expected.json`.

**Where.** New section `parsing: PDB / mmCIF`, `loading`, `figure: workflow`, `UI`, `projects`.

**Rules.** Existing `job.json` workflows and all reported numbers from `job.json`/FSC/MRC headers do not change. Backward compatibility with `schemaVersion: 1` project files is preserved.

### C-24: Manual workflow step builder (+ Add step) without job.json
Labels: from-patrick, m1-data, for-antigravity
Waits for: C-23

**Change.** Add an **+ Add step** form in the **Jobs** panel so users without cryoSPARC `job.json` files can add, edit and delete manual workflow steps (stage, title, particle or micrograph output count, key parameter note), chained in order with counts and percent kept on the arrows and saved in project JSON.

**Check.** `55_local_files`: adding three manual steps via the UI draws three cards with percent kept on the arrow, attaches an uploaded `.mrc` + FSC and `.pdb` to the workflow, and survives a project JSON round trip.

**Where.** `UI` (`renderJobs`), `events`, `projects`.

**Rules.** `job.json` counts and behavior do not change. `schemaVersion: 1` project files continue to load.

## M2. The figure needs no hand fixing

### C-06: Geometry helpers for the tests
Labels: m2-figure, for-antigravity

**Change.** `tests/lib/harness.js` gains `H(p).exportSvg()` (saved SVG text) and `H(p).svgBoxes(svg)` (renders the saved SVG and returns every text box, every card box and the text drawn outside the figure), as in hplc-figure-bench, so layout checks measure the exported file.

**Check.** A tests-only change: new suite `41_geometry` asserts, on the example, that no text is clipped and no two cards overlap (passes on main), and that a deliberately overlapping synthetic SVG is caught.

**Where.** `tests/lib/harness.js` only.

**Rules.** No app change. No XML parser or new dependency.

### C-07: Leave out empty and unhelpful output groups
Labels: m2-figure, for-antigravity
Waits for: C-06

**Change.** Cards list no output group with 0 items (`micrographs_incomplete 0`), and group names read plainly ("selected", "excluded", "class 0").

**Check.** `10_jobgraph`: the J2 card has no "incomplete"; the J8 card reads "selected 912,455".

**Where.** `job graph` (`outflow`, `shortGroup`), `figure: workflow`.

**Rules.** Counts do not change.

### C-08: Wide layout (rows) for slides
Labels: m2-figure, for-antigravity
Waits for: C-06, O-4

**Change.** A **Layout** setting (`opt.layout`: `tall` or `wide`) draws the cards in rows from left to right with arrows between them, wrapping to the next row, for slides.

**Check.** `41_geometry`: in `wide`, cards of a row share a top edge, no two cards overlap, no text is clipped, and every arrow label sits between its two cards.

**Where.** `figure: workflow` (`buildFigure`), `settings` (`DEF.layout`).

**Rules.** `tall` stays the default unless O-4 says otherwise. Counts and resolution do not change.

### C-09: Compact preprocessing
Labels: m2-figure, for-antigravity

**Change.** A **Compact preprocessing** option draws consecutive Import, Motion correction, CTF estimation and Exposure curation jobs as one card that lists each step on its own line with its count.

**Check.** `10_jobgraph`: with the option on, J1 to J4 are one card (`data-job="J1-J4"`) whose text contains all four job ids and "4,390 accepted"; the arrow into J5 still reads 4,390.

**Where.** `figure: workflow`.

**Rules.** Off by default. Counts do not change.

### C-10: 2D class montage from the class average stack
Labels: m2-figure, for-antigravity

**Change.** Dropping a 2D class average stack (`Jxx_*class_averages*.mrc`, mode 2) draws a montage of the classes on that job's card, in the order cryoSPARC lists them, scaled to the card.

**Check.** New suite `45_mrc_images`: the generator writes a 6-class stack where class k is a disc of radius k; the montage on the card has 6 tiles, and in the saved PNG the tile for class 5 has more bright pixels than the tile for class 1.

**Where.** New section `parsing: MRC data` after `parsing: MRC header`, `figure: workflow`.

**Rules.** Read the file once; nothing is uploaded. Large stacks (500 classes, box 256) show at most a set number of tiles, said in a footnote.

### C-11: Map thumbnails (central slices)
Labels: m2-figure, for-antigravity
Waits for: C-10

**Change.** Dropping a map `.mrc` (mode 0 or 2) can draw three central slices (XY, XZ, YZ) on its job's card, for ab-initio volumes and the final map. A setting turns it off.

**Check.** `45_mrc_images`: the generated 64³ map (an ellipsoid longer along z) gives an XZ slice taller than it is wide in its bright region.

**Where.** `parsing: MRC data`, `figure: workflow`.

**Rules.** Slices only, no 3D rendering. Never read a map larger than a set size in full (say so on screen).

### C-12: Card text wraps instead of being cut
Labels: m2-figure, for-antigravity
Waits for: C-06

**Change.** Long job titles and parameter lines wrap onto a second line inside the card instead of ending in "…", and the card grows to fit.

**Check.** `41_geometry`: with a generated job titled with 80 characters at single-column width, every word of the title appears in the saved SVG and no text is clipped.

**Where.** `figure: shared bits` (`clip`, a new `wrap`), `figure: workflow`.

**Rules.** No reported number changes.

### C-13: FSC panel: resolution axis and legend
Labels: m2-figure, for-antigravity

**Change.** The FSC panel gets a top axis in Å (for example 8, 4, 3, 2.5), a small legend of the curves drawn, and an option to show only the default curve.

**Check.** `20_fsc`: the panel has top-axis labels whose positions match 1/Å of their values on the bottom axis (within 0.5 pt in the saved SVG), and a legend entry per curve.

**Where.** `figure: FSC panel`.

**Rules.** The resolution label and value do not change.

### C-14: Panel letters and a draft legend
Labels: m2-figure, for-antigravity

**Change.** Optional panel letters (a, b, c …) on cards with images or FSC, and a draft figure legend under the figure (one sentence per lettered panel) that can be copied.

**Check.** `10_jobgraph`: with letters on, the example has letters in card order and the legend has a sentence for each letter, naming the job type.

**Where.** `figure: workflow`, `UI`.

**Rules.** Off by default.

### C-15: Drag cards and reset position
Labels: m2-figure, for-antigravity
Waits for: C-08

**Change.** Cards can be dragged to fine-tune the layout (arrows follow), with **Reset position**, saved in the project file and used in the exports, as in hplc-figure-bench.

**Check.** New suite `43_drag`: dragging J7's card 40 px right moves it in the saved SVG, survives a project round trip, and Reset puts it back.

**Where.** `figure: workflow`, `projects` (raise `schemaVersion`, old files still open).

**Rules.** Presentation only. Movements under 4 px count as clicks.

### C-16: Notes and custom labels per job
Labels: m2-figure, for-antigravity

**Change.** Each job in the list gets a short label that replaces its title on the card (for example "C2, masked") and is saved in the project file.

**Check.** `40_export`: a label typed for J13 appears on its card and survives a project round trip.

**Where.** `UI` (`renderJobs`), `figure: workflow`, `projects`.

**Rules.** The job id stays on the card.

## M3. Text and tables

### C-17: Processing table (Table 1 style)
Labels: m3-text, for-claude-code, needs-owner

**Change.** A table under the figure, and a CSV, with the rows of a standard cryo-EM data collection and processing table: micrographs collected and used, initial and final particles, pixel size, box size, symmetry, resolution at FSC 0.143, map sharpening B-factor, model and map-model CC. Values from the job documents where they exist; data collection values (voltage, dose, defocus range) typed where they do not; empty where unknown, never guessed.

**Check.** New suite `60_table`: on the synthetic project every row that the job documents can fill has the generator's value, typed values appear as typed, and unknown rows are empty.

**Where.** New section `processing table` after `figure: workflow`.

**Rules.** New reported numbers: Patrick's OK on the rows and their sources first. Every value names its source job.

### C-18: Methods paragraph
Labels: m3-text, for-claude-code, needs-owner
Waits for: C-17

**Change.** A generated Methods paragraph describing the processing in order (job types, counts, key parameters, resolution, software version from the job documents), with a Copy button.

**Check.** `60_table`: the paragraph names every stage on the path in order and every number in it appears in the processing table.

**Where.** New section `methods text`.

**Rules.** Patrick's OK on the wording. No number that is not in the table.

## M4. Projects and export

### C-19: Projects saved in the browser
Labels: m4-projects, for-claude-code

**Change.** Projects are saved automatically in IndexedDB (`cfb-projects`) and listed on a start screen, with rename, delete (with undo) and open, as in hplc-figure-bench. Exported project files keep working.

**Check.** New suite `47_projects`: a project survives a page reload, two projects stay separate, and an exported file from v0.1 still opens.

**Where.** New section `projects: storage`, `projects`, `UI`.

**Rules.** No network. Images are stored once per project.

### C-20: Save all (ZIP)
Labels: m4-projects, for-antigravity
Waits for: C-17

**Change.** **Save all (ZIP)** downloads the SVG, the PNG at the chosen dpi, the processing table CSV and the project JSON in one archive, written by a small built-in ZIP writer (stored, no compression library).

**Check.** `40_export`: the archive lists exactly those four files and the SVG inside it equals **Save SVG**.

**Where.** `export`.

**Rules.** No new dependency.

## M5. Automation (lead and Patrick)

### C-21: Port the queue leader and status page
Labels: m5-automation, for-claude-code

**Change.** Bring `.github/scripts/queue-leader.js` and its workflow over from hplc-figure-bench, adapted to this repository: intake of `from-patrick` issues, routing `queued` to `for-antigravity`, the `status-page` issue, the orphan sweep, releasing `needs-previous`, and the trusted-author list.

**Check.** The Automation checks workflow (ported too) parses the script and runs its unit tests; a test issue goes from `from-patrick` to `queued` to `for-antigravity`.

**Where.** `.github/scripts/`, `.github/workflows/`, `docs/ORCHESTRATION.md`.

**Rules.** A lead job, done with Patrick, not by a queue worker.

### C-22: Add this repository to the local manager
Labels: m5-automation, for-claude-code
Waits for: C-21

**Change.** The local manager on Patrick's PC serves both repositories: the review gate allows `cryoem-processing-bench.html` instead of the purification app here, worktrees are per repository, and auto-merge applies only to PRs that change no reported number.

**Check.** A test PR on this repository goes through the Test suite and the gate and is merged by the manager.

**Where.** `tools/local-manager/` in hplc-figure-bench, its settings file.

**Rules.** A lead job, with Patrick.

## Filing the cards

```
gh auth login                       # once
python3 tools/file_roadmap.py --dry-run
python3 tools/file_roadmap.py       # creates labels and one issue per card, linking "Waits for" to issue numbers
```

The script skips a card whose title already exists as an issue, so it is safe to run again after adding cards. Patrick's to-do items are filed as issues labelled `from-patrick` and `owner-input`.
