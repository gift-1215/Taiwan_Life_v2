"""
Taipei tree frog (臺北樹蛙, Zhangixalus taipeianus) v2.

References: AmphibiaWeb (Liang & Wang 1978; Chou et al. 2007): males 35-45 mm, females 45-55 mm
SVL; dorsum green (can turn dark brown); ventral colour yellow, abdomen yellowish white;
inner thighs with some dark brown spots; front and back faces of the thighs yellow; iris
yellow; green supratympanic fold.  Webbing on all four feet and large discs on all toes
(Wikipedia); museum record: hind feet fully webbed, belly yellowish white.
Photos: crouched sitting pose, broad flat head with big bulging eyes, hind legs folded
alongside the body with feet flat, fingers splayed with round discs.
Bones as v1 (1 u ~ 7.4 cm).
"""
import math
import os
import sys

import bpy  # noqa: F401
import bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, ellipsoid,  # noqa: E402
                          paint_part, eye, surface_hit, set_group, solid, chain_of, obj_from_bm,
                          finalize, previews, catmull)

STEM = "frog"
BONES = [
    ("Root", (0, -0.05, 0.15), (0, 0.18, 0.19), None, False),
    ("Head", (0, 0.18, 0.19), (0, 0.38, 0.21), "Root", True),
    ("Leg_FL", (-0.18, 0.19, 0.18), (-0.16, 0.27, 0.02), "Root", False),
    ("Leg_FR", (0.18, 0.19, 0.18), (0.16, 0.27, 0.02), "Root", False),
    ("Leg_BL", (-0.22, -0.15, 0.15), (-0.21, 0.02, 0.02), "Root", False),
    ("Leg_BR", (0.22, -0.15, 0.15), (0.21, 0.02, 0.02), "Root", False),
]

C_GREEN = rgb("#4f9a34")
C_GREEN_D = rgb("#3f8229")
C_YELLOW = rgb("#d9c257")
C_BELLY = rgb("#efe8c4")
C_WEB = rgb("#d8c25a")

BODY = [  # y, z, rx, rtop, rbot -- squat sitting pose: belly near the ground, sacral hump, flat head
    (-0.262, 0.100, 0.025, 0.020, 0.020),
    (-0.235, 0.118, 0.068, 0.056, 0.056),
    (-0.180, 0.126, 0.108, 0.076, 0.078),
    (-0.100, 0.138, 0.114, 0.098, 0.100),
    (0.020, 0.146, 0.118, 0.104, 0.106),
    (0.130, 0.160, 0.142, 0.096, 0.098),
    (0.220, 0.184, 0.142, 0.078, 0.082),
    (0.300, 0.199, 0.115, 0.057, 0.060),
    (0.360, 0.204, 0.088, 0.043, 0.046),
    (0.405, 0.204, 0.057, 0.030, 0.032),
    (0.430, 0.203, 0.024, 0.014, 0.016),
]


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    col = mix(C_GREEN, C_GREEN_D, sstep(0.6, 1.0, N[..., 2]) * 0.4)
    side = sstep(0.05, -0.45, N[..., 2])
    col = mix(col, C_YELLOW, side)
    col = mix(col, C_BELLY, sstep(-0.45, -0.85, N[..., 2]) * sstep(0.20, 0.10, y))
    # green supratympanic fold continues the dorsal green behind the eye; tympanum slightly brown
    for s in (-1, 1):
        d = np.sqrt((x - s * 0.132) ** 2 / 0.020 ** 2 + (y - 0.160) ** 2 / 0.018 ** 2 + (z - 0.180) ** 2 / 0.018 ** 2)
        col = mix(col, rgb("#5f8634"), (1 - sstep(0.8, 1.05, d)) * 0.55)
    # pale upper lip / jaw edge
    lip = sstep(0.24, 0.30, y) * (1 - sstep(0.010, 0.020, np.abs(N[..., 2] + 0.05)))
    col = mix(col, rgb("#e9df9c"), lip * 0.6)
    return col


def leg_colour(P, N, U, VV, name):
    col = mix(C_YELLOW, C_GREEN, sstep(0.05, 0.45, N[..., 2]))
    under = sstep(-0.2, -0.7, N[..., 2])
    col = mix(col, C_BELLY, under * 0.6)
    if "Thigh" in name:
        # some dark brown spots on the inner/under thigh
        for k, (yy, zz) in enumerate(((-0.12, 0.09), (-0.07, 0.08), (-0.03, 0.075), (-0.15, 0.11))):
            d = np.sqrt((P[..., 1] - yy) ** 2 + (P[..., 2] - zz) ** 2) / 0.010
            col = mix(col, rgb("#5a4024"), (1 - sstep(0.7, 1.1, d)) * under)
    return col


def foot(prefix, base, fwd, out, angles, lengths, disk_r, web_to, mats):
    """toes as thin tubes with round adhesive discs; webbing as a scalloped sheet between them"""
    m_toe, m_disk, m_web = mats
    parts, tips = [], []
    up = V((0, 0, 1))
    for k, (ang, L) in enumerate(zip(angles, lengths)):
        a = math.radians(ang)
        d = (fwd * math.cos(a) + out * math.sin(a)).normalized()
        p0 = base
        p1 = base + d * (L * 0.5) + up * 0.004
        p2 = base + d * L + up * 0.002
        t = tube(f"{prefix}T{k}", [p0, p1, p2], [(0.0105, 0.0080, 0.0070), (0.0080, 0.0062, 0.0055), (0.0068,) * 3],
                 nseg=8, per_seg=2, subdiv=0)
        t.ob.data.materials.append(m_toe)
        disk = ellipsoid(f"{prefix}D{k}", p2 + d * disk_r * 0.6, (d, up.cross(d).normalized(), up),
                         (disk_r, disk_r * 0.95, disk_r * 0.45), m_disk, seg=12, rings=6)
        parts += [t.ob, disk]
        tips.append((p0, d, L))
    if web_to > 0:
        bm = bmesh.new()
        for (p0, d0, L0), (p1_, d1, L1) in zip(tips[:-1], tips[1:]):
            rows = 4
            prev = None
            for r in range(rows + 1):
                f = web_to * r / rows
                a = p0 + d0 * (L0 * f) + up * 0.006
                b = p1_ + d1 * (L1 * f) + up * 0.006
                # scalloped free edge: the middle of the last row is pulled back toward the base
                pull = 0.40 if r == rows else 0.0
                m = (a + b) * 0.5
                m = m.lerp(p0.lerp(p1_, 0.5), pull)
                row = [bm.verts.new(a), bm.verts.new(m), bm.verts.new(b)]
                if prev is not None:
                    for j in range(2):
                        bm.faces.new((prev[j], prev[j + 1], row[j + 1], row[j]))
                prev = row
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        for f_ in bm.faces:
            f_.normal_update()
            if f_.normal.z < 0:
                f_.normal_flip()
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.004)
        web = obj_from_bm(f"{prefix}Web", bm, m_web)
        parts.append(web)
    return parts


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("FR_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=24, subdiv=1)
    paint_part(body, body_colour, 256, 512)
    set_group(body.ob, chain_of(BONES, ["Root", "Head"], 0.06))
    parts.append(body)

    m_toe = mat_basic("FR_Toe", color="#cdb653", rough=0.45, spec=0.35)
    m_disk = mat_basic("FR_Disk", color="#dccb78", rough=0.35, spec=0.45)
    m_web = mat_basic("FR_Web", color="#b39535", rough=0.5, spec=0.3)
    for s, tg in ((-1, "L"), (1, "R")):
        out = V((s, 0, 0))
        # hind leg folded alongside the body: thick thigh forward, shank back, foot flat pointing forward
        th = tube(f"FR_Thigh_{tg}", [V((s * 0.030, -0.262, 0.106)), V((s * 0.040, -0.248, 0.105)), V((s * 0.065, -0.205, 0.100)),
                                      V((s * 0.150, -0.115, 0.086)), V((s * 0.212, -0.025, 0.066)), V((s * 0.226, -0.003, 0.062)), V((s * 0.231, 0.006, 0.060))],
                  [(0.012, 0.012, 0.012), (0.042, 0.041, 0.041), (0.064, 0.062, 0.062), (0.056, 0.052, 0.052), (0.036, 0.034, 0.034), (0.026, 0.025, 0.025), (0.010, 0.010, 0.010)], nseg=14, per_seg=4)
        paint_part(th, leg_colour, 64, 128)
        sh = tube(f"FR_Shank_{tg}", [V((s * 0.219, 0.009, 0.066)), V((s * 0.220, 0.000, 0.065)), V((s * 0.223, -0.022, 0.064)), V((s * 0.240, -0.115, 0.050)),
                                      V((s * 0.231, -0.200, 0.034)), V((s * 0.2285, -0.218, 0.031)), V((s * 0.227, -0.226, 0.030))],
                  [(0.010, 0.010, 0.010), (0.025, 0.024, 0.024), (0.035, 0.033, 0.033), (0.034, 0.029, 0.029), (0.023, 0.022, 0.022), (0.017, 0.016, 0.016), (0.007, 0.007, 0.007)], nseg=12, per_seg=4)
        paint_part(sh, leg_colour, 64, 128)
        ta = tube(f"FR_Tarsus_{tg}", [V((s * 0.2255, -0.222, 0.030)), V((s * 0.227, -0.208, 0.028)), V((s * 0.234, -0.165, 0.018)),
                                       V((s * 0.240, -0.112, 0.013))],
                  [(0.008, 0.007, 0.007), (0.020, 0.017, 0.017), (0.018, 0.013, 0.012), (0.016, 0.010, 0.009)], nseg=10, per_seg=3)
        paint_part(ta, leg_colour, 32, 64)
        for p in (th, sh, ta):
            set_group(p.ob, solid(f"Leg_B{tg}"))
            parts.append(p)
        for p in foot(f"FR_Hf{tg}", V((s * 0.240, -0.114, 0.011)), V((0, 1, 0)), out,
                      [-24, -7, 10, 27, 46], [0.040, 0.058, 0.078, 0.095, 0.072], 0.0165, 0.86,
                      (m_toe, m_disk, m_web)):
            set_group(p, solid(f"Leg_B{tg}"))
            parts.append(p)
        # short fore leg: elbow out, hand flat under the head
        fa = tube(f"FR_Arm_{tg}", [V((s * 0.080, 0.125, 0.105)), V((s * 0.150, 0.150, 0.062)),
                                    V((s * 0.160, 0.200, 0.035)), V((s * 0.165, 0.222, 0.016))],
                  [(0.034, 0.032, 0.032), (0.025, 0.023, 0.023), (0.020, 0.018, 0.018), (0.016, 0.011, 0.010)],
                  nseg=12, per_seg=3, up_hint=V((0, 1, 0)))
        paint_part(fa, leg_colour, 64, 128)
        set_group(fa.ob, solid(f"Leg_F{tg}"))
        parts.append(fa)
        for p in foot(f"FR_Ff{tg}", V((s * 0.166, 0.226, 0.010)), V((0, 1, 0)), out,
                      [-36, -11, 14, 40], [0.034, 0.046, 0.056, 0.046], 0.0145, 0.45,
                      (m_toe, m_disk, m_web)):
            set_group(p, solid(f"Leg_F{tg}"))
            parts.append(p)

    # big bulging eyes on the top-sides of the head; yellow iris, horizontal pupil, green lids
    for s in (-1, 1):
        for p in eye(f"FR_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.075, 0.238, 0.210)),
                     V((s * 0.55, 0.25, 0.80)), 0.045, "#d6b032", pupil="hslit", lid_hex="#3f7f2a", sink=0.06):
            set_group(p, solid("Head"))
            parts.append(p)
    # nostrils
    for s in (-1, 1):
        hit, nrm = surface_hit(body.ob, V((s * 0.018, 0.395, 0.206)), V((s * 0.3, 0.6, 0.75)))
        if hit is not None:
            n_ = ellipsoid(f"FR_Nostril{s}", hit, (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))), (0.004, 0.003, 0.002),
                           mat_basic(f"FR_NostrilM{s}", color="#2b3a1c"), seg=8, rings=4)
            set_group(n_, solid("Head"))
            parts.append(n_)

    mesh_ob, rig, stats = finalize(parts, BONES, "TaipeiTreeFrog", STEM,
                                    style=dict(head=1.0, muzzle=1.0, leg=1.0, leg_thick=1.15, width=1.06, height=1.06, length=0.94, eye=1.0, tris=2600, lift=1.10, vivid=1.12))
    previews(STEM, (0, 0.06, 0.12), 0.90,
             closeups=[((0, 0.24, 0.18), 140, 18, 0.36), ((0, 0.20, 0.14), 180, 10, 0.50), ((0.22, -0.05, 0.03), 60, 55, 0.36)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
