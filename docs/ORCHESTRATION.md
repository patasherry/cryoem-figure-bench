# Orchestration: how work is assigned

This repository uses the same division of work as `patasherry/hplc-figure-bench`, introduced in two steps. Update this file when the automation changes.

## Step 1 (now): labels, job cards and the Test suite

- **One door.** A request from Patrick is a `from-patrick` issue opened with the Request form, in his own words. Nothing rewrites it before a worker reads it.
- **Big requests are planned first.** A request with several parts gets `needs-plan`. The lead (Claude) splits it into job cards, each small enough for one PR and each with a check. Later parts carry `needs-previous` until the part before them is closed.
- **Every job has a check.** Job cards follow `.github/ISSUE_TEMPLATE/job.md`: Change, Check, Where, Rules.
- **Routing by label.** Patrick (or the lead, when planning) adds the worker label:
  - `for-antigravity`: the default for coding work (the `agy` CLI on Patrick's PC, or the Antigravity app with the scheduled prompt from hplc-figure-bench's `docs/ANTIGRAVITY.md`, pointed at this repository).
  - `for-codex`: a job Antigravity handed back (`ag-returned`), or one marked for Codex.
  - `for-claude-code`: last resort, and foundations where a wrong start is expensive. Claude also reviews any change to a reported number.
- **Reported numbers.** A job that changes one is labelled `needs-owner`. Patrick answers on the issue with **OK** (then `owner-approved`) or **No**.
- **The Test suite** workflow runs every suite on the PR and on `main` and comments the comparison. A PR with a regression, or a new check that fails, shows a failed check.
- **Merging** is by Patrick in step 1.
- **Claude on request.** `@claude` in an issue or PR comment (from Patrick or a collaborator) starts Claude Code through `.github/workflows/claude.yml`.

## Step 2 (after milestone M2): port the queue

Once the app has its first full figure, bring over from hplc-figure-bench, adapted to this file name and these labels:

1. `.github/scripts/queue-leader.js` and `.github/workflows/queue-leader.yml`: intake of `from-patrick` issues, routing `queued` issues to `for-antigravity`, the `status-page` issue, orphan sweep, `needs-previous` release.
2. The local manager on Patrick's PC (`tools/local-manager/`), with this repository added to its settings: the review gate (only the app, `tests/`, `docs/`, `README.md` and `.gitignore` change; no regressions; a check that fails on main and passes on the PR; no check removed; no stray files), auto-merge of passing PRs that change no reported number, and the Antigravity, Codex and Claude workers.
3. The trusted-author lists (`queue-leader.js` and `manager.py`).

The job card for this is in `docs/ROADMAP.md` (M5).

## Labels

| Label | Meaning |
|---|---|
| `from-patrick` | Patrick's own request, in his words. Goes first. |
| `needs-plan` | Too big for one job; waits for the lead to split it. |
| `queued` | Ready for a worker. |
| `for-antigravity` / `for-codex` / `for-claude-code` | Which worker should take it. |
| `ag-returned` | Antigravity tried and handed it back. |
| `hand-running` | A session Patrick started by hand holds it. |
| `needs-owner` / `owner-approved` / `owner-declined` | Changes a reported number: waits for Patrick's OK. |
| `needs-previous` | An earlier part of the same plan is still open. |
| `parked` / `keep-parked` | On the shelf. |
| `outside-author` / `owner-vetted` | From someone outside; ignored until Patrick vets it. |
| `m1-data` … `m5-automation` | Milestone (see `docs/ROADMAP.md`). |
