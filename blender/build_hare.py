"""
Formosan hare (臺灣野兔, Lepus sinensis formosus) v2.

References: Chinese hare head-body 350-450 mm, tail 40-57 mm, ear 60-80 mm (short for a hare,
about the length of the head), hind foot 81-111 mm (HMW / Plazi).  Coarse fur, chestnut-brown
back and chest, whitish belly, furred hind feet, brown tail, triangular black patches on the ear
tips (Wikipedia).  Swinhoe 1870 (Formosa specimens): a little white above and behind the eye, ear
with a light buff rim and blackish apical spot on the back, light rust patch on the hind neck,
tail brown above / buff below.  Photos: resting crouch with the rump highest, hind feet flat
on the ground pointing forward, large side eyes, split upper lip.
Bones as v1 (1 u ~ 0.42 m).
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wildlife_kit import (V, rgb, sstep, mix, reset_scene, mat_basic, loft, tube, card, ellipsoid,  # noqa: E402
                          paint_part, uv_texture, eye, surface_hit, set_group, solid, chain_of,
                          finalize, previews, catmull)

STEM = "hare"
BONES = [
    ("root", (0, 0, 0), (0, 0, 0.14), None, False),
    ("pelvis", (0, -0.18, 0.28), (0, 0.02, 0.30), "root", False),
    ("chest", (0, 0.02, 0.30), (0, 0.22, 0.34), "pelvis", True),
    ("head", (0, 0.22, 0.34), (0, 0.46, 0.38), "chest", True),
]
for _s, _t in ((-1, "L"), (1, "R")):
    BONES += [
        (f"ear_{_t}", (_s * 0.05, 0.27, 0.50), (_s * 0.09, 0.20, 0.74), "head", False),
        (f"leg_F_{_t}", (_s * 0.075, 0.16, 0.26), (_s * 0.076, 0.20, 0.02), "chest", False),
        (f"leg_B_upper_{_t}", (_s * 0.10, -0.18, 0.27), (_s * 0.104, -0.26, 0.06), "pelvis", False),
        (f"leg_B_paw_{_t}", (_s * 0.104, -0.26, 0.06), (_s * 0.102, -0.07, 0.02), f"leg_B_upper_{_t}", True),
    ]

C_BACK = rgb("#6f5438")
C_SIDE = rgb("#94744c")
C_CHEST = rgb("#8c6440")
C_BELLY = rgb("#ebe3d4")
C_NAPE = rgb("#a8743f")
C_PALE = rgb("#e6d9c0")

BODY = [  # y, z, rx, rtop, rbot -- compact egg-shaped crouch, rump highest, almost no neck
    (-0.400, 0.232, 0.030, 0.030, 0.030),
    (-0.372, 0.248, 0.090, 0.092, 0.095),
    (-0.315, 0.262, 0.128, 0.140, 0.150),
    (-0.225, 0.268, 0.140, 0.150, 0.168),
    (-0.110, 0.258, 0.132, 0.138, 0.158),
    (0.000, 0.250, 0.118, 0.124, 0.138),
    (0.095, 0.258, 0.100, 0.110, 0.124),
    (0.165, 0.292, 0.080, 0.088, 0.092),
    (0.225, 0.340, 0.070, 0.074, 0.068),
    (0.275, 0.368, 0.074, 0.074, 0.068),
    (0.325, 0.372, 0.066, 0.066, 0.064),
    (0.370, 0.364, 0.054, 0.054, 0.056),
    (0.405, 0.352, 0.042, 0.042, 0.046),
    (0.430, 0.342, 0.030, 0.030, 0.034),
    (0.446, 0.336, 0.016, 0.016, 0.018),
]


def body_colour(P, N, U, VV, name):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    T = np.arctan2(N[..., 0], N[..., 2])
    col = mix(C_BACK, C_SIDE, sstep(0.20, 1.0, np.abs(T)))
    down = sstep(-0.20, -0.65, N[..., 2])
    # chestnut chest and throat, whitish belly behind the fore legs only
    col = mix(col, C_CHEST, down * sstep(0.05, 0.12, y))
    col = mix(col, C_BELLY, sstep(-0.60, -0.88, N[..., 2]) * sstep(0.10, 0.04, y) * sstep(-0.32, -0.26, y))
    # light rust patch on the hind neck
    nape = sstep(0.1, 0.6, N[..., 2]) * sstep(0.13, 0.18, y) * sstep(0.25, 0.21, y)
    col = mix(col, C_NAPE, nape * 0.65)
    head = sstep(0.21, 0.24, y)
    # a little white above and behind the eye
    for s in (-1, 1):
        d = np.sqrt(((y - 0.285) / 0.030) ** 2 + ((z - 0.392) / 0.020) ** 2)
        ring = (1 - sstep(0.80, 1.05, d)) * sstep(0.3, 0.7, s * N[..., 0]) * head
        col = mix(col, C_PALE, ring * 0.75)
    # slightly paler muzzle sides and chin (buff, not white)
    col = mix(col, rgb("#b59c76"), head * sstep(0.37, 0.41, y) * 0.7)
    col = mix(col, rgb("#cdbb9a"), head * sstep(-0.35, -0.75, N[..., 2]) * sstep(0.34, 0.38, y) * 0.8)
    return col


def hind_colour(P, N, U, VV, name):
    z = P[..., 2]
    col = mix(rgb("#a48862"), C_SIDE, sstep(0.08, 0.16, z))
    inner = sstep(0.0, -0.6, N[..., 0] * np.sign(P[..., 0]))
    col = mix(col, C_PALE, inner * 0.7)
    col = mix(col, rgb("#cdbb98"), sstep(-0.2, -0.8, N[..., 2]) * sstep(0.06, 0.03, z))
    return col


def front_colour(P, N, U, VV, name):
    z = P[..., 2]
    col = mix(rgb("#a98c64"), C_CHEST, sstep(0.10, 0.18, z))
    col = mix(col, C_PALE, sstep(0.0, -0.6, N[..., 1]) * 0.4)
    return col


def ear_front_tex(U, VV):
    c = np.zeros(U.shape + (3,), np.float32) + rgb("#b9a07e")
    c = mix(c, rgb("#8e7352"), sstep(0.22, 0.42, np.abs(U - 0.5)))      # furred edges
    c = mix(c, C_PALE, sstep(0.44, 0.49, np.abs(U - 0.5)))             # buff rim
    tip = sstep(0.80, 0.86, VV + 0.25 * np.abs(U - 0.5))
    return mix(c, rgb("#1e1915"), tip * 0.9)


def ear_back_tex(U, VV):
    c = np.zeros(U.shape + (3,), np.float32) + rgb("#8e7150")
    c = mix(c, C_PALE, sstep(0.43, 0.49, np.abs(U - 0.5)))
    tip = sstep(0.70, 0.78, VV + 0.45 * np.abs(U - 0.5))                # triangular black patch
    return mix(c, rgb("#171310"), tip)


def build():
    reset_scene()
    parts = []
    S = catmull(BODY, 4)
    body = loft("HA_Body", [V((0, r[0], r[1])) for r in S], [(r[2], r[3], r[4]) for r in S], nseg=24, subdiv=1)
    paint_part(body, body_colour, 256, 768)
    set_group(body.ob, chain_of(BONES, ["pelvis", "chest", "head"], 0.05))
    parts.append(body)

    for s, tg in ((-1, "L"), (1, "R")):
        # haunch (thigh) folded along the flank
        th = tube(f"HA_Thigh_{tg}", [V((s * 0.058, -0.275, 0.262)), V((s * 0.084, -0.195, 0.180)),
                                      V((s * 0.100, -0.115, 0.120))],
                  [(0.076, 0.084, 0.084), (0.072, 0.074, 0.074), (0.040, 0.042, 0.042)],
                  nseg=14, per_seg=4, up_hint=V((1, 0, 0)))
        paint_part(th, hind_colour, 64, 128)
        set_group(th.ob, solid(f"leg_B_upper_{tg}"))
        parts.append(th)
        # shank down/back to the hock, long furred foot flat on the ground pointing forward
        sh = tube(f"HA_Hind_{tg}", [V((s * 0.106, -0.120, 0.126)), V((s * 0.108, -0.208, 0.076)),
                                     V((s * 0.106, -0.258, 0.036)), V((s * 0.105, -0.205, 0.020)),
                                     V((s * 0.104, -0.115, 0.016)), V((s * 0.103, -0.052, 0.014))],
                  [(0.032, 0.034, 0.034), (0.026, 0.027, 0.027), (0.023, 0.023, 0.025), (0.025, 0.019, 0.017),
                   (0.023, 0.018, 0.015), (0.015, 0.012, 0.011)],
                  nseg=12, per_seg=4, up_hint=V((1, 0, 0)))
        paint_part(sh, hind_colour, 64, 256)
        set_group(sh.ob, chain_of(BONES, [f"leg_B_upper_{tg}", f"leg_B_paw_{tg}"], 0.03))
        parts.append(sh)
        # short straight fore leg under the chest
        fl = tube(f"HA_Front_{tg}", [V((s * 0.050, 0.140, 0.200)), V((s * 0.064, 0.165, 0.110)),
                                      V((s * 0.068, 0.185, 0.045)), V((s * 0.069, 0.196, 0.018)),
                                      V((s * 0.069, 0.224, 0.012))],
                  [(0.038, 0.040, 0.040), (0.022, 0.023, 0.023), (0.017, 0.017, 0.017), (0.018, 0.015, 0.015),
                   (0.014, 0.010, 0.009)],
                  nseg=12, per_seg=3, up_hint=V((0, 1, 0)))
        paint_part(fl, front_colour, 64, 128)
        set_group(fl.ob, solid(f"leg_F_{tg}"))
        parts.append(fl)

    # short tail carried up: brown above, buff-white below
    tail_tex = mat_basic("HA_TailMat", image=uv_texture("HA_TailTex", lambda U, VV: mix(
        np.zeros(U.shape + (3,), np.float32) + rgb("#6b5035"), rgb("#efe6d6"), sstep(0.55, 0.75, VV)), 16, 32), rough=0.85)
    tl = ellipsoid("HA_Tail", V((0, -0.398, 0.282)), (V((1, 0, 0)), V((0, -0.6, 0.8)).normalized(),
                                                     V((0, 0.8, 0.6)).normalized()), (0.030, 0.040, 0.026), tail_tex)
    set_group(tl, solid("pelvis"))
    parts.append(tl)

    hit, nrm = surface_hit(body.ob, V((0, 0.415, 0.345)), V((0, 1, 0.15)))
    nose = ellipsoid("HA_Nose", hit + V((0, -0.002, 0.002)), (V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))),
                     (0.012, 0.006, 0.008), mat_basic("HA_NoseMat", color="#6d5246", rough=0.45, spec=0.35))
    set_group(nose, solid("head"))
    parts.append(nose)
    for s in (-1, 1):
        for p in eye(f"HA_Eye{'R' if s > 0 else 'L'}", body.ob, V((s * 0.030, 0.292, 0.385)),
                     V((s * 0.92, 0.22, 0.22)), 0.025, "#4a2e18", pupil="round", lid_hex="#2a1e15", sink=0.40):
            set_group(p, solid("head"))
            parts.append(p)
    m_ef = mat_basic("HA_EarFront", image=uv_texture("HA_EarFrontTex", ear_front_tex, 32, 64), rough=0.85)
    m_eb = mat_basic("HA_EarBack", image=uv_texture("HA_EarBackTex", ear_back_tex, 32, 64), rough=0.85)
    for s, tg in ((-1, "L"), (1, "R")):
        up = V((s * 0.17, -0.28, 0.945)).normalized()
        hit, nrm = surface_hit(body.ob, V((s * 0.014, 0.258, 0.380)), V((s * 0.30, -0.15, 1.0)))
        facing = V((s * 0.45, 1.0, 0.0)).normalized()
        acr = up.cross(facing).normalized()
        n_e = acr.cross(up).normalized()
        if n_e.dot(facing) < 0:
            n_e = -n_e
        k = next(i for i, b in enumerate(BONES) if b[0] == f"ear_{tg}")
        BONES[k] = (f"ear_{tg}", tuple(hit), tuple(hit + up * 0.18), "head", False)
        e = card(f"HA_Ear_{tg}", hit - up * 0.010, up, acr, n_e, 0.185, 0.068, m_ef, under=m_eb,
                 profile=lambda x: max(0.05, math.sin(math.pi * min(1.0, 0.26 + 0.74 * x)) ** 0.80),
                 cup=0.30, curve=0.04, thick=0.006, n_len=12, pointed=True)
        set_group(e, solid(f"ear_{tg}"))
        parts.append(e)

    mesh_ob, rig, stats = finalize(parts, BONES, "Formosan_Hare", STEM,
                                    style=dict(head=1.5, muzzle=0.8, leg=0.86, leg_thick=1.2, width=1.26, height=1.08, length=0.88, eye=0.98, tris=2600, lift=1.14, vivid=1.2))
    previews(STEM, (0, 0.03, 0.26), 1.20,
             closeups=[((0, 0.30, 0.42), 140, 10, 0.42), ((0, 0.30, 0.44), 180, 6, 0.40), ((0, 0.27, 0.44), 90, 2, 0.48)])
    return stats


if __name__ == "__main__":
    import json
    print("STATS " + json.dumps(build()))
