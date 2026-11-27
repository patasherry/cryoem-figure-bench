#!/usr/bin/env python3
"""File docs/ROADMAP.md as GitHub issues: creates the labels, one issue per job card (C-xx) and one per
owner to-do item (O-x), and turns "Waits for: C-06, O-4" into issue links. Safe to run again: a card whose
title already exists as an issue is skipped. Needs the GitHub CLI (`gh auth login`) and runs in the repo.

  python3 tools/file_roadmap.py --dry-run     show what would be created
  python3 tools/file_roadmap.py               create it
"""
import json, os, re, subprocess, sys

DRY = '--dry-run' in sys.argv
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT = open(os.path.join(ROOT, 'docs', 'ROADMAP.md'), encoding='utf-8').read()

LABELS = {
    'from-patrick': ('d93f0b', "Patrick's own request, in his words. Goes first."),
    'owner-input': ('d93f0b', 'Only Patrick can answer this.'),
    'needs-plan': ('fbca04', 'Too big for one job; waits for the lead to split it.'),
    'queued': ('0e8a16', 'Ready for a worker.'),
    'for-antigravity': ('1d76db', 'Coding worker: Google Antigravity (default).'),
    'for-codex': ('5319e7', 'Coding worker: Codex (retries).'),
    'for-claude-code': ('7057ff', 'Coding worker: Claude Code (last resort, foundations, reported numbers).'),
    'ag-returned': ('c5def5', 'Antigravity tried and handed it back.'),
    'hand-running': ('bfd4f2', 'A session started by hand holds this job.'),
    'needs-owner': ('b60205', "Changes a reported number: waits for Patrick's OK."),
    'owner-approved': ('0e8a16', 'Patrick said OK.'),
    'owner-declined': ('cccccc', 'Patrick said no.'),
    'needs-previous': ('fef2c0', 'An earlier job of the same plan is still open.'),
    'parked': ('eeeeee', 'On the shelf (waits for owner input or a decision).'),
    'keep-parked': ('eeeeee', 'Stays on the shelf.'),
    'outside-author': ('e99695', 'From someone outside; ignored until Patrick vets it.'),
    'owner-vetted': ('0e8a16', 'Patrick vetted an outside issue.'),
    'm1-data': ('c2e0c6', 'Milestone M1: real files load.'),
    'm2-figure': ('c2e0c6', 'Milestone M2: the figure needs no hand fixing.'),
    'm3-text': ('c2e0c6', 'Milestone M3: text and tables.'),
    'm4-projects': ('c2e0c6', 'Milestone M4: projects and export.'),
    'm5-automation': ('c2e0c6', 'Milestone M5: automation.'),
}

def gh(*args, inp=None):
    if DRY:
        print('  gh ' + ' '.join(a if len(a) < 60 else a[:57] + '...' for a in args)); return ''
    r = subprocess.run(['gh'] + list(args), input=inp, capture_output=True, text=True, cwd=ROOT)
    if r.returncode: raise SystemExit('gh ' + ' '.join(args[:3]) + ' failed: ' + r.stderr.strip())
    return r.stdout

# ---- parse
owner = [(m.group(1), m.group(2).strip(), m.group(3).strip()) for m in re.finditer(r'^- \*\*(O-\d+)\. (.+?)\*\* (.+)$', TEXT, re.M)]
cards = []
for m in re.finditer(r'^### (C-\d+): (.+?)\n(.*?)(?=^### |^## |\Z)', TEXT, re.M | re.S):
    cid, title, body = m.group(1), m.group(2).strip(), m.group(3)
    labels = re.search(r'^Labels: (.+)$', body, re.M).group(1).split(', ')
    waits = re.search(r'^Waits for: (.+)$', body, re.M)
    waits = [w.strip() for w in waits.group(1).split(',')] if waits else []
    text = re.sub(r'^(Labels|Waits for): .+\n', '', body, flags=re.M).strip()
    cards.append({'id': cid, 'title': title, 'labels': labels, 'waits': waits, 'body': text})
print('%d owner items, %d job cards' % (len(owner), len(cards)))

# ---- labels
existing = set() if DRY else {l['name'] for l in json.loads(gh('label', 'list', '--limit', '200', '--json', 'name'))}
for name, (color, desc) in LABELS.items():
    if name not in existing: gh('label', 'create', name, '--color', color, '--description', desc)

# ---- issues
have = {} if DRY else {i['title']: i['number'] for i in json.loads(gh('issue', 'list', '--state', 'all', '--limit', '500', '--json', 'title,number'))}
num = {}
def create(title, body, labels):
    if title in have: print('  exists: #%d %s' % (have[title], title)); return have[title]
    out = gh('issue', 'create', '--title', title, '--body-file', '-', '--label', ','.join(labels), inp=body)
    n = int(out.strip().rsplit('/', 1)[-1]) if out.strip() else 0
    print('  created #%s %s' % (n or '?', title)); return n

for oid, title, body in owner:
    num[oid] = create('%s: %s' % (oid, title.rstrip('.')), body + '\n\nAnswer on this issue in your own words. Never attach real data: the repository is public.\n\n(From docs/ROADMAP.md.)', ['from-patrick', 'owner-input'])

for c in cards:
    labels = list(c['labels'])
    if any(w.startswith('C-') for w in c['waits']) and 'needs-previous' not in labels: labels.append('needs-previous')
    if any(w.startswith('O-') for w in c['waits']) and 'parked' not in labels: labels.append('parked')
    if not set(labels) & {'needs-owner', 'parked', 'needs-previous'} and any(l.startswith('for-') for l in labels) and not any(l == 'm5-automation' for l in labels): labels.append('queued')
    waits = ', '.join(('#%d (%s)' % (num[w], w)) if num.get(w) else w for w in c['waits'])
    body = c['body'] + ('\n\n**Waits for.** ' + waits if waits else '') + '\n\n(Job card %s from docs/ROADMAP.md.)' % c['id']
    num[c['id']] = create('%s: %s' % (c['id'], c['title']), body, labels)
print('Done.' if not DRY else 'Dry run: nothing created.')
