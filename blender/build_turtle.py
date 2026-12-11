"""
Green sea turtle (綠蠵龜, Chelonia mydas) v2.

References (collected earlier): smooth oval carapace with 5 vertebral and 4 pairs of costal
scutes plus a ring of marginals; one pair of prefrontal scales between the eyes; short rounded
snout, small head; long paddle fore flippers with a single claw; pale yellowish plastron and
undersides.  Photos: olive-brown scutes with irregular radiating yellowish streaks; head and
flipper scales dark with pale edges.
Bones as v1 (1 u ~ 1.2 m).
"""
import math
import os
import random
import sys

import bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, ellipsoid, Part,  # noqa: E402
                          paint_part, eye, surface_hit, set_group, solid, chain_of, obj_from_bm, subdivide,
                          finalize, previews, catmull)

STEM = "turtle"
BONES = [
    ("Root", (0, -0.05, 0.22), (0, 0.25, 0.22), None, False),
    ("Head", (0, 0.36, 0.24), (0, 0.64, 0.28), "Root", False),
    ("Flipper_FL", (-0.24, 0.26, 0.20), (-0.75, 0.04, 0.15), "Root", False),
    ("Flipper_FR", (0.24, 0.26, 0.20), (0.75, 0.04, 0.15), "Root", False),
    ("Flipper_BL", (-0.16, -0.35, 0.18), (-0.28, -0.58, 0.16), "Root", False),
    ("Flipper_BR", (0.16, -0.35, 0.18), (0.28, -0.58, 0.16), "Root", False),
]

C_SHELL = rgb("#5e4c2e")
C_RAY = rgb("#a88a52")
C_SEAM = rgb("#2b2216")
C_SKIN = rgb("#544b3c")
C_SKIN_EDGE = rgb("#b3a376")
C_CREAM = rgb("#e6d9a8")

YC = -0.035          # carapace centre (y)
Z_RIM = 0.236
H_DOME = 0.150
N_R, N_PHI = 14, 64


def outline(phi):
    """carapace outline point (x, y) for polar angle phi (0 = front, increasing toward +x)"""
    c, s = math.cos(phi), math.sin(phi)
    ly = 0.405 if c >= 0 else 0.440
    x = 0.355 * s * (1 + 0.05 * c) * (1 - 0.22 * max(0.0, -c) ** 2)
    y = YC + ly * c - 0.016 * math.exp(-(phi if phi < math.pi else phi - math.tau) ** 2 / 0.02)
    return x, y


def dome(r):
    return H_DOME * max(0.0, 1 - r ** 2.3) ** 0.52


def build_shell():
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    rings = []
    for i in range(N_R):
        r = i / (N_R - 1)
        row, ring = [], []
        for j in range(N_PHI):
            phi = j / N_PHI * math.tau
            ox, oy = outline(phi)
            x = r * ox
            y = YC + r * (oy - YC)
            z = Z_RIM + dome(r)
            p = V((x, y, z))
            row.append(tuple(p))
            ring.append(bm.verts.new(p))
        grid.append(row)
        rings.append(ring)
    # underside: rim lip then flat bottom back to the centre
    under = []
    for r_, dz in ((0.985, -0.020), (0.90, -0.024), (0.0, -0.030)):
        ring = []
        for j in range(N_PHI):
            phi = j / N_PHI * math.tau
            ox, oy = outline(phi)
            ring.append(bm.verts.new(V((r_ * ox, YC + r_ * (oy - YC), Z_RIM + dz))))
        under.append(ring)
    all_rings = rings + under

    def face(a, b, c, d, uvs):
        f = bm.faces.new((a, b, c, d))
        for lp, uv in zip(f.loops, uvs):
            lp[uvl].uv = uv

    for i in range(len(all_rings) - 1):
        v0 = min(i, N_R - 1) / (N_R - 1)
        v1 = min(i + 1, N_R - 1) / (N_R - 1)
        for j in range(N_PHI):
            jn = (j + 1) % N_PHI
            u0, u1 = j / N_PHI, (j + 1) / N_PHI
            a, b = all_rings[i], all_rings[i + 1]
            face(a[j], b[j], b[jn], a[jn], ((u0, v0), (u0, v1), (u1, v1), (u1, v0)))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm("TU_Shell", bm)
    subdivide(ob, 1)
    centers = np.array([(0.0, YC, Z_RIM)] * N_R)
    return Part("TU_Shell", ob, np.array(grid), centers, "shell")


# ---------------------------------------------------------------------------- scute pattern
V_SEAMS = [0.300, 0.160, 0.020, -0.120, -0.260, -0.400]
C_SEAMS = [0.090, -0.050, -0.190]          # costal seams start at the middle of vertebrals 2-4
RNG = random.Random(11)
PHASES = [(RNG.uniform(0, 6.3), RNG.uniform(0, 6.3), RNG.uniform(0, 6.3)) for _ in range(40)]


def vb(y):
    """half-width of the vertebral scutes: hexagons widest where the costal seams meet them"""
    out = np.full(y.shape, 0.085, np.float32)
    for k in range(5):
        y0, y1 = V_SEAMS[k], V_SEAMS[k + 1]
        t = np.clip((y0 - y) / (y0 - y1), 0, 1)
        inside = (y <= y0) & (y > y1)
        w = 0.080 + 0.060 * (1 - np.abs(2 * t - 1))
        if k == 0:
            w = w + 0.030 * (1 - t)
        out = np.where(inside, w, out)
    return out


def rays(dx, dy, k, strength=1.0):
    """irregular, wavy pale streaks fanning out from a scute's growth centre"""
    d = np.sqrt(dx * dx + dy * dy)
    a = np.arctan2(dy, dx) + 0.22 * np.sin(d * 25.0 + k)         # streaks wobble slightly as they grow
    p1, p2, p3 = PHASES[k % len(PHASES)]
    n = 0.5 + 0.5 * (0.50 * np.sin(3 * a + p1) + 0.32 * np.sin(7 * a + p2) + 0.18 * np.sin(12 * a + p3))
    return sstep(0.52, 0.90, n) * sstep(0.02, 0.09, d) * strength


def shell_colour(P, N, U, VV, name):
    x, y = P[..., 0], P[..., 1]
    ax = np.abs(x)
    r = VV
    phi = U * math.tau
    col = np.zeros(P.shape, np.float32) + C_SHELL
    seam = np.zeros(x.shape, np.float32)
    w = 0.0042
    marg = r > 0.865
    # marginal ring
    seam = np.maximum(seam, 1 - sstep(w * 0.6, w, np.abs(r - 0.865) * 0.39))
    nm = 26
    ph = (phi + math.pi / nm) % (math.tau / nm) - math.pi / nm
    seam = np.maximum(seam, (1 - sstep(w * 0.6, w, np.abs(ph) * r * 0.39)) * marg)
    # vertebral column
    vbw = vb(y)
    inner = (~marg)
    in_v = (ax < vbw) & (y < V_SEAMS[0] + 0.01) & (y > V_SEAMS[-1] - 0.01)
    seam = np.maximum(seam, (1 - sstep(w * 0.6, w, np.abs(ax - vbw))) * inner * (y < V_SEAMS[0]) * (y > V_SEAMS[-1]))
    for ys in V_SEAMS:
        seam = np.maximum(seam, (1 - sstep(w * 0.6, w, np.abs(y - ys))) * (ax < vb(np.full(y.shape, ys - 0.001, np.float32)) + 0.004) * inner)
    # costal seams: from the vertebral corner out to the marginals, slanting back
    for yc in C_SEAMS:
        x0 = 0.140
        t = np.clip((ax - x0) / 0.20, 0, 1.4)
        yl = yc - 0.075 * t
        seam = np.maximum(seam, (1 - sstep(w * 0.6, w, np.abs(y - yl))) * (ax > x0 - 0.004) * inner)
    # radiating streaks inside each scute (growth centres)
    streak = np.zeros(x.shape, np.float32)
    for k in range(5):
        y0, y1 = V_SEAMS[k], V_SEAMS[k + 1]
        cy = y1 + 0.40 * (y0 - y1)
        m = in_v & (y <= y0) & (y > y1)
        streak = np.maximum(streak, rays(x, y - cy, k) * m)
    bounds = [0.40] + C_SEAMS + [-0.48]
    for j in range(4):
        ya, yb = bounds[j], bounds[j + 1]
        cy = yb + 0.45 * (ya - yb) - 0.03
        for sgn in (-1, 1):
            m = (~in_v) & inner & (y - (-0.075 * np.clip((ax - 0.14) / 0.2, 0, 1.4)) <= ya + 0.0) & (np.sign(x) == sgn)
            m = m & (y - (-0.075 * np.clip((ax - 0.14) / 0.2, 0, 1.4)) > yb)
            streak = np.maximum(streak, rays(x - sgn * 0.235, y - cy, 6 + j * 2 + (sgn > 0), 0.9) * m)
    col = mix(col, C_RAY, streak * 0.38)
    # marginals: lighter toward the edge, darker at the bottom lip
    col = mix(col, rgb("#7a6440"), marg * sstep(0.88, 1.0, r) * 0.6)
    col = mix(col, C_CREAM, sstep(-0.2, -0.7, N[..., 2]) * 0.0)
    col = mix(col, C_SEAM, seam * 0.85)
    return col


# ---------------------------------------------------------------------------- skin scales
def voronoi_edges(P, seeds, width):
    flat = P.reshape(-1, 3)
    best1 = np.full(flat.shape[0], 1e9, np.float32)
    best2 = np.full(flat.shape[0], 1e9, np.float32)
    for sd in seeds:
        d = np.sqrt(((flat - np.asarray(sd, np.float32)) ** 2).sum(1))
        upd = d < best1
        best2 = np.where(upd, best1, np.minimum(best2, d))
        best1 = np.where(upd, d, best1)
    edge = 1 - sstep(width * 0.5, width, best2 - best1)
    return edge.reshape(P.shape[:-1])


def head_seeds():
    rnd = random.Random(5)
    seeds = []
    # one pair of elongated prefrontal scales between the eyes, frontal behind, larger plates on top
    seeds += [(-0.017, 0.610, 0.312), (0.017, 0.610, 0.312), (0.0, 0.575, 0.318),
              (-0.030, 0.545, 0.316), (0.030, 0.545, 0.316), (0.0, 0.522, 0.318)]
    for _ in range(150):
        y = rnd.uniform(0.46, 0.68)
        a = rnd.uniform(0, math.tau)
        seeds.append((0.070 * math.sin(a), y, 0.255 + 0.065 * math.cos(a)))
    return seeds


HEAD_SEEDS = head_seeds()


def body_colour(P, N, U, VV, name):
    y = P[..., 1]
    col = np.zeros(P.shape, np.float32) + C_SKIN
    head = sstep(0.47, 0.50, y)
    edges = voronoi_edges(P, HEAD_SEEDS, 0.0042)
    col = mix(col, C_SKIN_EDGE, edges * head * sstep(-0.4, 0.2, N[..., 2]) * 0.9)
    under = sstep(-0.05, -0.45, N[..., 2])
    col = mix(col, C_CREAM, under)
    # beak edges: pale horny jaw sheath with a dark mouth line
    col = mix(col, rgb("#8e7f5c"), sstep(0.62, 0.64, y) * sstep(0.3, -0.2, N[..., 2]) * 0.6)
    return col


def flipper_colour_fn(seeds):
    def fn(P, N, U, VV, name):
        col = np.zeros(P.shape, np.float32) + C_SKIN
        edges = voronoi_edges(P, seeds, 0.0045)
        top = sstep(-0.1, 0.4, N[..., 2])
        col = mix(col, C_SKIN_EDGE, edges * top * 0.85)
        col = mix(col, C_CREAM, sstep(0.0, -0.5, N[..., 2]))
        return col
    return fn


def flipper_seeds(path, chord, n, seed):
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        t = rnd.random()
        k = min(int(t * (len(path) - 1)), len(path) - 2)
        f = t * (len(path) - 1) - k
        p = path[k].lerp(path[k + 1], f)
        c = chord[k] * (1 - f) + chord[k + 1] * f
        out.append((p.x + rnd.uniform(-0.3, 0.3) * c * 0.3, p.y + rnd.uniform(-1, 1) * c, p.z + rnd.uniform(-0.01, 0.02)))
    return out


def build():
    reset_scene()
    parts = []
    shell = build_shell()
    paint_part(shell, shell_colour, 512, 512, rough=0.45, spec=0.35)
    set_group(shell.ob, solid("Root"))
    parts.append(shell)

    BODY = [  # trunk under the shell, tail, neck and head
        (-0.560, 0.188, 0.008, 0.008, 0.008),
        (-0.520, 0.192, 0.020, 0.016, 0.014),
        (-0.450, 0.198, 0.075, 0.040, 0.042),
        (-0.340, 0.202, 0.210, 0.058, 0.064),
        (-0.150, 0.204, 0.285, 0.064, 0.074),
        (0.050, 0.207, 0.292, 0.064, 0.076),
        (0.220, 0.212, 0.232, 0.060, 0.066),
        (0.330, 0.228, 0.120, 0.058, 0.060),
        (0.410, 0.242, 0.080, 0.064, 0.062),
        (0.470, 0.255, 0.072, 0.066, 0.058),
        (0.530, 0.264, 0.070, 0.066, 0.056),
        (0.585, 0.265, 0.063, 0.060, 0.051),
        (0.628, 0.259, 0.050, 0.049, 0.041),
        (0.655, 0.253, 0.035, 0.037, 0.029),
        (0.670, 0.249, 0.016, 0.018, 0.013),
    ]
    S = catmull(BODY, 3)
    body = loft("TU_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=28, subdiv=1)
    paint_part(body, body_colour, 256, 768, rough=0.7, spec=0.25)
    set_group(body.ob, chain_of(BONES, ["Root", "Head"], 0.05))
    parts.append(body)

    m_claw = mat_basic("TU_Claw", color="#b9a77c", rough=0.4, spec=0.35)
    for s, tg in ((-1, "L"), (1, "R")):
        # long fore flipper, swept back, flattened aerofoil
        path = [V((s * 0.200, 0.250, 0.205)), V((s * 0.400, 0.205, 0.190)), V((s * 0.600, 0.105, 0.168)),
                V((s * 0.790, 0.000, 0.150))]
        chord = [0.078, 0.110, 0.080, 0.018]
        ff = tube(f"TU_FlipF_{tg}", path, [(c, 0.016 * (1 - 0.5 * k / 3), 0.012 * (1 - 0.5 * k / 3)) for k, c in enumerate(chord)],
                  nseg=16, per_seg=4, up_hint=V((0, 0, 1)))
        paint_part(ff, flipper_colour_fn(flipper_seeds(path, chord, 70, 21 + s)), 128, 256)
        set_group(ff.ob, solid(f"Flipper_F{tg}"))
        parts.append(ff)
        claw = tube(f"TU_ClawF_{tg}", [V((s * 0.36, 0.292, 0.192)), V((s * 0.375, 0.306, 0.190)), V((s * 0.384, 0.312, 0.188))],
                    [(0.006,) * 3, (0.004,) * 3, (0.001,) * 3], nseg=8, per_seg=2, subdiv=0)
        claw.ob.data.materials.append(m_claw)
        set_group(claw.ob, solid(f"Flipper_F{tg}"))
        parts.append(claw)
        # short rounded hind flipper
        path = [V((s * 0.130, -0.330, 0.192)), V((s * 0.205, -0.430, 0.180)), V((s * 0.255, -0.535, 0.170)),
                V((s * 0.282, -0.600, 0.165))]
        chord = [0.050, 0.072, 0.068, 0.020]
        fb = tube(f"TU_FlipB_{tg}", path, [(c, 0.013, 0.010) for c in chord], nseg=16, per_seg=4, up_hint=V((0, 0, 1)))
        paint_part(fb, flipper_colour_fn(flipper_seeds(path, chord, 40, 41 + s)), 64, 128)
        set_group(fb.ob, solid(f"Flipper_B{tg}"))
        parts.append(fb)

    for s in (-1, 1):
        for p in eye(f"TU_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.030, 0.578, 0.272)),
                     V((s * 0.92, 0.25, 0.18)), 0.022, "#2a1c12", pupil="round", lid_hex="#3f382c", sink=0.45):
            set_group(p, solid("Head"))
            parts.append(p)
        hit, nrm = surface_hit(body.ob, V((s * 0.010, 0.645, 0.262)), V((s * 0.25, 0.7, 0.65)))
        if hit is not None:
            n_ = ellipsoid(f"TU_Nostril{s}", hit, (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))), (0.004, 0.003, 0.002),
                           mat_basic(f"TU_NostrilM{s}", color="#1d1813"), seg=8, rings=4)
            set_group(n_, solid("Head"))
            parts.append(n_)

    mesh_ob, rig, stats = finalize(parts, BONES, "GreenSeaTurtle", STEM)
    previews(STEM, (0, 0.04, 0.24), 1.85,
             closeups=[((0, 0.56, 0.27), 140, 15, 0.32), ((0, -0.03, 0.30), 0, 89, 1.00), ((0, 0.56, 0.28), 90, 30, 0.30)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
