"""
Build the remaining 5 Taiwanese native wildlife species (Organic Stylized v4 — Anti-Plastic!)
plus clean Camphor tree v3 and master gallery sheet:
  7. Taiwan Blue Magpie (臺灣藍鵲, Urocissa caerulea)
  8. Taipei Tree Frog (臺北樹蛙, Zhangixalus taipeianus)
  9. Green Sea Turtle (綠蠵龜, Chelonia mydas)
 10. Formosan Landlocked Salmon (櫻花鉤吻鮭, Oncorhynchus masou formosanus)
 11. Sperm Whale (抹香鯨, Physeter macrocephalus)
  +  Camphor Tree v3 (樟樹, Cinnamomum camphora)
"""

import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    PREVIEW_DIR, clear_scene, hex_rgb, smoothstep, make_vibrant_material,
    make_loft_mesh, ellipse_ring, add_sphere_part, add_cone_part,
    add_expressive_eyes, pack_texture, pack_normal_map, pack_roughness_map,
    finalize_and_export
)


def _make_fin_blade(name, spine_pts, mat, n_seg=10, uv_v=(0.0, 1.0)):
    """Loft a crisp thin sculpted fin/feather blade (never a blobby sphere!)."""
    rings = []
    for i, (pt, rx, rz, up_h) in enumerate(spine_pts):
        ax = (spine_pts[i+1][0] - pt) if i < len(spine_pts) - 1 else (pt - spine_pts[i-1][0])
        rings.append(ellipse_ring(pt, rx, rz, n_seg=n_seg, axis_dir=ax, up_hint=up_h))
    obj = make_loft_mesh(name, rings, cap_start=True, cap_end=True, uv_v_range=uv_v, smooth=True)
    obj.data.materials.append(mat)
    return obj


# =============================================================================
# 7. TAIWAN BLUE MAGPIE (臺灣藍鵲) — Sculpted Layered Feathers & Matte-Satin Plumage
# =============================================================================
def build_magpie_maps():
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    cobalt = hex_rgb("#1c5fd6")
    cobalt_hi = hex_rgb("#3582f0")
    cobalt_deep = hex_rgb("#143f9e")
    black_hood = hex_rgb("#181b24")

    cos_u = np.cos(u * math.tau)
    back_m = smoothstep(0.28, 0.72, cos_u)
    col = cobalt[None, None, :] * (0.86 + 0.14 * back_m[:, :, None])
    col = col * (1.0 - 0.35 * back_m[:, :, None]) + cobalt_hi[None, None, :] * (0.35 * back_m[:, :, None])
    belly_m = smoothstep(0.20, 0.75, -cos_u)
    col = col * (1.0 - 0.30 * belly_m[:, :, None]) + cobalt_deep[None, None, :] * (0.30 * belly_m[:, :, None])

    # Jet-black hood on head & upper chest (v > 0.62)
    hood_m = smoothstep(0.60, 0.70, v)
    col = col * (1.0 - hood_m[:, :, None]) + black_hood[None, None, :] * hood_m[:, :, None]

    # Layered feather-scallop + fine barb heightfield for Normal & Roughness maps!
    rows, cols = 22.0, 16.0
    rv = v * rows
    row_i = np.floor(rv)
    fv = rv - row_i
    cu = (u * cols + (row_i % 2) * 0.5) % 1.0 - 0.5
    scallop = np.clip(fv - 0.45 * (cu ** 2), 0.0, 1.0)
    barbs = 0.5 + 0.5 * np.sin(u * math.tau * 120.0 + v * 18.0)
    height = 0.62 * scallop + 0.38 * barbs

    # Subtle color modulation from plumage layering
    col = col * (0.93 + 0.10 * scallop[:, :, None] * (1.0 - hood_m[:, :, None]))

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    rough = np.clip(0.84 - 0.10 * scallop + 0.05 * hood_m, 0.68, 0.94)
    return (
        pack_texture("Magpie_Col", img),
        pack_normal_map("Magpie_Nrm", height, strength=2.4),
        pack_roughness_map("Magpie_Rgh", rough),
    )


def build_magpie_feather_maps():
    """Plumage texture + barb normal map for sculpted wing & streaming tail feathers."""
    w, h = 256, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    cobalt = hex_rgb("#1c5fd6")
    cobalt_deep = hex_rgb("#133e9c")
    black = hex_rgb("#161924")
    white = hex_rgb("#fcfdff")

    # Central rachis (feather shaft) at u=0.5, angled feather barbs radiating outward
    du = np.abs(u - 0.5)
    barbs = 0.5 + 0.5 * np.sin((v * 58.0 - du * 24.0) * math.tau)
    rachis = np.exp(-((du / 0.035) ** 2))
    height = np.clip(0.45 + 0.32 * barbs + 0.35 * rachis, 0.0, 1.0)

    col = cobalt[None, None, :] * (0.88 + 0.16 * barbs[:, :, None])
    col = col * (1.0 - 0.25 * rachis[:, :, None]) + cobalt_deep[None, None, :] * (0.25 * rachis[:, :, None])
    # Iconic black subterminal band + crisp white tip!
    band_m = smoothstep(0.72, 0.76, v) * (1.0 - smoothstep(0.82, 0.86, v))
    col = col * (1.0 - band_m[:, :, None]) + black[None, None, :] * band_m[:, :, None]
    tip_m = smoothstep(0.83, 0.87, v)
    col = col * (1.0 - tip_m[:, :, None]) + white[None, None, :] * tip_m[:, :, None]

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    rough = np.clip(0.82 - 0.08 * barbs, 0.70, 0.92)
    return (
        pack_texture("Magpie_FeathCol", img),
        pack_normal_map("Magpie_FeathNrm", height, strength=2.6),
        pack_roughness_map("Magpie_FeathRgh", rough),
    )


def build_magpie():
    clear_scene()
    b_col, b_nrm, b_rgh = build_magpie_maps()
    f_col, f_nrm, f_rgh = build_magpie_feather_maps()

    mat_body = make_vibrant_material("MP_Body", image=b_col, roughness=0.82, sheen=0.45, specular=0.11,
                                     normal_map=b_nrm, normal_strength=0.65, roughness_map=b_rgh)
    mat_feath = make_vibrant_material("MP_Feath", image=f_col, roughness=0.80, sheen=0.42, specular=0.12,
                                      normal_map=f_nrm, normal_strength=0.70, roughness_map=f_rgh)
    mat_wing = make_vibrant_material("MP_Wing", hex_color="#1a58cc", roughness=0.80, sheen=0.42, specular=0.11,
                                     normal_map=f_nrm, normal_strength=0.65, roughness_map=f_rgh)
    mat_red = make_vibrant_material("MP_Red", hex_color="#e4382c", roughness=0.52, sheen=0.08, specular=0.20)
    mat_claw = make_vibrant_material("MP_Claw", hex_color="#2a1d18", roughness=0.46, sheen=0.0, specular=0.18)

    parts = []
    # UNIFIED continuous torso -> neck -> sleek corvid head loft (zero harsh sphere seam!)
    body_spec = [
        ((0, -0.27, 0.25), 0.048, 0.044, 0.0),
        ((0, -0.18, 0.29), 0.112, 0.104, 0.0),
        ((0, -0.05, 0.34), 0.144, 0.136, 0.0),
        ((0,  0.09, 0.39), 0.138, 0.134, 0.0),
        ((0,  0.20, 0.45), 0.096, 0.100, 0.0),
        ((0,  0.23, 0.51), 0.078, 0.082, 0.0),   # sleek neck
        ((0,  0.25, 0.57), 0.094, 0.096, 0.06),  # corvid cranium
        ((0,  0.30, 0.58), 0.082, 0.082, 0.08),  # forehead slope
        ((0,  0.35, 0.568), 0.052, 0.052, 0.05), # beak base
    ]
    rings = []
    for i, (c, rx, rz, tf) in enumerate(body_spec):
        p0 = Vector(body_spec[max(0, i-1)][0])
        p1 = Vector(body_spec[min(len(body_spec)-1, i+1)][0])
        rings.append(ellipse_ring(Vector(c), rx, rz, n_seg=16, axis_dir=(p1 - p0), top_flat=tf))
    torso = make_loft_mesh("MP_TorsoHead", rings, uv_v_range=(0.0, 1.0))
    torso.data.materials.append(mat_body)
    parts.append(torso)

    # Sculpted curved crimson-red corvid beak (lofted upper culmen with gentle hook + lower mandible)
    beak_top = [
        (Vector((0, 0.340, 0.576)), 0.032, 0.028, Vector((0, 0, 1))),
        (Vector((0, 0.415, 0.576)), 0.022, 0.022, Vector((0, 0, 1))),
        (Vector((0, 0.480, 0.568)), 0.012, 0.013, Vector((0, 0, 1))),
        (Vector((0, 0.520, 0.556)), 0.004, 0.005, Vector((0, 0, 1))),
    ]
    parts.append(_make_fin_blade("MP_BeakTop", beak_top, mat_red, n_seg=10))
    beak_bot = [
        (Vector((0, 0.340, 0.552)), 0.026, 0.018, Vector((0, 0, 1))),
        (Vector((0, 0.410, 0.550)), 0.018, 0.013, Vector((0, 0, 1))),
        (Vector((0, 0.475, 0.552)), 0.008, 0.007, Vector((0, 0, 1))),
    ]
    parts.append(_make_fin_blade("MP_BeakBot", beak_bot, mat_red, n_seg=8))

    # Vivid golden-yellow iris eyes
    add_expressive_eyes(parts, "MP", x=0.072, y=0.300, z=0.588, radius=0.025,
                        iris_hex="#f7d02a", yaw_deg=54, pitch_deg=0, pupil_aspect=(0.56, 0.56))

    # SCULPTED CURVED AIRFOIL WING SHELLS + LAYERED PRIMARY/SECONDARY FLIGHT FEATHERS (zero spheres!)
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        # Upper wing covert shell hugging the flank
        cov_pts = [
            (Vector((s * 0.118,  0.14, 0.41)), 0.024, 0.068, Vector((0, 0, 1))),
            (Vector((s * 0.142,  0.02, 0.38)), 0.032, 0.095, Vector((0, 0, 1))),
            (Vector((s * 0.132, -0.10, 0.34)), 0.026, 0.078, Vector((0, 0, 1))),
            (Vector((s * 0.105, -0.20, 0.30)), 0.016, 0.048, Vector((0, 0, 1))),
        ]
        parts.append(_make_fin_blade(f"MP_WingCovert_{tag}", cov_pts, mat_wing, n_seg=10))

        # 4 tiered overlapping primary flight feathers with crisp white tips!
        for fi in range(4):
            y0 = -0.02 - fi * 0.038
            y1 = -0.25 - fi * 0.042
            z0 = 0.37 - fi * 0.018
            z1 = 0.285 - fi * 0.015
            x_off = s * (0.140 - fi * 0.008)
            f_pts = [
                (Vector((x_off, y0, z0)), 0.009, 0.028, Vector((0, 0, 1))),
                (Vector((x_off * 0.94, (y0 + y1) * 0.5, (z0 + z1) * 0.5 + 0.008)), 0.008, 0.026, Vector((0, 0, 1))),
                (Vector((x_off * 0.80, y1, z1)), 0.004, 0.016, Vector((0, 0, 1))),
            ]
            parts.append(_make_fin_blade(f"MP_Primary_{tag}_{fi}", f_pts, mat_feath, n_seg=8))

    # Iconic ultra-long graduated cobalt streaming tail (6 stepped layered plumes!)
    for idx, (dx, dz, length, yaw, base_rx) in enumerate([
        (-0.014,  0.006, 0.94, -0.022, 0.036),
        ( 0.014,  0.006, 0.94,  0.022, 0.036),
        (-0.036, -0.004, 0.70, -0.055, 0.032),
        ( 0.036, -0.004, 0.70,  0.055, 0.032),
        (-0.054, -0.014, 0.50, -0.090, 0.028),
        ( 0.054, -0.014, 0.50,  0.090, 0.028),
    ]):
        t_rings = []
        n_steps = 8
        for k in range(n_steps):
            t = k / (n_steps - 1)
            y = -0.24 - t * length
            z = 0.25 - 0.05 * t + dz + 0.025 * math.sin(t * math.pi)
            x = dx + math.sin(yaw) * t * length
            rx = base_rx * (1.0 - 0.16 * t)
            rz = 0.008
            t_rings.append(ellipse_ring(Vector((x, y, z)), rx, rz, n_seg=8, axis_dir=Vector((0, -1, -0.06))))
        plume = make_loft_mesh(f"MP_Tail_{idx}", t_rings, uv_v_range=(0.0, 1.0))
        plume.data.materials.append(mat_feath)
        parts.append(plume)

    # Vivid red legs + 3 forward toes + 1 rear hallux + claws
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        lx = s * 0.065
        parts.append(add_sphere_part(f"MP_Thigh_{tag}", (lx, -0.01, 0.22), (0.036, 0.045, 0.055), mat_wing))
        leg_rings = [
            ellipse_ring(Vector((lx, -0.01, 0.20)), 0.016, 0.016, n_seg=8, axis_dir=Vector((0, 0, -1)), up_hint=Vector((0, 1, 0))),
            ellipse_ring(Vector((lx, -0.03, 0.11)), 0.013, 0.013, n_seg=8, axis_dir=Vector((0, 0, -1)), up_hint=Vector((0, 1, 0))),
            ellipse_ring(Vector((lx,  0.00, 0.022)), 0.014, 0.014, n_seg=8, axis_dir=Vector((0, 0, -1)), up_hint=Vector((0, 1, 0))),
        ]
        leg = make_loft_mesh(f"MP_Leg_{tag}", leg_rings)
        leg.data.materials.append(mat_red)
        parts.append(leg)

        for ti, yaw_deg in enumerate((-26, 0, 26)):
            yr = math.radians(yaw_deg)
            tl = 0.075 if ti == 1 else 0.060
            tx = lx + math.sin(yr) * tl * 0.55
            ty = 0.0 + math.cos(yr) * tl * 0.55
            parts.append(add_sphere_part(f"MP_FToe_{tag}_{ti}", (tx, ty, 0.014),
                                         (0.011, tl * 0.58, 0.010), mat_red, rot=(0, 0, -yr), segs=8, rings=6))
            parts.append(add_cone_part(f"MP_FClaw_{tag}_{ti}",
                                       (lx + math.sin(yr) * (tl + 0.012), math.cos(yr) * (tl + 0.012), 0.010),
                                       (0.006, 0.006, 0.024), mat_claw, rot=(math.radians(-105), 0, -yr), verts=6))
        parts.append(add_sphere_part(f"MP_RToe_{tag}", (lx, -0.035, 0.014), (0.011, 0.038, 0.010), mat_red, segs=8, rings=6))
        parts.append(add_cone_part(f"MP_RClaw_{tag}", (lx, -0.068, 0.010), (0.006, 0.006, 0.022),
                                   mat_claw, rot=(math.radians(105), 0, 0), verts=6))

    bones = [
        ("Root", (0, 0.0, 0.34), (0, 0.14, 0.40), None, False),
        ("Neck", (0, 0.14, 0.40), (0, 0.24, 0.50), "Root", True),
        ("Head", (0, 0.24, 0.50), (0, 0.36, 0.57), "Neck", True),
        ("Tail_1", (0, -0.22, 0.26), (0, -0.60, 0.23), "Root", False),
        ("Tail_2", (0, -0.60, 0.23), (0, -1.05, 0.20), "Tail_1", True),
        ("Wing_L", (-0.12, 0.04, 0.37), (-0.14, -0.22, 0.30), "Root", False),
        ("Wing_R", ( 0.12, 0.04, 0.37), ( 0.14, -0.22, 0.30), "Root", False),
        ("Leg_L", (-0.065, -0.01, 0.22), (-0.065, 0.0, 0.02), "Root", False),
        ("Leg_R", ( 0.065, -0.01, 0.22), ( 0.065, 0.0, 0.02), "Root", False),
    ]
    return finalize_and_export("TaiwanBlueMagpie", parts, torso, bones, "magpie",
                               render_center=(0, -0.22, 0.34), cam_dist=2.4, ortho_scale=1.95)


# =============================================================================
# 8. TAIPEI TREE FROG (臺北樹蛙) — Continuous Sculpted Limbs, Webbing & Organic Skin
# =============================================================================
def build_frog_maps():
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    rng = np.random.default_rng(81)

    green = hex_rgb("#48c444")
    green_hi = hex_rgb("#7ae054")
    belly = hex_rgb("#fff5be")
    flank = hex_rgb("#b4e66c")
    spot_dk = hex_rgb("#328c38")

    cos_u = np.cos(u * math.tau)
    back_m = smoothstep(-0.08, 0.38, cos_u)
    col = belly[None, None, :] * (1.0 - back_m[:, :, None]) + green[None, None, :] * back_m[:, :, None]
    ridge = smoothstep(0.65, 0.98, cos_u)
    col = col * (1.0 - 0.35 * ridge[:, :, None]) + green_hi[None, None, :] * (0.35 * ridge[:, :, None])
    flank_m = np.exp(-((cos_u - 0.08) / 0.22) ** 2)
    col = col * (1.0 - 0.42 * flank_m[:, :, None]) + flank[None, None, :] * (0.42 * flank_m[:, :, None])

    # Subtle authentic Taipei tree frog dark lateral flank mottling
    for _ in range(28):
        su = rng.choice([rng.uniform(0.18, 0.32), rng.uniform(0.68, 0.82)])
        sv = rng.uniform(0.18, 0.78)
        du = np.minimum(np.abs(u - su), 1.0 - np.abs(u - su))
        d2 = (du / 0.022) ** 2 + ((v - sv) / 0.018) ** 2
        m = smoothstep(1.0, 0.3, d2)
        col = col * (1.0 - 0.45 * m[:, :, None]) + spot_dk[None, None, :] * (0.45 * m[:, :, None])

    # Organic micro-pebbled amphibian skin normal map + variegated dewy-dorsal / matte-flank roughness!
    n_lo = rng.normal(0.0, 1.0, (h // 4, w // 4)).astype(np.float32)
    pebble = np.repeat(np.repeat(n_lo, 4, axis=0), 4, axis=1)
    skin_h = 0.5 + 0.16 * np.sin(u * math.tau * 42.0 + pebble * 1.6) * np.cos(v * math.tau * 42.0 + pebble)
    # Dewy dorsal (0.50), matte granular belly/flanks (0.78) — NEVER hard plastic!
    rough = np.clip(0.78 - 0.26 * back_m + 0.06 * (0.5 - skin_h), 0.46, 0.88)

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    return (
        pack_texture("Frog_Col", img),
        pack_normal_map("Frog_Nrm", skin_h, strength=1.6),
        pack_roughness_map("Frog_Rgh", rough),
    )


def build_frog():
    clear_scene()
    f_col, f_nrm, f_rgh = build_frog_maps()
    mat_body = make_vibrant_material("FR_Body", image=f_col, roughness=0.58, sheen=0.14, specular=0.20,
                                     normal_map=f_nrm, normal_strength=0.55, roughness_map=f_rgh)
    mat_green = make_vibrant_material("FR_Green", hex_color="#48c444", roughness=0.60, sheen=0.14, specular=0.19,
                                      normal_map=f_nrm, normal_strength=0.50, roughness_map=f_rgh)
    mat_web = make_vibrant_material("FR_Web", hex_color="#a2d95e", roughness=0.68, sheen=0.12, specular=0.15)
    mat_pad = make_vibrant_material("FR_Pad", hex_color="#e6e868", roughness=0.62, sheen=0.12, specular=0.18)
    mat_throat = make_vibrant_material("FR_Throat", hex_color="#fff3a8", roughness=0.76, sheen=0.18, specular=0.10)

    parts = []
    # Sculpted amphibian torso with distinct waist taper & brow-snout silhouette
    torso_spec = [
        ((0, -0.26, 0.14), 0.095, 0.075),
        ((0, -0.14, 0.21), 0.182, 0.136),
        ((0,  0.02, 0.27), 0.202, 0.155),
        ((0,  0.17, 0.31), 0.182, 0.142),
        ((0,  0.29, 0.32), 0.158, 0.114),
        ((0,  0.37, 0.305), 0.112, 0.080),
        ((0,  0.41, 0.290), 0.068, 0.050),
    ]
    rings = []
    for i, (c, rx, rz) in enumerate(torso_spec):
        p0 = Vector(torso_spec[max(0, i-1)][0])
        p1 = Vector(torso_spec[min(len(torso_spec)-1, i+1)][0])
        rings.append(ellipse_ring(Vector(c), rx, rz, n_seg=18, axis_dir=(p1 - p0), bot_flat=0.20))
    torso = make_loft_mesh("FR_Torso", rings, uv_v_range=(0.0, 1.0))
    torso.data.materials.append(mat_body)
    parts.append(torso)

    # Soft sunny vocal sac under chin
    parts.append(add_sphere_part("FR_Throat", (0, 0.25, 0.215), (0.122, 0.108, 0.072), mat_throat))

    # Sculpted brow sockets + big golden-iris eyes + tiny nostril bumps
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        parts.append(add_sphere_part(f"FR_EyeBulge_{tag}", (s * 0.122, 0.285, 0.402),
                                     (0.068, 0.072, 0.064), mat_green, segs=14, rings=8))
        parts.append(add_sphere_part(f"FR_Nostril_{tag}", (s * 0.036, 0.395, 0.332),
                                     (0.012, 0.012, 0.008), mat_green, segs=8, rings=6))
    add_expressive_eyes(parts, "FR", x=0.144, y=0.312, z=0.412, radius=0.054,
                        iris_hex="#f7c825", yaw_deg=48, pitch_deg=6, pupil_aspect=(0.74, 0.36))

    # CONTINUOUS CURVED LOFTED LIMBS (zero stuck-on sphere thighs/arms!) + toe webbing!
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        # Continuous Hind Leg: Hip -> Muscular Thigh -> Knee -> Tapered Calf -> Ankle -> Foot!
        hind_pts = [
            (Vector((s * 0.13, -0.18, 0.18)), 0.068, 0.066),
            (Vector((s * 0.24, -0.10, 0.15)), 0.074, 0.068),
            (Vector((s * 0.31, -0.16, 0.12)), 0.060, 0.056),  # knee bend
            (Vector((s * 0.26, -0.22, 0.075)), 0.048, 0.044), # calf
            (Vector((s * 0.22, -0.09, 0.042)), 0.036, 0.032), # ankle
            (Vector((s * 0.21,  0.01, 0.024)), 0.032, 0.020), # foot palm
        ]
        hrings = []
        for i, (pt, rx, rz) in enumerate(hind_pts):
            ax = (hind_pts[i+1][0] - pt) if i < len(hind_pts) - 1 else (pt - hind_pts[i-1][0])
            hrings.append(ellipse_ring(pt, rx, rz, n_seg=12, axis_dir=ax, up_hint=Vector((0, 0, 1))))
        hleg = make_loft_mesh(f"FR_HindLeg_{tag}", hrings, smooth=True)
        hleg.data.materials.append(mat_green)
        parts.append(hleg)

        # Hind toes + thin webbing membranes + round suction pads
        fx, fy = s * 0.21, 0.01
        toe_tips = []
        for ti, yaw_deg in enumerate((-28, -8, 12, 32)):
            yr = math.radians(s * yaw_deg + s * 16)
            tl = 0.095 if ti in (1, 2) else 0.078
            tip = Vector((fx + math.sin(yr) * tl, fy + math.cos(yr) * tl, 0.020))
            toe_tips.append(tip)
            t_pts = [
                (Vector((fx, fy, 0.022)), 0.013, 0.011, Vector((0, 0, 1))),
                (Vector((fx + math.sin(yr) * tl * 0.55, fy + math.cos(yr) * tl * 0.55, 0.020)), 0.010, 0.009, Vector((0, 0, 1))),
                (tip, 0.009, 0.008, Vector((0, 0, 1))),
            ]
            parts.append(_make_fin_blade(f"FR_HToe_{tag}_{ti}", t_pts, mat_green, n_seg=8))
            parts.append(add_sphere_part(f"FR_HPad_{tag}_{ti}", tip, (0.024, 0.024, 0.012), mat_pad, segs=10, rings=6))

        # Thin webbing membranes connecting adjacent hind toes
        for wi in range(len(toe_tips) - 1):
            pA = Vector((fx, fy, 0.018)).lerp(toe_tips[wi], 0.62)
            pB = Vector((fx, fy, 0.018)).lerp(toe_tips[wi+1], 0.62)
            mid = (pA + pB) * 0.5
            web_pts = [
                (Vector((fx, fy, 0.019)), 0.018, 0.004, Vector((0, 0, 1))),
                (mid, (pA - pB).length * 0.48, 0.003, Vector((0, 0, 1))),
            ]
            parts.append(_make_fin_blade(f"FR_Web_{tag}_{wi}", web_pts, mat_web, n_seg=8))

        # Continuous Front Arm: Shoulder -> Upper Arm -> Elbow -> Forearm -> Wrist!
        arm_pts = [
            (Vector((s * 0.14, 0.16, 0.24)), 0.044, 0.042),
            (Vector((s * 0.20, 0.19, 0.17)), 0.038, 0.036),
            (Vector((s * 0.19, 0.22, 0.10)), 0.032, 0.030),
            (Vector((s * 0.16, 0.27, 0.024)), 0.028, 0.020),
        ]
        arings = []
        for i, (pt, rx, rz) in enumerate(arm_pts):
            ax = (arm_pts[i+1][0] - pt) if i < len(arm_pts) - 1 else Vector((0, 0, -1))
            arings.append(ellipse_ring(pt, rx, rz, n_seg=10, axis_dir=ax, up_hint=Vector((0, 1, 0))))
        arm = make_loft_mesh(f"FR_FrontArm_{tag}", arings, smooth=True)
        arm.data.materials.append(mat_green)
        parts.append(arm)

        ax, ay = s * 0.16, 0.27
        for ti, yaw_deg in enumerate((-40, -14, 14, 42)):
            yr = math.radians(s * yaw_deg)
            tl = 0.072 if ti in (1, 2) else 0.058
            tip = Vector((ax + math.sin(yr) * tl, ay + math.cos(yr) * tl, 0.018))
            f_pts = [
                (Vector((ax, ay, 0.020)), 0.011, 0.010, Vector((0, 0, 1))),
                (tip, 0.008, 0.007, Vector((0, 0, 1))),
            ]
            parts.append(_make_fin_blade(f"FR_FToe_{tag}_{ti}", f_pts, mat_green, n_seg=8))
            parts.append(add_sphere_part(f"FR_FPad_{tag}_{ti}", tip, (0.022, 0.022, 0.011), mat_pad, segs=10, rings=6))

    bones = [
        ("Root", (0, -0.05, 0.22), (0, 0.18, 0.29), None, False),
        ("Head", (0, 0.18, 0.29), (0, 0.38, 0.31), "Root", True),
        ("Leg_FL", (-0.18, 0.19, 0.18), (-0.16, 0.27, 0.02), "Root", False),
        ("Leg_FR", ( 0.18, 0.19, 0.18), ( 0.16, 0.27, 0.02), "Root", False),
        ("Leg_BL", (-0.22, -0.15, 0.15), (-0.21, 0.02, 0.02), "Root", False),
        ("Leg_BR", ( 0.22, -0.15, 0.15), ( 0.21, 0.02, 0.02), "Root", False),
    ]
    return finalize_and_export("TaipeiTreeFrog", parts, torso, bones, "frog",
                               render_center=(0, 0.08, 0.22), cam_dist=1.6, ortho_scale=1.18)


# =============================================================================
# 9. GREEN SEA TURTLE (綠蠵龜) — Anatomical Scutes + Normal-Mapped Flippers (Zero Dots!)
# =============================================================================
def build_turtle_shell_maps():
    """Authentic Chelonia mydas scutes (5 vertebral + 4 costal pairs + marginal rim) with carved normal map."""
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    olive = hex_rgb("#488642")
    chestnut = hex_rgb("#7e6e36")
    dark_scute = hex_rgb("#2a4f2c")
    amber_seam = hex_rgb("#d6b260")
    cream_rim = hex_rgb("#ecd596")

    # Voronoi-style anatomical scute centers (5 vertebral down center + 4 costal pairs on flanks)
    centers = [
        # 5 vertebral scutes
        (0.50, 0.18), (0.50, 0.34), (0.50, 0.50), (0.50, 0.66), (0.50, 0.82),
        # 4 left + 4 right costal scutes
        (0.27, 0.25), (0.24, 0.43), (0.25, 0.61), (0.30, 0.77),
        (0.73, 0.25), (0.76, 0.43), (0.75, 0.61), (0.70, 0.77),
    ]
    d1 = np.full((h, w), 9.0, dtype=np.float32)
    d2 = np.full((h, w), 9.0, dtype=np.float32)
    ang_map = np.zeros((h, w), dtype=np.float32)
    for cx, cy in centers:
        dx = (u - cx) * 1.05
        dy = (v - cy) * 0.92
        dist = np.hypot(dx, dy)
        closer = dist < d1
        d2 = np.where(closer, d1, np.minimum(d2, dist))
        ang_map = np.where(closer, np.arctan2(dy, dx), ang_map)
        d1 = np.where(closer, dist, d1)

    edge_dist = d2 - d1  # 0 right on the seam between scutes!
    seam = 1.0 - smoothstep(0.010, 0.026, edge_dist)
    # Radiating tortoiseshell growth streaks inside each scute!
    rays = 0.5 + 0.5 * np.sin(ang_map * 14.0 + d1 * 18.0)
    ring_growth = 0.5 + 0.5 * np.sin(d1 * 72.0)

    col = olive[None, None, :] * (0.86 + 0.18 * rays[:, :, None])
    col = col * (1.0 - 0.35 * (1.0 - smoothstep(0.02, 0.12, d1))[:, :, None]) + chestnut[None, None, :] * (0.35 * (1.0 - smoothstep(0.02, 0.12, d1))[:, :, None])
    col = col * (1.0 - 0.28 * rays[:, :, None] * smoothstep(0.04, 0.13, d1)[:, :, None]) + dark_scute[None, None, :] * (0.28 * rays[:, :, None] * smoothstep(0.04, 0.13, d1)[:, :, None])
    col = col * (1.0 - 0.85 * seam[:, :, None]) + amber_seam[None, None, :] * (0.85 * seam[:, :, None])

    # Marginal rim scutes around carapace border
    r_edge = np.hypot((u - 0.5) * 2.0, (v - 0.5) * 2.0)
    rim_m = smoothstep(0.80, 0.88, r_edge)
    marg_ang = np.arctan2(v - 0.5, u - 0.5)
    marg_seam = (1.0 - smoothstep(0.08, 0.22, np.abs(np.sin(marg_ang * 11.0)))) * rim_m
    col = col * (1.0 - 0.72 * rim_m[:, :, None]) + cream_rim[None, None, :] * (0.72 * rim_m[:, :, None])
    col = col * (1.0 - 0.55 * marg_seam[:, :, None]) + dark_scute[None, None, :] * (0.55 * marg_seam[:, :, None])

    # Carved scute heightfield for Normal & Roughness maps!
    height = np.clip(0.65 - 0.45 * seam - 0.30 * marg_seam + 0.10 * ring_growth + 0.08 * rays, 0.0, 1.0)
    rough = np.clip(0.64 + 0.24 * seam + 0.10 * (1.0 - ring_growth), 0.54, 0.90)

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    return (
        pack_texture("Turtle_ShellCol", img),
        pack_normal_map("Turtle_ShellNrm", height, strength=3.4),
        pack_roughness_map("Turtle_ShellRgh", rough),
    )


def build_turtle_skin_maps():
    """Reptilian polygonal scale plates baked directly onto head & flipper UVs (ZERO floating spheres!)."""
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    skin_base = hex_rgb("#88b062")
    scale_dk = hex_rgb("#3e6434")
    seam_lt = hex_rgb("#c8d898")

    # Polygonal reptilian scale mosaic
    rows, cols = 12.0, 10.0
    rv = v * rows
    ri = np.floor(rv)
    fv = (rv - ri) - 0.5
    fu = ((u * cols + (ri % 2) * 0.5) % 1.0) - 0.5
    dist = np.hypot(fu * 1.15, fv * 1.15)
    plate = 1.0 - smoothstep(0.32, 0.44, dist)
    seam = 1.0 - plate

    col = seam_lt[None, None, :] * seam[:, :, None] + (skin_base[None, None, :] * 0.45 + scale_dk[None, None, :] * 0.55) * plate[:, :, None]
    height = np.clip(0.30 + 0.55 * plate, 0.0, 1.0)
    rough = np.clip(0.78 - 0.12 * plate, 0.60, 0.88)

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    return (
        pack_texture("Turtle_SkinCol", img),
        pack_normal_map("Turtle_SkinNrm", height, strength=2.8),
        pack_roughness_map("Turtle_SkinRgh", rough),
    )


def build_turtle():
    clear_scene()
    s_col, s_nrm, s_rgh = build_turtle_shell_maps()
    k_col, k_nrm, k_rgh = build_turtle_skin_maps()

    mat_shell = make_vibrant_material("TU_Shell", image=s_col, roughness=0.68, sheen=0.10, specular=0.16,
                                      normal_map=s_nrm, normal_strength=0.95, roughness_map=s_rgh)
    mat_plastron = make_vibrant_material("TU_Plastron", hex_color="#eedba4", roughness=0.76, sheen=0.10, specular=0.12)
    mat_skin = make_vibrant_material("TU_Skin", image=k_col, roughness=0.72, sheen=0.12, specular=0.15,
                                     normal_map=k_nrm, normal_strength=0.80, roughness_map=k_rgh)
    mat_claw = make_vibrant_material("TU_Claw", hex_color="#e0cfa6", roughness=0.55, sheen=0.0, specular=0.18)

    parts = []
    # Beveled heart-shaped carapace with flared overhanging marginal rim!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=1.0, location=(0, 0, 0.22))
    shell = bpy.context.active_object
    shell.name = "TU_Shell"
    bm = bmesh.new()
    bm.from_mesh(shell.data)
    uv_layer = bm.loops.layers.uv.verify()
    for v in bm.verts:
        # Heart-shaped taper toward tail + slight rim flare near z=0
        taper = 1.0 - 0.30 * max(0.0, -v.co.y)
        flare = 1.0 + 0.07 * math.exp(-((v.co.z / 0.16) ** 2))
        v.co.x *= 0.35 * taper * flare
        v.co.y *= 0.45 * flare
        if v.co.z < 0:
            v.co.z *= 0.04
        else:
            v.co.z = (v.co.z ** 0.74) * 0.168
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (0.5 + co.x / 0.76, 0.5 + co.y / 0.96)
    bm.to_mesh(shell.data)
    bm.free()
    shell.data.materials.append(mat_shell)
    parts.append(shell)

    parts.append(add_sphere_part("TU_Plastron", (0, -0.01, 0.19), (0.31, 0.40, 0.062), mat_plastron, segs=20, rings=10))

    # Continuous sculpted neck -> reptilian beaked sea-turtle head loft!
    head_spec = [
        ((0, 0.36, 0.22), 0.088, 0.074),
        ((0, 0.45, 0.255), 0.080, 0.072),
        ((0, 0.54, 0.285), 0.102, 0.092),
        ((0, 0.62, 0.280), 0.084, 0.074),
        ((0, 0.68, 0.265), 0.044, 0.046), # tapered sea-turtle beak
    ]
    hrings = []
    for i, (c, rx, rz) in enumerate(head_spec):
        p0 = Vector(head_spec[max(0, i-1)][0])
        p1 = Vector(head_spec[min(len(head_spec)-1, i+1)][0])
        hrings.append(ellipse_ring(Vector(c), rx, rz, n_seg=14, axis_dir=(p1 - p0), top_flat=0.10, bot_flat=0.12))
    head = make_loft_mesh("TU_NeckHead", hrings, uv_v_range=(0.0, 0.8))
    head.data.materials.append(mat_skin)
    parts.append(head)

    add_expressive_eyes(parts, "TU", x=0.078, y=0.598, z=0.302, radius=0.030,
                        iris_hex="#3a2818", yaw_deg=44, pitch_deg=0, pupil_aspect=(0.64, 0.64))

    # Flat hydrofoil front flippers with UV-mapped reptilian scale plates + leading claw (ZERO floating spheres!)
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        f_rings = [
            ellipse_ring(Vector((s * 0.24, 0.26, 0.20)), 0.082, 0.038, n_seg=12, axis_dir=Vector((s, -0.15, 0))),
            ellipse_ring(Vector((s * 0.45, 0.22, 0.185)), 0.102, 0.022, n_seg=12, axis_dir=Vector((s, -0.35, 0))),
            ellipse_ring(Vector((s * 0.67, 0.11, 0.165)), 0.076, 0.014, n_seg=12, axis_dir=Vector((s, -0.55, 0))),
            ellipse_ring(Vector((s * 0.82, -0.03, 0.150)), 0.024, 0.008, n_seg=12, axis_dir=Vector((s, -0.68, 0))),
        ]
        flip = make_loft_mesh(f"TU_FrontFlip_{tag}", f_rings, uv_v_range=(0.0, 1.0))
        flip.data.materials.append(mat_skin)
        parts.append(flip)
        # Authentic single leading-edge claw on green sea turtle flipper
        parts.append(add_cone_part(f"TU_FlipClaw_{tag}", (s * 0.56, 0.23, 0.18), (0.012, 0.012, 0.036),
                                   mat_claw, rot=(math.radians(-78), 0, math.radians(-s * 35)), verts=6))

        r_rings = [
            ellipse_ring(Vector((s * 0.16, -0.35, 0.18)), 0.055, 0.024, n_seg=10, axis_dir=Vector((s * 0.6, -1.0, 0))),
            ellipse_ring(Vector((s * 0.26, -0.50, 0.17)), 0.072, 0.013, n_seg=10, axis_dir=Vector((s * 0.4, -1.0, 0))),
            ellipse_ring(Vector((s * 0.28, -0.60, 0.16)), 0.032, 0.008, n_seg=10, axis_dir=Vector((s * 0.2, -1.0, 0))),
        ]
        rflip = make_loft_mesh(f"TU_RearFlip_{tag}", r_rings, uv_v_range=(0.0, 0.6))
        rflip.data.materials.append(mat_skin)
        parts.append(rflip)

    parts.append(add_cone_part("TU_Tail", (0, -0.46, 0.18), (0.035, 0.024, 0.11),
                               mat_skin, rot=(math.radians(90), 0, 0), verts=8))

    bones = [
        ("Root", (0, -0.05, 0.22), (0, 0.25, 0.22), None, False),
        ("Head", (0, 0.36, 0.24), (0, 0.64, 0.28), "Root", False),
        ("Flipper_FL", (-0.24, 0.26, 0.20), (-0.75, 0.04, 0.15), "Root", False),
        ("Flipper_FR", ( 0.24, 0.26, 0.20), ( 0.75, 0.04, 0.15), "Root", False),
        ("Flipper_BL", (-0.16, -0.35, 0.18), (-0.28, -0.58, 0.16), "Root", False),
        ("Flipper_BR", ( 0.16, -0.35, 0.18), ( 0.28, -0.58, 0.16), "Root", False),
    ]
    return finalize_and_export("GreenSeaTurtle", parts, shell, bones, "turtle",
                               render_center=(0, 0.04, 0.24), cam_dist=2.2, ortho_scale=1.85,
                               angles=[(142, 26), (90, 18), (35, 28)])


# =============================================================================
# 10. FORMOSAN LANDLOCKED SALMON (櫻花鉤吻鮭) — Fine Diamond Scales & Thin Rayed Fins
# =============================================================================
def build_salmon_maps():
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    back = hex_rgb("#2e7368")
    silver = hex_rgb("#e4eff2")
    sakura = hex_rgb("#f49cb0")
    parr = hex_rgb("#2d4754")
    dot = hex_rgb("#1c323a")
    gill = hex_rgb("#244c4a")

    cos_u = np.cos(u * math.tau)
    back_m = smoothstep(0.10, 0.65, cos_u)
    col = silver[None, None, :] * (1.0 - back_m[:, :, None]) + back[None, None, :] * back_m[:, :, None]

    flank_band = np.exp(-((cos_u - 0.05) / 0.22) ** 2) * smoothstep(0.14, 0.26, v) * (1.0 - smoothstep(0.76, 0.88, v))
    col = col * (1.0 - 0.55 * flank_band[:, :, None]) + sakura[None, None, :] * (0.55 * flank_band[:, :, None])

    # Iconic 8 oval parr marks along the sides
    for pv in np.linspace(0.22, 0.74, 8):
        for pu in (0.24, 0.76):
            du = np.minimum(np.abs(u - pu), 1.0 - np.abs(u - pu))
            d2 = (du / 0.052) ** 2 + ((v - pv) / 0.022) ** 2
            m = smoothstep(1.15, 0.45, d2)
            col = col * (1.0 - 0.72 * m[:, :, None]) + parr[None, None, :] * (0.72 * m[:, :, None])

    # Fine speckles along upper back
    rng = np.random.default_rng(77)
    for _ in range(44):
        su = rng.uniform(0.0, 0.16)
        if rng.random() > 0.5:
            su = 1.0 - su
        sv = rng.uniform(0.18, 0.82)
        du = np.minimum(np.abs(u - su), 1.0 - np.abs(u - su))
        d2 = (du / 0.016) ** 2 + ((v - sv) / 0.012) ** 2
        m = smoothstep(1.0, 0.3, d2)
        col = col * (1.0 - 0.65 * m[:, :, None]) + dot[None, None, :] * (0.65 * m[:, :, None])

    # Curved operculum (gill cover) seam at v ~ 0.78 on both flanks!
    gill_curve = 0.77 - 0.035 * np.sin(np.clip((np.abs(cos_u)), 0, 1) * math.pi)
    gill_m = np.exp(-(((v - gill_curve) / 0.008) ** 2)) * (1.0 - smoothstep(0.65, 0.88, np.abs(cos_u)))
    col = col * (1.0 - 0.55 * gill_m[:, :, None]) + gill[None, None, :] * (0.55 * gill_m[:, :, None])

    # Fine diamond fish-scale normal map + satin-iridescent roughness (zero hard plastic glare!)
    scales = 0.5 + 0.5 * np.sin((u * 44.0 + v * 58.0) * math.tau) * np.sin((u * 44.0 - v * 58.0) * math.tau)
    lateral_line = np.exp(-((cos_u / 0.035) ** 2)) * smoothstep(0.12, 0.22, v) * (1.0 - smoothstep(0.74, 0.80, v))
    height = np.clip(0.5 + 0.22 * scales - 0.35 * gill_m - 0.18 * lateral_line, 0.0, 1.0)
    rough = np.clip(0.54 - 0.08 * scales + 0.10 * back_m + 0.18 * gill_m, 0.42, 0.76)

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    return (
        pack_texture("Salmon_Col", img),
        pack_normal_map("Salmon_Nrm", height, strength=2.2),
        pack_roughness_map("Salmon_Rgh", rough),
    )


def build_fin_ray_maps(name, hex_base, hex_tip):
    """Painted + normal-mapped translucent-style fin rays for crisp sculpted salmon fins."""
    w, h = 256, 256
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    c0, c1 = hex_rgb(hex_base), hex_rgb(hex_tip)
    rays = 0.5 + 0.5 * np.sin(u * math.tau * 22.0) + 0.0 * v
    col = c0[None, None, :] * (1.0 - v[:, :, None] * 0.55) + c1[None, None, :] * (v[:, :, None] * 0.55)
    col = col * (0.86 + 0.18 * rays[:, :, None])
    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    rough = np.clip(0.56 + 0.12 * (1.0 - rays), 0.45, 0.72)
    return (
        pack_texture(f"{name}_Col", img),
        pack_normal_map(f"{name}_Nrm", 0.5 + 0.35 * rays, strength=2.6),
        pack_roughness_map(f"{name}_Rgh", rough),
    )


def build_salmon():
    clear_scene()
    s_col, s_nrm, s_rgh = build_salmon_maps()
    rf_col, rf_nrm, rf_rgh = build_fin_ray_maps("SA_RosyFin", "#df8a9c", "#f5bec8")
    df_col, df_nrm, df_rgh = build_fin_ray_maps("SA_DorsalFin", "#326962", "#689e92")

    mat_body = make_vibrant_material("SA_Body", image=s_col, roughness=0.52, sheen=0.18, specular=0.24,
                                     normal_map=s_nrm, normal_strength=0.65, roughness_map=s_rgh)
    mat_fin = make_vibrant_material("SA_Fin", image=rf_col, roughness=0.58, sheen=0.12, specular=0.20,
                                    normal_map=rf_nrm, normal_strength=0.75, roughness_map=rf_rgh)
    mat_dorsal = make_vibrant_material("SA_Dorsal", image=df_col, roughness=0.58, sheen=0.12, specular=0.18,
                                       normal_map=df_nrm, normal_strength=0.75, roughness_map=df_rgh)

    parts = []
    # Streamlined fusiform salmon body with slight hooked snout ("鉤吻")
    body_spec = [
        ((0, -0.52, 0.28), 0.018, 0.044),
        ((0, -0.38, 0.28), 0.048, 0.095),
        ((0, -0.18, 0.29), 0.088, 0.148),
        ((0,  0.04, 0.30), 0.106, 0.168),
        ((0,  0.24, 0.30), 0.098, 0.150),
        ((0,  0.40, 0.29), 0.072, 0.112),
        ((0,  0.50, 0.282), 0.042, 0.068),
        ((0,  0.55, 0.268), 0.018, 0.032),  # subtle hooked kype tip
    ]
    rings = [ellipse_ring(Vector(c), rx, rz, n_seg=18, axis_dir=Vector((0, 1, 0))) for c, rx, rz in body_spec]
    body = make_loft_mesh("SA_Body", rings, uv_v_range=(0.0, 1.0))
    body.data.materials.append(mat_body)
    parts.append(body)

    add_expressive_eyes(parts, "SA", x=0.068, y=0.41, z=0.322, radius=0.030,
                        iris_hex="#f2d672", yaw_deg=76, pitch_deg=0, pupil_aspect=(0.56, 0.56))

    # Crisp thin sculpted Dorsal fin, Adipose fin & Anal fin (zero spheres!)
    parts.append(_make_fin_blade("SA_Dorsal", [
        (Vector((0,  0.05, 0.44)), 0.008, 0.092, Vector((0, 1, 0))),
        (Vector((0,  0.00, 0.54)), 0.005, 0.072, Vector((0, 1, 0))),
        (Vector((0, -0.05, 0.60)), 0.003, 0.036, Vector((0, 1, 0))),
    ], mat_dorsal, n_seg=8))

    parts.append(_make_fin_blade("SA_Adipose", [
        (Vector((0, -0.28, 0.38)), 0.006, 0.032, Vector((0, 1, 0))),
        (Vector((0, -0.34, 0.42)), 0.003, 0.018, Vector((0, 1, 0))),
    ], mat_dorsal, n_seg=8))

    parts.append(_make_fin_blade("SA_Anal", [
        (Vector((0, -0.24, 0.18)), 0.006, 0.052, Vector((0, 1, 0))),
        (Vector((0, -0.30, 0.11)), 0.003, 0.028, Vector((0, 1, 0))),
    ], mat_fin, n_seg=8))

    # Deeply forked caudal tail fin
    for s in (-1, 1):
        parts.append(_make_fin_blade(f"SA_TailLobe_{s}", [
            (Vector((0, -0.50, 0.28 + s * 0.018)), 0.009, 0.034, Vector((0, 0, 1))),
            (Vector((0, -0.65, 0.28 + s * 0.115)), 0.005, 0.048, Vector((0, 0, 1))),
            (Vector((0, -0.76, 0.28 + s * 0.175)), 0.002, 0.014, Vector((0, 0, 1))),
        ], mat_fin, n_seg=8))

    # Crisp thin sculpted Pectoral & Pelvic fin blades (zero spheres!)
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        parts.append(_make_fin_blade(f"SA_Pec_{tag}", [
            (Vector((s * 0.072, 0.24, 0.22)), 0.028, 0.006, Vector((0, 0, 1))),
            (Vector((s * 0.145, 0.16, 0.18)), 0.042, 0.004, Vector((0, 0, 1))),
            (Vector((s * 0.195, 0.08, 0.15)), 0.018, 0.002, Vector((0, 0, 1))),
        ], mat_fin, n_seg=8))
        parts.append(_make_fin_blade(f"SA_Pelv_{tag}", [
            (Vector((s * 0.042, -0.04, 0.17)), 0.022, 0.005, Vector((0, 0, 1))),
            (Vector((s * 0.095, -0.12, 0.13)), 0.028, 0.003, Vector((0, 0, 1))),
            (Vector((s * 0.120, -0.17, 0.11)), 0.012, 0.002, Vector((0, 0, 1))),
        ], mat_fin, n_seg=8))

    bones = [
        ("Root", (0, 0.10, 0.29), (0, 0.45, 0.29), None, False),
        ("Tail_1", (0, 0.10, 0.29), (0, -0.25, 0.28), "Root", False),
        ("Tail_2", (0, -0.25, 0.28), (0, -0.68, 0.28), "Tail_1", True),
    ]
    return finalize_and_export("FormosanSalmon", parts, body, bones, "salmon",
                               render_center=(0, -0.05, 0.30), cam_dist=2.0, ortho_scale=1.55)


# =============================================================================
# 11. SPERM WHALE (抹香鯨) — Corrugated Ocean Skin, Asymmetric Blowhole & Sculpted Fluke
# =============================================================================
def build_whale_maps():
    w, h = 512, 512
    u = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, h, dtype=np.float32)[:, None]

    deep_blue = hex_rgb("#2c547a")
    bright_blue = hex_rgb("#43739e")
    belly = hex_rgb("#96bdd9")
    scar = hex_rgb("#c2dcf0")

    cos_u = np.cos(u * math.tau)
    belly_m = smoothstep(0.15, 0.75, -cos_u)
    col = deep_blue[None, None, :] * (1.0 - belly_m[:, :, None]) + belly[None, None, :] * belly_m[:, :, None]

    top_m = smoothstep(0.45, 0.96, cos_u)
    col = col * (1.0 - 0.42 * top_m[:, :, None]) + bright_blue[None, None, :] * (0.42 * top_m[:, :, None])

    # Signature sperm whale corrugated flank skin folds behind the head (v in 0.15..0.68)!
    fold_zone = smoothstep(0.14, 0.28, v) * (1.0 - smoothstep(0.60, 0.74, v)) * (1.0 - smoothstep(0.55, 0.90, np.abs(cos_u)))
    folds = 0.5 + 0.5 * np.sin(u * math.tau * 26.0 + np.sin(v * 20.0) * 1.4)
    col = col * (0.94 + 0.10 * folds[:, :, None] * fold_zone[:, :, None])

    # Subtle pale deep-ocean squid scars near forehead
    scar_h = np.zeros((h, w), dtype=np.float32)
    for su, sv, ang in [(0.22, 0.78, 0.4), (0.78, 0.74, -0.35), (0.28, 0.66, 0.2), (0.72, 0.62, -0.25)]:
        du = np.minimum(np.abs(u - su), 1.0 - np.abs(u - su))
        dv = v - sv
        d2 = ((du * math.cos(ang) + dv * math.sin(ang)) / 0.036) ** 2 + ((-du * math.sin(ang) + dv * math.cos(ang)) / 0.007) ** 2
        m = smoothstep(1.0, 0.35, d2)
        col = col * (1.0 - 0.32 * m[:, :, None]) + scar[None, None, :] * (0.32 * m[:, :, None])
        scar_h = np.maximum(scar_h, m)

    # Tactile corrugated skin normal map + matte-damp roughness (ZERO bath-toy plastic shine!)
    height = np.clip(0.5 + 0.30 * (folds - 0.5) * fold_zone - 0.25 * scar_h, 0.0, 1.0)
    rough = np.clip(0.68 + 0.14 * (1.0 - folds) * fold_zone + 0.12 * scar_h - 0.06 * top_m, 0.56, 0.86)

    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0.0, 1.0)
    return (
        pack_texture("Whale_Col", img),
        pack_normal_map("Whale_Nrm", height, strength=3.0),
        pack_roughness_map("Whale_Rgh", rough),
    )


def build_whale():
    clear_scene()
    w_col, w_nrm, w_rgh = build_whale_maps()
    mat_body = make_vibrant_material("WH_Body", image=w_col, roughness=0.68, sheen=0.14, specular=0.16,
                                     normal_map=w_nrm, normal_strength=0.85, roughness_map=w_rgh)
    mat_jaw = make_vibrant_material("WH_Jaw", hex_color="#96bdd9", roughness=0.72, sheen=0.12, specular=0.14)
    mat_fin = make_vibrant_material("WH_Fin", hex_color="#284e74", roughness=0.68, sheen=0.14, specular=0.16,
                                    normal_map=w_nrm, normal_strength=0.45, roughness_map=w_rgh)
    mat_blow = make_vibrant_material("WH_Blowhole", hex_color="#1a324a", roughness=0.75, sheen=0.0, specular=0.10)

    parts = []
    # Iconic sperm whale silhouette: massive blocky square forehead -> corrugated torso -> narrow tail stock
    body_spec = [
        ((0, -0.82, 0.32), 0.044, 0.064),
        ((0, -0.58, 0.32), 0.092, 0.124),
        ((0, -0.28, 0.34), 0.165, 0.195),
        ((0,  0.04, 0.36), 0.215, 0.240),
        ((0,  0.34, 0.38), 0.225, 0.255),
        ((0,  0.62, 0.39), 0.205, 0.245),
        ((0,  0.80, 0.39), 0.165, 0.215),
        ((0,  0.87, 0.39), 0.105, 0.155),
    ]
    rings = [ellipse_ring(Vector(c), rx, rz, n_seg=20, axis_dir=Vector((0, 1, 0)),
                          top_flat=0.14 if i >= 4 else 0.0, bot_flat=0.15 if i >= 4 else 0.0)
             for i, (c, rx, rz) in enumerate(body_spec)]
    body = make_loft_mesh("WH_Body", rings, uv_v_range=(0.0, 1.0))
    body.data.materials.append(mat_body)
    parts.append(body)

    # Authentic asymmetric left-front blowhole ridge on top of forehead!
    parts.append(add_sphere_part("WH_Blowhole", (-0.062, 0.78, 0.585), (0.028, 0.046, 0.014),
                                 mat_blow, rot=(0, math.radians(-12), math.radians(18)), segs=10, rings=6))

    # Narrow distinct lower jaw tucked beneath the blocky head
    j_rings = [
        ellipse_ring(Vector((0, 0.34, 0.16)), 0.088, 0.048, n_seg=10, axis_dir=Vector((0, 1, 0))),
        ellipse_ring(Vector((0, 0.62, 0.17)), 0.056, 0.036, n_seg=10, axis_dir=Vector((0, 1, 0))),
        ellipse_ring(Vector((0, 0.78, 0.19)), 0.028, 0.020, n_seg=10, axis_dir=Vector((0, 1, 0))),
    ]
    jaw = make_loft_mesh("WH_Jaw", j_rings)
    jaw.data.materials.append(mat_jaw)
    parts.append(jaw)

    # Sculpted crenulated dorsal hump + 3 trailing dorsal knuckles!
    parts.append(_make_fin_blade("WH_DorsalRidge", [
        (Vector((0, -0.14, 0.52)), 0.042, 0.022, Vector((0, 0, 1))),
        (Vector((0, -0.24, 0.56)), 0.036, 0.045, Vector((0, 0, 1))),
        (Vector((0, -0.34, 0.51)), 0.026, 0.020, Vector((0, 0, 1))),
        (Vector((0, -0.43, 0.49)), 0.024, 0.026, Vector((0, 0, 1))),
        (Vector((0, -0.52, 0.45)), 0.020, 0.018, Vector((0, 0, 1))),
        (Vector((0, -0.60, 0.43)), 0.018, 0.020, Vector((0, 0, 1))),
    ], mat_fin, n_seg=8))

    add_expressive_eyes(parts, "WH", x=0.205, y=0.38, z=0.26, radius=0.032,
                        iris_hex="#1c3047", yaw_deg=78, pitch_deg=-4, pupil_aspect=(0.64, 0.64))

    # Sculpted lofted paddle pectoral flippers (zero squashed spheres!)
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        parts.append(_make_fin_blade(f"WH_Pec_{tag}", [
            (Vector((s * 0.18, 0.22, 0.22)), 0.068, 0.028, Vector((0, 0, 1))),
            (Vector((s * 0.30, 0.16, 0.18)), 0.095, 0.018, Vector((0, 0, 1))),
            (Vector((s * 0.40, 0.10, 0.15)), 0.072, 0.012, Vector((0, 0, 1))),
            (Vector((s * 0.45, 0.06, 0.14)), 0.028, 0.007, Vector((0, 0, 1))),
        ], mat_fin, n_seg=10))

    # Broad sharp-edged horizontal tail fluke with center notch
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        f_rings = [
            ellipse_ring(Vector((s * 0.03, -0.82, 0.32)), 0.072, 0.022, n_seg=10, axis_dir=Vector((s, -0.35, 0))),
            ellipse_ring(Vector((s * 0.24, -0.90, 0.32)), 0.118, 0.014, n_seg=10, axis_dir=Vector((s, -0.45, 0))),
            ellipse_ring(Vector((s * 0.44, -0.99, 0.32)), 0.036, 0.007, n_seg=10, axis_dir=Vector((s, -0.52, 0))),
        ]
        fluke = make_loft_mesh(f"WH_Fluke_{tag}", f_rings)
        fluke.data.materials.append(mat_fin)
        parts.append(fluke)

    bones = [
        ("Root", (0, 0.15, 0.36), (0, 0.72, 0.38), None, False),
        ("Tail_1", (0, 0.15, 0.36), (0, -0.40, 0.33), "Root", False),
        ("Tail_2", (0, -0.40, 0.33), (0, -0.92, 0.32), "Tail_1", True),
    ]
    return finalize_and_export("SpermWhale", parts, body, bones, "whale",
                               render_center=(0, -0.04, 0.34), cam_dist=2.6, ortho_scale=2.25)


# =============================================================================
# CLEAN CAMPHOR TREE v3 (樟樹) — Retained untouched
# =============================================================================
def build_camphor_v3():
    clear_scene()
    mat_bark = make_vibrant_material("CM_Bark", hex_color="#735038", roughness=0.88, sheen=0.10, specular=0.08)
    mat_moss = make_vibrant_material("CM_Moss", hex_color="#67a846", roughness=0.86, sheen=0.15, specular=0.08)
    mat_leaf_deep = make_vibrant_material("CM_LeafDeep", hex_color="#2a803c", roughness=0.78, sheen=0.25, specular=0.10)
    mat_leaf_mid = make_vibrant_material("CM_LeafMid", hex_color="#48b348", roughness=0.76, sheen=0.28, specular=0.10)
    mat_leaf_sun = make_vibrant_material("CM_LeafSun", hex_color="#89db53", roughness=0.74, sheen=0.30, specular=0.10)

    parts = []
    trunk_spec = [
        ((0.00,  0.00, 0.00), 0.30, 0.28),
        ((0.02, -0.01, 0.32), 0.21, 0.20),
        ((0.05,  0.01, 0.72), 0.17, 0.16),
        ((0.03,  0.02, 1.15), 0.15, 0.14),
        ((0.00,  0.00, 1.48), 0.13, 0.12),
    ]
    rings = [ellipse_ring(Vector(c), rx, rz, n_seg=12, axis_dir=Vector((0, 0, 1)), up_hint=Vector((0, 1, 0)))
             for c, rx, rz in trunk_spec]
    trunk = make_loft_mesh("CM_Trunk", rings, cap_start=True, cap_end=True)
    trunk.data.materials.append(mat_bark)
    parts.append(trunk)

    for i in range(5):
        ang = i * (math.tau / 5.0) + 0.3
        dx, dy = math.cos(ang), math.sin(ang)
        r_rings = [
            ellipse_ring(Vector((dx * 0.14, dy * 0.14, 0.26)), 0.075, 0.095, n_seg=8, axis_dir=Vector((dx, dy, -0.65))),
            ellipse_ring(Vector((dx * 0.32, dy * 0.32, 0.08)), 0.055, 0.058, n_seg=8, axis_dir=Vector((dx, dy, -0.55))),
            ellipse_ring(Vector((dx * 0.44, dy * 0.44, 0.01)), 0.025, 0.022, n_seg=8, axis_dir=Vector((dx, dy, -0.35))),
        ]
        root = make_loft_mesh(f"CM_Root_{i}", r_rings)
        root.data.materials.append(mat_bark)
        parts.append(root)

    for i, (dx, dy, z0, z1) in enumerate([(-0.48, 0.22, 1.18, 1.78), (0.50, -0.16, 1.24, 1.84), (-0.08, -0.44, 1.16, 1.72)]):
        b_rings = [
            ellipse_ring(Vector((0.0, 0.0, z0)), 0.095, 0.095, n_seg=8, axis_dir=Vector((dx, dy, z1 - z0))),
            ellipse_ring(Vector((dx * 0.55, dy * 0.55, (z0 + z1) * 0.52)), 0.068, 0.068, n_seg=8, axis_dir=Vector((dx, dy, z1 - z0))),
            ellipse_ring(Vector((dx, dy, z1)), 0.042, 0.042, n_seg=8, axis_dir=Vector((dx, dy, z1 - z0))),
        ]
        br = make_loft_mesh(f"CM_Branch_{i}", b_rings)
        br.data.materials.append(mat_bark)
        parts.append(br)

    puffs = [
        ((-0.58,  0.24, 1.78), (0.44, 0.40, 0.30), mat_leaf_deep),
        (( 0.58, -0.18, 1.82), (0.45, 0.40, 0.30), mat_leaf_deep),
        ((-0.10, -0.52, 1.74), (0.42, 0.40, 0.29), mat_leaf_deep),
        (( 0.12,  0.48, 1.82), (0.40, 0.38, 0.28), mat_leaf_deep),
        (( 0.00,  0.02, 2.02), (0.58, 0.54, 0.38), mat_leaf_mid),
        ((-0.44,  0.28, 2.06), (0.42, 0.38, 0.32), mat_leaf_mid),
        (( 0.46, -0.14, 2.10), (0.44, 0.40, 0.33), mat_leaf_mid),
        ((-0.14, -0.38, 2.02), (0.40, 0.38, 0.30), mat_leaf_mid),
        (( 0.22,  0.34, 2.08), (0.38, 0.36, 0.30), mat_leaf_mid),
        (( 0.02,  0.04, 2.34), (0.44, 0.40, 0.28), mat_leaf_sun),
        ((-0.30,  0.22, 2.28), (0.32, 0.30, 0.22), mat_leaf_sun),
        (( 0.34, -0.08, 2.30), (0.34, 0.30, 0.22), mat_leaf_sun),
        ((-0.06, -0.24, 2.24), (0.28, 0.26, 0.20), mat_leaf_sun),
    ]
    for idx, (loc, sc, mat) in enumerate(puffs):
        parts.append(add_sphere_part(f"CM_Puff_{idx}", loc, sc, mat, segs=14, rings=10))

    parts.append(add_sphere_part("CM_Moss", (0.22, 0.16, 0.05), (0.14, 0.11, 0.055), mat_moss, segs=10, rings=6))

    return finalize_and_export("CamphorTree", parts, trunk, None, "camphor",
                               render_center=(0, 0, 1.32), cam_dist=4.4, ortho_scale=3.2,
                               angles=[(140, 18), (90, 12), (25, 22)])


def build_master_gallery():
    """Stitch the hero 3/4 view (left tile) of all 11 animals + camphor into a 4x3 gallery PNG."""
    stems = [
        "leopardcat", "bear", "muntjac", "civet",
        "pangolin", "hare", "magpie", "frog",
        "turtle", "salmon", "whale", "camphor",
    ]
    tiles = []
    tile_h = tile_w = 320
    for stem in stems:
        p = os.path.join(PREVIEW_DIR, f"{stem}_sheet.png")
        if not os.path.exists(p):
            tiles.append(np.full((tile_h, tile_w, 4), 0.94, dtype=np.float32))
            continue
        img = bpy.data.images.load(p)
        w, h = img.size
        arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
        bpy.data.images.remove(img)
        tile_h = h
        tile_w = h
        tiles.append(arr[:, :h, :])

    rows = []
    for r in range(2, -1, -1):
        rows.append(np.concatenate(tiles[r*4:(r+1)*4], axis=1))
    grid = np.concatenate(rows, axis=0)
    gh, gw, _ = grid.shape
    out_path = os.path.join(PREVIEW_DIR, "all_animals_gallery.png")
    out_img = bpy.data.images.new("MasterGallery", width=gw, height=gh, alpha=True)
    out_img.pixels[:] = grid.ravel().tolist()
    out_img.filepath_raw = out_path
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)
    print(f"[DONE] Master gallery -> {out_path}")


if __name__ == "__main__":
    for fn, label in [
        (build_magpie, "Taiwan Blue Magpie (臺灣藍鵲)"),
        (build_frog, "Taipei Tree Frog (臺北樹蛙)"),
        (build_turtle, "Green Sea Turtle (綠蠵龜)"),
        (build_salmon, "Formosan Landlocked Salmon (櫻花鉤吻鮭)"),
        (build_whale, "Sperm Whale (抹香鯨)"),
        (build_camphor_v3, "Camphor Tree v3 (樟樹)"),
    ]:
        out = fn()
        print(f"[DONE] {label} -> {out}")
    build_master_gallery()
