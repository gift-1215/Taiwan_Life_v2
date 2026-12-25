"""
Formosan landlocked salmon (櫻花鉤吻鮭, Oncorhynchus masou formosanus) v2.

References (collected earlier): olive-brown back fading through yellowish-silver sides to a
yellowish-white belly; dark oval parr marks along the side kept into adulthood; small black
spots on the back and upper sides.  Salmonid fin set: dorsal, small fleshy adipose fin,
slightly forked caudal, anal, paired pelvic and pectoral fins; mouth reaching back below the
eye.  Photos (non-breeding adults): fusiform, laterally compressed body, 9-10 parr marks.
Bones as v1.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, uv_texture,  # noqa: E402
                          paint_part, eye, surface_hit, set_group, chain, bone_table,
                          finalize, previews, catmull)
from fin_util import sheet  # noqa: E402

STEM = "salmon"
BONES = [
    ("Root", (0, 0.10, 0.29), (0, 0.45, 0.29), None, False),
    ("Tail_1", (0, 0.10, 0.29), (0, -0.25, 0.28), "Root", False),
    ("Tail_2", (0, -0.25, 0.28), (0, -0.68, 0.28), "Tail_1", True),
]

C_BACK = rgb("#4a6460")
C_SIDE = rgb("#b9cbbf")
C_BELLY = rgb("#eeebde")
C_PARR = rgb("#4c4d3f")
C_SPOT = rgb("#1d1c17")

BODY = [  # y, z, rx, rtop, rbot
    (0.552, 0.288, 0.014, 0.014, 0.016),
    (0.540, 0.290, 0.034, 0.038, 0.040),
    (0.500, 0.295, 0.050, 0.064, 0.066),
    (0.455, 0.299, 0.058, 0.078, 0.080),
    (0.400, 0.303, 0.064, 0.088, 0.090),
    (0.300, 0.308, 0.073, 0.112, 0.112),
    (0.150, 0.309, 0.078, 0.126, 0.124),
    (0.000, 0.302, 0.074, 0.121, 0.115),
    (-0.150, 0.293, 0.064, 0.103, 0.096),
    (-0.300, 0.287, 0.048, 0.075, 0.068),
    (-0.420, 0.284, 0.032, 0.050, 0.046),
    (-0.515, 0.282, 0.020, 0.038, 0.036),
    (-0.556, 0.282, 0.007, 0.042, 0.040),
]
RND = random.Random(3)
PARR_Y = [0.255 - k * 0.078 for k in range(10)]
SPOTS = [(RND.uniform(-0.45, 0.36), RND.uniform(0.25, 0.95)) for _ in range(46)]   # (y, height fraction above the lateral line)


def spine_chain():
    tb = bone_table(BONES)
    return chain([("Root", tb["Root"][1], tb["Root"][0]), ("Tail_1", *tb["Tail_1"]), ("Tail_2", *tb["Tail_2"])], 0.06)


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    up = N[..., 2]
    col = mix(C_SIDE, C_BACK, sstep(0.05, 0.75, up))
    col = mix(col, C_BELLY, sstep(-0.25, -0.75, up))
    # faint pinkish sheen along the mid-side
    col = mix(col, rgb("#c9a89a"), (1 - sstep(0.0, 0.35, np.abs(up + 0.05))) * sstep(0.30, 0.20, y) * 0.25)
    zc = np.interp(-y, [-b[0] for b in BODY], [b[1] for b in BODY])
    hgt = np.interp(-y, [-b[0] for b in BODY], [b[3] for b in BODY])
    # parr marks: dark vertical ovals straddling the lateral line
    side = sstep(0.25, 0.6, np.abs(N[..., 0]))
    for k, yp in enumerate(PARR_Y):
        d = np.sqrt(((y - yp) / (0.030 - 0.002 * k / 3)) ** 2 + ((z - zc - 0.004) / (0.050 - 0.002 * k)) ** 2)
        col = mix(col, C_PARR, (1 - sstep(0.75, 1.05, d)) * side * 0.75)
    # small black spots on the back and upper sides
    for ys, hf in SPOTS:
        zs = zc + hf * hgt * 0.85
        d = np.sqrt((y - ys) ** 2 + (z - zs) ** 2) / 0.0058
        col = mix(col, C_SPOT, (1 - sstep(0.7, 1.1, d)) * sstep(0.0, 0.3, N[..., 2] + 0.2) * sstep(0.36, 0.32, y))
    # gill cover edge and darker snout top
    gill = np.abs(y - (0.312 - 0.8 * (z - 0.30) ** 2))
    col = mix(col, rgb("#8d8466"), (1 - sstep(0.003, 0.008, gill)) * sstep(0.10, 0.07, np.abs(z - 0.30)) * side * 0.6)
    # mouth line reaching back below the eye
    mouth = (y > 0.410) & (y < 0.548)
    zm = 0.284 - 0.10 * (0.552 - y) * 0.25
    col = mix(col, rgb("#2a281f"), mouth * (1 - sstep(0.0018, 0.004, np.abs(z - zm))) * side)
    return col


def fin_tex(name, base, edge, rays=True):
    def fn(U, VV):
        c = mix(np.zeros(U.shape + (3,), np.float32) + rgb(base), rgb(edge), sstep(0.3, 1.0, VV))
        if rays:
            r = 0.5 + 0.5 * np.cos(U * math.pi * 2 * 7)
            c = c * (1 - 0.10 * sstep(0.6, 1.0, r)[..., None])
        return c
    return mat_basic(name, image=uv_texture(name + "Tex", fn, 64, 64), rough=0.5, spec=0.3)


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("SA_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=28, subdiv=1)
    paint_part(body, body_colour, 256, 1024, rough=0.40, spec=0.45)
    w = spine_chain()
    set_group(body.ob, w)
    parts.append(body)

    m_fin = fin_tex("SA_Fin", "#8d8a6c", "#b9b597")
    m_dor = fin_tex("SA_Dorsal", "#5f5d42", "#8a876a")
    m_adi = mat_basic("SA_Adipose", color="#6a6849", rough=0.5)

    # caudal fin: slightly forked
    def caudal(u, v):
        L = 0.215 * (0.80 + 0.20 * abs(u) ** 1.1)
        return V((0, -0.548 - v * L, 0.282 + u * (0.040 + v * 0.105)))
    parts.append(sheet("SA_Caudal", caudal, 12, 6, m_fin, 0.004))

    def top_at(y):
        h, _ = surface_hit(body.ob, V((0, y, 0.30)), V((0, 0, 1)))
        return h.z if h else 0.4

    def bot_at(y):
        h, _ = surface_hit(body.ob, V((0, y, 0.30)), V((0, 0, -1)))
        return h.z if h else 0.2

    # dorsal fin: mid-back, front rays longest
    def dorsal(u, v):
        t = (u + 1) / 2
        yb = 0.120 - t * 0.150
        h = 0.115 * (1 - 0.62 * t)
        return V((0, yb - 0.055 * v, top_at(yb) - 0.006 + v * h))
    parts.append(sheet("SA_DorsalFin", dorsal, 10, 6, m_dor, 0.004))

    # adipose fin: small fleshy, no rays
    def adipose(u, v):
        t = (u + 1) / 2
        yb = -0.315 - t * 0.050
        h = 0.030 * math.sin(math.pi * min(1.0, t * 0.9 + 0.1)) ** 0.7
        return V((0, yb - 0.015 * v, top_at(yb) - 0.004 + v * h))
    parts.append(sheet("SA_AdiposeFin", adipose, 6, 3, m_adi, 0.006))

    # anal fin
    def anal(u, v):
        t = (u + 1) / 2
        yb = -0.270 - t * 0.110
        h = 0.070 * (1 - 0.6 * t)
        return V((0, yb - 0.040 * v, bot_at(yb) + 0.006 - v * h))
    parts.append(sheet("SA_AnalFin", anal, 8, 5, m_fin, 0.004))

    for s in (-1, 1):
        # pectoral fins: low behind the gill cover, swept back and out
        def pect(u, v, s=s):
            t = (u + 1) / 2
            root = V((s * 0.060, 0.282 - t * 0.022, 0.225 + t * 0.010))
            L = 0.100 * (1 - 0.35 * t)
            d = V((s * 0.55, -1.0, -0.30)).normalized()
            return root + d * (L * v)
        parts.append(sheet(f"SA_Pect{s}", pect, 6, 5, m_fin, 0.003))

        # pelvic fins: under the belly, below the dorsal fin
        def pelv(u, v, s=s):
            t = (u + 1) / 2
            yb = 0.010 - t * 0.030
            root = V((s * 0.028, yb, bot_at(yb) + 0.010))
            L = 0.070 * (1 - 0.35 * t)
            d = V((s * 0.45, -1.0, -0.45)).normalized()
            return root + d * (L * v)
        parts.append(sheet(f"SA_Pelv{s}", pelv, 5, 4, m_fin, 0.003))

        for p in eye(f"SA_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.030, 0.438, 0.322)),
                     V((s * 1.0, 0.10, 0.10)), 0.028, "#b49a5a", pupil="round", lid_hex="#3b3a2c", sink=0.55):
            parts.append(p)

    for ob in parts[1:]:
        o = ob.ob if hasattr(ob, "ob") else ob
        set_group(o, w)

    mesh_ob, rig, stats = finalize(parts, BONES, "FormosanSalmon", STEM,
                                    style=dict(head=1.0, muzzle=1.0, leg=1.0, leg_thick=1.0, width=1.25, height=1.16, length=0.84, eye=1.3, tris=2200, lift=1.10, vivid=1.2))
    previews(STEM, (0, -0.10, 0.30), 1.55,
             closeups=[((0, 0.40, 0.30), 120, 8, 0.36), ((0, -0.05, 0.30), 90, 0, 0.80), ((0, -0.60, 0.29), 60, 10, 0.40)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
