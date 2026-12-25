"""
Sperm whale (抹香鯨, Physeter macrocephalus) v2.

References (collected earlier): huge block-shaped head about one third of the body length;
single S-shaped blowhole at the front of the head, offset to the animal's left; narrow,
underslung lower jaw; small eye just above and behind the corner of the mouth; short paddle
flippers; low rounded dorsal hump about two thirds back, followed by a row of knuckles on
the dorsal ridge; broad triangular flukes with a central notch; wrinkled ("prune-like")
skin behind the head; dark grey-brown with white lips and mouth lining.
Bones as v1.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, ellipsoid,  # noqa: E402
                          paint_part, eye, surface_hit, set_group, solid, chain, bone_table,
                          finalize, previews, catmull)
from fin_util import sheet  # noqa: E402

STEM = "whale"
BONES = [
    ("Root", (0, 0.15, 0.36), (0, 0.72, 0.38), None, False),
    ("Tail_1", (0, 0.15, 0.36), (0, -0.40, 0.33), "Root", False),
    ("Tail_2", (0, -0.40, 0.33), (0, -0.92, 0.32), "Tail_1", True),
]

C_SKIN = rgb("#4d4a48")
C_DARK = rgb("#3a3836")
C_BELLY = rgb("#6a6764")
C_WHITE = rgb("#e7e3dc")

BODY = [  # y, z, rx, rtop, rbot -- block head, then tapering body and laterally flattened tail stock
    (0.892, 0.416, 0.014, 0.015, 0.012),
    (0.887, 0.416, 0.062, 0.066, 0.050),
    (0.874, 0.416, 0.118, 0.124, 0.094),
    (0.852, 0.415, 0.165, 0.168, 0.128),
    (0.815, 0.412, 0.196, 0.186, 0.150),
    (0.650, 0.405, 0.214, 0.196, 0.172),
    (0.450, 0.398, 0.224, 0.200, 0.192),
    (0.250, 0.392, 0.233, 0.204, 0.214),
    (0.050, 0.386, 0.234, 0.204, 0.224),
    (-0.150, 0.385, 0.214, 0.194, 0.210),
    (-0.330, 0.382, 0.176, 0.180, 0.174),
    (-0.500, 0.374, 0.116, 0.132, 0.118),
    (-0.650, 0.364, 0.066, 0.086, 0.074),
    (-0.780, 0.355, 0.038, 0.056, 0.050),
    (-0.880, 0.350, 0.026, 0.031, 0.030),
    (-0.925, 0.348, 0.013, 0.015, 0.015),
]
S = catmull(BODY, 6)
RING_Y = [r[0] for r in S]


def ring_shape(i, a, x, z):
    y = RING_Y[i]
    ca, sa = math.cos(a), math.sin(a)
    # head: boxy superellipse cross-section
    head = min(1.0, max(0.0, (y - 0.20) / 0.20)) * min(1.0, max(0.0, (0.880 - y) / 0.12))
    if head > 0:
        p = 1.0 - 0.30 * head
        rx = abs(x / sa) if abs(sa) > 1e-6 else 0.0
        rz = abs(z / ca) if abs(ca) > 1e-6 else 0.0
        x = math.copysign(rx * abs(sa) ** p, sa) if abs(sa) > 1e-6 else x
        z = math.copysign(rz * abs(ca) ** p, ca) if abs(ca) > 1e-6 else z
    # dorsal hump and knuckles along the ridge
    top = math.exp(-(a if a < math.pi else a - math.tau) ** 2 / 0.10)
    bump = 0.046 * math.exp(-((y + 0.330) / 0.075) ** 2)
    for k in range(4):
        bump += 0.018 * math.exp(-((y + 0.455 + k * 0.075) / 0.026) ** 2) * (1 - 0.18 * k)
    z += bump * top
    return x, z


def spine_chain():
    tb = bone_table(BONES)
    return chain([("Root", tb["Root"][1], tb["Root"][0]), ("Tail_1", *tb["Tail_1"]), ("Tail_2", *tb["Tail_2"])], 0.08)


def wrinkle_seeds():
    rnd = random.Random(9)
    seeds = []
    for _ in range(900):
        y = rnd.uniform(-0.80, 0.30)
        a = rnd.uniform(0, math.tau)
        seeds.append((0.24 * math.sin(a), y, 0.38 + 0.22 * math.cos(a)))
    return np.array(seeds, np.float32)


SEEDS = wrinkle_seeds()


def wrinkles(P):
    """low-contrast cellular creases (prune-like skin) behind the head"""
    flat = P.reshape(-1, 3)
    out = np.zeros(flat.shape[0], np.float32)
    chunk = 8192
    for s0 in range(0, flat.shape[0], chunk):
        q = flat[s0:s0 + chunk]
        y0, y1 = q[:, 1].min(), q[:, 1].max()
        if y1 < -0.86 or y0 > 0.30:
            continue
        near = SEEDS[(SEEDS[:, 1] > y0 - 0.10) & (SEEDS[:, 1] < y1 + 0.10)]
        if len(near) < 2:
            continue
        diff = q[:, None, :] - near[None, :, :]
        diff[..., 1] *= 0.35
        d = np.sqrt((diff ** 2).sum(-1))
        two = np.partition(d, 1, axis=1)[:, :2]
        out[s0:s0 + chunk] = 1 - sstep(0.001, 0.006, np.abs(two[:, 1] - two[:, 0]))
    return out.reshape(P.shape[:-1])


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    col = mix(C_SKIN, C_DARK, sstep(0.3, 0.9, N[..., 2]) * 0.5)
    col = mix(col, C_BELLY, sstep(-0.3, -0.8, N[..., 2]) * 0.6)
    wr = wrinkles(P) * sstep(0.28, 0.18, y) * sstep(-0.86, -0.78, y)
    col = mix(col, rgb("#323030"), wr * 0.22)
    return col


def jaw_colour(P, N, U, VV, name):
    col = mix(C_SKIN, C_BELLY, sstep(-0.3, -0.8, N[..., 2]) * 0.5)
    col = mix(col, C_WHITE, sstep(0.20, 0.55, N[..., 2]))        # white lips / mouth lining along the top
    return col


def build():
    reset_scene()
    parts = []
    body = loft("WH_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=32,
                ring_fn=ring_shape, subdiv=1)
    paint_part(body, body_colour, 384, 1024, rough=0.55, spec=0.35)
    w = spine_chain()
    set_group(body.ob, w)
    parts.append(body)

    # narrow underslung lower jaw
    jaw = tube("WH_Jaw", [V((0, 0.650, 0.228)), V((0, 0.520, 0.220)), V((0, 0.370, 0.210)), V((0, 0.240, 0.205))],
               [(0.028, 0.024, 0.026), (0.034, 0.028, 0.030), (0.046, 0.032, 0.036), (0.070, 0.040, 0.048)],
               nseg=16, per_seg=4)
    paint_part(jaw, jaw_colour, 64, 256)
    set_group(jaw.ob, solid("Root"))
    parts.append(jaw)

    # S-shaped blowhole at the front of the head, offset to the animal's left (-x)
    m_bh = mat_basic("WH_Blowhole", color="#1b1a19", rough=0.4)
    pts = [V((-0.105, 0.845, 0.590)), V((-0.095, 0.828, 0.592)), V((-0.108, 0.812, 0.590))]
    hs = []
    for p in pts:
        h, n = surface_hit(body.ob, p + V((0, 0, 0.2)), V((0, 0, -1)))
        hs.append(h + V((0, 0, 0.002)) if h else p)
    bh = tube("WH_BlowholeSlit", hs, [(0.010, 0.004, 0.003)] * 3, nseg=8, per_seg=3, subdiv=0)
    bh.ob.data.materials.append(m_bh)
    set_group(bh.ob, solid("Root"))
    parts.append(bh)

    m_fin = mat_basic("WH_Fin", color="#403d3b", rough=0.55)
    for s in (-1, 1):
        # small paddle flippers just behind and below the eye
        def flip(u, v, s=s):
            t = (u + 1) / 2
            root = V((s * 0.200, 0.175 - t * 0.075, 0.215 + t * 0.010))
            d = V((s * 0.55, -0.55, -0.62)).normalized()
            L = 0.150 * (0.75 + 0.25 * math.sin(math.pi * t))
            p = root + d * (L * v)
            p.y -= 0.035 * v * v
            return p
        f = sheet(f"WH_Flipper{s}", flip, 8, 6, m_fin, 0.016)
        set_group(f, solid("Root"))
        parts.append(f)
        for p in eye(f"WH_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.150, 0.255, 0.262)),
                     V((s * 1.0, 0.05, 0.05)), 0.016, "#3a2a1c", pupil="round", lid_hex="#2c2a29", sink=0.55):
            set_group(p, solid("Root"))
            parts.append(p)

    # broad triangular flukes with a central notch
    def fluke(u, v):
        au = abs(u)
        le = -0.780 - 0.250 * au ** 1.2
        te = -1.075 + 0.020 * au + 0.085 * math.exp(-(u / 0.085) ** 2)
        tip_round = 1.0
        y = le + (te - le) * v * tip_round
        return V((u * 0.430, y, 0.348 + 0.004 * (1 - au)))
    fl = sheet("WH_Flukes", fluke, 24, 5, m_fin, 0.018)
    set_group(fl, solid("Tail_2"))
    parts.append(fl)

    mesh_ob, rig, stats = finalize(parts, BONES, "SpermWhale", STEM,
                                    style=dict(head=1.0, muzzle=1.0, leg=1.0, leg_thick=1.0, width=1.16, height=1.14, length=0.84, eye=2.0, tris=2600, lift=1.55, vivid=1.15, floor="#2c3a48"))
    previews(STEM, (0, -0.05, 0.36), 2.15,
             closeups=[((0, 0.62, 0.40), 130, 12, 0.70), ((0, -0.50, 0.42), 90, 20, 0.90), ((0, 0.30, 0.30), 235, 4, 0.75)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
