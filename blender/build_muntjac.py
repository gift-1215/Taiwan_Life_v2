"""
Formosan Reeves's muntjac (山羌, Muntiacus reevesi micrurus) v2.

References: Taiwan's smallest deer, body under 1 m; males have short antlers, females only bony
bumps; males have a black line from the inner forehead to each antler base; white belly and
white under the tail, flashed when fleeing (臺北市教育局資源 / 維基百科); males have upper
canine tusks (臺北市立動物園).  Photos: hindquarters higher than the shoulders (hunched),
head carried low and forward, long fur-covered pedicels with short back-curving antlers, large
ears, thin legs, warm reddish-brown coat.
Bone names as v1; neck/head bones lowered to the real head carriage (1 u ~ 0.6 m).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain_of,
                          finalize, previews, catmull)

STEM = "muntjac"
BONES = [
    ("root", (0, 0, 0), (0, 0, 0.18), None, False),
    ("pelvis", (0, -0.28, 0.58), (0, -0.05, 0.56), "root", False),
    ("chest", (0, -0.05, 0.56), (0, 0.28, 0.59), "pelvis", True),
    ("neck", (0, 0.28, 0.59), (0, 0.42, 0.75), "chest", True),
    ("head", (0, 0.42, 0.75), (0, 0.72, 0.72), "neck", True),
    ("tail", (0, -0.50, 0.62), (0, -0.59, 0.56), "pelvis", False),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"leg_F_upper_{_t}", (_s * 0.080, 0.22, 0.52), (_s * 0.080, 0.20, 0.27), "chest", False),
        (f"leg_F_lower_{_t}", (_s * 0.080, 0.20, 0.27), (_s * 0.078, 0.245, 0.02), f"leg_F_upper_{_t}", True),
        (f"leg_B_upper_{_t}", (_s * 0.085, -0.34, 0.55), (_s * 0.082, -0.40, 0.25), "pelvis", False),
        (f"leg_B_lower_{_t}", (_s * 0.082, -0.40, 0.25), (_s * 0.078, -0.33, 0.02), f"leg_B_upper_{_t}", True),
    ]

C_COAT = rgb("#9c6a42")
C_BACK = rgb("#7e5232")
C_BELLY = rgb("#ece4d6")
C_LEG = rgb("#5e3d26")
C_DARK = rgb("#1f1813")
C_FACE = rgb("#a8774e")

BODY = [  # y, z, rx, rtop, rbot -- rump higher than shoulders, low-carried head
    (-0.540, 0.612, 0.048, 0.044, 0.048),
    (-0.470, 0.622, 0.098, 0.086, 0.108),
    (-0.360, 0.618, 0.112, 0.096, 0.130),
    (-0.220, 0.606, 0.106, 0.094, 0.124),
    (-0.050, 0.586, 0.102, 0.090, 0.124),
    (0.100, 0.566, 0.099, 0.085, 0.128),
    (0.220, 0.574, 0.089, 0.080, 0.118),
    (0.310, 0.616, 0.070, 0.066, 0.080),
    (0.380, 0.680, 0.060, 0.058, 0.064),
    (0.440, 0.734, 0.058, 0.058, 0.054),
    (0.500, 0.758, 0.058, 0.058, 0.052),
    (0.565, 0.748, 0.050, 0.046, 0.048),
    (0.625, 0.728, 0.038, 0.034, 0.038),
    (0.675, 0.714, 0.027, 0.026, 0.029),
    (0.708, 0.708, 0.018, 0.018, 0.020),
]


def leg_points(s, front):
    if front:
        pts = [(s * 0.048, 0.222, 0.600), (s * 0.064, 0.196, 0.420), (s * 0.072, 0.196, 0.300),
               (s * 0.072, 0.214, 0.170), (s * 0.072, 0.232, 0.055), (s * 0.072, 0.244, 0.016)]
        rad = [(0.052, 0.054, 0.054), (0.038, 0.042, 0.042), (0.026, 0.028, 0.028), (0.018, 0.019, 0.019),
               (0.015, 0.015, 0.015), (0.015, 0.016, 0.014)]
    else:
        pts = [(s * 0.050, -0.360, 0.640), (s * 0.074, -0.286, 0.460), (s * 0.080, -0.300, 0.380),
               (s * 0.076, -0.400, 0.262), (s * 0.073, -0.372, 0.120), (s * 0.072, -0.346, 0.050),
               (s * 0.072, -0.332, 0.016)]
        rad = [(0.086, 0.090, 0.090), (0.064, 0.066, 0.066), (0.046, 0.046, 0.048), (0.022, 0.022, 0.024),
               (0.016, 0.016, 0.016), (0.015, 0.015, 0.015), (0.015, 0.016, 0.014)]
    return [V(p) for p in pts], rad


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    T = np.arctan2(N[..., 0], N[..., 2])
    col = mix(C_BACK, C_COAT, sstep(0.25, 0.9, np.abs(T)))
    col = mix(col, C_BELLY, sstep(-0.50, -0.80, N[..., 2]) * sstep(0.25, 0.18, y))
    # pale throat
    col = mix(col, rgb("#d9cbb4"), sstep(0.30, 0.36, y) * sstep(0.62, 0.58, y) * sstep(-0.35, -0.75, N[..., 2]) * 0.8)
    head = sstep(0.40, 0.44, y)
    col = mix(col, C_FACE, head * 0.7)
    # forehead: dark 'V' lines from the inner eye corners up to the pedicels, dark crown between
    top = head * sstep(0.10, 0.45, N[..., 2])
    for s in (-1, 1):
        xl = s * (0.012 + 0.22 * np.clip(0.60 - y, 0, 1))     # widens towards the pedicels
        line = 1 - sstep(0.004, 0.0075, np.abs(x - xl))
        col = mix(col, C_DARK, line * top * sstep(0.47, 0.49, y) * sstep(0.61, 0.59, y))
    crown = top * sstep(0.53, 0.50, y) * sstep(0.44, 0.47, y) * (1 - sstep(0.012, 0.022, np.abs(x)))
    col = mix(col, rgb("#5a3a25"), crown * 0.8)
    # preorbital gland slit (dark) in front of / below the eye
    side = sstep(0.3, 0.6, np.abs(N[..., 0]))
    gland = 1 - sstep(0.85, 1.05, np.sqrt(((y - 0.598) / 0.015) ** 2 + ((z - (0.737 - 0.3 * (y - 0.6))) / 0.0045) ** 2))
    col = mix(col, C_DARK, gland * side * head)
    # pale lips / chin, dark nose area
    col = mix(col, rgb("#e6dccb"), head * sstep(0.635, 0.665, y) * sstep(0.712, 0.700, z) * 0.9)
    col = mix(col, rgb("#2a1d15"), sstep(0.694, 0.704, y) * sstep(0.704, 0.712, z))
    return col


def leg_colour(P, N, U, VV, name):
    z = P[..., 2]
    top = 0.42 if 'F' in name else 0.36
    col = mix(C_LEG, C_COAT, sstep(top - 0.12, top + 0.05, z))
    inner = sstep(0.0, -0.6, N[..., 0] * np.sign(P[..., 0]))
    col = mix(col, rgb("#c9b9a0"), inner * sstep(top - 0.05, top + 0.08, z) * 0.6)
    return col


def tail_colour(P, N, U, VV, name):
    return mix(C_BACK, C_BELLY, sstep(0.1, -0.4, N[..., 2]))


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("MJ_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=24, subdiv=1)
    paint_part(body, body_colour, 256, 768)
    set_group(body.ob, chain_of(BONES, ["pelvis", "chest", "neck", "head"], 0.05))
    parts.append(body)

    m_hoof = mat_basic("MJ_Hoof", color="#24201d", rough=0.45, spec=0.35)
    for s, tg in ((-1, "L"), (1, "R")):
        for front in (True, False):
            pts, rad = leg_points(s, front)
            lg = tube(f"MJ_Leg{'F' if front else 'B'}_{tg}", pts, rad, nseg=12, per_seg=3, up_hint=V((0, 1, 0)))
            paint_part(lg, leg_colour, 64, 256)
            names = ([f"leg_F_upper_{tg}", f"leg_F_lower_{tg}"] if front else [f"leg_B_upper_{tg}", f"leg_B_lower_{tg}"])
            set_group(lg.ob, chain_of(BONES, names, 0.04))
            parts.append(lg)
            # split hoof: two dark pointed toes
            fp = pts[-1]
            for k in (-1, 1):
                h = tube(f"MJ_Hoof{tg}{'F' if front else 'B'}{k}",
                         [fp + V((k * 0.0075, -0.010, 0.012)), fp + V((k * 0.0080, 0.006, 0.006)),
                          fp + V((k * 0.0060, 0.022, 0.001))],
                         [(0.0075, 0.010, 0.008), (0.0070, 0.008, 0.007), (0.0025, 0.003, 0.002)],
                         nseg=10, per_seg=2, up_hint=V((0, 0, 1)), subdiv=1)
                h.ob.data.materials.append(m_hoof)
                set_group(h.ob, solid(names[-1]))
                parts.append(h)

    tl = tube("MJ_Tail", [V((0, -0.505, 0.632)), V((0, -0.550, 0.612)), V((0, -0.588, 0.572)), V((0, -0.600, 0.548))],
              [(0.026, 0.016, 0.014), (0.028, 0.016, 0.014), (0.022, 0.013, 0.012), (0.010, 0.008, 0.008)],
              nseg=12, per_seg=2)
    paint_part(tl, tail_colour, 32, 64)
    set_group(tl.ob, solid("tail"))
    parts.append(tl)

    hit, nrm = surface_hit(body.ob, V((0, 0.67, 0.712)), V((0, 1, 0.0)))
    nose = ellipsoid("MJ_Nose", hit + V((0, -0.002, 0.002)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.016, 0.009, 0.011), mat_basic("MJ_NoseMat", color="#1d1714", rough=0.3, spec=0.45))
    set_group(nose, solid("head"))
    parts.append(nose)
    for s in (-1, 1):
        for p in eye(f"MJ_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.022, 0.568, 0.752)),
                     V((s * 0.85, 0.40, 0.25)), 0.019, "#3a2516", pupil="hslit", lid_hex="#120d0a", sink=0.45):
            set_group(p, solid("head"))
            parts.append(p)
    # ears: large, oval, held out to the sides; pale inside
    m_in = mat_basic("MJ_EarIn", image=uv_texture("MJ_EarInTex", lambda U, VV: mix(
        np.zeros(U.shape + (3,), np.float32) + rgb("#e9dfd0"), rgb("#7e5232"), sstep(0.30, 0.46, np.abs(U - 0.5))), 32, 32), rough=0.8)
    m_out = mat_basic("MJ_EarOut", color="#8a5d3a", rough=0.8)
    for s in (-1, 1):
        hit, nrm = surface_hit(body.ob, V((0, 0.47, 0.75)), V((s * 0.85, -0.25, 0.75)))
        up = V((s * 0.85, -0.30, 0.65)).normalized()
        facing = V((s * 0.20, 1.0, 0.35)).normalized()
        acr = up.cross(facing).normalized()
        n_e = acr.cross(up).normalized()
        if n_e.dot(facing) < 0:
            n_e = -n_e
        e = card(f"MJ_Ear{'R' if s > 0 else 'L'}", hit - up * 0.008, up, acr, n_e, 0.082, 0.050, m_in,
                 under=m_out, profile=lambda x: max(0.06, math.sin(math.pi * min(1.0, 0.12 + 0.88 * x)) ** 0.8 * (1 - 0.30 * x)),
                 cup=0.18, thick=0.005, n_len=9)
        set_group(e, solid("head"))
        parts.append(e)
    # male: long fur-covered pedicels + short antlers curving back, a tiny brow tine; small tusks
    m_ped = mat_basic("MJ_Pedicel", color="#7a4f30", rough=0.8)
    m_ant = mat_basic("MJ_Antler", color="#d8c8a6", rough=0.55, spec=0.3)
    for s in (-1, 1):
        base = V((s * 0.022, 0.505, 0.792))
        top = base + V((s * 0.007, -0.030, 0.064))
        ped = tube(f"MJ_Ped{s}", [base - V((0, -0.004, 0.02)), base, top], [0.013, 0.011, 0.009], nseg=10, per_seg=3)
        ped.ob.data.materials.append(m_ped)
        ant = tube(f"MJ_Ant{s}", [top - V((0, 0, 0.004)), top + V((s * 0.003, -0.010, 0.025)),
                                  top + V((0.0, -0.030, 0.042)), top + V((s * -0.006, -0.052, 0.046))],
                   [0.0092, 0.0078, 0.0055, 0.0015], nseg=10, per_seg=3)
        ant.ob.data.materials.append(m_ant)
        tine = tube(f"MJ_Tine{s}", [top + V((0, 0.0, 0.008)), top + V((s * 0.002, 0.012, 0.018))],
                    [0.005, 0.0015], nseg=8, per_seg=2, subdiv=0)
        tine.ob.data.materials.append(m_ant)
        tusk = tube(f"MJ_Tusk{s}", [V((s * 0.018, 0.645, 0.708)), V((s * 0.019, 0.641, 0.690)), V((s * 0.018, 0.645, 0.676))],
                    [0.0035, 0.0028, 0.0008], nseg=8, per_seg=2, subdiv=0)
        tusk.ob.data.materials.append(mat_basic(f"MJ_Tusk{s}M", color="#f1ece0", rough=0.4))
        for p in (ped, ant, tine, tusk):
            set_group(p.ob, solid("head"))
            parts.append(p)

    mesh_ob, rig, stats = finalize(parts, BONES, "Formosan_Muntjac", STEM)
    previews(STEM, (0, 0.05, 0.48), 2.1,
             closeups=[((0, 0.58, 0.76), 140, 10, 0.50), ((0, 0.58, 0.76), 180, 6, 0.42), ((0, 0.55, 0.80), 90, 4, 0.55)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
