#!/usr/bin/env python3
"""Synthetic cryoSPARC project for the test suite. Fixed numbers, no randomness.

Writes tests/data/synth/:
  P1/Jn/job.json         job documents shaped like cryoSPARC's (uid, type, parents, input_slot_groups, output_result_groups)
  J4_exposures_accepted.cs   NumPy .npy file with 4390 rows (cross-check of num_items)
  J4_000_exposures_accepted.cs  same group, 4000 rows (an older version), to trigger the mismatch warning
  J13_map_sharp.mrc          64^3 mode-0 map, pixel size 1.06 A
  J7_class_averages.mrc      6-class 24^2 mode-2 stack, class k = disc of radius k
  J13_fsc.txt                FSC text in the GUI's [txt] layout (header + columns)
  J13_fsc_corrected.xml      EMDB-friendly FSC XML (x in 1/A)
  J7_2D_classes.png, chimerax_final_fit.png   small images
  expected.json          the answers the suites check, computed here independently of the app

Every value is invented. Nothing here comes from a real dataset.
"""
import gzip, json, math, os, struct, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'synth')
os.makedirs(os.path.join(OUT, 'P1'), exist_ok=True)

def group(name, typ, n, passthrough=False):
    return {'uid': '', 'name': name, 'title': name.replace('_', ' ').title(), 'type': typ, 'num_items': n, 'passthrough': passthrough}

def conn(job, grp, typ):
    return {'job_uid': job, 'group_name': grp, 'type': typ}

T0 = '2026-10-01T09:00:00Z'
def job(n, typ, title, inputs=(), outputs=(), params=None, status='completed'):
    uid = 'J%d' % n
    parents = sorted({c['job_uid'] for slot in inputs for c in slot[1]}, key=lambda u: int(u[1:]))
    outs = []
    for i, g in enumerate(outputs):
        g = dict(g); g['uid'] = '%s-G%d' % (uid, i + 1); outs.append(g)
    return {'project_uid': 'P1', 'uid': uid, 'uid_num': n, 'type': typ, 'title': title, 'status': status,
            'version': 'v4.7.1', 'created_at': '2026-10-%02dT09:00:00Z' % (1 + n // 2),
            'parents': parents, 'children': [],
            'input_slot_groups': [{'name': s[0], 'type': s[1][0]['type'], 'connections': s[1]} for s in inputs],
            'output_result_groups': outs,
            'params_spec': {k: {'value': v} for k, v in (params or {}).items()}}

JOBS = [
    job(1, 'import_movies', 'Import Movies', outputs=[group('imported_movies', 'exposure', 4812)],
        params={'psize_A': 0.53, 'accel_kv': 300, 'cs_mm': 2.7, 'total_dose_e_per_A2': 50}),
    job(2, 'patch_motion_correction_multi', 'Patch Motion Correction',
        inputs=[('movies', [conn('J1', 'imported_movies', 'exposure')])],
        outputs=[group('micrographs', 'exposure', 4812), group('micrographs_incomplete', 'exposure', 0)],
        params={'output_fcrop_factor': 0.5}),
    job(3, 'patch_ctf_estimation_multi', 'Patch CTF Estimation',
        inputs=[('exposures', [conn('J2', 'micrographs', 'exposure')])],
        outputs=[group('exposures', 'exposure', 4812)]),
    job(4, 'curate_exposures_v2', 'Manually Curate Exposures',
        inputs=[('exposures', [conn('J3', 'exposures', 'exposure')])],
        outputs=[group('exposures_accepted', 'exposure', 4390), group('exposures_rejected', 'exposure', 422)]),
    job(5, 'blob_picker_gpu', 'Blob Picker',
        inputs=[('micrographs', [conn('J4', 'exposures_accepted', 'exposure')])],
        outputs=[group('particles', 'particle', 1902334), group('micrographs', 'exposure', 4390)],
        params={'diameter': 90, 'diameter_max': 140}),
    job(6, 'extract_micrographs_multi', 'Extract From Micrographs',
        inputs=[('micrographs', [conn('J5', 'micrographs', 'exposure')]), ('particles', [conn('J5', 'particles', 'particle')])],
        outputs=[group('particles', 'particle', 1744210), group('micrographs', 'exposure', 4390)],
        params={'box_size_pix': 256}),
    job(7, 'class_2D_new', '2D Classification',
        inputs=[('particles', [conn('J6', 'particles', 'particle')])],
        outputs=[group('particles', 'particle', 1744210), group('class_averages', 'template', 100)],
        params={'class2D_K': 100}),
    job(8, 'select_2D', 'Select 2D Classes',
        inputs=[('particles', [conn('J7', 'particles', 'particle')]), ('templates', [conn('J7', 'class_averages', 'template')])],
        outputs=[group('particles_selected', 'particle', 912455), group('particles_excluded', 'particle', 831755),
                 group('templates_selected', 'template', 31), group('templates_excluded', 'template', 69)]),
    job(9, 'homo_abinit', 'Ab-Initio Reconstruction',
        inputs=[('particles', [conn('J8', 'particles_selected', 'particle')])],
        outputs=[group('particles_class_0', 'particle', 401233), group('particles_class_1', 'particle', 288112),
                 group('particles_class_2', 'particle', 223110), group('volume_class_0', 'volume', 1),
                 group('volume_class_1', 'volume', 1), group('volume_class_2', 'volume', 1)],
        params={'abinit_K': 3}),
    job(10, 'hetero_refine', 'Heterogeneous Refinement',
        inputs=[('particles', [conn('J8', 'particles_selected', 'particle')]),
                ('volume', [conn('J9', 'volume_class_0', 'volume'), conn('J9', 'volume_class_1', 'volume'), conn('J9', 'volume_class_2', 'volume')])],
        outputs=[group('particles_class_0', 'particle', 512004), group('particles_class_1', 'particle', 220300),
                 group('particles_class_2', 'particle', 180151), group('volume_class_0', 'volume', 1)]),
    job(11, 'nonuniform_refine_new', 'Non-uniform Refinement',
        inputs=[('particles', [conn('J10', 'particles_class_0', 'particle')]), ('volume', [conn('J10', 'volume_class_0', 'volume')])],
        outputs=[group('particles', 'particle', 512004), group('volume', 'volume', 1)],
        params={'refine_symmetry': 'C2'}),
    job(12, 'ctf_refine_global', 'Global CTF Refinement',
        inputs=[('particles', [conn('J11', 'particles', 'particle')]), ('volume', [conn('J11', 'volume', 'volume')])],
        outputs=[group('particles', 'particle', 512004)]),
    job(13, 'nonuniform_refine_new', 'Non-uniform Refinement',
        inputs=[('particles', [conn('J12', 'particles', 'particle')]), ('volume', [conn('J11', 'volume', 'volume')])],
        outputs=[group('particles', 'particle', 512004), group('volume', 'volume', 1)],
        params={'refine_symmetry': 'C2', 'refine_ctf_global': True}),
    job(14, 'sharpen', 'Sharpening Tools',
        inputs=[('volume', [conn('J13', 'volume', 'volume')])],
        outputs=[group('volume', 'volume', 1)], params={'sharpen_bfactor': -85}),
    # side branches: not ancestors of J14
    job(15, 'class_2D_new', '2D Classification', inputs=[('particles', [conn('J6', 'particles', 'particle')])],
        outputs=[group('particles', 'particle', 1744210), group('class_averages', 'template', 50)]),
    job(16, 'homo_refine_new', 'Homogeneous Refinement',
        inputs=[('particles', [conn('J10', 'particles_class_1', 'particle')]), ('volume', [conn('J10', 'volume_class_0', 'volume')])],
        outputs=[group('particles', 'particle', 220300), group('volume', 'volume', 1)], status='failed'),
]
# children from the connections
for j in JOBS:
    for p in j['parents']:
        par = next(x for x in JOBS if x['uid'] == p)
        if j['uid'] not in par['children']: par['children'].append(j['uid'])
for j in JOBS:
    d = os.path.join(OUT, 'P1', j['uid']); os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'job.json'), 'w') as f: json.dump(j, f, indent=2)

# ---- .cs (npy) files: structured array with uid, ctf/ctf_fit_to_A (A), ctf/df1_A (A), ctf/df2_A (A)
def write_cs(path, n, fit0=3.0, df0=8100.0):
    arr = np.zeros(n, dtype=[('uid', '<u8'), ('ctf/ctf_fit_to_A', '<f4'), ('ctf/df1_A', '<f4'), ('ctf/df2_A', '<f4')])
    idx = np.arange(n, dtype=np.float64)
    arr['uid'] = np.arange(n, dtype='<u8') + 10**15
    arr['ctf/ctf_fit_to_A'] = fit0 + (idx % 40) * 0.04
    arr['ctf/df1_A'] = df0 + (idx % 80) * 200.0
    arr['ctf/df2_A'] = arr['ctf/df1_A'] + 1600.0
    with open(path, 'wb') as f: np.save(f, arr)
    fit = arr['ctf/ctf_fit_to_A'].astype(np.float64)
    df_um = ((arr['ctf/df1_A'].astype(np.float64) + arr['ctf/df2_A'].astype(np.float64)) * 0.5) / 10000.0
    p5, p95 = np.percentile(df_um, [5, 95])
    return {'fit_median_A': round(float(np.median(fit)), 4), 'defocus_p5_um': round(float(p5), 4), 'defocus_p95_um': round(float(p95), 4)}
ctf_j4 = write_cs(os.path.join(OUT, 'J4_exposures_accepted.cs'), 4390, fit0=3.0, df0=8100.0)
ctf_j4_000 = write_cs(os.path.join(OUT, 'J4_000_exposures_accepted.cs'), 4000, fit0=4.6, df0=11100.0)  # an older intermediate version: count & stats differ

# ---- MRC map: 64^3, mode 0 (int8), pixel 1.06 A
BOX, APIX = 64, 1.06
hdr = bytearray(1024)
struct.pack_into('<3i', hdr, 0, BOX, BOX, BOX)       # nx ny nz
struct.pack_into('<i', hdr, 12, 0)                   # mode 0
struct.pack_into('<3i', hdr, 28, BOX, BOX, BOX)      # mx my mz
struct.pack_into('<3f', hdr, 40, BOX * APIX, BOX * APIX, BOX * APIX)  # cella
struct.pack_into('<3f', hdr, 52, 90, 90, 90)
struct.pack_into('<3i', hdr, 64, 1, 2, 3)
hdr[208:212] = b'MAP '; hdr[212:216] = bytes([0x44, 0x44, 0, 0])
z, y, x = np.mgrid[0:BOX, 0:BOX, 0:BOX] - BOX / 2
vol = (np.exp(-(x**2 + y**2 + (z * 1.4)**2) / 120) * 100).astype(np.int8)
with open(os.path.join(OUT, 'J13_map_sharp.mrc'), 'wb') as f: f.write(bytes(hdr)); f.write(vol.tobytes())

# ---- 2D class average stack: 6 classes, 24^2, mode 2 (float32), class k (1..6) = disc of radius k
BOX_2D, N_CLASSES, APIX_2D = 24, 6, 2.12
yy2d, xx2d = np.mgrid[0:BOX_2D, 0:BOX_2D]
cc2d = (BOX_2D - 1) / 2.0
rr2_2d = (xx2d - cc2d) ** 2 + (yy2d - cc2d) ** 2
radii_2d = list(range(1, N_CLASSES + 1))
stack_2d = np.stack([(rr2_2d <= r * r).astype('<f4') for r in radii_2d], axis=0)
hdr2d = bytearray(1024)
struct.pack_into('<3i', hdr2d, 0, BOX_2D, BOX_2D, N_CLASSES)
struct.pack_into('<i', hdr2d, 12, 2)                                   # mode 2 (float32)
struct.pack_into('<3i', hdr2d, 28, BOX_2D, BOX_2D, 1)
struct.pack_into('<3f', hdr2d, 40, BOX_2D * APIX_2D, BOX_2D * APIX_2D, APIX_2D)
struct.pack_into('<3f', hdr2d, 52, 90, 90, 90)
struct.pack_into('<3i', hdr2d, 64, 1, 2, 3)
struct.pack_into('<3f', hdr2d, 76, float(stack_2d.min()), float(stack_2d.max()), float(stack_2d.mean()))
struct.pack_into('<i', hdr2d, 88, 0)                                   # ispg 0 (2D stack)
hdr2d[208:212] = b'MAP '; hdr2d[212:216] = bytes([0x44, 0x44, 0, 0])
with open(os.path.join(OUT, 'J7_class_averages.mrc'), 'wb') as f:
    f.write(bytes(hdr2d)); f.write(stack_2d.tobytes())

# ---- FSC: shells 0..BOX/2. A logistic curve per mask; tight mask crosses 0.143 near 2.65 A.
def logistic(k, k0, w): return 1.0 / (1.0 + math.exp((k - k0) / w))
L = math.log(1 / 0.143 - 1)
def k0_for(res_A, w): return BOX * APIX / res_A - L * w
CURVES = {'fsc_nomask': (3.40, 1.6), 'fsc_loosemask': (2.95, 1.4), 'fsc_tightmask': (2.70, 1.3), 'fsc_noisesub': (2.65, 1.3)}
K = list(range(0, BOX // 2 + 1))
cols = {name: [round(logistic(k, k0_for(r, w), w), 6) for k in K] for name, (r, w) in CURVES.items()}
with open(os.path.join(OUT, 'J13_fsc.txt'), 'w') as f:
    f.write('wave_number\t' + '\t'.join(cols) + '\n')
    for i, k in enumerate(K): f.write('%d\t' % k + '\t'.join('%.6f' % cols[c][i] for c in cols) + '\n')

def crossing_res(ks, fs, thr=0.143):
    """First shell where FSC goes from >= thr to < thr, interpolated linearly in wave number."""
    for i in range(1, len(fs)):
        if fs[i - 1] >= thr and fs[i] < thr:
            k = ks[i - 1] + (fs[i - 1] - thr) / (fs[i - 1] - fs[i]) * (ks[i] - ks[i - 1])
            return BOX * APIX / k
    return None
expected_fsc = {c: round(crossing_res(K, cols[c]), 4) for c in cols}

# EMDB XML: x = spatial frequency 1/A, for the corrected curve
with open(os.path.join(OUT, 'J13_fsc_corrected.xml'), 'w') as f:
    f.write('<fsc title="J13 corrected FSC" xaxis="Resolution (A-1)" yaxis="Correlation Coefficient">\n')
    for i, k in enumerate(K):
        f.write('  <coordinate>\n    <x>%.6f</x>\n    <y>%.6f</y>\n  </coordinate>\n' % (k / (BOX * APIX), cols['fsc_noisesub'][i]))
    f.write('</fsc>\n')

# ---- PNG (no PIL needed)
def png(path, w, h, fn):
    raw = b''.join(b'\x00' + bytes(v for x in range(w) for v in fn(x, y)) for y in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
def classes(x, y):
    cx, cy = (x % 40) - 20, (y % 40) - 20; v = max(0, 230 - (cx * cx + cy * cy * 2) * 2); return (v, v, v)
def fitimg(x, y):
    d = math.hypot(x - 80, y - 60); return (0, 114, 178) if d < 45 else (240, 228, 66) if d < 50 else (255, 255, 255)
png(os.path.join(OUT, 'J7_2D_classes.png'), 200, 120, classes)
png(os.path.join(OUT, 'chimerax_final_fit.png'), 160, 120, fitimg)

# ---- Atomic model in both PDB and mmCIF: 2 chains (A, B), 12 residues each, ATP + MG ligands, waters, altLoc B, riding H, Model 2
PDB_ID, FIT_CC = '9SYN', 0.84
RES_NAMES = ['ALA', 'GLY', 'SER', 'VAL']
RES_ATOMS = {'ALA': [('N', 'N'), ('CA', 'C'), ('C', 'C'), ('O', 'O'), ('CB', 'C')],
             'GLY': [('N', 'N'), ('CA', 'C'), ('C', 'C'), ('O', 'O')],
             'SER': [('N', 'N'), ('CA', 'C'), ('C', 'C'), ('O', 'O'), ('CB', 'C'), ('OG', 'O')],
             'VAL': [('N', 'N'), ('CA', 'C'), ('C', 'C'), ('O', 'O'), ('CB', 'C'), ('CG1', 'C'), ('CG2', 'C')]}
pdb_lines = ['HEADER    SYNTHETIC CRYO-EM MODEL                 01-OCT-26   %s' % PDB_ID,
             'REMARK   3   CC_MASK                        : %.4f' % FIT_CC, 'MODEL        1']
cif_lines = ['data_%s' % PDB_ID, '_entry.id %s' % PDB_ID,
             '_em_3d_fitting_list.correlation_coeff_mask_to_data %.4f' % FIT_CC, 'loop_',
             '_atom_site.group_PDB', '_atom_site.id', '_atom_site.type_symbol', '_atom_site.label_atom_id',
             '_atom_site.label_alt_id', '_atom_site.auth_comp_id', '_atom_site.auth_asym_id',
             '_atom_site.auth_seq_id', '_atom_site.pdbx_PDB_ins_code', '_atom_site.Cartn_x',
             '_atom_site.Cartn_y', '_atom_site.Cartn_z', '_atom_site.occupancy',
             '_atom_site.B_iso_or_equiv', '_atom_site.pdbx_PDB_model_num']
serial = 0
heavy_b = []
def add_atom(rec, aname, el, alt, rname, ch, rseq, x, y, z, occ, b, mod=1, count_heavy=True):
    global serial
    serial += 1
    an_pad = (' %-3s' % aname) if len(el) == 1 and len(aname) < 4 else ('%-4s' % aname)
    if mod == 1:
        pdb_lines.append('%-6s%5d %s%1s%3s %1s%4d    %8.3f%8.3f%8.3f%6.2f%6.2f          %2s' %
                         (rec, serial, an_pad, alt or ' ', rname, ch, rseq, x, y, z, occ, b, el.rjust(2)))
    cif_lines.append('%s %d %s %s %s %s %s %d ? %.3f %.3f %.3f %.2f %.2f %d' %
                     (rec, serial, el, aname, alt or '.', rname, ch, rseq, x, y, z, occ, b, mod))
    if count_heavy: heavy_b.append(round(b, 2))

for ci, ch in enumerate(['A', 'B']):
    for rseq in range(1, 13):
        rn = RES_NAMES[(rseq - 1) % len(RES_NAMES)]
        for ai, (aname, el) in enumerate(RES_ATOMS[rn]):
            b = 28.0 + ((ci * 12 + rseq + ai) % 15) * 1.4
            alt = 'A' if (ch == 'A' and rseq == 3 and aname == 'OG') else ''
            add_atom('ATOM', aname, el, alt, rn, ch, rseq, ci * 15.0 + rseq * 1.5, ai * 1.2, 0.0, 0.6 if alt else 1.0, b)
            if alt == 'A':  # second conformer: must not double-count atoms or B-factors
                add_atom('ATOM', aname, el, 'B', rn, ch, rseq, ci * 15.0 + rseq * 1.5 + 0.4, ai * 1.2, 0.3, 0.4, 55.0, count_heavy=False)
        # riding hydrogen: must not count in non-H atoms
        add_atom('ATOM', 'H', 'H', '', rn, ch, rseq, ci * 15.0 + rseq * 1.5 - 0.5, 0.0, 0.5, 1.0, 30.0, count_heavy=False)

# Ligands (ATP + MG) and solvent waters (HOH, ignored)
for ai, (aname, el) in enumerate([('PG', 'P'), ('O1G', 'O'), ('PA', 'P'), ('PB', 'P'), ('N9', 'N'), ('C8', 'C')]):
    add_atom('HETATM', aname, el, '', 'ATP', 'A', 101, 5.0 + ai, 8.0, 3.0, 1.0, 36.0 + ai)
add_atom('HETATM', 'MG', 'MG', '', 'MG', 'A', 102, 4.0, 9.0, 3.5, 1.0, 32.0)
add_atom('HETATM', 'O', 'O', '', 'HOH', 'A', 201, 10.0, 10.0, 5.0, 1.0, 48.0, count_heavy=False)
add_atom('HETATM', 'O', 'O', '', 'HOH', 'B', 202, 12.0, 10.0, 5.0, 1.0, 49.0, count_heavy=False)
pdb_lines.append('ENDMDL')
# Second NMR/ensemble model: must be ignored
pdb_lines.append('MODEL        2')
pdb_lines.append('ATOM    999  CA  ALA A   1       0.000   0.000   0.000  1.00 99.00           C')
pdb_lines.append('ENDMDL')
pdb_lines.append('END')
add_atom('ATOM', 'CA', 'C', '', 'ALA', 'A', 1, 0.0, 0.0, 0.0, 1.0, 99.0, mod=2, count_heavy=False)
cif_lines.append('#')

with open(os.path.join(OUT, 'model_fit.pdb'), 'w') as f: f.write('\n'.join(pdb_lines) + '\n')
with open(os.path.join(OUT, 'model_fit.cif'), 'w') as f: f.write('\n'.join(cif_lines) + '\n')
for fn in ('J13_map_sharp.mrc', 'J13_fsc_corrected.xml', 'model_fit.cif'):
    with open(os.path.join(OUT, fn), 'rb') as src, open(os.path.join(OUT, fn + '.gz'), 'wb') as dst:
        dst.write(gzip.compress(src.read(), mtime=0))

expected = {
    'final': 'J14',
    'path': ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8', 'J9', 'J10', 'J11', 'J12', 'J13', 'J14'],
    'side': ['J15', 'J16'],
    'edge_counts': {'J4>J5': 4390, 'J6>J7': 1744210, 'J8>J9': 912455, 'J10>J11': 512004},
    'fsc_box': BOX, 'fsc_apix': APIX, 'fsc_res_A': expected_fsc, 'fsc_default': 'fsc_noisesub',
    'cs_rows': {'J4_exposures_accepted.cs': 4390, 'J4_000_exposures_accepted.cs': 4000},
    'ctf': {
        'fit_median_A': ctf_j4['fit_median_A'],
        'defocus_p5_um': ctf_j4['defocus_p5_um'],
        'defocus_p95_um': ctf_j4['defocus_p95_um'],
        'by_file': {
            'J4_exposures_accepted.cs': ctf_j4,
            'J4_000_exposures_accepted.cs': ctf_j4_000,
        },
    },
    'pdb': {'id': PDB_ID, 'chains': ['A', 'B'], 'residues': 24, 'atoms': len(heavy_b),
            'ligands': ['ATP', 'MG'], 'mean_b': round(sum(heavy_b) / len(heavy_b), 1), 'cc': FIT_CC},
    'class2d': {
        'file': 'J7_class_averages.mrc',
        'job': 'J7',
        'box': BOX_2D,
        'apix': APIX_2D,
        'classes': N_CLASSES,
        'radii': radii_2d,
        'bright_px': [int((stack_2d[i] > 0.5).sum()) for i in range(N_CLASSES)],
    },
}
with open(os.path.join(OUT, 'expected.json'), 'w') as f: json.dump(expected, f, indent=2)
print(json.dumps(expected, indent=2))

