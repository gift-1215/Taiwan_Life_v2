"""
Taiwan leopard cat (石虎, Prionailurus bengalensis chinensis) v2.

References used for proportions / markings:
  * head-body 55-65 cm, tail 27-30 cm, weight 3-6 kg; black ear backs with a white spot; two white
    lines running up from the inner eye corners; dark blotches on body, legs and tail
    (農業部特生中心 / 臺北市立動物園 石虎小檔案).
  * photos: slender, long-legged cat; on the back the spots run together into rows/lines; dark
    stripes on the nape; pale cheeks/chin with two dark cheek lines; tail fairly thick, ringed
    near the end with a dark tip.
Scale: 1 model unit ~ 57 cm (head-body ~1.04 u, tail ~0.53 u), same footprint as v1 so the game's
MODEL_SCALES / colliders stay valid.  Bones identical to v1.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain_of,
                          finalize, previews, catmull)

STEM = "leopardcat"

BONES = [
    ("root", (0, 0, 0), (0, 0, 0.15), None, False),
    ("pelvis", (0, -0.25, 0.44), (0, -0.07, 0.445), "root", False),
    ("spine_mid", (0, -0.07, 0.445), (0, 0.14, 0.455), "pelvis", True),
    ("chest", (0, 0.14, 0.455), (0, 0.34, 0.50), "spine_mid", True),
    ("neck", (0, 0.34, 0.50), (0, 0.43, 0.57), "chest", True),
    ("head", (0, 0.43, 0.57), (0, 0.61, 0.58), "neck", True),
    ("tail_1", (0, -0.40, 0.42), (0.01, -0.54, 0.36), "pelvis", False),
    ("tail_2", (0.01, -0.54, 0.36), (0.03, -0.69, 0.28), "tail_1", True),
    ("tail_3", (0.03, -0.69, 0.28), (0.04, -0.83, 0.27), "tail_2", True),
    ("tail_4", (0.04, -0.83, 0.27), (0.01, -0.96, 0.32), "tail_3", True),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"leg_F_upper_{_t}", (_s * 0.088, 0.21, 0.42), (_s * 0.092, 0.20, 0.24), "chest", False),
        (f"leg_F_lower_{_t}", (_s * 0.092, 0.20, 0.24), (_s * 0.086, 0.225, 0.04), f"leg_F_upper_{_t}", True),
        (f"paw_F_{_t}", (_s * 0.086, 0.225, 0.04), (_s * 0.086, 0.28, 0.01), f"leg_F_lower_{_t}", True),
        (f"leg_B_upper_{_t}", (_s * 0.094, -0.24, 0.42), (_s * 0.094, -0.30, 0.17), "pelvis", False),
        (f"leg_B_lower_{_t}", (_s * 0.094, -0.30, 0.17), (_s * 0.092, -0.285, 0.04), f"leg_B_upper_{_t}", True),
        (f"paw_B_{_t}", (_s * 0.092, -0.285, 0.04), (_s * 0.092, -0.23, 0.01), f"leg_B_lower_{_t}", True),
    ]

# colours (sRGB)
C_BASE = rgb("#b59a68")      # 灰褐～土黃
C_BACK = rgb("#a2865a")
C_BELLY = rgb("#efe6d3")
C_SPOT = rgb("#2b1f17")
C_FACE = rgb("#b09470")
C_WHITE = rgb("#f2ece0")

BODY = [  # y, z, rx, rtop, rbot  (tail base -> nose); deep chest, short neck, round head
    (-0.425, 0.432, 0.036, 0.032, 0.034),
    (-0.375, 0.442, 0.084, 0.072, 0.088),
    (-0.285, 0.446, 0.097, 0.085, 0.114),
    (-0.150, 0.441, 0.089, 0.080, 0.100),
    (0.010, 0.441, 0.097, 0.085, 0.124),
    (0.150, 0.451, 0.099, 0.088, 0.146),
    (0.250, 0.472, 0.089, 0.085, 0.130),
    (0.330, 0.512, 0.070, 0.070, 0.088),
    (0.400, 0.556, 0.074, 0.074, 0.074),
    (0.460, 0.580, 0.080, 0.072, 0.066),
    (0.515, 0.582, 0.071, 0.060, 0.058),
    (0.560, 0.566, 0.045, 0.038, 0.046),
    (0.592, 0.556, 0.025, 0.022, 0.030),
]


def leg_points(s, front):
    """Legs sit UNDER the body (elbows tucked), not bolted on the sides."""
    if front:
        pts = [(s * 0.050, 0.236, 0.470), (s * 0.060, 0.208, 0.340), (s * 0.064, 0.190, 0.250),
               (s * 0.062, 0.204, 0.140), (s * 0.060, 0.220, 0.058), (s * 0.060, 0.230, 0.024),
               (s * 0.060, 0.266, 0.015)]
        rad = [(0.054, 0.058, 0.058), (0.048, 0.052, 0.052), (0.038, 0.038, 0.040), (0.029, 0.030, 0.030),
               (0.023, 0.023, 0.023), (0.026, 0.017, 0.012), (0.023, 0.013, 0.009)]
    else:
        pts = [(s * 0.052, -0.268, 0.462), (s * 0.068, -0.218, 0.345), (s * 0.074, -0.190, 0.272),
               (s * 0.071, -0.248, 0.210), (s * 0.067, -0.298, 0.165), (s * 0.066, -0.292, 0.090),
               (s * 0.065, -0.286, 0.036), (s * 0.065, -0.272, 0.018), (s * 0.065, -0.232, 0.014)]
        rad = [(0.070, 0.074, 0.074), (0.064, 0.066, 0.066), (0.048, 0.048, 0.048), (0.034, 0.034, 0.034),
               (0.024, 0.024, 0.026), (0.021, 0.021, 0.021), (0.021, 0.021, 0.021), (0.025, 0.015, 0.010),
               (0.023, 0.013, 0.009)]
    return [V(p) for p in pts], rad


TAIL = [((0, -0.395, 0.432), 0.037), ((0, -0.500, 0.392), 0.034), ((0.005, -0.620, 0.334), 0.032),
        ((0.015, -0.740, 0.290), 0.031), ((0.020, -0.850, 0.276), 0.029), ((0.020, -0.925, 0.290), 0.024),
        ((0.020, -0.952, 0.298), 0.010)]


# ---------------------------------------------------------------------------------------------
# colour functions (3D position -> colour)
# ---------------------------------------------------------------------------------------------
def body_spot_centres():
    rng = np.random.default_rng(7)
    out = []
    rows = [(0.18, 3.2), (-0.18, 3.2), (0.52, 1.9), (-0.52, 1.9), (0.86, 1.5), (-0.86, 1.5),
            (1.18, 1.35), (-1.18, 1.35), (1.50, 1.25), (-1.50, 1.25), (1.82, 1.1), (-1.82, 1.1)]
    for ri, (tc, ky) in enumerate(rows):
        step = 0.048 * (1.0 + 0.22 * ky)
        y = -0.40 + (ri % 2) * step * 0.5
        while y < 0.33:
            out.append((y + rng.uniform(-0.012, 0.012), tc + rng.uniform(-0.09, 0.09), ky * rng.uniform(0.75, 1.3)))
            y += step * rng.uniform(0.8, 1.25)
    return out


SPOTS = body_spot_centres()


def spot_mask(Y, T, centres, sy, st):
    m = np.zeros_like(Y)
    for yc, tc, ky in centres:
        d = np.sqrt(((Y - yc) / (sy * ky)) ** 2 + (np.angle(np.exp(1j * (T - tc))) / st) ** 2)
        m = np.maximum(m, 1 - sstep(0.80, 1.05, d))
    return m


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    T = np.arctan2(N[..., 0], N[..., 2])                       # 0 dorsal, +-pi ventral
    col = mix(C_BACK, C_BASE, sstep(0.4, 1.3, np.abs(T)))
    torso = sstep(0.36, 0.30, y)
    belly = sstep(-0.55, -0.85, N[..., 2]) * sstep(0.20, 0.12, y)
    col = mix(col, C_BELLY, belly * 0.95)
    # body spots: rows of blotches, running together into lines on the back
    sp = spot_mask(y, T, SPOTS, 0.0155, 0.13) * sstep(-0.44, -0.40, y) * sstep(0.36, 0.30, y)
    col = mix(col, C_SPOT, sp * (1 - belly * 0.6) * 0.95)
    # nape: four dark longitudinal stripes
    nape = sstep(0.24, 0.29, y) * sstep(0.42, 0.385, y)
    for tc in (-0.55, -0.2, 0.2, 0.55):
        st = 1 - sstep(0.06, 0.11, np.abs(np.angle(np.exp(1j * (T - tc)))))
        col = mix(col, C_SPOT, st * nape * 0.9)
    # head
    head = sstep(0.375, 0.415, y)
    col = mix(col, C_FACE, head * 0.6)
    # pale muzzle / cheeks / chin / throat
    chin = sstep(0.47, 0.51, y) * sstep(-0.30, -0.65, N[..., 2])
    lip = sstep(0.548, 0.575, y) * sstep(0.568, 0.552, z)
    pale = head * np.clip(chin + lip, 0, 1)
    col = mix(col, C_WHITE, pale * 0.9)
    throat = sstep(0.33, 0.40, y) * sstep(0.50, 0.47, y) * sstep(-0.55, -0.85, N[..., 2]) * sstep(0.035, 0.02, np.abs(x))
    col = mix(col, C_WHITE, throat * 0.80)
    # spotted, only slightly paler chest front (not a white bib)
    chest = sstep(0.18, 0.26, y) * sstep(0.34, 0.30, y) * sstep(0.2, 0.7, N[..., 1])
    col = mix(col, mix(C_BASE, C_BELLY, 0.35), chest * 0.8)
    csp = spot_mask(y, np.arctan2(N[..., 0], N[..., 2]), [(0.22 + 0.03 * (k % 3), -2.6 + 0.35 * k, 1.0) for k in range(16)], 0.010, 0.10)
    col = mix(col, C_SPOT, csp * chest * 0.85)
    # forehead: two white lines from the inner eye corners up over the crown, dark borders
    fore = head * sstep(0.2, 0.5, N[..., 2]) * sstep(0.40, 0.43, y) * sstep(0.572, 0.560, y)
    ax = np.abs(x)
    path = 0.017 + 0.004 * sstep(0.49, 0.53, y) - 0.004 * sstep(0.54, 0.57, y)
    white_l = (1 - sstep(0.0052, 0.0080, np.abs(ax - path))) * fore
    dark_l = ((1 - sstep(0.004, 0.007, np.abs(ax - path - 0.012))) * sstep(0.515, 0.50, y) + (1 - sstep(0.003, 0.006, ax))) * fore
    col = mix(col, C_SPOT, np.clip(dark_l, 0, 1) * 0.92)
    col = mix(col, C_WHITE, white_l)
    # two dark cheek lines running back from the eye
    side = head * sstep(0.35, 0.7, np.abs(N[..., 0]))
    for zc, k in ((0.586, 0.22), (0.566, 0.28)):
        line = 1 - sstep(0.0035, 0.007, np.abs(z - (zc - k * (0.53 - y))))
        col = mix(col, C_SPOT, line * side * sstep(0.43, 0.46, y) * sstep(0.535, 0.51, y) * 0.9)
    return col


def leg_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    inner = sstep(0.0, -0.6, N[..., 0] * np.sign(x))
    col = mix(C_BASE, C_BELLY, inner * 0.75)
    # small spots on the outside of the legs
    ang = np.arctan2(N[..., 1], N[..., 0] * np.sign(x))
    rng = np.random.default_rng(3 if 'F' in name else 4)
    m = np.zeros_like(z)
    for zc in np.arange(0.08, 0.40, 0.055):
        for ac in (-0.6, 0.0, 0.6):
            zz, aa = zc + rng.uniform(-0.01, 0.01), ac + rng.uniform(-0.15, 0.15)
            d = np.sqrt(((z - zz) / 0.016) ** 2 + (np.angle(np.exp(1j * (ang - aa))) / 0.32) ** 2)
            m = np.maximum(m, 1 - sstep(0.8, 1.05, d))
    col = mix(col, C_SPOT, m * (1 - inner) * sstep(0.03, 0.07, z) * 0.9)
    paw = sstep(0.045, 0.025, z)
    col = mix(col, rgb("#c7ab80"), paw * 0.7)
    return col


def tail_colour(P, N, U, VV, name):
    y = P[..., 1]
    t = (-0.395 - y) / 0.56
    T = np.arctan2(N[..., 0], N[..., 2])
    col = mix(C_BACK, C_BASE, sstep(0.6, 1.6, np.abs(T)))
    col = mix(col, C_BELLY, sstep(2.0, 2.9, np.abs(T)) * 0.6)
    rings = np.zeros_like(t)
    for a, b in ((0.42, 0.48), (0.56, 0.62), (0.69, 0.75), (0.81, 0.86)):
        rings = np.maximum(rings, sstep(a - 0.012, a + 0.012, t) * (1 - sstep(b - 0.012, b + 0.012, t)))
    # upper tail: broken rings (half-rings on top)
    rings *= np.clip(sstep(2.6, 1.8, np.abs(T)) + sstep(0.65, 0.75, t), 0, 1)
    tip = sstep(0.90, 0.93, t)
    sp = spot_mask(y, T, [(-0.42 - 0.05 * k, (-0.5 if k % 2 else 0.5), 1.4) for k in range(4)], 0.016, 0.35)
    col = mix(col, C_SPOT, np.clip(rings + tip + sp * 0.9, 0, 1) * 0.95)
    return col


def ear_back(U, VV):
    col = np.zeros(U.shape + (3,), dtype=np.float32) + rgb("#1f1a17")
    d = np.sqrt(((U - 0.5) / 0.20) ** 2 + ((VV - 0.44) / 0.21) ** 2)
    return mix(col, rgb("#f3efe8"), 1 - sstep(0.85, 1.05, d))


def ear_front(U, VV):
    col = np.zeros(U.shape + (3,), dtype=np.float32) + rgb("#dcc7aa")
    edge = sstep(0.32, 0.46, np.abs(U - 0.5))
    return mix(col, rgb("#5b4430"), edge * 0.8)


# ---------------------------------------------------------------------------------------------
def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("LC_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=24, subdiv=1)
    paint_part(body, body_colour, 256, 768)
    set_group(body.ob, chain_of(BONES, ["pelvis", "spine_mid", "chest", "neck", "head"], 0.05))
    parts.append(body)

    for s, tg in ((-1, "L"), (1, "R")):
        for front in (True, False):
            pts, rad = leg_points(s, front)
            nm = f"LC_Leg{'F' if front else 'B'}_{tg}"
            lg = tube(nm, pts, rad, nseg=14, per_seg=3, up_hint=V((0, 1, 0)), subdiv=1)
            paint_part(lg, leg_colour, 128, 256)
            names = ([f"leg_F_upper_{tg}", f"leg_F_lower_{tg}", f"paw_F_{tg}"] if front
                     else [f"leg_B_upper_{tg}", f"leg_B_lower_{tg}", f"paw_B_{tg}"])
            set_group(lg.ob, chain_of(BONES, names, 0.03))
            parts.append(lg)

    tl = tube("LC_Tail", [V(p) for p, _ in TAIL], [r for _, r in TAIL], nseg=14, per_seg=3, subdiv=1)
    paint_part(tl, tail_colour, 128, 512)
    set_group(tl.ob, chain_of(BONES, ["tail_1", "tail_2", "tail_3", "tail_4"], 0.04))
    parts.append(tl)

    head_c = V((0, 0.470, 0.585))
    # nose
    hit, nrm = surface_hit(body.ob, head_c, V((0, 1, -0.32)))
    nose = ellipsoid("LC_Nose", hit + V((0, 0.001, 0.003)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.012, 0.008, 0.009), mat_basic("LC_NoseMat", color="#b46f66", rough=0.45, spec=0.3))
    set_group(nose, solid("head"))
    parts.append(nose)
    # eyes: amber-green iris, vertical slit
    for s in (-1, 1):
        for p in eye(f"LC_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.028, 0.500, 0.592)),
                     V((s * 0.46, 0.86, 0.14)), 0.0225, "#c8a33c", pupil="vslit", lid_hex="#2a2019", sink=0.5):
            set_group(p, solid("head"))
            parts.append(p)
    # ears: rounded, black back with the white spot
    m_front = mat_basic("LC_EarIn", image=uv_texture("LC_EarInTex", ear_front, 64, 64), rough=0.8)
    m_back = mat_basic("LC_EarOut", image=uv_texture("LC_EarOutTex", ear_back, 64, 64), rough=0.75)
    for s in (-1, 1):
        hit, nrm = surface_hit(body.ob, head_c + V((0, -0.02, 0)), V((s * 0.75, -0.10, 1.0)))
        up = V((s * 0.42, -0.12, 1.0)).normalized()
        facing = V((s * 0.40, 1.0, 0.05)).normalized()
        acr = up.cross(facing).normalized()
        nrm_e = acr.cross(up).normalized()
        if nrm_e.dot(facing) < 0:
            nrm_e = -nrm_e
        e = card(f"LC_Ear{'R' if s > 0 else 'L'}", hit - up * 0.014, up, acr, nrm_e, 0.066, 0.072, m_front,
                 under=m_back, profile=lambda x: max(0.16, (1 - x ** 2.8) ** 0.5),
                 cup=0.10, curve=0.02, thick=0.006, n_len=8)
        set_group(e, solid("head"))
        parts.append(e)

    mesh_ob, rig, stats = finalize(parts, BONES, "Taiwan_LeopardCat", STEM,
                                    style=dict(head=1.62, muzzle=0.76, leg=0.74, leg_thick=1.5, width=1.36, height=1.18, length=0.82, neck=0.74, neck_thick=1.4, eye=0.95, tris=3200, lift=1.14, vivid=1.2, join=0.22))
    previews(STEM, (0, -0.15, 0.36), 1.95,
             closeups=[((0, 0.46, 0.57), 150, 8, 0.42), ((0, 0.46, 0.57), 180, 2, 0.36),
                       ((0, 0.42, 0.60), 0, 25, 0.42)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
