"""
Formosan black bear (臺灣黑熊, Ursus thibetanus formosanus) v2.

References: sturdy build, round head, short neck, small eyes, long snout (Wikipedia); big round
ears, dog-like muzzle, V-shaped chest mark like a crescent moon (高雄壽山動物園); coarse black fur
with a white V on the chest (臺北市立動物園).  Photos: shaggy neck ruff, light-brown muzzle, long
front claws, plantigrade feet, level back, tiny tail.
Scale/bones identical to v1 (1 u ~ 0.9 m).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain_of,
                          finalize, previews, catmull, frame_from)

STEM = "bear"
BONES = [
    ("root", (0, 0, 0), (0, 0, 0.2), None, False),
    ("pelvis", (0, -0.34, 0.60), (0, -0.05, 0.63), "root", False),
    ("spine_mid", (0, -0.05, 0.63), (0, 0.24, 0.68), "pelvis", True),
    ("chest", (0, 0.24, 0.68), (0, 0.48, 0.71), "spine_mid", True),
    ("neck", (0, 0.48, 0.71), (0, 0.60, 0.76), "chest", True),
    ("head", (0, 0.60, 0.76), (0, 0.92, 0.70), "neck", True),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"leg_F_upper_{_t}", (_s * 0.21, 0.31, 0.58), (_s * 0.21, 0.32, 0.28), "chest", False),
        (f"leg_F_lower_{_t}", (_s * 0.21, 0.32, 0.28), (_s * 0.21, 0.36, 0.04), f"leg_F_upper_{_t}", True),
        (f"leg_B_upper_{_t}", (_s * 0.22, -0.32, 0.56), (_s * 0.22, -0.38, 0.24), "pelvis", False),
        (f"leg_B_lower_{_t}", (_s * 0.22, -0.38, 0.24), (_s * 0.22, -0.34, 0.04), f"leg_B_upper_{_t}", True),
    ]

C_FUR = rgb("#1b1b1e")
C_FUR_HI = rgb("#2b2a2e")
C_MUZZLE = rgb("#a27c55")
C_V = rgb("#efe6cf")

BODY = [  # y, z, rx, rtop, rbot -- heavy body, ruffed neck, round head, long dog-like snout
    (-0.665, 0.620, 0.090, 0.090, 0.090),
    (-0.600, 0.632, 0.200, 0.170, 0.200),
    (-0.450, 0.642, 0.262, 0.212, 0.272),
    (-0.250, 0.636, 0.272, 0.220, 0.282),
    (-0.050, 0.642, 0.280, 0.222, 0.300),
    (0.150, 0.660, 0.282, 0.222, 0.312),
    (0.320, 0.690, 0.272, 0.214, 0.302),
    (0.460, 0.728, 0.228, 0.190, 0.252),
    (0.560, 0.760, 0.190, 0.168, 0.186),
    (0.645, 0.776, 0.180, 0.166, 0.150),
    (0.722, 0.766, 0.174, 0.152, 0.132),
    (0.802, 0.734, 0.126, 0.108, 0.108),
    (0.870, 0.704, 0.074, 0.066, 0.072),
    (0.940, 0.688, 0.056, 0.051, 0.056),
    (0.990, 0.680, 0.036, 0.034, 0.040),
]


def leg_points(s, front):
    if front:
        pts = [(s * 0.120, 0.330, 0.760), (s * 0.165, 0.322, 0.520), (s * 0.182, 0.302, 0.340),
               (s * 0.184, 0.330, 0.180), (s * 0.184, 0.350, 0.075), (s * 0.184, 0.378, 0.034),
               (s * 0.184, 0.452, 0.026)]
        rad = [(0.150, 0.150, 0.150), (0.122, 0.124, 0.124), (0.094, 0.094, 0.096), (0.078, 0.080, 0.080),
               (0.068, 0.068, 0.068), (0.078, 0.050, 0.036), (0.072, 0.040, 0.026)]
    else:
        pts = [(s * 0.120, -0.400, 0.720), (s * 0.172, -0.362, 0.470), (s * 0.190, -0.300, 0.320),
               (s * 0.190, -0.358, 0.182), (s * 0.190, -0.380, 0.075), (s * 0.190, -0.360, 0.032),
               (s * 0.190, -0.240, 0.026)]
        rad = [(0.175, 0.178, 0.178), (0.142, 0.146, 0.146), (0.102, 0.102, 0.104), (0.082, 0.082, 0.084),
               (0.072, 0.072, 0.072), (0.078, 0.046, 0.032), (0.072, 0.040, 0.026)]
    return [V(p) for p in pts], rad


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    col = mix(C_FUR, C_FUR_HI, sstep(0.3, 0.9, N[..., 2]) * 0.6)
    # light-brown muzzle (below and in front of the eyes)
    muzzle = sstep(0.835, 0.875, y) + sstep(0.80, 0.84, y) * sstep(0.72, 0.70, z) * sstep(-0.1, -0.5, N[..., 2])
    col = mix(col, C_MUZZLE, np.clip(muzzle, 0, 1))
    col = mix(col, rgb("#2a211b"), sstep(0.965, 0.985, y) * 0.8)        # darker tip around the nose
    # the white crescent/V: apex low on the chest, arms rising forward-outward up the sides of the
    # neck (on this loft the chest 'front' is the underside of the rings, so mark it there)
    under = sstep(-0.05, -0.40, N[..., 2])
    ax = np.abs(x)
    yl = 0.415 + 0.62 * ax
    half = 0.040 - 0.012 * sstep(0.0, 0.17, ax)          # thick at the apex, tapering arms
    band = 1 - sstep(half * 0.80, half * 1.15, np.abs(y - yl))
    v = band * under * sstep(0.20, 0.17, ax) * sstep(0.36, 0.39, y) * sstep(0.58, 0.55, y)
    col = mix(col, C_V, v)
    return col


def leg_colour(P, N, U, VV, name):
    return mix(C_FUR, C_FUR_HI, sstep(0.3, 0.9, N[..., 2]) * 0.5)


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)

    def shag(i, a, x, z):
        # slight scalloping of the neck ruff and shoulders so the silhouette isn't a sausage
        y = S[min(i, len(S) - 1)][0]
        k = math.exp(-((y - 0.48) / 0.10) ** 2) * 0.05
        return x * (1 + k * (0.6 + 0.4 * math.cos(9 * a))), z * (1 + k * 0.6)

    body = loft("BR_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=28,
                ring_fn=shag, subdiv=1)
    paint_part(body, body_colour, 256, 768)
    set_group(body.ob, chain_of(BONES, ["pelvis", "spine_mid", "chest", "neck", "head"], 0.07))
    parts.append(body)
    m_claw = mat_basic("BR_Claw", color="#6b6258", rough=0.45, spec=0.35)
    for s, tg in ((-1, "L"), (1, "R")):
        for front in (True, False):
            pts, rad = leg_points(s, front)
            lg = tube(f"BR_Leg{'F' if front else 'B'}_{tg}", pts, rad, nseg=16, per_seg=3, up_hint=V((0, 1, 0)))
            paint_part(lg, leg_colour, 64, 128)
            names = ([f"leg_F_upper_{tg}", f"leg_F_lower_{tg}"] if front else [f"leg_B_upper_{tg}", f"leg_B_lower_{tg}"])
            set_group(lg.ob, chain_of(BONES, names, 0.05))
            parts.append(lg)
            # five claws, long and curved on the front paws
            tip_y = pts[-1].y - 0.012
            for k in range(5):
                xo = s * 0.184 + (k - 2) * 0.030
                L = 0.058 if front else 0.034
                base = V((xo, tip_y - 0.012, 0.030))
                cl = tube(f"BR_Claw{tg}{'F' if front else 'B'}{k}",
                          [base, base + V((0, L * 0.6, -0.004)), base + V((0, L, -0.024))],
                          [0.014, 0.010, 0.003], nseg=8, per_seg=2, subdiv=0)
                cl.ob.data.materials.append(m_claw)
                set_group(cl.ob, solid(names[-1]))
                parts.append(cl)
    tail = ellipsoid("BR_Tail", V((0, -0.665, 0.66)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.045, 0.05, 0.05), mat_basic("BR_TailMat", color="#1b1b1e", rough=0.85))
    set_group(tail, solid("pelvis"))
    parts.append(tail)

    hit, nrm = surface_hit(body.ob, V((0, 0.93, 0.69)), V((0, 1, 0.05)))
    nose = ellipsoid("BR_Nose", hit + V((0, -0.004, 0.004)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.040, 0.024, 0.026), mat_basic("BR_NoseMat", color="#121214", rough=0.32, spec=0.45))
    set_group(nose, solid("head"))
    parts.append(nose)
    for s in (-1, 1):
        for p in eye(f"BR_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.06, 0.79, 0.765)),
                     V((s * 0.55, 0.80, 0.22)), 0.021, "#3d2817", pupil="round", lid_hex="#0d0d0e", sink=0.55):
            set_group(p, solid("head"))
            parts.append(p)
    m_in = mat_basic("BR_EarIn", color="#2c2926", rough=0.85)
    m_out = mat_basic("BR_EarOut", color="#1b1b1e", rough=0.85)
    for s in (-1, 1):
        hit, nrm = surface_hit(body.ob, V((0, 0.67, 0.77)), V((s * 0.78, -0.08, 0.80)))
        up = V((s * 0.62, -0.10, 1.0)).normalized()
        facing = V((s * 0.30, 1.0, 0.05)).normalized()
        acr = up.cross(facing).normalized()
        n_e = acr.cross(up).normalized()
        if n_e.dot(facing) < 0:
            n_e = -n_e
        e = card(f"BR_Ear{'R' if s > 0 else 'L'}", hit - up * 0.035, up, acr, n_e, 0.140, 0.150, m_in,
                 under=m_out, profile=lambda x: max(0.06, math.sqrt(max(0.0, 1 - ((x - 0.42) / 0.58) ** 2))),
                 cup=0.14, thick=0.02, n_len=10)
        set_group(e, solid("head"))
        parts.append(e)

    mesh_ob, rig, stats = finalize(parts, BONES, "Formosan_BlackBear", STEM,
                                    style=dict(head=1.46, muzzle=0.8, leg=0.7, leg_thick=1.18, width=1.22, height=1.1, length=0.86, neck=0.85, neck_thick=1.15, eye=1.15, tris=2800, lift=1.12, vivid=1.1, floor="#1f1b18", join=0.32))
    previews(STEM, (0, 0.15, 0.50), 2.5,
             closeups=[((0, 0.80, 0.72), 150, 8, 0.80), ((0, 0.62, 0.50), 180, 4, 1.0), ((0, 0.40, 0.08), 120, 10, 0.55)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
