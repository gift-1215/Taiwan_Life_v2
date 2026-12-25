"""
Formosan masked palm civet (白鼻心, Paguma larvata taivana) v2.

References: black head with a distinct white stripe from forehead to nose (高雄壽山動物園);
white patches below the eyes and behind the ears, long slender body, short sturdy legs, tail
almost as long as the body with a dark distal part.  Photos: grey-brown body, dark legs, small
rounded ears, long pointed snout, arboreal stance.
Scale/bones identical to v1 (1 u ~ 52 cm; tail ~0.68 u).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain_of,
                          finalize, previews, catmull)

STEM = "civet"
BONES = [
    ("root", (0, 0, 0), (0, 0, 0.15), None, False),
    ("pelvis", (0, -0.28, 0.36), (0, -0.04, 0.37), "root", False),
    ("chest", (0, -0.04, 0.37), (0, 0.28, 0.38), "pelvis", True),
    ("neck", (0, 0.28, 0.38), (0, 0.42, 0.43), "chest", True),
    ("head", (0, 0.42, 0.43), (0, 0.72, 0.42), "neck", True),
    ("tail_1", (0, -0.44, 0.34), (0, -0.64, 0.28), "pelvis", False),
    ("tail_2", (0, -0.64, 0.28), (0.02, -0.88, 0.21), "tail_1", True),
    ("tail_3", (0.02, -0.88, 0.21), (0.02, -1.12, 0.20), "tail_2", True),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"leg_F_upper_{_t}", (_s * 0.095, 0.24, 0.34), (_s * 0.095, 0.25, 0.16), "chest", False),
        (f"leg_F_lower_{_t}", (_s * 0.095, 0.25, 0.16), (_s * 0.095, 0.28, 0.02), f"leg_F_upper_{_t}", True),
        (f"leg_B_upper_{_t}", (_s * 0.10, -0.27, 0.34), (_s * 0.10, -0.33, 0.14), "pelvis", False),
        (f"leg_B_lower_{_t}", (_s * 0.10, -0.33, 0.14), (_s * 0.098, -0.29, 0.02), f"leg_B_upper_{_t}", True),
    ]

C_BODY = rgb("#8e7f6b")
C_BACK = rgb("#7a6b59")
C_BELLY = rgb("#b2a38c")
C_DARK = rgb("#26211e")
C_HEAD = rgb("#1e1b19")
C_WHITE = rgb("#efebe2")

BODY = [  # y, z, rx, rtop, rbot -- long low body, pointed snout
    (-0.455, 0.342, 0.040, 0.036, 0.040),
    (-0.400, 0.350, 0.086, 0.070, 0.084),
    (-0.300, 0.360, 0.097, 0.081, 0.098),
    (-0.150, 0.366, 0.091, 0.080, 0.092),
    (0.000, 0.362, 0.093, 0.080, 0.100),
    (0.140, 0.360, 0.095, 0.080, 0.108),
    (0.250, 0.374, 0.081, 0.074, 0.094),
    (0.335, 0.400, 0.062, 0.060, 0.068),
    (0.425, 0.430, 0.067, 0.071, 0.060),
    (0.490, 0.438, 0.066, 0.067, 0.056),
    (0.550, 0.428, 0.050, 0.049, 0.044),
    (0.610, 0.414, 0.034, 0.031, 0.032),
    (0.665, 0.405, 0.022, 0.021, 0.022),
    (0.700, 0.401, 0.013, 0.013, 0.015),
]

TAIL = [((0, -0.440, 0.344), 0.040), ((0, -0.580, 0.302), 0.036), ((0.010, -0.740, 0.244), 0.033),
        ((0.020, -0.900, 0.212), 0.030), ((0.020, -1.040, 0.206), 0.026), ((0.015, -1.110, 0.214), 0.020),
        ((0.012, -1.128, 0.218), 0.008)]


def leg_points(s, front):
    if front:
        pts = [(s * 0.050, 0.222, 0.380), (s * 0.060, 0.212, 0.270), (s * 0.064, 0.214, 0.190),
               (s * 0.064, 0.236, 0.100), (s * 0.064, 0.252, 0.045), (s * 0.064, 0.262, 0.019),
               (s * 0.064, 0.302, 0.014)]
        rad = [(0.050, 0.052, 0.052), (0.042, 0.044, 0.044), (0.033, 0.034, 0.034), (0.025, 0.025, 0.025),
               (0.021, 0.021, 0.021), (0.026, 0.016, 0.011), (0.024, 0.013, 0.009)]
    else:
        pts = [(s * 0.054, -0.282, 0.372), (s * 0.068, -0.236, 0.278), (s * 0.074, -0.214, 0.226),
               (s * 0.072, -0.272, 0.170), (s * 0.070, -0.320, 0.120), (s * 0.068, -0.306, 0.060),
               (s * 0.068, -0.292, 0.024), (s * 0.068, -0.270, 0.016), (s * 0.068, -0.232, 0.013)]
        rad = [(0.064, 0.066, 0.066), (0.058, 0.060, 0.060), (0.046, 0.046, 0.046), (0.032, 0.032, 0.032),
               (0.024, 0.024, 0.025), (0.021, 0.021, 0.021), (0.022, 0.020, 0.016), (0.027, 0.016, 0.011),
               (0.025, 0.013, 0.009)]
    return [V(p) for p in pts], rad


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    T = np.arctan2(N[..., 0], N[..., 2])
    col = mix(C_BACK, C_BODY, sstep(0.5, 1.4, np.abs(T)))
    col = mix(col, C_BELLY, sstep(-0.45, -0.85, N[..., 2]) * sstep(0.26, 0.20, y) * 0.8)
    # darker shoulders/neck grading into the black head
    col = mix(col, C_DARK, sstep(0.22, 0.36, y) * 0.55)
    head = sstep(0.36, 0.42, y)
    col = mix(col, C_HEAD, head)
    # white facial stripe: forehead (between the ears) to the nose tip
    top = sstep(0.15, 0.45, N[..., 2])
    w = 0.012 - 0.006 * sstep(0.45, 0.70, y)
    stripe = (1 - sstep(w * 0.75, w * 1.15, np.abs(x))) * top * sstep(0.405, 0.43, y)
    col = mix(col, C_WHITE, stripe)
    # white patch below each eye, a small one above it, and one behind/below each ear
    side = sstep(0.25, 0.55, np.abs(N[..., 0]))
    # cheek patch under the eye, slanting back-down; thin brow mark above the eye
    yy, zz = y - 0.570, z - 0.404
    a = math.radians(-22)
    yr, zr = yy * math.cos(a) - zz * math.sin(a), yy * math.sin(a) + zz * math.cos(a)
    cheek = 1 - sstep(0.85, 1.05, np.sqrt((yr / 0.030) ** 2 + (zr / 0.012) ** 2))
    brow = 1 - sstep(0.85, 1.05, np.sqrt(((y - 0.546) / 0.012) ** 2 + ((z - 0.452) / 0.005) ** 2))
    col = mix(col, C_WHITE, np.clip(cheek + brow, 0, 1) * side * head * (np.abs(x) > 0.010))
    # greyish patch on the side of the neck below the ear (soft edged)
    neckp = 1 - sstep(0.6, 1.1, np.sqrt(((y - 0.420) / 0.032) ** 2 + ((z - 0.398) / 0.026) ** 2))
    col = mix(col, rgb("#cfc8bb"), neckp * side * 0.85)
    # whitish chin
    chin = head * sstep(-0.55, -0.85, N[..., 2]) * sstep(0.52, 0.60, y)
    col = mix(col, rgb("#c9c2b6"), chin * 0.7)
    return col


def leg_colour(P, N, U, VV, name):
    z = P[..., 2]
    top = 0.30 if 'F' in name else 0.26
    return mix(C_DARK, mix(C_BODY, C_BACK, 0.4), sstep(top - 0.10, top + 0.02, z))


def tail_colour(P, N, U, VV, name):
    y = P[..., 1]
    t = (-0.44 - y) / 0.69
    T = np.arctan2(N[..., 0], N[..., 2])
    col = mix(C_BACK, C_BODY, sstep(0.6, 1.6, np.abs(T)))
    return mix(col, C_DARK, sstep(0.30, 0.55, t))


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("CV_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=24, subdiv=1)
    paint_part(body, body_colour, 256, 768)
    set_group(body.ob, chain_of(BONES, ["pelvis", "chest", "neck", "head"], 0.05))
    parts.append(body)
    for s, tg in ((-1, "L"), (1, "R")):
        for front in (True, False):
            pts, rad = leg_points(s, front)
            lg = tube(f"CV_Leg{'F' if front else 'B'}_{tg}", pts, rad, nseg=14, per_seg=3, up_hint=V((0, 1, 0)))
            paint_part(lg, leg_colour, 64, 256)
            names = ([f"leg_F_upper_{tg}", f"leg_F_lower_{tg}"] if front else [f"leg_B_upper_{tg}", f"leg_B_lower_{tg}"])
            set_group(lg.ob, chain_of(BONES, names, 0.03))
            parts.append(lg)
    tl = tube("CV_Tail", [V(p) for p, _ in TAIL], [r for _, r in TAIL], nseg=14, per_seg=3)
    paint_part(tl, tail_colour, 64, 512)
    set_group(tl.ob, chain_of(BONES, ["tail_1", "tail_2", "tail_3"], 0.05))
    parts.append(tl)

    head_c = V((0, 0.48, 0.428))
    hit, nrm = surface_hit(body.ob, V((0, 0.64, 0.405)), V((0, 1, 0.02)))
    nose = ellipsoid("CV_Nose", hit + V((0, 0.002, 0.002)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.014, 0.010, 0.011), mat_basic("CV_NoseMat", color="#2a2422", rough=0.35, spec=0.4))
    set_group(nose, solid("head"))
    parts.append(nose)
    for s in (-1, 1):
        for p in eye(f"CV_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.024, 0.552, 0.432)),
                     V((s * 0.72, 0.62, 0.22)), 0.0165, "#5a3416", pupil="round", lid_hex="#0f0d0c", sink=0.5):
            set_group(p, solid("head"))
            parts.append(p)
    m_in = mat_basic("CV_EarIn", image=uv_texture("CV_EarInTex", lambda U, VV: mix(
        np.zeros(U.shape + (3,), np.float32) + rgb("#6b5c52"), rgb("#2b2522"), sstep(0.30, 0.46, np.abs(U - 0.5))), 32, 32), rough=0.8)
    m_out = mat_basic("CV_EarOut", color="#24201d", rough=0.8)
    for s in (-1, 1):
        hit, nrm = surface_hit(body.ob, head_c, V((s * 0.70, -0.25, 1.0)))
        up = V((s * 0.50, -0.20, 1.0)).normalized()
        facing = V((s * 0.45, 1.0, 0.0)).normalized()
        acr = up.cross(facing).normalized()
        n_e = acr.cross(up).normalized()
        if n_e.dot(facing) < 0:
            n_e = -n_e
        e = card(f"CV_Ear{'R' if s > 0 else 'L'}", hit - up * 0.010, up, acr, n_e, 0.046, 0.052, m_in,
                 under=m_out, profile=lambda x: max(0.18, (1 - x ** 2.4) ** 0.5), cup=0.12, thick=0.006, n_len=7)
        set_group(e, solid("head"))
        parts.append(e)

    mesh_ob, rig, stats = finalize(parts, BONES, "Taiwan_Civet", STEM,
                                    style=dict(head=1.55, muzzle=0.76, leg=0.78, leg_thick=1.35, width=1.28, height=1.14, length=0.84, neck=0.78, neck_thick=1.35, eye=1.05, tris=2800, lift=1.16, vivid=1.2, join=0.2))
    previews(STEM, (0, -0.20, 0.30), 2.25,
             closeups=[((0, 0.56, 0.42), 150, 8, 0.40), ((0, 0.56, 0.42), 180, 4, 0.32), ((0, 0.50, 0.44), 90, 4, 0.42)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
