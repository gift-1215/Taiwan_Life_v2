"""
Formosan pangolin (臺灣穿山甲, Manis pentadactyla pentadactyla) v2.

References (collected earlier): head-body 44-56 cm, tail 30-40 cm; overlapping keratin scales
in transverse rows over the back, head top, outer legs and the whole tail (32-33 rows on the
body, 16-19 on the tail); bare, sparsely haired skin on the face, throat and belly; small eyes,
small but visible ear flaps; long curved fore claws (middle one longest) used for digging,
shorter hind claws.  Photos: arched back, small conical head held low, broad tapering tail
lying on the ground; scales olive/bronze-brown with paler worn edges.
The scales are real overlapping geometry (no painted/normal-mapped pattern).
Bones as v1 (1 u ~ 0.57 m).
"""
import math
import os
import random
import sys

import bpy  # noqa: F401  (makes bmesh importable)
import bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain, chain_of,
                          bone_table, obj_from_bm, finalize, previews, catmull)

STEM = "pangolin"
BONES = [
    ("root", (0, 0, 0), (0, 0, 0.12), None, False),
    ("pelvis", (0, -0.18, 0.26), (0, 0.02, 0.29), "root", False),
    ("chest", (0, 0.02, 0.29), (0, 0.26, 0.24), "pelvis", True),
    ("head", (0, 0.26, 0.24), (0, 0.58, 0.15), "chest", True),
    ("tail_1", (0, -0.18, 0.26), (0, -0.44, 0.19), "pelvis", False),
    ("tail_2", (0, -0.44, 0.19), (0, -0.68, 0.13), "tail_1", True),
    ("tail_3", (0, -0.68, 0.13), (0, -0.88, 0.08), "tail_2", True),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"leg_F_{_t}", (_s * 0.15, 0.21, 0.18), (_s * 0.15, 0.24, 0.02), "chest", False),
        (f"leg_B_{_t}", (_s * 0.16, -0.17, 0.18), (_s * 0.16, -0.14, 0.02), "pelvis", False),
    ]

BODY = [  # y, z, rx, rtop, rbot -- snout -> arched back -> tail lying on the ground
    (0.622, 0.108, 0.010, 0.009, 0.009),
    (0.595, 0.116, 0.020, 0.018, 0.017),
    (0.540, 0.134, 0.033, 0.031, 0.029),
    (0.470, 0.160, 0.050, 0.047, 0.044),
    (0.400, 0.190, 0.066, 0.062, 0.058),
    (0.320, 0.222, 0.092, 0.088, 0.080),
    (0.220, 0.262, 0.128, 0.122, 0.106),
    (0.100, 0.300, 0.160, 0.158, 0.128),
    (-0.030, 0.318, 0.174, 0.172, 0.138),
    (-0.160, 0.300, 0.166, 0.162, 0.124),
    (-0.270, 0.262, 0.140, 0.128, 0.104),
    (-0.380, 0.208, 0.120, 0.098, 0.080),
    (-0.500, 0.156, 0.102, 0.074, 0.060),
    (-0.620, 0.110, 0.082, 0.054, 0.042),
    (-0.740, 0.072, 0.058, 0.036, 0.028),
    (-0.835, 0.048, 0.032, 0.020, 0.016),
    (-0.880, 0.040, 0.012, 0.008, 0.007),
]
SPINE = None   # filled in build()

C_SKIN = rgb("#9c8475")
C_UNDER = rgb("#4a3c30")


def spine_chain():
    tb = bone_table(BONES)
    rev = lambda nm: (nm, tb[nm][1], tb[nm][0])  # noqa: E731
    return chain([rev("tail_3"), rev("tail_2"), rev("tail_1"),
                  ("pelvis", *tb["pelvis"]), ("chest", *tb["chest"]), ("head", *tb["head"])], 0.05)


def body_colour(P, N, U, VV, name):
    y = P[..., 1]
    # under the scales: dark; bare skin on face, throat, belly and inner legs
    col = np.zeros(P.shape, np.float32) + C_UNDER
    face = sstep(0.42, 0.47, y)
    belly = sstep(-0.10, -0.45, N[..., 2]) * sstep(-0.36, -0.30, y)
    skin = np.maximum(face, belly)
    col = mix(col, C_SKIN, skin)
    col = mix(col, rgb("#8b6f63"), sstep(0.585, 0.605, y))   # nose pad
    return col


def leg_colour(P, N, U, VV, name):
    col = np.zeros(P.shape, np.float32) + rgb("#6f5a48")
    inner = sstep(0.1, -0.5, N[..., 0] * np.sign(P[..., 0]))
    col = mix(col, C_SKIN, np.maximum(inner, sstep(-0.3, -0.8, N[..., 2])) * 0.85)
    col = mix(col, rgb("#5a4a3d"), sstep(0.06, 0.03, P[..., 2]) * 0.6)
    return col


# ---------------------------------------------------------------------------- scales
def scale_profile(x):
    """half-width factor along the scale: narrow base, broad rounded free edge with a slight point"""
    if x < 0.55:
        return 0.55 + 0.45 * (x / 0.55) ** 0.7
    t = (x - 0.55) / 0.45
    return max(0.0, math.sqrt(max(0.0, 1 - t ** 2.2)))


def add_scale(bm, uvl, root, d, a, n, L, W, lift, arch, mat_idx):
    xs, cols = (0.0, 0.28, 0.52, 0.72, 0.87, 1.0), (-1.0, 0.0, 1.0)
    rows = len(xs) - 1
    grid = []
    for i, x in enumerate(xs):
        hw = 0.5 * W * max(scale_profile(x), 0.06 if i == rows else 0.0)
        row = []
        for c in cols:
            p = root + d * (x * L) + a * (c * hw) + n * (lift * x ** 1.6 + arch * W * (1 - c * c))
            row.append(bm.verts.new(p))
        grid.append(row)
    nc = len(cols) - 1
    faces = []
    for i in range(rows):
        for j in range(nc):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            f.material_index = mat_idx
            u0, u1 = j / nc, (j + 1) / nc
            v0, v1 = xs[i], xs[i + 1]
            for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                lp[uvl].uv = uv
            f.normal_update()
            if f.normal.dot(n) < 0:
                f.normal_flip()
            faces.append(f)
    return faces


def scale_tex(tint):
    def fn(U, VV):
        base = rgb("#352719")
        mid = mix(np.zeros(U.shape + (3,), np.float32) + base, rgb("#6a5032"), sstep(0.05, 0.65, VV))
        edge = sstep(0.72, 0.97, VV) + sstep(0.40, 0.49, np.abs(U - 0.5)) * sstep(0.3, 0.8, VV)
        c = mix(mid, rgb("#9c7f52"), np.clip(edge, 0, 1) * 0.70)
        return c * np.asarray(tint, np.float32)
    return fn


def ring_axes(centers, i):
    a = centers[max(i - 1, 0)]
    b = centers[min(i + 1, len(centers) - 1)]
    T = (b - a).normalized()          # centres run snout -> tail, so T points toward the tail
    X = V((1, 0, 0))
    up = T.cross(X).normalized()      # dorsal direction
    if up.z < 0:
        up = -up
    return T, X, up


def build_scales(body_ob, centers):
    rnd = random.Random(7)
    mats = [mat_basic(f"PG_Scale{k}", image=uv_texture(f"PG_ScaleTex{k}", scale_tex(t), 32, 64),
                      rough=0.55, spec=0.30)
            for k, t in enumerate(((1.0, 1.0, 1.0), (0.92, 0.90, 0.86), (1.06, 1.02, 0.95)))]
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    # arc-length along the centre line
    cum = [0.0]
    for k in range(1, len(centers)):
        cum.append(cum[-1] + (centers[k] - centers[k - 1]).length)
    cum = np.array(cum)

    def centre_at(s):
        k = int(np.clip(np.searchsorted(cum, s) - 1, 0, len(centers) - 2))
        t = (s - cum[k]) / max(cum[k + 1] - cum[k], 1e-9)
        return centers[k].lerp(centers[k + 1], t), k

    # y of centre line -> zone parameters (row spacing, angular coverage)
    s_head = cum[np.argmin([abs(c.y - 0.455) for c in centers])]
    s_end = cum[np.argmin([abs(c.y + 0.855) for c in centers])]
    s = s_head
    row = 0
    count = 0
    while s < s_end:
        C, k = centre_at(s)
        T, X, up = ring_axes(centers, k)
        y = C.y
        if y > 0.33:                       # head: small scales on the crown only
            spacing, th_max, size = 0.020, 70.0, 0.78
        elif y > 0.25:                     # nape
            spacing, th_max, size = 0.024, 100.0, 0.90
        elif y > -0.30:                    # trunk: down to the flanks, belly bare
            spacing, th_max, size = 0.029, 116.0, 1.0
        else:                              # tail: scaled all round
            spacing, th_max, size = 0.034 - 0.010 * sstep(-0.55, -0.85, y), 180.0, 1.0 - 0.35 * sstep(-0.55, -0.86, y)
        # sample the actual (subdivided) surface around this ring
        ths = np.radians(np.linspace(-th_max, th_max, 73))
        hits = []
        for th in ths:
            dirv = up * math.cos(th) + X * math.sin(th)
            h, nrm = surface_hit(body_ob, C, dirv, 1.0)
            hits.append((h, nrm, th))
        hits = [hh for hh in hits if hh[0] is not None]
        if len(hits) < 4:
            s += spacing
            continue
        arc = [0.0]
        for a_, b_ in zip(hits[:-1], hits[1:]):
            arc.append(arc[-1] + (b_[0] - a_[0]).length)
        total = arc[-1]
        if th_max >= 180.0:
            total *= 1.0
        width = spacing * 1.75 * size
        ncol = max(3, int(round(total / (width * 0.80))))
        offs = 0.5 if (row % 2) else 0.0
        for c in range(ncol + (0 if th_max >= 180.0 else 1)):
            target = (c + offs) / ncol * total if th_max >= 180.0 else (c + offs - 0.25) / ncol * total
            if target < 0 or target > total:
                continue
            m = int(np.clip(np.searchsorted(arc, target) - 1, 0, len(hits) - 2))
            t = (target - arc[m]) / max(arc[m + 1] - arc[m], 1e-9)
            P = hits[m][0].lerp(hits[m + 1][0], t)
            n = hits[m][1].lerp(hits[m + 1][1], t).normalized()
            d = T - n * n.dot(T)              # free edge points back toward the tail
            d.normalize()
            a = n.cross(d).normalized()
            Ls = spacing * 1.95 * size
            Ws = width * (1.0 + 0.05 * (rnd.random() - 0.5))
            root = P - d * (Ls * 0.32) - n * 0.004
            lift = 0.006 + 0.004 * size
            add_scale(bm, uvl, root, d, a, n, Ls, Ws, lift, 0.06, rnd.randrange(3))
            count += 1
        s += spacing
        row += 1
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0028)
    ob = obj_from_bm("PG_Scales", bm, None)
    for m_ in mats:
        ob.data.materials.append(m_)
    return ob, count, mats


def leg_scales(tag, pts, mat):
    """a few overlapping scales down the outer face of a leg"""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    for (P, d, n, L, W) in pts:
        d = (d - n * n.dot(d)).normalized()
        add_scale(bm, uvl, P - d * L * 0.3 - n * 0.006, d, n.cross(d).normalized(), n, L, W, 0.004, 0.20, 0)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0028)
    ob = obj_from_bm(f"PG_LegScales_{tag}", bm, None)
    ob.data.materials.append(mat)
    return ob


def claws(prefix, base, fwd, side, lens, down, radius, mat):
    out = []
    for k, L in enumerate(lens):
        off = side * ((k - (len(lens) - 1) / 2) * radius * 2.1)
        p0 = base + off
        p1 = p0 + fwd * (L * 0.55) + V((0, 0, -down * 0.20))
        p2 = p0 + fwd * (L * 0.78) + V((0, 0, -down))
        p2.z = max(p2.z, 0.003)
        p1.z = max(p1.z, p2.z + 0.004)
        cl = tube(f"{prefix}{k}", [p0, p1, p2], [(radius, radius * 1.15, radius * 0.9), (radius * 0.75,) * 3, (radius * 0.18,) * 3],
                  nseg=8, per_seg=3, subdiv=0)
        cl.ob.data.materials.append(mat)
        out.append(cl.ob)
    return out


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    centers = [V((0, r[0], r[1])) for r in S]
    body = loft("PG_Body", centers, [(r[2], r[3], r[4]) for r in S], nseg=28, subdiv=1)
    paint_part(body, body_colour, 256, 1024)
    set_group(body.ob, spine_chain())
    parts.append(body)

    sc, n_sc, sc_mats = build_scales(body.ob, centers)
    set_group(sc, spine_chain())
    print("SCALES", n_sc)

    m_claw = mat_basic("PG_Claw", color="#a8987c", rough=0.5, spec=0.3)
    leg_parts = []
    for s, tg in ((-1, "L"), (1, "R")):
        fr = tube(f"PG_Fore_{tg}", [V((s * 0.090, 0.215, 0.250)), V((s * 0.140, 0.215, 0.140)),
                                     V((s * 0.150, 0.235, 0.050)), V((s * 0.150, 0.250, 0.024))],
                  [(0.064, 0.064, 0.064), (0.046, 0.048, 0.048), (0.034, 0.034, 0.034), (0.034, 0.024, 0.022)],
                  nseg=14, per_seg=3, up_hint=V((0, 1, 0)))
        paint_part(fr, leg_colour, 64, 128)
        set_group(fr.ob, solid(f"leg_F_{tg}"))
        parts.append(fr)
        for c in claws(f"PG_FClaw{tg}", V((s * 0.150, 0.236, 0.024)), V((0, 1, 0)), V((1, 0, 0)),
                       (0.028, 0.052, 0.064, 0.048, 0.024), 0.030, 0.0072, m_claw):
            set_group(c, solid(f"leg_F_{tg}"))
            parts.append(c)
        hd = tube(f"PG_Hind_{tg}", [V((s * 0.090, -0.175, 0.250)), V((s * 0.150, -0.135, 0.140)),
                                     V((s * 0.158, -0.160, 0.050)), V((s * 0.160, -0.140, 0.022)),
                                     V((s * 0.160, -0.090, 0.018))],
                  [(0.072, 0.074, 0.074), (0.052, 0.054, 0.054), (0.036, 0.036, 0.036), (0.036, 0.024, 0.020),
                   (0.032, 0.018, 0.016)],
                  nseg=14, per_seg=3, up_hint=V((0, 1, 0)))
        paint_part(hd, leg_colour, 64, 128)
        set_group(hd.ob, solid(f"leg_B_{tg}"))
        parts.append(hd)
        for c in claws(f"PG_HClaw{tg}", V((s * 0.160, -0.102, 0.019)), V((0, 1, 0)), V((1, 0, 0)),
                       (0.020, 0.026, 0.028, 0.026, 0.018), 0.012, 0.0062, m_claw):
            set_group(c, solid(f"leg_B_{tg}"))
            parts.append(c)
        # a column of overlapping scales down the outer face of each limb (to the wrist / ankle)
        lp = []
        for leg_ob, path_pts, nrow in ((fr.ob, [V((s * 0.105, 0.215, 0.215)), V((s * 0.140, 0.215, 0.140)),
                                                 V((s * 0.150, 0.232, 0.070))], 4),
                                       (hd.ob, [V((s * 0.110, -0.165, 0.225)), V((s * 0.150, -0.135, 0.140)),
                                                V((s * 0.158, -0.155, 0.070))], 4)):
            for k in range(nrow):
                t = k / (nrow - 1) * 1.7
                i = min(int(t), 1)
                c = path_pts[i].lerp(path_pts[i + 1], t - i)
                dn = (path_pts[i + 1] - path_pts[i]).normalized()
                sides = (-0.32, 0.32) if k % 2 == 0 else (0.0,)
                for side in sides:
                    out = V((s, side, 0)).normalized()
                    h, nrm = surface_hit(leg_ob, c - out * 0.02, out, 0.3)
                    if h is not None:
                        lp.append((h + nrm * 0.001, dn, nrm, 0.058 - 0.006 * k, 0.050 - 0.005 * k))
        ls = leg_scales(tg, lp, sc_mats[0])
        set_group(ls, lambda co, tg=tg: {f"leg_F_{tg}" if co.y > 0 else f"leg_B_{tg}": 1.0})
        leg_parts.append(ls)

    # eyes: small, dark; small rounded ear flaps behind them
    for s in (-1, 1):
        for p in eye(f"PG_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.020, 0.452, 0.172)),
                     V((s * 0.90, 0.30, 0.25)), 0.0105, "#1c1310", pupil="round", lid_hex="#5e4a40", sink=0.45):
            set_group(p, solid("head"))
            parts.append(p)
        hit, nrm = surface_hit(body.ob, V((0, 0.385, 0.200)), V((s * 1.0, -0.1, 0.25)))
        up = V((s * 0.35, -0.35, 0.87)).normalized()
        ac = up.cross(V((s, 0.3, 0))).normalized()
        nn = ac.cross(up).normalized()
        if nn.dot(V((s * 0.3, 1, 0))) < 0:
            nn = -nn
        e = card(f"PG_Ear{s}", hit - up * 0.006, up, ac, nn, 0.026, 0.034, mat_basic(f"PG_EarM{s}", color="#a38878"),
                 profile=lambda x: max(0.15, math.sqrt(max(0.0, 1 - (2 * x - 1) ** 2)) ** 0.8), cup=0.25, thick=0.003, n_len=6)
        set_group(e, solid("head"))
        parts.append(e)
    # nostrils at the snout tip
    hit, nrm = surface_hit(body.ob, V((0, 0.60, 0.114)), V((0, 1, 0.1)))
    nose = ellipsoid("PG_Nose", hit, (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))), (0.011, 0.005, 0.008),
                     mat_basic("PG_NoseM", color="#5d4740", rough=0.4, spec=0.4))
    set_group(nose, solid("head"))
    parts.append(nose)

    parts.append(sc)
    parts.extend(leg_parts)
    mesh_ob, rig, stats = finalize(parts, BONES, "Taiwan_Pangolin", STEM,
                                    style=dict(head=1.45, muzzle=0.84, leg=0.88, leg_thick=1.25, width=1.18, height=1.10, length=0.88, eye=1.35, tris=9000, lift=1.18, vivid=1.2))
    stats["scales"] = n_sc
    previews(STEM, (0, -0.12, 0.22), 1.75,
             closeups=[((0, 0.40, 0.20), 135, 12, 0.42), ((0, 0.32, 0.20), 180, 8, 0.45), ((0, 0.0, 0.30), 70, 35, 0.60)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
