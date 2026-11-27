# Changelog

## 0.1.0 (2026-11-27)

- First version: reads cryoSPARC `job.json` files and draws the workflow from the final job back to the micrographs, with counts and percent kept on every arrow.
- FSC from the GUI `[txt]` download (with box and pixel size from a map header or typed) and from EMDB XML; resolution at FSC 0.143 on the card and an FSC panel.
- `.cs` row counts cross-checked against the job documents; MRC header box and pixel size.
- GUI images and ChimeraX renders placed on their job or on a Model fit card; map-model CC and model name.
- SVG and PNG (300/600/1200 dpi) export; project JSON export and import (`schemaVersion` 1).
- Repository scaffold: AGENTS.md, design, goals, roadmap, code map, issue forms, PR template, test suite (7 suites, synthetic data) and workflows.
