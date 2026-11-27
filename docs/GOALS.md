# Goals

This file sets the direction for every agent on this project. Patrick owns it. Edit the list in plain words whenever priorities change.

## The end goal

A figure Patrick can put in a paper, a thesis chapter or a committee meeting with little hand fixing, drawn from his own cryoSPARC files: it shows exactly what was done from micrographs to the final fitted map, and every number on it (counts, percent kept, resolution) is right and traceable to a file.

## Priorities, in order

1. **Problems Patrick reports** (issues labelled `from-patrick`). These go to the front of the queue.
2. **Numbers the figure reports**: micrograph and particle counts, percent kept, resolution at FSC 0.143, pixel and box size. A wrong number is worse than a missing feature.
3. **Loading his real files**: job folders and Export job folders, `.cs`, `.mrc`, FSC `[txt]` and XML downloads, GUI images, ChimeraX renders. A file that won't load stops all work.
4. **A figure that needs no hand fixing**: readable at journal width, labels that don't overlap, sensible defaults, clean SVG and PNG export.
5. **Speed and ease of use**: large projects (hundreds of jobs) load quickly; choosing what to show is quick.
6. **Cleanup**: only after the above.

## What not to spend time on

- New features nobody asked for.
- Rewrites, reformatting, frameworks or build tools.
- Rendering 3D maps in the browser beyond simple slices or projections: ChimeraX does that better, and its renders are an input.

## Who decides

Numbers the app reports are Patrick's call. The lead (Claude) plans big requests into job cards and reviews changes to reported numbers.
