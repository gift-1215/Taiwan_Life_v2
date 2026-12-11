"""
Taiwan Life — Organic Stylized 3D Mammals Builder v4 (Blender 5.x)
Anti-plastic tactile materials (baked Normal Maps + Roughness Maps + low organic specular),
sculpted anatomy, firmly rooted muntjac antlers, and full Blender Armatures exported to public/models/<id>.glb.

Species:
  1. leopardcat (石虎, Prionailurus bengalensis)
  2. bear       (臺灣黑熊, Ursus thibetanus formosanus)
  3. muntjac    (山羌, Muntiacus reevesi micrurus)  [renamed from deer, antlers fused deep into skull]
  4. civet      (白鼻心, Paguma larvata taivana)
  5. pangolin   (臺灣穿山甲, Manis pentadactyla pentadactyla)
  6. hare       (臺灣野兔, Lepus sinensis formosus)
"""

import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    clear_scene, hex_rgb, smoothstep, make_vibrant_material,
    make_loft_mesh, ellipse_ring, add_sphere_part, add_cone_part,
    add_paw_toes, add_split_hoof, add_expressive_eyes, pack_texture,
    pack_normal_map, pack_roughness_map, fur_micro_maps,
    finalize_and_export,
)


def _make_leg(parts, prefix, pts, mat, uv_u, uv_v, n_seg=12):
    rings = []
    for i, (pt, rx, ry) in enumerate(pts):
        axis = (pts[i+1][0] - pt) if i < len(pts) - 1 else Vector((0, 0, -1))
        if i >= len(pts) - 2:
            axis = Vector((0, 0, -1))
        rings.append(ellipse_ring(pt, rx, ry, n_seg=n_seg, axis_dir=axis, up_hint=Vector((0, 1, 0))))
    leg = make_loft_mesh(prefix, rings, cap_start=True, cap_end=True, uv_u_range=uv_u, uv_v_range=uv_v, smooth=True)
    leg.data.materials.append(mat)
    parts.append(leg)
    return leg


# ==============================================================================
# 1. LEOPARD CAT (石虎) — Vibrant Golden-Apricot Velvet Fur + Sculpted Feline Toes
# ==============================================================================
def build_leopardcat():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    c_tawny   = hex_rgb("#eba952")
    c_back    = hex_rgb("#cf8234")
    c_cream   = hex_rgb("#fff6e4")
    c_spot    = hex_rgb("#3f2614")
    c_rosette = hex_rgb("#8e5628")
    c_ear_blk = hex_rgb("#2b1f1a")
    c_ear_wht = hex_rgb("#ffffff")
    c_ear_in  = hex_rgb("#f5c6a5")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_tawny

    # Body (u: 0..0.5, v: 0..0.6)
    m_body = (U < 0.50) & (V < 0.60)
    bu, bv = U / 0.50, V / 0.60
    belly_dist = np.abs(bu - 0.5) * 2.0
    dorsal = smoothstep(0.55, 0.98, belly_dist)
    belly = 1.0 - smoothstep(0.18, 0.44, belly_dist)
    body_col = c_tawny * (1.0 - dorsal[..., None] * 0.42) + c_back * (dorsal[..., None] * 0.42)
    body_col = body_col * (1.0 - belly[..., None]) + c_cream * belly[..., None]

    for s_off in (-0.045, 0.045):
        du = np.minimum(np.abs(bu - (s_off % 1.0)), 1.0 - np.abs(bu - (s_off % 1.0)))
        dstripe = (1.0 - smoothstep(0.012, 0.024, du)) * smoothstep(0.06, 0.16, bv) * (1.0 - smoothstep(0.84, 0.96, bv))
        dstripe *= 0.55 + 0.45 * np.sin(bv * 26.0)
        body_col = body_col * (1.0 - dstripe[..., None] * 0.65) + c_spot * (dstripe[..., None] * 0.65)

    flank_u = np.where(bu <= 0.5, bu, 1.0 - bu)
    spots = [
        (0.11, 0.14, 0.036, 0.042, True), (0.24, 0.12, 0.034, 0.040, True),
        (0.17, 0.24, 0.038, 0.045, True), (0.30, 0.25, 0.032, 0.038, False),
        (0.09, 0.34, 0.034, 0.044, True), (0.23, 0.36, 0.040, 0.046, True),
        (0.35, 0.38, 0.028, 0.034, False), (0.14, 0.48, 0.038, 0.045, True),
        (0.28, 0.50, 0.036, 0.042, True), (0.10, 0.61, 0.034, 0.042, True),
        (0.22, 0.63, 0.038, 0.045, True), (0.34, 0.64, 0.028, 0.034, False),
        (0.16, 0.74, 0.033, 0.040, False), (0.28, 0.76, 0.032, 0.038, False),
        (0.12, 0.85, 0.028, 0.036, False), (0.24, 0.87, 0.026, 0.034, False),
        (0.42, 0.86, 0.036, 0.019, False), (0.45, 0.77, 0.032, 0.018, False),
    ]
    for su, sv, ru, rv, is_ros in spots:
        d = np.sqrt(((flank_u - su) / ru) ** 2 + ((bv - sv) / rv) ** 2)
        outer = 1.0 - smoothstep(0.80, 1.04, d)
        scol = c_spot * (1.0 - (1.0 - smoothstep(0.34, 0.56, d))[..., None] * 0.52) + c_rosette * ((1.0 - smoothstep(0.34, 0.56, d))[..., None] * 0.52) if is_ros else c_spot
        body_col = body_col * (1.0 - outer[..., None] * 0.92) + scol * (outer[..., None] * 0.92)
    img[:, :, :3] = np.where(m_body[..., None], body_col, img[:, :, :3])

    # Head (u: 0.5..1.0, v: 0..0.55)
    m_head = (U >= 0.50) & (V < 0.55)
    hu, hv = (U - 0.50) / 0.50, V / 0.55
    hs = np.where(hu <= 0.5, hu, 1.0 - hu)
    head_col = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    white_low = np.clip(smoothstep(0.28, 0.42, hs) + smoothstep(0.66, 0.82, hv) * smoothstep(0.13, 0.28, hs), 0, 1)
    head_col = head_col * (1.0 - white_low[..., None]) + c_cream * white_low[..., None]
    fv = smoothstep(0.06, 0.18, hv) * (1.0 - smoothstep(0.72, 0.84, hv))
    wc = 0.056 + (0.68 - hv) * 0.022
    w_st = (1.0 - smoothstep(0.018, 0.028, np.abs(hs - wc))) * fv
    head_col = head_col * (1.0 - w_st[..., None]) + c_ear_wht * w_st[..., None]
    c_dk = (1.0 - smoothstep(0.015, 0.025, hs)) * fv * smoothstep(0.10, 0.22, hv)
    o_dk = (1.0 - smoothstep(0.014, 0.024, np.abs(hs - (wc + 0.044)))) * fv
    cv = smoothstep(0.24, 0.36, hv) * (1.0 - smoothstep(0.62, 0.72, hv))
    ck = (1.0 - smoothstep(0.012, 0.022, np.abs(hs - (0.21 + (0.65 - hv) * 0.05)))) * cv + \
         (1.0 - smoothstep(0.011, 0.020, np.abs(hs - (0.28 + (0.65 - hv) * 0.04)))) * cv * 0.82
    dk = np.clip(c_dk + o_dk + ck, 0, 1)
    head_col = head_col * (1.0 - dk[..., None] * 0.90) + c_spot * (dk[..., None] * 0.90)
    img[:, :, :3] = np.where(m_head[..., None], head_col, img[:, :, :3])

    # Tail (u: 0..0.5, v: 0.6..1.0)
    m_tail = (U < 0.50) & (V >= 0.60)
    tu, tv = U / 0.50, (V - 0.60) / 0.40
    tcol = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    tcol = tcol * (1.0 - (1.0 - smoothstep(0.22, 0.45, np.abs(tu - 0.5) * 2.0))[..., None] * 0.40) + c_cream * ((1.0 - smoothstep(0.22, 0.45, np.abs(tu - 0.5) * 2.0))[..., None] * 0.40)
    tdk = np.clip(smoothstep(0.32, 0.52, np.sin(tv * math.tau * 5.6 - 0.4)) * smoothstep(0.08, 0.18, tv) * 0.88 + smoothstep(0.84, 0.91, tv), 0, 1)
    tcol = tcol * (1.0 - tdk[..., None]) + c_spot * tdk[..., None]
    img[:, :, :3] = np.where(m_tail[..., None], tcol, img[:, :, :3])

    # Legs (u: 0.5..0.78, v: 0.55..1.0)
    m_legs = (U >= 0.50) & (U < 0.78) & (V >= 0.55)
    lu, lv = (U - 0.50) / 0.28, (V - 0.55) / 0.45
    lcol = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    l_in = 1.0 - smoothstep(0.20, 0.48, np.abs(lu - 0.5) * 2.0)
    lcol = lcol * (1.0 - l_in[..., None] * 0.55) + c_cream * (l_in[..., None] * 0.55)
    for sp_v in (0.20, 0.36, 0.52):
        for sp_u in (0.16, 0.84):
            sm = 1.0 - smoothstep(0.75, 1.05, np.sqrt(((lu - sp_u) / 0.13) ** 2 + ((lv - sp_v) / 0.062) ** 2))
            lcol = lcol * (1.0 - sm[..., None] * 0.82) + c_spot * (sm[..., None] * 0.82)
    lcol = lcol * (1.0 - smoothstep(0.80, 0.95, lv)[..., None] * 0.35) + c_cream * (smoothstep(0.80, 0.95, lv)[..., None] * 0.35)
    img[:, :, :3] = np.where(m_legs[..., None], lcol, img[:, :, :3])

    # Ears (u: 0.78..1.0, v: 0.55..1.0)
    m_ears = (U >= 0.78) & (V >= 0.55)
    eu, ev = (U - 0.78) / 0.22, (V - 0.55) / 0.45
    ecol = np.broadcast_to(c_ear_blk, (size, size, 3)).copy()
    fdist = np.minimum(eu, 1.0 - eu)
    in_ov = 1.0 - smoothstep(0.68, 0.90, np.sqrt((fdist / 0.20) ** 2 + ((ev - 0.44) / 0.36) ** 2))
    ecol = ecol * (1.0 - in_ov[..., None]) + c_ear_in * in_ov[..., None]
    wspot = 1.0 - smoothstep(0.72, 0.96, np.sqrt(((eu - 0.50) / 0.145) ** 2 + ((ev - 0.52) / 0.20) ** 2))
    ecol = ecol * (1.0 - wspot[..., None]) + c_ear_wht * wspot[..., None]
    img[:, :, :3] = np.where(m_ears[..., None], ecol, img[:, :, :3])

    lc_nrm, lc_rgh = fur_micro_maps("LC", size=512, seed=11, base_rough=0.86, rough_var=0.08, strength=2.2)
    mat_coat = make_vibrant_material("Mat_LC_Coat", image=pack_texture("LC_Coat", img),
                                     roughness=0.86, sheen=0.48, specular=0.09,
                                     normal_map=lc_nrm, normal_strength=0.65, roughness_map=lc_rgh)
    mat_nose = make_vibrant_material("Mat_LC_Nose", hex_color="#df7a6d", roughness=0.45, sheen=0.0, specular=0.22)
    mat_toe  = make_vibrant_material("Mat_LC_Toe", hex_color="#f2d2a4", roughness=0.86, sheen=0.35, specular=0.08)
    mat_claw = make_vibrant_material("Mat_LC_Claw", hex_color="#fff7e8", roughness=0.42, sheen=0.0, specular=0.22)

    parts = []
    body_prof = [
        (-0.42, 0.40, 0.055, 0.060, 0.05, 0.05), (-0.35, 0.44, 0.132, 0.134, 0.06, 0.04),
        (-0.22, 0.455, 0.146, 0.146, 0.06, 0.04), (-0.07, 0.445, 0.128, 0.128, 0.05, 0.09),
        (0.09,  0.448, 0.138, 0.146, 0.06, 0.05), (0.24,  0.460, 0.148, 0.156, 0.06, 0.04),
        (0.35,  0.505, 0.118, 0.126, 0.05, 0.04), (0.42,  0.555, 0.098, 0.102, 0.04, 0.04),
    ]
    brings = []
    for i, (y, z, rx, rz, tf, bf) in enumerate(body_prof):
        ax = Vector((0, body_prof[i+1][0]-y, body_prof[i+1][1]-z)) if i < len(body_prof)-1 else Vector((0, y-body_prof[i-1][0], z-body_prof[i-1][1]))
        brings.append(ellipse_ring(Vector((0, y, z)), rx, rz, n_seg=16, axis_dir=ax, top_flat=tf, bot_flat=bf))
    torso = make_loft_mesh("LC_Torso", brings, True, True, (0.0, 0.60), (0.0, 0.50), True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    head_prof = [
        (0.38, 0.585, 0.092, 0.092, 0.05, 0.05, 0.00), (0.43, 0.618, 0.130, 0.124, 0.08, 0.05, 0.10),
        (0.49, 0.614, 0.134, 0.116, 0.10, 0.06, 0.14), (0.55, 0.594, 0.102, 0.090, 0.08, 0.08, 0.04),
        (0.595, 0.574, 0.072, 0.064, 0.06, 0.10, 0.00), (0.625, 0.568, 0.044, 0.040, 0.06, 0.08, 0.00),
    ]
    hrings = [ellipse_ring(Vector((0, y, z)), rx, rz, 16, Vector((0, 1.0, -0.22)), top_flat=tf, bot_flat=bf, cheek_pinch=cp) for y, z, rx, rz, tf, bf, cp in head_prof]
    head = make_loft_mesh("LC_Head", hrings, True, True, (0.0, 0.55), (0.50, 1.00), True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    parts.append(add_sphere_part("LC_Nose", (0, 0.634, 0.574), (0.026, 0.015, 0.019), mat_nose, rot=(math.radians(14), 0, 0)))
    add_expressive_eyes(parts, "LC", 0.068, 0.564, 0.614, 0.031, "#f2b824", yaw_deg=24, pitch_deg=-6, pupil_aspect=(0.44, 0.76))

    for side in (-1, 1):
        ear_specs = [(0.00, 0.048, 0.028), (0.028, 0.050, 0.024), (0.060, 0.044, 0.018), (0.084, 0.032, 0.013), (0.096, 0.016, 0.008)]
        bp = Vector((side * 0.078, 0.455, 0.696))
        rm = Euler((math.radians(8), math.radians(side * 20), math.radians(-side * 14)), 'XYZ').to_matrix()
        erings = [[bp + rm @ Vector((math.sin(i/12*math.tau)*rx, math.cos(i/12*math.tau)*ry*(0.65 if math.cos(i/12*math.tau)>0 else 1.0), h)) for i in range(12)] for h, rx, ry in ear_specs]
        ear = make_loft_mesh(f"LC_Ear_{side}", erings, True, True, (0.55, 1.00), (0.78, 1.00), True)
        ear.data.materials.append(mat_coat)
        parts.append(ear)

        _make_leg(parts, f"LC_FL_{side}", [
            (Vector((side*0.068, 0.22, 0.46)), 0.056, 0.066), (Vector((side*0.088, 0.21, 0.36)), 0.054, 0.062),
            (Vector((side*0.092, 0.20, 0.26)), 0.044, 0.050), (Vector((side*0.088, 0.215, 0.14)), 0.034, 0.038),
            (Vector((side*0.086, 0.225, 0.05)), 0.030, 0.034), (Vector((side*0.086, 0.252, 0.020)), 0.037, 0.044),
            (Vector((side*0.086, 0.256, 0.002)), 0.034, 0.038),
        ], mat_coat, (0.50, 0.78), (0.55, 1.00))
        add_paw_toes(parts, f"LC_FL_Paw_{side}", (side*0.086, 0.262, 0.002), 3, 0.026, 0.036, 0.015, mat_toe, mat_claw, 0.016)

        _make_leg(parts, f"LC_BL_{side}", [
            (Vector((side*0.072, -0.25, 0.46)), 0.064, 0.080), (Vector((side*0.094, -0.23, 0.36)), 0.060, 0.074),
            (Vector((side*0.096, -0.21, 0.27)), 0.050, 0.058), (Vector((side*0.094, -0.30, 0.17)), 0.036, 0.042),
            (Vector((side*0.092, -0.285, 0.055)), 0.030, 0.034), (Vector((side*0.092, -0.258, 0.020)), 0.037, 0.044),
            (Vector((side*0.092, -0.254, 0.002)), 0.034, 0.038),
        ], mat_coat, (0.50, 0.78), (0.55, 1.00))
        add_paw_toes(parts, f"LC_BL_Paw_{side}", (side*0.092, -0.246, 0.002), 3, 0.026, 0.036, 0.015, mat_toe, mat_claw, 0.016)

    tpts = [
        (Vector((0.0, -0.40, 0.42)), 0.056, 0.056), (Vector((0.01, -0.52, 0.37)), 0.052, 0.052),
        (Vector((0.03, -0.64, 0.30)), 0.050, 0.050), (Vector((0.04, -0.76, 0.26)), 0.048, 0.048),
        (Vector((0.03, -0.87, 0.28)), 0.044, 0.044), (Vector((0.01, -0.95, 0.32)), 0.034, 0.034),
    ]
    trings = [ellipse_ring(pt, rx, rz, 12, (tpts[i+1][0]-pt) if i < len(tpts)-1 else (pt-tpts[i-1][0])) for i, (pt, rx, rz) in enumerate(tpts)]
    tail = make_loft_mesh("LC_Tail", trings, True, True, (0.60, 1.00), (0.0, 0.50), True)
    tail.data.materials.append(mat_coat)
    parts.append(tail)

    bones = [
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
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_upper_{tag}", (side*0.088, 0.21, 0.42), (side*0.092, 0.20, 0.24), "chest", False),
            (f"leg_F_lower_{tag}", (side*0.092, 0.20, 0.24), (side*0.086, 0.225, 0.04), f"leg_F_upper_{tag}", True),
            (f"paw_F_{tag}", (side*0.086, 0.225, 0.04), (side*0.086, 0.28, 0.01), f"leg_F_lower_{tag}", True),
            (f"leg_B_upper_{tag}", (side*0.094, -0.24, 0.42), (side*0.094, -0.30, 0.17), "pelvis", False),
            (f"leg_B_lower_{tag}", (side*0.094, -0.30, 0.17), (side*0.092, -0.285, 0.04), f"leg_B_upper_{tag}", True),
            (f"paw_B_{tag}", (side*0.092, -0.285, 0.04), (side*0.092, -0.23, 0.01), f"leg_B_lower_{tag}", True),
        ]
    finalize_and_export("Taiwan_LeopardCat", parts, torso, bones, "leopardcat", (0.0, 0.02, 0.36), 2.35, 1.50)
    print("DONE: leopardcat")


# ==============================================================================
# 2. FORMOSAN BLACK BEAR (臺灣黑熊) — Shaggy Velvety Charcoal-Indigo + Crisp V-Mark
# ==============================================================================
def build_bear():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    c_black  = hex_rgb("#2e313a")
    c_sheen  = hex_rgb("#444856")
    c_vmark  = hex_rgb("#fff6de")
    c_muzzle = hex_rgb("#b88d65")
    c_chin   = hex_rgb("#efe2c8")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_black

    m_body = (U < 0.50)
    bu, bv = U / 0.50, V
    dorsal = smoothstep(0.60, 0.98, np.abs(bu - 0.5) * 2.0)
    bcol = c_black * (1.0 - dorsal[..., None] * 0.35) + c_sheen * (dorsal[..., None] * 0.35)
    du = np.abs(bu - 0.5)
    v_line = 0.76 + du * 0.92
    v_band = (1.0 - smoothstep(0.032, 0.048, np.abs(bv - v_line))) * (1.0 - smoothstep(0.18, 0.22, du))
    bcol = bcol * (1.0 - v_band[..., None]) + c_vmark * v_band[..., None]
    img[:, :, :3] = np.where(m_body[..., None], bcol, img[:, :, :3])

    m_head = (U >= 0.50)
    hu, hv = (U - 0.50) / 0.50, V
    hs = np.where(hu <= 0.5, hu, 1.0 - hu)
    hcol = np.broadcast_to(c_black, (size, size, 3)).copy()
    muz = smoothstep(0.56, 0.72, hv)
    hcol = hcol * (1.0 - muz[..., None]) + c_muzzle * muz[..., None]
    chin = smoothstep(0.32, 0.46, hs) * smoothstep(0.68, 0.85, hv)
    hcol = hcol * (1.0 - chin[..., None] * 0.75) + c_chin * (chin[..., None] * 0.75)
    img[:, :, :3] = np.where(m_head[..., None], hcol, img[:, :, :3])

    b_nrm, b_rgh = fur_micro_maps("Bear", size=512, seed=21, base_rough=0.88, rough_var=0.08, strength=2.8)
    mat_coat = make_vibrant_material("Mat_Bear_Coat", image=pack_texture("Bear_Coat", img),
                                     roughness=0.88, sheen=0.52, specular=0.08,
                                     normal_map=b_nrm, normal_strength=0.75, roughness_map=b_rgh)
    mat_dark = make_vibrant_material("Mat_Bear_Dark", hex_color="#2e313a",
                                     roughness=0.88, sheen=0.48, specular=0.08,
                                     normal_map=b_nrm, normal_strength=0.65, roughness_map=b_rgh)
    mat_ear_in = make_vibrant_material("Mat_Bear_EarIn", hex_color="#8a6a55", roughness=0.86, sheen=0.25, specular=0.08)
    mat_nose = make_vibrant_material("Mat_Bear_Nose", hex_color="#1c1a1d", roughness=0.42, sheen=0.0, specular=0.24)
    mat_claw = make_vibrant_material("Mat_Bear_Claw", hex_color="#e6d6b8", roughness=0.46, sheen=0.0, specular=0.20)

    parts = []
    body_prof = [
        (-0.56, 0.54, 0.14, 0.15, 0.05, 0.05),
        (-0.44, 0.60, 0.28, 0.27, 0.08, 0.06),
        (-0.22, 0.62, 0.32, 0.30, 0.08, 0.06),
        (0.04,  0.64, 0.31, 0.31, 0.08, 0.06),
        (0.28,  0.69, 0.32, 0.34, 0.05, 0.06),
        (0.46,  0.70, 0.25, 0.27, 0.06, 0.06),
        (0.56,  0.73, 0.19, 0.20, 0.05, 0.05),
    ]
    brings = []
    for i, (y, z, rx, rz, tf, bf) in enumerate(body_prof):
        ax = Vector((0, body_prof[i+1][0]-y, body_prof[i+1][1]-z)) if i < len(body_prof)-1 else Vector((0, y-body_prof[i-1][0], z-body_prof[i-1][1]))
        brings.append(ellipse_ring(Vector((0, y, z)), rx, rz, 16, ax, top_flat=tf, bot_flat=bf))
    torso = make_loft_mesh("Bear_Torso", brings, True, True, (0.0, 1.0), (0.0, 0.50), True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    head_prof = [
        (0.48, 0.75, 0.18, 0.18, 0.05, 0.05, 0.00),
        (0.58, 0.78, 0.23, 0.22, 0.08, 0.06, 0.10),
        (0.68, 0.77, 0.21, 0.19, 0.08, 0.08, 0.06),
        (0.79, 0.73, 0.135, 0.125, 0.08, 0.10, 0.00),
        (0.90, 0.70, 0.105, 0.095, 0.08, 0.10, 0.00),
        (0.96, 0.69, 0.072, 0.064, 0.08, 0.08, 0.00),
    ]
    hrings = [ellipse_ring(Vector((0, y, z)), rx, rz, 16, Vector((0, 1.0, -0.18)), top_flat=tf, bot_flat=bf, cheek_pinch=cp) for y, z, rx, rz, tf, bf, cp in head_prof]
    head = make_loft_mesh("Bear_Head", hrings, True, True, (0.0, 1.0), (0.50, 1.00), True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    parts.append(add_sphere_part("Bear_Nose", (0, 0.975, 0.705), (0.062, 0.036, 0.042), mat_nose))
    add_expressive_eyes(parts, "Bear", 0.128, 0.795, 0.795, 0.044, "#b87333", yaw_deg=22, pitch_deg=-4, pupil_aspect=(0.58, 0.62))

    for side in (-1, 1):
        ep = Vector((side * 0.175, 0.60, 0.945))
        rot = (math.radians(8), math.radians(side * 24), math.radians(-side * 12))
        parts.append(add_sphere_part(f"Bear_EarO_{side}", ep, (0.092, 0.042, 0.092), mat_dark, rot=rot))
        parts.append(add_sphere_part(f"Bear_EarI_{side}", ep + Vector((side*0.004, 0.024, -0.004)), (0.056, 0.022, 0.056), mat_ear_in, rot=rot))

        _make_leg(parts, f"Bear_FL_{side}", [
            (Vector((side*0.16, 0.30, 0.64)), 0.135, 0.150),
            (Vector((side*0.21, 0.31, 0.44)), 0.118, 0.130),
            (Vector((side*0.21, 0.32, 0.24)), 0.098, 0.106),
            (Vector((side*0.21, 0.34, 0.08)), 0.094, 0.105),
            (Vector((side*0.21, 0.38, 0.03)), 0.108, 0.125),
            (Vector((side*0.21, 0.385, 0.002)), 0.100, 0.115),
        ], mat_dark, (0.0, 0.1), (0.0, 0.1))
        add_paw_toes(parts, f"Bear_FL_Paw_{side}", (side*0.21, 0.40, 0.005), 4, 0.068, 0.075, 0.030, mat_dark, mat_claw, 0.048)

        _make_leg(parts, f"Bear_BL_{side}", [
            (Vector((side*0.16, -0.34, 0.60)), 0.145, 0.165),
            (Vector((side*0.22, -0.32, 0.42)), 0.126, 0.145),
            (Vector((side*0.22, -0.38, 0.22)), 0.098, 0.112),
            (Vector((side*0.22, -0.36, 0.07)), 0.094, 0.110),
            (Vector((side*0.22, -0.31, 0.03)), 0.108, 0.135),
            (Vector((side*0.22, -0.305, 0.002)), 0.100, 0.125),
        ], mat_dark, (0.0, 0.1), (0.0, 0.1))
        add_paw_toes(parts, f"Bear_BL_Paw_{side}", (side*0.22, -0.28, 0.005), 4, 0.068, 0.075, 0.030, mat_dark, mat_claw, 0.045)

    parts.append(add_sphere_part("Bear_Tail", (0, -0.58, 0.56), (0.072, 0.088, 0.072), mat_dark))

    bones = [
        ("root", (0, 0, 0), (0, 0, 0.2), None, False),
        ("pelvis", (0, -0.34, 0.60), (0, -0.05, 0.63), "root", False),
        ("spine_mid", (0, -0.05, 0.63), (0, 0.24, 0.68), "pelvis", True),
        ("chest", (0, 0.24, 0.68), (0, 0.48, 0.71), "spine_mid", True),
        ("neck", (0, 0.48, 0.71), (0, 0.60, 0.76), "chest", True),
        ("head", (0, 0.60, 0.76), (0, 0.92, 0.70), "neck", True),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_upper_{tag}", (side*0.21, 0.31, 0.58), (side*0.21, 0.32, 0.28), "chest", False),
            (f"leg_F_lower_{tag}", (side*0.21, 0.32, 0.28), (side*0.21, 0.36, 0.04), f"leg_F_upper_{tag}", True),
            (f"leg_B_upper_{tag}", (side*0.22, -0.32, 0.56), (side*0.22, -0.38, 0.24), "pelvis", False),
            (f"leg_B_lower_{tag}", (side*0.22, -0.38, 0.24), (side*0.22, -0.34, 0.04), f"leg_B_upper_{tag}", True),
        ]
    finalize_and_export("Formosan_BlackBear", parts, torso, bones, "bear", (0.0, 0.08, 0.50), 3.0, 1.95)
    print("DONE: bear")


# ==============================================================================
# 3. FORMOSAN REEVES'S MUNTJAC (山羌) — Renamed from deer + Fused Continuous Antlers!
# ==============================================================================
def build_muntjac():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    c_russet = hex_rgb("#d67f44")
    c_back   = hex_rgb("#ae5b2a")
    c_cream  = hex_rgb("#fff3dc")
    c_dark   = hex_rgb("#3b261a")
    c_ped    = hex_rgb("#a85d34")
    c_horn   = hex_rgb("#e5d0ab")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_russet

    # Body (u: 0..0.44, v: 0..1.0)
    m_body = U < 0.44
    bu, bv = U / 0.44, V
    bd = np.abs(bu - 0.5) * 2.0
    bcol = c_russet * (1.0 - smoothstep(0.60, 0.98, bd)[..., None] * 0.45) + c_back * (smoothstep(0.60, 0.98, bd)[..., None] * 0.45)
    belly = 1.0 - smoothstep(0.16, 0.40, bd)
    bcol = bcol * (1.0 - belly[..., None]) + c_cream * belly[..., None]
    img[:, :, :3] = np.where(m_body[..., None], bcol, img[:, :, :3])

    # Head (u: 0.44..0.88, v: 0..1.0)
    m_head = (U >= 0.44) & (U < 0.88)
    hu, hv = (U - 0.44) / 0.44, V
    hs = np.where(hu <= 0.5, hu, 1.0 - hu)
    hcol = np.broadcast_to(c_russet, (size, size, 3)).copy()
    chin = smoothstep(0.32, 0.46, hs)
    hcol = hcol * (1.0 - chin[..., None]) + c_cream * chin[..., None]
    # Iconic dark V-mark on forehead leading right into the antler pedicles
    v_x = 0.025 + (0.72 - hv) * 0.12
    v_mk = (1.0 - smoothstep(0.016, 0.028, np.abs(hs - v_x))) * smoothstep(0.18, 0.28, hv) * (1.0 - smoothstep(0.68, 0.78, hv))
    hcol = hcol * (1.0 - v_mk[..., None] * 0.92) + c_dark * (v_mk[..., None] * 0.92)
    img[:, :, :3] = np.where(m_head[..., None], hcol, img[:, :, :3])

    # Continuous Pedicle -> Burr -> Antler UV strip (u: 0.88..1.0, v: 0..1.0)
    m_ant = U >= 0.88
    # Lower 48% is furred russet pedicle, transition burr band at 0.48..0.55, upper 45% is warm bone antler!
    burr_t = smoothstep(0.46, 0.54, V)
    acol = c_ped * (1.0 - burr_t[..., None]) + c_horn * burr_t[..., None]
    burr_ring = np.exp(-(((V - 0.50) / 0.04) ** 2))
    acol = acol * (1.0 - burr_ring[..., None] * 0.45) + c_dark * (burr_ring[..., None] * 0.45)
    img[:, :, :3] = np.where(m_ant[..., None], acol, img[:, :, :3])

    m_nrm, m_rgh = fur_micro_maps("Muntjac", size=512, seed=31, base_rough=0.85, rough_var=0.08, strength=2.0)
    mat_coat = make_vibrant_material("Mat_Muntjac_Coat", image=pack_texture("Muntjac_Coat", img),
                                     roughness=0.85, sheen=0.40, specular=0.10,
                                     normal_map=m_nrm, normal_strength=0.60, roughness_map=m_rgh)
    mat_leg  = make_vibrant_material("Mat_Muntjac_Leg", hex_color="#9e5c32",
                                     roughness=0.84, sheen=0.30, specular=0.10,
                                     normal_map=m_nrm, normal_strength=0.50, roughness_map=m_rgh)
    mat_hoof = make_vibrant_material("Mat_Muntjac_Hoof", hex_color="#2a201b", roughness=0.45, sheen=0.0, specular=0.22)
    mat_horn = make_vibrant_material("Mat_Muntjac_Horn", hex_color="#e5d0ab", roughness=0.58, sheen=0.0, specular=0.18)
    mat_ear_in = make_vibrant_material("Mat_Muntjac_EarIn", hex_color="#f5d8be", roughness=0.84, sheen=0.25, specular=0.08)
    mat_white = make_vibrant_material("Mat_Muntjac_White", hex_color="#ffffff", roughness=0.86, sheen=0.35, specular=0.08)

    parts = []
    body_prof = [
        (-0.44, 0.52, 0.06, 0.07, 0.04, 0.04),
        (-0.34, 0.56, 0.145, 0.155, 0.06, 0.04),
        (-0.14, 0.55, 0.155, 0.160, 0.06, 0.06),
        (0.10,  0.55, 0.150, 0.165, 0.06, 0.05),
        (0.28,  0.59, 0.135, 0.160, 0.06, 0.04),
        (0.38,  0.71, 0.100, 0.115, 0.04, 0.04),
        (0.45,  0.84, 0.082, 0.092, 0.04, 0.04),
    ]
    brings = []
    for i, (y, z, rx, rz, tf, bf) in enumerate(body_prof):
        ax = Vector((0, body_prof[i+1][0]-y, body_prof[i+1][1]-z)) if i < len(body_prof)-1 else Vector((0, y-body_prof[i-1][0], z-body_prof[i-1][1]))
        brings.append(ellipse_ring(Vector((0, y, z)), rx, rz, 14, ax, top_flat=tf, bot_flat=bf))
    torso = make_loft_mesh("Muntjac_Torso", brings, True, True, (0.0, 1.0), (0.0, 0.44), True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    head_prof = [
        (0.39, 0.87, 0.078, 0.085, 0.04, 0.04, 0.0),
        (0.47, 0.90, 0.108, 0.110, 0.06, 0.04, 0.04),
        (0.57, 0.88, 0.092, 0.092, 0.06, 0.06, 0.0),
        (0.67, 0.84, 0.062, 0.062, 0.06, 0.08, 0.0),
        (0.76, 0.82, 0.042, 0.042, 0.06, 0.06, 0.0),
    ]
    hrings = [ellipse_ring(Vector((0, y, z)), rx, rz, 14, Vector((0, 1.0, -0.25)), top_flat=tf, bot_flat=bf) for y, z, rx, rz, tf, bf, _ in head_prof]
    head = make_loft_mesh("Muntjac_Head", hrings, True, True, (0.0, 1.0), (0.44, 0.88), True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    parts.append(add_sphere_part("Muntjac_Nose", (0, 0.772, 0.825), (0.032, 0.020, 0.024), mat_hoof))
    add_expressive_eyes(parts, "Muntjac", 0.086, 0.575, 0.895, 0.030, "#63361c", yaw_deg=36, pitch_deg=-4, pupil_aspect=(0.68, 0.54))

    for side in (-1, 1):
        # Sculpted hollow leaf-shaped ears rooted solidly into skull
        especs = [(0.00, 0.034, 0.022), (0.035, 0.046, 0.020), (0.085, 0.042, 0.015), (0.130, 0.026, 0.010), (0.155, 0.010, 0.006)]
        ep = Vector((side * 0.068, 0.455, 0.945))
        rm = Euler((math.radians(-12), math.radians(side * 40), math.radians(-side * 16)), 'XYZ').to_matrix()
        erings = [[ep + rm @ Vector((math.sin(i/12*math.tau)*rx, math.cos(i/12*math.tau)*ry*(0.60 if math.cos(i/12*math.tau)>0 else 1.0), h)) for i in range(12)] for h, rx, ry in especs]
        ear = make_loft_mesh(f"Muntjac_Ear_{side}", erings, True, True, (0.1, 0.3), (0.1, 0.2), True)
        ear.data.materials.append(mat_leg)
        parts.append(ear)
        parts.append(add_sphere_part(f"Muntjac_EarIn_{side}", ep + rm @ Vector((0, 0.010, 0.072)), (0.024, 0.008, 0.052), mat_ear_in, rot=rm.to_euler()))

        # CONTINUOUS SINGLE-MESH PEDICLE + BURR + CURVED MUNTJAC ANTLER!
        # Starts deep inside cranium (z=0.930, head crown is z~1.00) so it NEVER detaches!
        ant_pts = [
            (Vector((side*0.036, 0.500, 0.930)), 0.022, 0.022),  # anchored deep inside skull
            (Vector((side*0.042, 0.492, 0.975)), 0.020, 0.020),  # emerging through forehead
            (Vector((side*0.049, 0.480, 1.015)), 0.017, 0.017),  # furred pedicle shaft
            (Vector((side*0.055, 0.468, 1.036)), 0.022, 0.022),  # bony burr ring
            (Vector((side*0.062, 0.452, 1.068)), 0.015, 0.015),  # main antler beam curving back
            (Vector((side*0.064, 0.434, 1.104)), 0.011, 0.011),  # graceful inward-curving tip
            (Vector((side*0.056, 0.422, 1.132)), 0.005, 0.005),  # tapered tip
        ]
        arings = [ellipse_ring(pt, rx, rz, 10, (ant_pts[i+1][0]-pt) if i < len(ant_pts)-1 else (pt-ant_pts[i-1][0])) for i, (pt, rx, rz) in enumerate(ant_pts)]
        antler = make_loft_mesh(f"Muntjac_Antler_{side}", arings, True, True, (0.0, 1.0), (0.88, 1.00), True)
        antler.data.materials.append(mat_coat)
        parts.append(antler)

        # Authentic tiny forward brow-tine fused directly into the burr!
        brow_pts = [
            (Vector((side*0.055, 0.468, 1.036)), 0.012, 0.012),
            (Vector((side*0.060, 0.486, 1.054)), 0.008, 0.008),
            (Vector((side*0.062, 0.498, 1.068)), 0.004, 0.004),
        ]
        br_rings = [ellipse_ring(pt, rx, rz, 8, (brow_pts[i+1][0]-pt) if i < len(brow_pts)-1 else (pt-brow_pts[i-1][0])) for i, (pt, rx, rz) in enumerate(brow_pts)]
        btine = make_loft_mesh(f"Muntjac_BrowTine_{side}", br_rings, True, True, (0.6, 1.0), (0.88, 1.00), True)
        btine.data.materials.append(mat_horn)
        parts.append(btine)

        _make_leg(parts, f"Muntjac_FL_{side}", [
            (Vector((side*0.075, 0.24, 0.54)), 0.056, 0.064),
            (Vector((side*0.096, 0.24, 0.36)), 0.036, 0.042),
            (Vector((side*0.096, 0.245, 0.18)), 0.024, 0.028),
            (Vector((side*0.096, 0.252, 0.05)), 0.022, 0.026),
        ], mat_leg, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_split_hoof(parts, f"Muntjac_FL_H_{side}", (side*0.096, 0.255, 0.002), 0.026, 0.042, 0.054, mat_hoof)

        _make_leg(parts, f"Muntjac_BL_{side}", [
            (Vector((side*0.082, -0.28, 0.55)), 0.068, 0.086),
            (Vector((side*0.104, -0.25, 0.38)), 0.046, 0.056),
            (Vector((side*0.102, -0.34, 0.21)), 0.026, 0.032),
            (Vector((side*0.100, -0.32, 0.05)), 0.022, 0.026),
        ], mat_leg, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_split_hoof(parts, f"Muntjac_BL_H_{side}", (side*0.100, -0.315, 0.002), 0.026, 0.042, 0.054, mat_hoof)

    parts.append(add_sphere_part("Muntjac_TailTop", (0, -0.47, 0.535), (0.042, 0.085, 0.034), mat_leg, rot=(math.radians(-22), 0, 0)))
    parts.append(add_sphere_part("Muntjac_TailBot", (0, -0.47, 0.515), (0.036, 0.075, 0.028), mat_white, rot=(math.radians(-22), 0, 0)))

    bones = [
        ("root", (0, 0, 0), (0, 0, 0.18), None, False),
        ("pelvis", (0, -0.28, 0.55), (0, -0.05, 0.55), "root", False),
        ("chest", (0, -0.05, 0.55), (0, 0.28, 0.59), "pelvis", True),
        ("neck", (0, 0.28, 0.59), (0, 0.45, 0.85), "chest", True),
        ("head", (0, 0.45, 0.85), (0, 0.74, 0.86), "neck", True),
        ("tail", (0, -0.44, 0.53), (0, -0.55, 0.49), "pelvis", False),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_upper_{tag}", (side*0.095, 0.24, 0.50), (side*0.096, 0.24, 0.26), "chest", False),
            (f"leg_F_lower_{tag}", (side*0.096, 0.24, 0.26), (side*0.096, 0.255, 0.02), f"leg_F_upper_{tag}", True),
            (f"leg_B_upper_{tag}", (side*0.102, -0.28, 0.50), (side*0.102, -0.34, 0.21), "pelvis", False),
            (f"leg_B_lower_{tag}", (side*0.102, -0.34, 0.21), (side*0.100, -0.315, 0.02), f"leg_B_upper_{tag}", True),
        ]
    finalize_and_export("Formosan_Muntjac", parts, torso, bones, "muntjac", (0.0, 0.10, 0.54), 2.5, 1.58)
    print("DONE: muntjac")


# ==============================================================================
# 4. MASKED PALM CIVET (白鼻心) — Bold White Blaze, Soft Fur Micro-Texture
# ==============================================================================
def build_civet():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    c_body  = hex_rgb("#c9ae88")
    c_back  = hex_rgb("#a88b68")
    c_belly = hex_rgb("#f5e8d0")
    c_mask  = hex_rgb("#26201e")
    c_white = hex_rgb("#ffffff")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_body

    m_body = (U < 0.50) & (V < 0.60)
    bu, bv = U / 0.50, V / 0.60
    bd = np.abs(bu - 0.5) * 2.0
    bcol = c_body * (1.0 - smoothstep(0.60, 0.98, bd)[..., None] * 0.40) + c_back * (smoothstep(0.60, 0.98, bd)[..., None] * 0.40)
    bcol = bcol * (1.0 - (1.0 - smoothstep(0.18, 0.42, bd))[..., None] * 0.70) + c_belly * ((1.0 - smoothstep(0.18, 0.42, bd))[..., None] * 0.70)
    bcol = bcol * (1.0 - smoothstep(0.84, 0.96, bv)[..., None] * 0.85) + c_mask * (smoothstep(0.84, 0.96, bv)[..., None] * 0.85)
    img[:, :, :3] = np.where(m_body[..., None], bcol, img[:, :, :3])

    m_head = (U >= 0.50) & (V < 0.60)
    hu, hv = (U - 0.50) / 0.50, V / 0.60
    hs = np.where(hu <= 0.5, hu, 1.0 - hu)
    hcol = np.broadcast_to(c_mask, (size, size, 3)).copy()
    blaze = (1.0 - smoothstep(0.042, 0.062, hs)) * smoothstep(0.06, 0.16, hv)
    cheek = (1.0 - smoothstep(0.75, 1.0, np.sqrt(((hs - 0.22) / 0.085) ** 2 + ((hv - 0.52) / 0.14) ** 2))) * 0.85
    w_all = np.clip(blaze + cheek, 0, 1)
    hcol = hcol * (1.0 - w_all[..., None]) + c_white * w_all[..., None]
    img[:, :, :3] = np.where(m_head[..., None], hcol, img[:, :, :3])

    m_tail = (U < 0.50) & (V >= 0.60)
    tv = (V - 0.60) / 0.40
    tcol = c_body * (1.0 - smoothstep(0.40, 0.62, tv)[..., None]) + c_mask * smoothstep(0.40, 0.62, tv)[..., None]
    img[:, :, :3] = np.where(m_tail[..., None], tcol, img[:, :, :3])

    m_legs = (U >= 0.50) & (V >= 0.60)
    lv = (V - 0.60) / 0.40
    lcol = c_body * (1.0 - smoothstep(0.18, 0.45, lv)[..., None]) + c_mask * smoothstep(0.18, 0.45, lv)[..., None]
    img[:, :, :3] = np.where(m_legs[..., None], lcol, img[:, :, :3])

    cv_nrm, cv_rgh = fur_micro_maps("Civet", size=512, seed=41, base_rough=0.86, rough_var=0.08, strength=2.2)
    mat_coat = make_vibrant_material("Mat_Civet_Coat", image=pack_texture("Civet_Coat", img),
                                     roughness=0.86, sheen=0.45, specular=0.09,
                                     normal_map=cv_nrm, normal_strength=0.65, roughness_map=cv_rgh)
    mat_dark = make_vibrant_material("Mat_Civet_Dark", hex_color="#26201e",
                                     roughness=0.86, sheen=0.40, specular=0.09,
                                     normal_map=cv_nrm, normal_strength=0.55, roughness_map=cv_rgh)
    mat_ear_in = make_vibrant_material("Mat_Civet_EarIn", hex_color="#9e8474", roughness=0.85, sheen=0.25, specular=0.08)
    mat_claw = make_vibrant_material("Mat_Civet_Claw", hex_color="#efe0c2", roughness=0.45, sheen=0.0, specular=0.20)

    parts = []
    body_prof = [
        (-0.46, 0.34, 0.055, 0.055, 0.04, 0.04),
        (-0.36, 0.37, 0.135, 0.132, 0.06, 0.04),
        (-0.16, 0.38, 0.145, 0.138, 0.06, 0.06),
        (0.08,  0.375, 0.135, 0.134, 0.06, 0.06),
        (0.28,  0.385, 0.125, 0.128, 0.05, 0.05),
        (0.40,  0.415, 0.095, 0.096, 0.04, 0.04),
    ]
    brings = [ellipse_ring(Vector((0, y, z)), rx, rz, 14,
              Vector((0, body_prof[i+1][0]-y, body_prof[i+1][1]-z)) if i < len(body_prof)-1 else Vector((0, y-body_prof[i-1][0], z-body_prof[i-1][1])),
              top_flat=tf, bot_flat=bf) for i, (y, z, rx, rz, tf, bf) in enumerate(body_prof)]
    torso = make_loft_mesh("Civet_Torso", brings, True, True, (0.0, 0.60), (0.0, 0.50), True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    head_prof = [
        (0.36, 0.43, 0.088, 0.086, 0.04, 0.04, 0.0),
        (0.45, 0.46, 0.108, 0.100, 0.08, 0.05, 0.06),
        (0.55, 0.45, 0.084, 0.076, 0.08, 0.06, 0.0),
        (0.66, 0.43, 0.052, 0.048, 0.08, 0.08, 0.0),
        (0.73, 0.422, 0.032, 0.030, 0.06, 0.06, 0.0),
    ]
    hrings = [ellipse_ring(Vector((0, y, z)), rx, rz, 14, Vector((0, 1.0, -0.14)), top_flat=tf, bot_flat=bf, cheek_pinch=cp) for y, z, rx, rz, tf, bf, cp in head_prof]
    head = make_loft_mesh("Civet_Head", hrings, True, True, (0.0, 0.60), (0.50, 1.00), True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    parts.append(add_sphere_part("Civet_Nose", (0, 0.742, 0.425), (0.025, 0.015, 0.018), mat_dark))
    add_expressive_eyes(parts, "Civet", 0.062, 0.555, 0.468, 0.025, "#a86c34", yaw_deg=26, pitch_deg=-4, pupil_aspect=(0.58, 0.62))

    for side in (-1, 1):
        ep = Vector((side * 0.076, 0.445, 0.545))
        rot = (math.radians(6), math.radians(side * 24), math.radians(-side * 14))
        parts.append(add_sphere_part(f"Civet_EarO_{side}", ep, (0.042, 0.022, 0.048), mat_dark, rot=rot))
        parts.append(add_sphere_part(f"Civet_EarI_{side}", ep + Vector((side*0.004, 0.012, 0)), (0.025, 0.012, 0.030), mat_ear_in, rot=rot))

        _make_leg(parts, f"Civet_FL_{side}", [
            (Vector((side*0.072, 0.24, 0.36)), 0.056, 0.064),
            (Vector((side*0.095, 0.24, 0.24)), 0.046, 0.052),
            (Vector((side*0.095, 0.25, 0.11)), 0.036, 0.040),
            (Vector((side*0.095, 0.27, 0.022)), 0.040, 0.048),
            (Vector((side*0.095, 0.275, 0.002)), 0.036, 0.042),
        ], mat_coat, (0.50, 1.00), (0.60, 1.00))
        add_paw_toes(parts, f"Civet_FL_Paw_{side}", (side*0.095, 0.285, 0.003), 4, 0.030, 0.038, 0.014, mat_dark, mat_claw, 0.022)

        _make_leg(parts, f"Civet_BL_{side}", [
            (Vector((side*0.078, -0.28, 0.36)), 0.064, 0.078),
            (Vector((side*0.100, -0.26, 0.25)), 0.052, 0.060),
            (Vector((side*0.100, -0.33, 0.14)), 0.038, 0.044),
            (Vector((side*0.098, -0.30, 0.022)), 0.040, 0.048),
            (Vector((side*0.098, -0.295, 0.002)), 0.036, 0.042),
        ], mat_coat, (0.50, 1.00), (0.60, 1.00))
        add_paw_toes(parts, f"Civet_BL_Paw_{side}", (side*0.098, -0.285, 0.003), 4, 0.030, 0.038, 0.014, mat_dark, mat_claw, 0.022)

    tpts = [
        (Vector((0.0, -0.44, 0.34)), 0.062, 0.062), (Vector((0.0, -0.60, 0.30)), 0.056, 0.056),
        (Vector((0.02, -0.78, 0.23)), 0.050, 0.050), (Vector((0.03, -0.96, 0.19)), 0.044, 0.044),
        (Vector((0.02, -1.12, 0.20)), 0.034, 0.034),
    ]
    trings = [ellipse_ring(pt, rx, rz, 12, (tpts[i+1][0]-pt) if i < len(tpts)-1 else (pt-tpts[i-1][0])) for i, (pt, rx, rz) in enumerate(tpts)]
    tail = make_loft_mesh("Civet_Tail", trings, True, True, (0.60, 1.00), (0.0, 0.50), True)
    tail.data.materials.append(mat_coat)
    parts.append(tail)

    bones = [
        ("root", (0, 0, 0), (0, 0, 0.15), None, False),
        ("pelvis", (0, -0.28, 0.36), (0, -0.04, 0.37), "root", False),
        ("chest", (0, -0.04, 0.37), (0, 0.28, 0.38), "pelvis", True),
        ("neck", (0, 0.28, 0.38), (0, 0.42, 0.43), "chest", True),
        ("head", (0, 0.42, 0.43), (0, 0.72, 0.42), "neck", True),
        ("tail_1", (0, -0.44, 0.34), (0, -0.64, 0.28), "pelvis", False),
        ("tail_2", (0, -0.64, 0.28), (0.02, -0.88, 0.21), "tail_1", True),
        ("tail_3", (0.02, -0.88, 0.21), (0.02, -1.12, 0.20), "tail_2", True),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_upper_{tag}", (side*0.095, 0.24, 0.34), (side*0.095, 0.25, 0.16), "chest", False),
            (f"leg_F_lower_{tag}", (side*0.095, 0.25, 0.16), (side*0.095, 0.28, 0.02), f"leg_F_upper_{tag}", True),
            (f"leg_B_upper_{tag}", (side*0.100, -0.27, 0.34), (side*0.100, -0.33, 0.14), "pelvis", False),
            (f"leg_B_lower_{tag}", (side*0.100, -0.33, 0.14), (side*0.098, -0.29, 0.02), f"leg_B_upper_{tag}", True),
        ]
    finalize_and_export("Taiwan_Civet", parts, torso, bones, "civet", (0.0, -0.04, 0.30), 2.5, 1.65)
    print("DONE: civet")


# ==============================================================================
# 5. TAIWAN PANGOLIN (臺灣穿山甲) — Tactile Keratin Normal+Roughness Armor + Claws
# ==============================================================================
def build_pangolin():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    c_scale1 = hex_rgb("#b8824c")
    c_scale2 = hex_rgb("#966438")
    c_edge   = hex_rgb("#e0b27c")
    c_seam   = hex_rgb("#54361e")
    c_skin   = hex_rgb("#d9b48a")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_skin

    bd = np.abs(U - 0.5) * 2.0
    armored = smoothstep(0.28, 0.42, bd) * (1.0 - smoothstep(0.84, 0.94, V))
    rows, cols = 14.0, 10.0
    rv = V * rows
    row_i = np.floor(rv)
    fv = rv - row_i
    cu = (U * cols + (row_i % 2) * 0.5) % 1.0 - 0.5
    contour = fv - (0.28 + 0.55 * (np.abs(cu) ** 1.35))
    seam_line = np.exp(-((contour / 0.085) ** 2))
    rim_line = np.exp(-(((contour - 0.11) / 0.07) ** 2))
    checker = ((row_i.astype(np.int32) + np.floor(U * cols + (row_i % 2) * 0.5).astype(np.int32)) % 2)
    sc_base = np.where(checker[..., None] == 0, c_scale1, c_scale2)
    sc_base = sc_base * (1.0 - rim_line[..., None] * 0.38) + c_edge * (rim_line[..., None] * 0.38)
    sc_base = sc_base * (1.0 - seam_line[..., None] * 0.78) + c_seam * (seam_line[..., None] * 0.78)

    # Matching 3D keratin shingle heightfield -> Normal Map & Roughness Map!
    scale_h = np.clip(0.55 + 0.35 * (1.0 - fv) - 0.45 * seam_line + 0.15 * rim_line, 0.0, 1.0)
    # Fine keratin striations along V
    striation = 0.05 * np.sin(U * math.tau * 90.0)
    height = 0.35 * (1.0 - armored) + (scale_h + striation) * armored
    rough = 0.88 * (1.0 - armored) + (0.58 + 0.28 * seam_line - 0.08 * rim_line) * armored

    img[:, :, :3] = c_skin * (1.0 - armored[..., None]) + sc_base * armored[..., None]

    p_nrm = pack_normal_map("Pangolin_Nrm", height, strength=3.6)
    p_rgh = pack_roughness_map("Pangolin_Rgh", rough)

    mat_armor = make_vibrant_material("Mat_Pangolin_Armor", image=pack_texture("Pangolin_Armor", img),
                                      roughness=0.62, sheen=0.12, specular=0.18,
                                      normal_map=p_nrm, normal_strength=0.90, roughness_map=p_rgh)
    mat_skin  = make_vibrant_material("Mat_Pangolin_Skin", hex_color="#d9b48a", roughness=0.86, sheen=0.20, specular=0.08)
    mat_nose  = make_vibrant_material("Mat_Pangolin_Nose", hex_color="#5c4230", roughness=0.52, sheen=0.0, specular=0.18)
    mat_claw  = make_vibrant_material("Mat_Pangolin_Claw", hex_color="#f5e6c8", roughness=0.46, sheen=0.0, specular=0.20)

    parts = []
    prof = [
        (-0.88, 0.08, 0.032, 0.026, 0.06, 0.25),
        (-0.72, 0.12, 0.068, 0.054, 0.06, 0.25),
        (-0.54, 0.17, 0.108, 0.088, 0.06, 0.22),
        (-0.36, 0.22, 0.155, 0.132, 0.05, 0.18),
        (-0.18, 0.28, 0.215, 0.195, 0.04, 0.16),
        (0.00,  0.31, 0.235, 0.225, 0.04, 0.16),
        (0.18,  0.27, 0.205, 0.188, 0.05, 0.15),
        (0.34,  0.21, 0.135, 0.120, 0.06, 0.12),
        (0.48,  0.17, 0.082, 0.072, 0.08, 0.10),
        (0.59,  0.145, 0.044, 0.038, 0.08, 0.08),
    ]
    rings = []
    for i, (y, z, rx, rz, tf, bf) in enumerate(prof):
        ax = Vector((0, prof[i+1][0]-y, prof[i+1][1]-z)) if i < len(prof)-1 else Vector((0, y-prof[i-1][0], z-prof[i-1][1]))
        rings.append(ellipse_ring(Vector((0, y, z)), rx, rz, 16, ax, top_flat=tf, bot_flat=bf))
    body = make_loft_mesh("Pangolin_Body", rings, True, True, (0.0, 1.0), (0.0, 1.0), True)
    body.data.materials.append(mat_armor)
    parts.append(body)

    mat_ridge = make_vibrant_material("Mat_Pangolin_Ridge", hex_color="#a87240", roughness=0.60, sheen=0.10, specular=0.18)
    for y, z, rx, rz, _, _ in prof[1:-3]:
        parts.append(add_cone_part(f"Pang_Ridge_{y:.2f}", (0, y - 0.02, z + rz * 0.96), (rx * 0.42, 0.085, 0.026), mat_ridge, rot=(math.radians(-18), 0, 0), verts=6))

    parts.append(add_sphere_part("Pang_Nose", (0, 0.605, 0.144), (0.032, 0.020, 0.022), mat_nose))
    add_expressive_eyes(parts, "Pang", 0.072, 0.465, 0.195, 0.022, "#543620", yaw_deg=42, pitch_deg=-4, pupil_aspect=(0.64, 0.64))

    for side in (-1, 1):
        _make_leg(parts, f"Pang_FL_{side}", [
            (Vector((side*0.12, 0.20, 0.21)), 0.068, 0.076),
            (Vector((side*0.15, 0.21, 0.11)), 0.056, 0.064),
            (Vector((side*0.15, 0.23, 0.025)), 0.052, 0.060),
            (Vector((side*0.15, 0.235, 0.002)), 0.048, 0.055),
        ], mat_skin, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_paw_toes(parts, f"Pang_FL_Paw_{side}", (side*0.15, 0.245, 0.005), 3, 0.034, 0.035, 0.018, mat_skin, mat_claw, 0.068)

        _make_leg(parts, f"Pang_BL_{side}", [
            (Vector((side*0.13, -0.16, 0.22)), 0.074, 0.084),
            (Vector((side*0.16, -0.17, 0.11)), 0.058, 0.066),
            (Vector((side*0.16, -0.15, 0.025)), 0.054, 0.062),
            (Vector((side*0.16, -0.145, 0.002)), 0.050, 0.056),
        ], mat_skin, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_paw_toes(parts, f"Pang_BL_Paw_{side}", (side*0.16, -0.135, 0.005), 3, 0.034, 0.032, 0.018, mat_skin, mat_claw, 0.045)

    bones = [
        ("root", (0, 0, 0), (0, 0, 0.12), None, False),
        ("pelvis", (0, -0.18, 0.26), (0, 0.02, 0.29), "root", False),
        ("chest", (0, 0.02, 0.29), (0, 0.26, 0.24), "pelvis", True),
        ("head", (0, 0.26, 0.24), (0, 0.58, 0.15), "chest", True),
        ("tail_1", (0, -0.18, 0.26), (0, -0.44, 0.19), "pelvis", False),
        ("tail_2", (0, -0.44, 0.19), (0, -0.68, 0.13), "tail_1", True),
        ("tail_3", (0, -0.68, 0.13), (0, -0.88, 0.08), "tail_2", True),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_{tag}", (side*0.15, 0.21, 0.18), (side*0.15, 0.24, 0.02), "chest", False),
            (f"leg_B_{tag}", (side*0.16, -0.17, 0.18), (side*0.16, -0.14, 0.02), "pelvis", False),
        ]
    finalize_and_export("Taiwan_Pangolin", parts, body, bones, "pangolin", (0.0, -0.10, 0.22), 2.4, 1.55)
    print("DONE: pangolin")


# ==============================================================================
# 6. FORMOSAN HARE (臺灣野兔) — Overhauled Velvet Agouti Fur + Sculpted Haunches & Tail
# ==============================================================================
def build_hare():
    clear_scene()
    size = 512
    u = np.linspace(0, 1, size, dtype=np.float32)
    v = np.linspace(0, 1, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)
    rng = np.random.default_rng(61)

    c_coat  = hex_rgb("#c79662")  # warm golden-cinnamon wild hare
    c_back  = hex_rgb("#8f6038")  # deeper agouti saddle
    c_nape  = hex_rgb("#d98b50")  # rusty-ochre nape patch (authentic Formosan hare!)
    c_fleck = hex_rgb("#5e3e24")  # ticked guard-hair flecking
    c_cream = hex_rgb("#fff5e2")
    c_tip   = hex_rgb("#261e1a")  # iconic black ear tips
    c_ear_i = hex_rgb("#ebbba2")

    # Fine agouti fur ticking noise
    raw_n = rng.uniform(0.0, 1.0, (size // 2, size // 2)).astype(np.float32)
    tick = np.repeat(np.repeat(raw_n, 2, axis=0), 2, axis=1)

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_coat

    # Body (u: 0..0.42, v: 0..1.0)
    m_b = U < 0.42
    bu = U / 0.42
    bd = np.abs(bu - 0.5) * 2.0
    dorsal = smoothstep(0.48, 0.96, bd)
    bcol = c_coat * (1.0 - dorsal[..., None] * 0.48) + c_back * (dorsal[..., None] * 0.48)
    # Agouti guard-hair flecking across back & upper flanks
    agouti = dorsal * smoothstep(0.62, 0.92, tick) * 0.45
    bcol = bcol * (1.0 - agouti[..., None]) + c_fleck * agouti[..., None]
    # Warm rusty nape patch near neck (v > 0.72, dorsal)
    nape = dorsal * smoothstep(0.68, 0.88, V) * 0.55
    bcol = bcol * (1.0 - nape[..., None]) + c_nape * nape[..., None]
    # Soft cream belly & chest
    belly = 1.0 - smoothstep(0.16, 0.42, bd)
    bcol = bcol * (1.0 - belly[..., None]) + c_cream * belly[..., None]
    img[:, :, :3] = np.where(m_b[..., None], bcol, img[:, :, :3])

    # Head (u: 0.42..0.76, v: 0..1.0): subtle cream eye-ring & cheek ruff highlight!
    m_h = (U >= 0.42) & (U < 0.76)
    hu = (U - 0.42) / 0.34
    hs = np.where(hu <= 0.5, hu, 1.0 - hu)
    hcol = np.broadcast_to(c_coat, (size, size, 3)).copy()
    h_top = 1.0 - smoothstep(0.10, 0.30, hs)
    hcol = hcol * (1.0 - h_top[..., None] * 0.38) + c_back * (h_top[..., None] * 0.38)
    h_chin = smoothstep(0.28, 0.44, hs)
    hcol = hcol * (1.0 - h_chin[..., None] * 0.85) + c_cream * (h_chin[..., None] * 0.85)
    # Pale wild-hare eye ring
    eye_r = np.sqrt(((hs - 0.20) / 0.08) ** 2 + ((V - 0.52) / 0.14) ** 2)
    ring_m = (1.0 - smoothstep(0.75, 1.05, eye_r)) * 0.70
    hcol = hcol * (1.0 - ring_m[..., None]) + c_cream * ring_m[..., None]
    img[:, :, :3] = np.where(m_h[..., None], hcol, img[:, :, :3])

    # Ears (u: 0.76..1.0): textured cinnamon outer, warm peach inner, CRISP BLACK EAR TIPS!
    m_e = U >= 0.76
    eu = (U - 0.76) / 0.24
    ecol = np.broadcast_to(c_coat, (size, size, 3)).copy()
    fdist = np.minimum(eu, 1.0 - eu)
    in_ov = 1.0 - smoothstep(0.62, 0.86, np.sqrt((fdist / 0.20) ** 2 + ((V - 0.42) / 0.38) ** 2))
    ecol = ecol * (1.0 - in_ov[..., None]) + c_ear_i * in_ov[..., None]
    tip_m = smoothstep(0.74, 0.88, V)
    ecol = ecol * (1.0 - tip_m[..., None]) + c_tip * tip_m[..., None]
    img[:, :, :3] = np.where(m_e[..., None], ecol, img[:, :, :3])

    # Velvet matte wild-hare fur normal + roughness maps (ZERO plastic glare!)
    h_nrm, h_rgh = fur_micro_maps("Hare", size=512, seed=61, base_rough=0.90, rough_var=0.07, strength=2.6)
    mat_coat  = make_vibrant_material("Mat_Hare_Coat", image=pack_texture("Hare_Coat", img),
                                      roughness=0.90, sheen=0.58, specular=0.06,
                                      normal_map=h_nrm, normal_strength=0.75, roughness_map=h_rgh)
    mat_paw   = make_vibrant_material("Mat_Hare_Paw", hex_color="#e0bc90",
                                      roughness=0.90, sheen=0.42, specular=0.06,
                                      normal_map=h_nrm, normal_strength=0.60, roughness_map=h_rgh)
    mat_white = make_vibrant_material("Mat_Hare_White", hex_color="#fff9ee",
                                      roughness=0.92, sheen=0.50, specular=0.05,
                                      normal_map=h_nrm, normal_strength=0.55, roughness_map=h_rgh)
    mat_tail_top = make_vibrant_material("Mat_Hare_TailTop", hex_color="#4a3628",
                                         roughness=0.90, sheen=0.45, specular=0.06,
                                         normal_map=h_nrm, normal_strength=0.60, roughness_map=h_rgh)
    mat_nose  = make_vibrant_material("Mat_Hare_Nose", hex_color="#d97b74", roughness=0.48, sheen=0.0, specular=0.18)

    parts = []
    # Sculpted athletic wild-hare body (distinct arched haunches, tucked waist, soft chest ruff!)
    body_prof = [
        (-0.36, 0.23, 0.072, 0.082, 0.04, 0.06),
        (-0.25, 0.295, 0.168, 0.182, 0.04, 0.08),
        (-0.10, 0.312, 0.160, 0.172, 0.04, 0.10),
        (0.05,  0.298, 0.132, 0.146, 0.05, 0.10),  # athletic hare waist
        (0.17,  0.318, 0.128, 0.144, 0.04, 0.06),  # proud chest
        (0.25,  0.372, 0.096, 0.104, 0.04, 0.04),
    ]
    brings = [ellipse_ring(Vector((0, y, z)), rx, rz, 16,
              Vector((0, body_prof[i+1][0]-y, body_prof[i+1][1]-z)) if i < len(body_prof)-1 else Vector((0, y-body_prof[i-1][0], z-body_prof[i-1][1])),
              top_flat=tf, bot_flat=bf) for i, (y, z, rx, rz, tf, bf) in enumerate(body_prof)]
    torso = make_loft_mesh("Hare_Torso", brings, True, True, (0.0, 1.0), (0.0, 0.42), True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    # Sculpted wild-hare head with gentle Roman nose bridge & soft cheek ruffs
    head_prof = [
        (0.19, 0.395, 0.088, 0.092, 0.04, 0.04, 0.0),
        (0.27, 0.430, 0.114, 0.114, 0.06, 0.05, 0.12),
        (0.36, 0.412, 0.088, 0.086, 0.06, 0.06, 0.06),
        (0.44, 0.384, 0.054, 0.054, 0.06, 0.08, 0.0),
        (0.485, 0.374, 0.034, 0.034, 0.06, 0.06, 0.0),
    ]
    hrings = [ellipse_ring(Vector((0, y, z)), rx, rz, 16, Vector((0, 1.0, -0.22)), top_flat=tf, bot_flat=bf, cheek_pinch=cp) for y, z, rx, rz, tf, bf, cp in head_prof]
    head = make_loft_mesh("Hare_Head", hrings, True, True, (0.0, 1.0), (0.42, 0.76), True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    parts.append(add_sphere_part("Hare_Nose", (0, 0.494, 0.378), (0.020, 0.014, 0.015), mat_nose))
    add_expressive_eyes(parts, "Hare", 0.084, 0.352, 0.436, 0.030, "#a86228", yaw_deg=44, pitch_deg=-2, pupil_aspect=(0.64, 0.64))

    for side in (-1, 1):
        # Curved hollow tall Formosan hare ears with black tips!
        especs = [
            (0.00, 0.036, 0.022, 0.000),
            (0.06, 0.045, 0.020, -0.010),
            (0.14, 0.041, 0.015, -0.026),
            (0.21, 0.029, 0.011, -0.042),
            (0.26, 0.013, 0.007, -0.052),
        ]
        bp = Vector((side * 0.050, 0.268, 0.506))
        rm = Euler((math.radians(-10), math.radians(side * 15), math.radians(-side * 12)), 'XYZ').to_matrix()
        erings = [[bp + rm @ Vector((math.sin(i/12*math.tau)*rx, math.cos(i/12*math.tau)*ry*(0.55 if math.cos(i/12*math.tau)>0 else 1.0) + dy, h)) for i in range(12)] for h, rx, ry, dy in especs]
        ear = make_loft_mesh(f"Hare_Ear_{side}", erings, True, True, (0.0, 1.0), (0.76, 1.00), True)
        ear.data.materials.append(mat_coat)
        parts.append(ear)

        _make_leg(parts, f"Hare_FL_{side}", [
            (Vector((side*0.062, 0.16, 0.28)), 0.048, 0.054),
            (Vector((side*0.076, 0.16, 0.16)), 0.036, 0.040),
            (Vector((side*0.076, 0.18, 0.045)), 0.030, 0.034),
            (Vector((side*0.076, 0.20, 0.016)), 0.034, 0.042),
        ], mat_paw, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_paw_toes(parts, f"Hare_FL_Paw_{side}", (side*0.076, 0.210, 0.002), 3, 0.022, 0.032, 0.013, mat_paw)

        _make_leg(parts, f"Hare_BL_{side}", [
            (Vector((side*0.082, -0.19, 0.295)), 0.082, 0.100),
            (Vector((side*0.106, -0.12, 0.18)), 0.060, 0.074),
            (Vector((side*0.104, -0.26, 0.055)), 0.036, 0.048),
            (Vector((side*0.102, -0.14, 0.022)), 0.036, 0.088),
        ], mat_paw, (0.0, 0.1), (0.0, 0.1), n_seg=10)
        add_paw_toes(parts, f"Hare_BL_Paw_{side}", (side*0.102, -0.075, 0.002), 3, 0.024, 0.042, 0.015, mat_paw)

    # Authentic two-tone fluffy hare tail (dark brown top + snowy white puff underside!)
    parts.append(add_sphere_part("Hare_TailBot", (0, -0.375, 0.232), (0.056, 0.074, 0.052), mat_white, rot=(math.radians(18), 0, 0)))
    parts.append(add_sphere_part("Hare_TailTop", (0, -0.382, 0.258), (0.044, 0.068, 0.032), mat_tail_top, rot=(math.radians(22), 0, 0)))

    bones = [
        ("root", (0, 0, 0), (0, 0, 0.14), None, False),
        ("pelvis", (0, -0.18, 0.28), (0, 0.02, 0.30), "root", False),
        ("chest", (0, 0.02, 0.30), (0, 0.22, 0.34), "pelvis", True),
        ("head", (0, 0.22, 0.34), (0, 0.46, 0.38), "chest", True),
        ("ear_L", (-0.05, 0.27, 0.50), (-0.09, 0.20, 0.74), "head", False),
        ("ear_R", (0.05, 0.27, 0.50), (0.09, 0.20, 0.74), "head", False),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bones += [
            (f"leg_F_{tag}", (side*0.075, 0.16, 0.26), (side*0.076, 0.20, 0.02), "chest", False),
            (f"leg_B_upper_{tag}", (side*0.10, -0.18, 0.27), (side*0.104, -0.26, 0.06), "pelvis", False),
            (f"leg_B_paw_{tag}", (side*0.104, -0.26, 0.06), (side*0.102, -0.07, 0.02), f"leg_B_upper_{tag}", True),
        ]
    finalize_and_export("Formosan_Hare", parts, torso, bones, "hare", (0.0, 0.05, 0.32), 2.1, 1.25)
    print("DONE: hare")


if __name__ == "__main__":
    # v2 (2026-12-11): the animals are now built by build_<stem>.py (see build_all_animals.py).
    # The v1 builders above are kept for reference only; running them would overwrite the v2 models.
    print("build_mammals.py v1 builders are retired - run build_all_animals.py instead.")
