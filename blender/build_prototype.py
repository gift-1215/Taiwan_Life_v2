"""
Taiwan Life — Stylized Diorama 3D Prototype Builder v2 (Blender 5.x)
Polished based on visual review of v1:
  1. Taiwan Leopard Cat (石虎, Prionailurus bengalensis):
     - Smoothly tucked shoulder/hip joints (no boxy shoulder ledge!)
     - Shorter, rounder, unmistakable feline head & muzzle (not fox-like)
     - Rounded-tip ears with centered iconic bright white spot on dark ear back
     - Richer warm golden-ochre coat, soft smooth-shaded sculptural planes, plush ringed tail
  2. Camphor Tree (樟樹, Cinnamomum camphora):
     - Lush, sunlit layered canopy pillows (no dark charcoal balls or sparse confetti!)
     - Sculpted organic billowing foliage clusters + overlapping scalloped leaf tufts
     - Spherical normal transfer + bright storybook camphor green & bronze spring shoots

Exports:
  - blender/leopardcat.blend, public/models/leopardcat.glb
  - blender/camphor.blend,    public/models/camphor.glb
  - blender/previews/leopardcat_sheet.png (4-angle turnaround)
  - blender/previews/camphor_sheet.png    (2-angle showcase)
"""

import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLENDER_DIR = os.path.join(ROOT_DIR, "blender")
PREVIEW_DIR = os.path.join(BLENDER_DIR, "previews")
MODEL_DIR = os.path.join(ROOT_DIR, "public", "models")
os.makedirs(PREVIEW_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def srgb_to_linear(c):
    return tuple(((v / 255.0) ** 2.2) for v in c)


def hex_rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_loft_mesh(name, rings, cap_start=True, cap_end=True, uv_v_range=(0.0, 1.0), uv_u_range=(0.0, 1.0), smooth=True):
    """
    Create a clean manifold lofted mesh from a list of rings.
    UVs are mapped cleanly: u around ring, v along rings.
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    n_rings = len(rings)
    n_seg = len(rings[0])
    bm_rings = [[bm.verts.new(p) for p in ring] for ring in rings]
    bm.verts.ensure_lookup_table()

    for r in range(n_rings - 1):
        v0 = uv_v_range[0] + (uv_v_range[1] - uv_v_range[0]) * (r / max(1, n_rings - 1))
        v1 = uv_v_range[0] + (uv_v_range[1] - uv_v_range[0]) * ((r + 1) / max(1, n_rings - 1))
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            u0 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * (s / n_seg)
            u1 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * ((s + 1) / n_seg)
            try:
                f = bm.faces.new((bm_rings[r][s], bm_rings[r][sn], bm_rings[r+1][sn], bm_rings[r+1][s]))
                f.smooth = smooth
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass

    if cap_start:
        center = sum(rings[0], Vector()) / n_seg
        vc = bm.verts.new(center)
        v0 = uv_v_range[0]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            u0 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * (s / n_seg)
            u1 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * ((s + 1) / n_seg)
            try:
                f = bm.faces.new((bm_rings[0][sn], bm_rings[0][s], vc))
                f.smooth = smooth
                f.loops[0][uv_layer].uv = (u1, v0)
                f.loops[1][uv_layer].uv = (u0, v0)
                f.loops[2][uv_layer].uv = ((u0 + u1) * 0.5, v0)
            except ValueError:
                pass

    if cap_end:
        center = sum(rings[-1], Vector()) / n_seg
        vc = bm.verts.new(center)
        v1 = uv_v_range[1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            u0 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * (s / n_seg)
            u1 = uv_u_range[0] + (uv_u_range[1] - uv_u_range[0]) * ((s + 1) / n_seg)
            try:
                f = bm.faces.new((bm_rings[-1][s], bm_rings[-1][sn], vc))
                f.smooth = smooth
                f.loops[0][uv_layer].uv = (u0, v1)
                f.loops[1][uv_layer].uv = (u1, v1)
                f.loops[2][uv_layer].uv = ((u0 + u1) * 0.5, v1)
            except ValueError:
                pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def ellipse_ring(center, rx, rz, n_seg=14, axis_dir=Vector((0, 1, 0)), up_hint=Vector((0, 0, 1)),
                 top_flat=0.0, bot_flat=0.0, cheek_pinch=0.0):
    """
    Generate an oriented cross-section ring around `center` perpendicular to `axis_dir`.
    Angle 0 is top (+up), pi/2 is +right, pi is bottom (-up), 3pi/2 is -right.
    """
    fwd = axis_dir.normalized()
    right = fwd.cross(up_hint)
    if right.length < 1e-5:
        right = Vector((1, 0, 0))
    else:
        right.normalize()
    up = right.cross(fwd).normalized()

    pts = []
    for i in range(n_seg):
        a = (i / n_seg) * math.tau
        ca = math.cos(a)
        sa = math.sin(a)
        z_local = ca * rz
        x_local = sa * rx
        if ca > 0 and top_flat > 0:
            z_local *= (1.0 - top_flat * (ca ** 2))
        if ca < 0 and bot_flat > 0:
            z_local *= (1.0 - bot_flat * (ca ** 2))
        if cheek_pinch != 0:
            cheek = math.exp(-((ca + 0.18) / 0.42) ** 2)
            x_local *= (1.0 + cheek_pinch * cheek)
        pts.append(center + right * x_local + up * z_local)
    return pts


def setup_studio_render(scene, target_center, cam_dist, cam_angles, out_path, bg_color=(0.94, 0.96, 0.93, 1.0), ortho_scale=None):
    """Render a multi-angle horizontal sheet using EEVEE and save to out_path."""
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 440
    scene.render.resolution_y = 440
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False

    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        pass
    scene.view_settings.exposure = 0.22

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = bg_color
        bg.inputs[1].default_value = 0.90

    def add_sun(name, energy, color, rot_deg):
        ldata = bpy.data.lights.new(name, type='SUN')
        ldata.energy = energy
        ldata.color = color
        ldata.angle = math.radians(15.0)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], 'XYZ')
        scene.collection.objects.link(lobj)
        return lobj

    add_sun("KeySun", 3.1, (1.0, 0.96, 0.88), (46, 12, -38))
    add_sun("FillSun", 1.15, (0.82, 0.93, 1.0), (54, -15, 130))
    add_sun("RimSun", 1.35, (1.0, 0.93, 0.78), (24, 0, 165))

    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=cam_dist * 0.72, depth=0.02, location=(0, 0, -0.011))
    ground = bpy.context.active_object
    gmat = bpy.data.materials.new("StudioGround")
    gmat.use_nodes = True
    bsdf = gmat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.86, 0.89, 0.82, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.95
    ground.data.materials.append(gmat)

    cam_data = bpy.data.cameras.new("StudioCam")
    if ortho_scale is not None:
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = ortho_scale
    else:
        cam_data.lens = 58
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    frames = []
    for idx, (az_deg, el_deg) in enumerate(cam_angles):
        az = math.radians(az_deg)
        el = math.radians(el_deg)
        pos = target_center + Vector((
            cam_dist * math.cos(el) * math.sin(az),
            -cam_dist * math.cos(el) * math.cos(az),
            cam_dist * math.sin(el),
        ))
        cam_obj.location = pos
        direction = (target_center - pos).normalized()
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        tmp_path = os.path.join(PREVIEW_DIR, f"_tmp_{idx}.png")
        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)

        img = bpy.data.images.load(tmp_path)
        w, h = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
        frames.append(px)
        bpy.data.images.remove(img)
        os.remove(tmp_path)

    sheet = np.concatenate(frames, axis=1)
    sh, sw, _ = sheet.shape
    out_img = bpy.data.images.new("SheetOut", width=sw, height=sh, alpha=True)
    out_img.pixels[:] = sheet.ravel().tolist()
    out_img.filepath_raw = out_path
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)


def make_stylized_material(name, image=None, color=None, roughness=0.78, sheen=0.25):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.20
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.65

    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    elif color is not None:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    return mat


# ==============================================================================
# 1. TAIWAN LEOPARD CAT (石虎) — v2 Polished Feline Proportions & Seamless Joints
# ==============================================================================

def generate_leopardcat_texture(size=512):
    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    U, V = np.meshgrid(u, v)

    # Richer, warmer golden-ochre Taiwanese Leopard Cat coat (looks sunlit & alive)
    c_tawny   = hex_rgb("#d49e58")
    c_back    = hex_rgb("#b87c3c")
    c_cream   = hex_rgb("#f7eedb")
    c_spot    = hex_rgb("#422b1a")
    c_rosette = hex_rgb("#7e532e")
    c_ear_blk = hex_rgb("#2e241f")
    c_ear_wht = hex_rgb("#faf6ee")
    c_ear_in  = hex_rgb("#dfb99c")

    img = np.ones((size, size, 4), dtype=np.float32)
    img[:, :, :3] = c_tawny

    rng = np.random.default_rng(42)
    grain = rng.normal(0.0, 0.010, (size, size, 1)).astype(np.float32)

    # ---- REGION 1: BODY (u: 0..0.50, v: 0..0.60) ----
    m_body = (U < 0.50) & (V < 0.60)
    bu = U / 0.50
    bv = V / 0.60
    belly_dist = np.abs(bu - 0.5) * 2.0  # 1 at spine, 0 at belly
    dorsal = smoothstep(0.55, 0.98, belly_dist)
    belly = 1.0 - smoothstep(0.18, 0.44, belly_dist)
    body_col = c_tawny * (1.0 - dorsal[..., None] * 0.48) + c_back * (dorsal[..., None] * 0.48)
    body_col = body_col * (1.0 - belly[..., None]) + c_cream * belly[..., None]

    # Subtle dorsal broken stripes near spine
    for s_off in (-0.045, 0.045):
        du = np.minimum(np.abs(bu - (0.0 + s_off) % 1.0), 1.0 - np.abs(bu - (0.0 + s_off) % 1.0))
        dstripe = (1.0 - smoothstep(0.012, 0.024, du)) * smoothstep(0.06, 0.16, bv) * (1.0 - smoothstep(0.84, 0.96, bv))
        dstripe *= 0.55 + 0.45 * np.sin(bv * 26.0)
        body_col = body_col * (1.0 - dstripe[..., None] * 0.62) + c_spot * (dstripe[..., None] * 0.62)

    # Crisp coin-sized Leopard Cat spots on flanks
    flank_u = np.where(bu <= 0.5, bu, 1.0 - bu)
    spot_coords = [
        (0.11, 0.14, 0.036, 0.042, True),
        (0.24, 0.12, 0.034, 0.040, True),
        (0.17, 0.24, 0.038, 0.045, True),
        (0.30, 0.25, 0.032, 0.038, False),
        (0.09, 0.34, 0.034, 0.044, True),
        (0.23, 0.36, 0.040, 0.046, True),
        (0.35, 0.38, 0.028, 0.034, False),
        (0.14, 0.48, 0.038, 0.045, True),
        (0.28, 0.50, 0.036, 0.042, True),
        (0.10, 0.61, 0.034, 0.042, True),
        (0.22, 0.63, 0.038, 0.045, True),
        (0.34, 0.64, 0.028, 0.034, False),
        (0.16, 0.74, 0.033, 0.040, False),
        (0.28, 0.76, 0.032, 0.038, False),
        (0.12, 0.85, 0.028, 0.036, False),
        (0.24, 0.87, 0.026, 0.034, False),
        (0.42, 0.86, 0.036, 0.019, False),
        (0.45, 0.77, 0.032, 0.018, False),
    ]
    for su, sv, ru, rv, is_ros in spot_coords:
        d = np.sqrt(((flank_u - su) / ru) ** 2 + ((bv - sv) / rv) ** 2)
        outer = 1.0 - smoothstep(0.80, 1.04, d)
        if is_ros:
            inner = 1.0 - smoothstep(0.34, 0.56, d)
            scol = c_spot * (1.0 - inner[..., None] * 0.55) + c_rosette * (inner[..., None] * 0.55)
        else:
            scol = c_spot
        body_col = body_col * (1.0 - outer[..., None] * 0.90) + scol * (outer[..., None] * 0.90)

    img[:, :, :3] = np.where(m_body[..., None], body_col, img[:, :, :3])

    # ---- REGION 2: HEAD (u: 0.50..1.00, v: 0.00..0.55) ----
    m_head = (U >= 0.50) & (V < 0.55)
    hu = (U - 0.50) / 0.50
    hv = V / 0.55
    head_sym = np.where(hu <= 0.5, hu, 1.0 - hu)

    head_col = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    chin_mask = smoothstep(0.28, 0.42, head_sym)
    muzzle_mask = smoothstep(0.66, 0.82, hv) * smoothstep(0.13, 0.28, head_sym)
    white_lower = np.clip(chin_mask + muzzle_mask, 0.0, 1.0)
    head_col = head_col * (1.0 - white_lower[..., None]) + c_cream * white_lower[..., None]

    # Iconic Taiwan Leopard Cat forehead stripes
    forehead_v = smoothstep(0.06, 0.18, hv) * (1.0 - smoothstep(0.72, 0.84, hv))
    w_center = 0.056 + (0.68 - hv) * 0.022
    w_stripe = (1.0 - smoothstep(0.018, 0.028, np.abs(head_sym - w_center))) * forehead_v
    head_col = head_col * (1.0 - w_stripe[..., None]) + c_ear_wht * w_stripe[..., None]

    c_dark = (1.0 - smoothstep(0.015, 0.025, head_sym)) * forehead_v * smoothstep(0.10, 0.22, hv)
    o_dark = (1.0 - smoothstep(0.014, 0.024, np.abs(head_sym - (w_center + 0.044)))) * forehead_v
    cheek_v = smoothstep(0.24, 0.36, hv) * (1.0 - smoothstep(0.62, 0.72, hv))
    cheek_1 = (1.0 - smoothstep(0.012, 0.022, np.abs(head_sym - (0.21 + (0.65 - hv) * 0.05)))) * cheek_v
    cheek_2 = (1.0 - smoothstep(0.011, 0.020, np.abs(head_sym - (0.28 + (0.65 - hv) * 0.04)))) * cheek_v * 0.82

    dark_face = np.clip(c_dark + o_dark + cheek_1 + cheek_2, 0.0, 1.0)
    head_col = head_col * (1.0 - dark_face[..., None] * 0.88) + c_spot * (dark_face[..., None] * 0.88)

    bridge = (1.0 - smoothstep(0.02, 0.07, head_sym)) * smoothstep(0.70, 0.92, hv)
    head_col = head_col * (1.0 - bridge[..., None] * 0.22) + c_back * (bridge[..., None] * 0.22)

    img[:, :, :3] = np.where(m_head[..., None], head_col, img[:, :, :3])

    # ---- REGION 3: TAIL (u: 0.00..0.50, v: 0.60..1.00) ----
    m_tail = (U < 0.50) & (V >= 0.60)
    tu = U / 0.50
    tv = (V - 0.60) / 0.40
    tail_col = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    t_under = 1.0 - smoothstep(0.22, 0.45, np.abs(tu - 0.5) * 2.0)
    tail_col = tail_col * (1.0 - t_under[..., None] * 0.42) + c_cream * (t_under[..., None] * 0.42)
    rings = smoothstep(0.32, 0.52, np.sin(tv * math.tau * 5.6 - 0.4)) * smoothstep(0.08, 0.18, tv)
    tip = smoothstep(0.84, 0.91, tv)
    tail_dark = np.clip(rings * 0.85 + tip, 0.0, 1.0)
    tail_col = tail_col * (1.0 - tail_dark[..., None]) + c_spot * tail_dark[..., None]
    img[:, :, :3] = np.where(m_tail[..., None], tail_col, img[:, :, :3])

    # ---- REGION 4: LEGS (u: 0.50..0.78, v: 0.55..1.00) ----
    m_legs = (U >= 0.50) & (U < 0.78) & (V >= 0.55)
    lu = (U - 0.50) / 0.28
    lv = (V - 0.55) / 0.45
    leg_col = np.broadcast_to(c_tawny, (size, size, 3)).copy()
    l_inner = 1.0 - smoothstep(0.20, 0.48, np.abs(lu - 0.5) * 2.0)
    leg_col = leg_col * (1.0 - l_inner[..., None] * 0.60) + c_cream * (l_inner[..., None] * 0.60)
    for sp_v in (0.20, 0.36, 0.52):
        for sp_u in (0.16, 0.84):
            d = np.sqrt(((lu - sp_u) / 0.13) ** 2 + ((lv - sp_v) / 0.062) ** 2)
            sm = 1.0 - smoothstep(0.75, 1.05, d)
            leg_col = leg_col * (1.0 - sm[..., None] * 0.80) + c_spot * (sm[..., None] * 0.80)
    paw_m = smoothstep(0.82, 0.95, lv)
    leg_col = leg_col * (1.0 - paw_m[..., None] * 0.35) + c_cream * (paw_m[..., None] * 0.35)
    img[:, :, :3] = np.where(m_legs[..., None], leg_col, img[:, :, :3])

    # ---- REGION 5: EARS (u: 0.78..1.00, v: 0.55..1.00) ----
    # Note: In our ear ring, a=0 is +Y (front center), a=pi/2 is +X, a=pi is -Y (back center!), a=3pi/2 is -X.
    # So u=0.0/1.0 -> front center, u=0.5 -> BACK CENTER!
    m_ears = (U >= 0.78) & (V >= 0.55)
    eu = (U - 0.78) / 0.22  # 0.0 & 1.0 = front center, 0.5 = back center!
    ev = (V - 0.55) / 0.45  # 0 = base, 1 = tip
    ear_col = np.broadcast_to(c_ear_blk, (size, size, 3)).copy()

    # Front inner ear (near eu=0 or eu=1)
    front_dist = np.minimum(eu, 1.0 - eu)  # 0 at front center, 0.5 at back center
    inner_oval = 1.0 - smoothstep(0.68, 0.90, np.sqrt((front_dist / 0.20) ** 2 + ((ev - 0.44) / 0.36) ** 2))
    ear_col = ear_col * (1.0 - inner_oval[..., None]) + c_ear_in * inner_oval[..., None]

    # Back of ear (centered cleanly at eu = 0.50!): ICONIC BRIGHT WHITE OVAL SPOT (耳後白斑)!
    white_spot = 1.0 - smoothstep(0.72, 0.96, np.sqrt(((eu - 0.50) / 0.14) ** 2 + ((ev - 0.52) / 0.20) ** 2))
    ear_col = ear_col * (1.0 - white_spot[..., None]) + c_ear_wht * white_spot[..., None]

    img[:, :, :3] = np.where(m_ears[..., None], ear_col, img[:, :, :3])

    img[:, :, :3] = np.clip(img[:, :, :3] + grain, 0.0, 1.0)

    b_img = bpy.data.images.new("LeopardCat_Coat", width=size, height=size, alpha=True)
    b_img.pixels[:] = img.ravel().tolist()
    b_img.pack()
    return b_img


def build_leopard_cat():
    clear_scene()
    coat_img = generate_leopardcat_texture(512)
    mat_coat = make_stylized_material("Mat_LeopardCat_Coat", image=coat_img, roughness=0.76, sheen=0.35)
    mat_nose = make_stylized_material("Mat_Nose", color=(0.62, 0.30, 0.26), roughness=0.40, sheen=0.0)
    mat_eye_rim = make_stylized_material("Mat_EyeRim", color=(0.06, 0.04, 0.03), roughness=0.42, sheen=0.0)
    mat_iris = make_stylized_material("Mat_Iris", color=(0.86, 0.62, 0.14), roughness=0.20, sheen=0.0)
    mat_pupil = make_stylized_material("Mat_Pupil", color=(0.02, 0.02, 0.02), roughness=0.10, sheen=0.0)
    mat_catch = make_stylized_material("Mat_Catchlight", color=(1.0, 1.0, 1.0), roughness=0.05, sheen=0.0)

    parts = []

    # ---- 1. SLEEK FELINE TORSO + SMOOTH NECK TRANSITION ----
    body_profile = [
        (-0.42, 0.40, 0.055, 0.060, 0.05, 0.05),  # tail root
        (-0.35, 0.44, 0.132, 0.134, 0.06, 0.04),  # rump (fuller so hips tuck inside cleanly)
        (-0.22, 0.455, 0.146, 0.146, 0.06, 0.04), # hips
        (-0.07, 0.445, 0.128, 0.128, 0.05, 0.09), # sleek feline waist tuck
        (0.09,  0.448, 0.138, 0.146, 0.06, 0.05), # ribcage
        (0.24,  0.460, 0.148, 0.156, 0.06, 0.04), # deep chest (shoulders tuck cleanly inside!)
        (0.35,  0.505, 0.118, 0.126, 0.05, 0.04), # neck base
        (0.42,  0.555, 0.098, 0.102, 0.04, 0.04), # neck meeting skull smoothly
    ]
    body_rings = []
    for i, (y, z, rx, rz, tf, bf) in enumerate(body_profile):
        if i < len(body_profile) - 1:
            ny, nz = body_profile[i + 1][0], body_profile[i + 1][1]
            axis = Vector((0, ny - y, nz - z))
        else:
            py, pz = body_profile[i - 1][0], body_profile[i - 1][1]
            axis = Vector((0, y - py, z - pz))
        body_rings.append(ellipse_ring(Vector((0, y, z)), rx, rz, n_seg=16, axis_dir=axis, top_flat=tf, bot_flat=bf))

    torso = make_loft_mesh("LC_Torso", body_rings, cap_start=True, cap_end=True,
                           uv_u_range=(0.0, 0.50), uv_v_range=(0.0, 0.60), smooth=True)
    torso.data.materials.append(mat_coat)
    parts.append(torso)

    # ---- 2. COMPACT, ROUNDER FELINE HEAD (short feline muzzle, expressive cheeks!) ----
    head_profile = [
        (0.38, 0.585, 0.092, 0.092, 0.05, 0.05, 0.00),  # occiput blends into neck
        (0.43, 0.618, 0.130, 0.124, 0.08, 0.05, 0.10),  # rounded cranium
        (0.49, 0.614, 0.134, 0.116, 0.10, 0.06, 0.14),  # wide feline cheekbones
        (0.55, 0.594, 0.102, 0.090, 0.08, 0.08, 0.04),  # eye bridge
        (0.595, 0.574, 0.072, 0.064, 0.06, 0.10, 0.00), # cute short whisker pads
        (0.625, 0.568, 0.044, 0.040, 0.06, 0.08, 0.00), # compact feline nose tip
    ]
    head_rings = []
    for y, z, rx, rz, tf, bf, cp in head_profile:
        head_rings.append(ellipse_ring(Vector((0, y, z)), rx, rz, n_seg=16, axis_dir=Vector((0, 1.0, -0.22)),
                                       top_flat=tf, bot_flat=bf, cheek_pinch=cp))
    head = make_loft_mesh("LC_Head", head_rings, cap_start=True, cap_end=True,
                          uv_u_range=(0.50, 1.00), uv_v_range=(0.0, 0.55), smooth=True)
    head.data.materials.append(mat_coat)
    parts.append(head)

    # ---- 3. COMPACT FELINE NOSE ----
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0, location=(0, 0.634, 0.574))
    nose = bpy.context.active_object
    nose.name = "LC_Nose"
    nose.scale = (0.026, 0.015, 0.019)
    nose.rotation_euler = Euler((math.radians(14), 0, 0), 'XYZ')
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    nose.data.materials.append(mat_nose)
    parts.append(nose)

    # ---- 4. EXPRESSIVE ALMOND FELINE EYES (larger, warm, forward-set) ----
    for side in (-1, 1):
        eye_pos = Vector((side * 0.068, 0.564, 0.614))
        eye_rot = Euler((math.radians(-6), math.radians(side * 6), math.radians(-side * 24)), 'XYZ')

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=1.0, location=eye_pos)
        rim = bpy.context.active_object
        rim.name = f"LC_EyeRim_{'R' if side > 0 else 'L'}"
        rim.scale = (0.034, 0.015, 0.029)
        rim.rotation_euler = eye_rot
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        rim.data.materials.append(mat_eye_rim)
        parts.append(rim)

        fwd_off = Vector((side * 0.004, 0.008, 0.0))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=1.0, location=eye_pos + fwd_off)
        iris = bpy.context.active_object
        iris.name = f"LC_EyeIris_{'R' if side > 0 else 'L'}"
        iris.scale = (0.028, 0.012, 0.024)
        iris.rotation_euler = eye_rot
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        iris.data.materials.append(mat_iris)
        parts.append(iris)

        pup_off = Vector((side * 0.006, 0.013, 0.0))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0, location=eye_pos + pup_off)
        pupil = bpy.context.active_object
        pupil.name = f"LC_EyePupil_{'R' if side > 0 else 'L'}"
        pupil.scale = (0.013, 0.008, 0.019)
        pupil.rotation_euler = eye_rot
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        pupil.data.materials.append(mat_pupil)
        parts.append(pupil)

        cl_off = Vector((side * 0.006 - 0.007, 0.017, 0.008))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.006, location=eye_pos + cl_off)
        cl = bpy.context.active_object
        cl.name = f"LC_EyeCatch_{'R' if side > 0 else 'L'}"
        cl.data.materials.append(mat_catch)
        parts.append(cl)

    # ---- 5. ROUNDED-TIP LEOPARD CAT EARS (centered bright white back spot!) ----
    for side in (-1, 1):
        ear_specs = [
            (0.00,  0.048, 0.028),
            (0.028, 0.050, 0.024),
            (0.060, 0.044, 0.018),
            (0.084, 0.032, 0.013),
            (0.096, 0.016, 0.008),  # rounded leopard cat ear tip!
        ]
        ear_rings = []
        base_pos = Vector((side * 0.078, 0.455, 0.696))
        rot_m = Euler((math.radians(8), math.radians(side * 20), math.radians(-side * 14)), 'XYZ').to_matrix()
        for h, rx, ry in ear_specs:
            ring = []
            for i in range(12):
                a = (i / 12) * math.tau  # 0 = +Y front, pi = -Y back!
                lx = math.sin(a) * rx
                ly = math.cos(a) * ry
                if ly > 0:
                    ly *= 0.65
                p = base_pos + rot_m @ Vector((lx, ly, h))
                ring.append(p)
            ear_rings.append(ring)
        ear = make_loft_mesh(f"LC_Ear_{'R' if side > 0 else 'L'}", ear_rings, cap_start=True, cap_end=True,
                             uv_u_range=(0.78, 1.00), uv_v_range=(0.55, 1.00), smooth=True)
        ear.data.materials.append(mat_coat)
        parts.append(ear)

    # ---- 6. SEAMLESSLY TUCKED ARTICULATED FELINE LEGS (no boxy shoulder ledge!) ----
    for side in (-1, 1):
        fl_pts = [
            (Vector((side * 0.068, 0.22, 0.46)), 0.056, 0.066),  # tucked cleanly INSIDE chest!
            (Vector((side * 0.088, 0.21, 0.36)), 0.054, 0.062),  # shoulder muscle
            (Vector((side * 0.092, 0.20, 0.26)), 0.044, 0.050),  # elbow
            (Vector((side * 0.088, 0.215, 0.14)), 0.034, 0.038), # forearm
            (Vector((side * 0.086, 0.225, 0.05)), 0.030, 0.034), # wrist
            (Vector((side * 0.086, 0.255, 0.020)), 0.038, 0.046),# paw
            (Vector((side * 0.086, 0.260, 0.002)), 0.034, 0.040),# sole
        ]
        rings = []
        for i, (pt, rx, ry) in enumerate(fl_pts):
            axis = (fl_pts[i+1][0] - pt) if i < len(fl_pts) - 1 else Vector((0, 0, -1))
            if i >= len(fl_pts) - 2:
                axis = Vector((0, 0, -1))
            rings.append(ellipse_ring(pt, rx, ry, n_seg=12, axis_dir=axis, up_hint=Vector((0, 1, 0))))
        leg = make_loft_mesh(f"LC_LegF_{'R' if side > 0 else 'L'}", rings, cap_start=True, cap_end=True,
                             uv_u_range=(0.50, 0.78), uv_v_range=(0.55, 1.00), smooth=True)
        leg.data.materials.append(mat_coat)
        parts.append(leg)

        bl_pts = [
            (Vector((side * 0.072, -0.25, 0.46)), 0.064, 0.080),  # tucked cleanly INSIDE hip!
            (Vector((side * 0.094, -0.23, 0.36)), 0.060, 0.074),  # muscular thigh
            (Vector((side * 0.096, -0.21, 0.27)), 0.050, 0.058),  # knee
            (Vector((side * 0.094, -0.30, 0.17)), 0.036, 0.042),  # hock
            (Vector((side * 0.092, -0.285, 0.055)), 0.030, 0.034),# ankle
            (Vector((side * 0.092, -0.255, 0.020)), 0.038, 0.046),# paw
            (Vector((side * 0.092, -0.250, 0.002)), 0.034, 0.040),# sole
        ]
        rings = []
        for i, (pt, rx, ry) in enumerate(bl_pts):
            axis = (bl_pts[i+1][0] - pt) if i < len(bl_pts) - 1 else Vector((0, 0, -1))
            if i >= len(bl_pts) - 2:
                axis = Vector((0, 0, -1))
            rings.append(ellipse_ring(pt, rx, ry, n_seg=12, axis_dir=axis, up_hint=Vector((0, 1, 0))))
        bleg = make_loft_mesh(f"LC_LegB_{'R' if side > 0 else 'L'}", rings, cap_start=True, cap_end=True,
                              uv_u_range=(0.50, 0.78), uv_v_range=(0.55, 1.00), smooth=True)
        bleg.data.materials.append(mat_coat)
        parts.append(bleg)

    # ---- 7. PLUSH RINGED TAIL ----
    tail_pts = [
        (Vector((0.0,  -0.40, 0.42)), 0.056, 0.056),
        (Vector((0.01, -0.52, 0.37)), 0.052, 0.052),
        (Vector((0.03, -0.64, 0.30)), 0.050, 0.050),
        (Vector((0.04, -0.76, 0.26)), 0.048, 0.048),
        (Vector((0.03, -0.87, 0.28)), 0.044, 0.044),
        (Vector((0.01, -0.95, 0.32)), 0.034, 0.034),
    ]
    tail_rings = []
    for i, (pt, rx, rz) in enumerate(tail_pts):
        axis = (tail_pts[i+1][0] - pt) if i < len(tail_pts) - 1 else (pt - tail_pts[i-1][0])
        tail_rings.append(ellipse_ring(pt, rx, rz, n_seg=12, axis_dir=axis))
    tail = make_loft_mesh("LC_Tail", tail_rings, cap_start=True, cap_end=True,
                          uv_u_range=(0.0, 0.50), uv_v_range=(0.60, 1.00), smooth=True)
    tail.data.materials.append(mat_coat)
    parts.append(tail)

    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = torso
    bpy.ops.object.join()
    cat_mesh = bpy.context.active_object
    cat_mesh.name = "Taiwan_LeopardCat"

    # ---- 8. FULL ARTICULATED ARMATURE ----
    arm_data = bpy.data.armatures.new("LeopardCat_Rig")
    arm_obj = bpy.data.objects.new("LeopardCat_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones
    def add_bone(name, head_pt, tail_pt, parent=None, connected=False):
        b = eb.new(name)
        b.head = Vector(head_pt)
        b.tail = Vector(tail_pt)
        if parent:
            b.parent = eb[parent]
            b.use_connect = connected
        return b

    add_bone("root",      (0, 0.0, 0.0),    (0, 0.0, 0.15))
    add_bone("pelvis",    (0, -0.25, 0.44), (0, -0.07, 0.445), "root")
    add_bone("spine_mid", (0, -0.07, 0.445),(0, 0.14, 0.455),   "pelvis", True)
    add_bone("chest",     (0, 0.14, 0.455), (0, 0.34, 0.50),   "spine_mid", True)
    add_bone("neck",      (0, 0.34, 0.50),  (0, 0.43, 0.57),   "chest", True)
    add_bone("head",      (0, 0.43, 0.57),  (0, 0.61, 0.58),   "neck", True)
    add_bone("ear_L",     (-0.08, 0.46, 0.70), (-0.11, 0.46, 0.79), "head")
    add_bone("ear_R",     (0.08, 0.46, 0.70),  (0.11, 0.46, 0.79),  "head")

    add_bone("tail_1", (0, -0.40, 0.42), (0.01, -0.54, 0.36), "pelvis")
    add_bone("tail_2", (0.01, -0.54, 0.36), (0.03, -0.69, 0.28), "tail_1", True)
    add_bone("tail_3", (0.03, -0.69, 0.28), (0.04, -0.83, 0.27), "tail_2", True)
    add_bone("tail_4", (0.04, -0.83, 0.27), (0.01, -0.96, 0.32), "tail_3", True)

    for side, tag in ((-1, "L"), (1, "R")):
        add_bone(f"leg_F_upper_{tag}", (side*0.088, 0.21, 0.42), (side*0.092, 0.20, 0.24), "chest")
        add_bone(f"leg_F_lower_{tag}", (side*0.092, 0.20, 0.24), (side*0.086, 0.225, 0.04), f"leg_F_upper_{tag}", True)
        add_bone(f"paw_F_{tag}",       (side*0.086, 0.225, 0.04), (side*0.086, 0.28, 0.01), f"leg_F_lower_{tag}", True)

        add_bone(f"leg_B_upper_{tag}", (side*0.094, -0.24, 0.42), (side*0.094, -0.30, 0.17), "pelvis")
        add_bone(f"leg_B_lower_{tag}", (side*0.094, -0.30, 0.17), (side*0.092, -0.285, 0.04), f"leg_B_upper_{tag}", True)
        add_bone(f"paw_B_{tag}",       (side*0.092, -0.285, 0.04), (side*0.092, -0.23, 0.01), f"leg_B_lower_{tag}", True)

    bpy.ops.object.mode_set(mode='OBJECT')

    bpy.ops.object.select_all(action='DESELECT')
    cat_mesh.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, "leopardcat.blend"))
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(MODEL_DIR, "leopardcat.glb"),
        export_format='GLB',
        export_apply=False,
        export_skins=True,
    )

    setup_studio_render(
        bpy.context.scene,
        target_center=Vector((0.0, 0.02, 0.36)),
        cam_dist=2.35,
        cam_angles=[(142, 16), (90, 10), (35, 20), (180, 12)],
        out_path=os.path.join(PREVIEW_DIR, "leopardcat_sheet.png"),
        ortho_scale=1.52,
    )
    print("LEOPARDCAT_V2_DONE")


# ==============================================================================
# 2. CAMPHOR TREE (樟樹) — v2 Lush Storybook Canopy (No Black Balls / Confetti!)
# ==============================================================================

def catmull_rom(p0, p1, p2, p3, t):
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def build_branch_tube(name, ctrl_pts, radii, n_seg=8, steps_per_seg=4, material=None):
    pts, rads = [], []
    padded = [ctrl_pts[0]] + ctrl_pts + [ctrl_pts[-1]]
    for i in range(len(ctrl_pts) - 1):
        for s in range(steps_per_seg):
            t = s / steps_per_seg
            pts.append(catmull_rom(padded[i], padded[i+1], padded[i+2], padded[i+3], t))
            rads.append(radii[i] * (1.0 - t) + radii[i+1] * t)
    pts.append(ctrl_pts[-1])
    rads.append(radii[-1])

    rings = []
    for i, (p, r) in enumerate(zip(pts, rads)):
        axis = (pts[i+1] - p) if i < len(pts) - 1 else (p - pts[i-1])
        fwd = axis.normalized()
        up_hint = Vector((1, 0, 0)) if abs(fwd.z) > 0.92 else Vector((0, 0, 1))
        right = fwd.cross(up_hint).normalized()
        up = right.cross(fwd).normalized()
        ring = []
        for k in range(n_seg):
            a = (k / n_seg) * math.tau
            flare = 1.0 + (0.22 * math.sin(a * 4.0) if i <= 1 else 0.0)
            ring.append(p + (right * math.cos(a) + up * math.sin(a)) * (r * flare))
        rings.append(ring)

    obj = make_loft_mesh(name, rings, cap_start=True, cap_end=True, smooth=True)
    if material:
        obj.data.materials.append(material)
    return obj


def build_storybook_foliage_cluster(name, center, radii, sub_puffs, seed, palette, mat):
    """
    Build a lush, sunlit storybook/Alba/Forest-Island foliage pillow:
    - Composed of 4-6 overlapping organic sculpted puffs (warm mid-green gradient by height!)
    - Topped with bold, soft scalloped leaf tufts hugging the silhouette (NOT sparse confetti!)
    - Smooth spherical normal transfer so the entire cluster reads as one soft, sunlit painting!
    """
    rng = random.Random(seed)
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    col_layer = bm.loops.layers.color.new("Col")

    rx, ry, rz = radii

    def color_for_height(z_norm, is_shoot=False):
        if is_shoot:
            return palette[4]
        # Smooth vertical color gradient from lush shadow-green to sunlit chartreuse
        t = max(0.0, min(1.0, (z_norm + 0.85) / 1.75))
        if t < 0.35:
            f = t / 0.35
            c0, c1 = palette[0], palette[1]
        elif t < 0.72:
            f = (t - 0.35) / 0.37
            c0, c1 = palette[1], palette[2]
        else:
            f = (t - 0.72) / 0.28
            c0, c1 = palette[2], palette[3]
        return tuple(c0[i] * (1.0 - f) + c1[i] * f for i in range(3))

    # 1. Organic overlapping sculpted canopy puffs (forms a rich, solid, billowing crown!)
    puff_specs = [(Vector((0, 0, 0)), (rx * 0.82, ry * 0.82, rz * 0.82), False)]
    for i in range(sub_puffs):
        ang = (i / sub_puffs) * math.tau + rng.uniform(-0.35, 0.35)
        elev = rng.uniform(-0.18, 0.42)
        off = Vector((
            math.cos(ang) * rx * rng.uniform(0.32, 0.54),
            math.sin(ang) * ry * rng.uniform(0.32, 0.54),
            elev * rz * 0.65,
        ))
        sc = rng.uniform(0.46, 0.66)
        # Occasional subtle reddish-bronze spring camphor shoot puff on sunlit upper edge!
        is_shoot = (elev > 0.20 and rng.random() < 0.16)
        puff_specs.append((off, (rx * sc, ry * sc, rz * sc * 0.88), is_shoot))

    for p_idx, (off, (prx, pry, prz), is_shoot) in enumerate(puff_specs):
        ret = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        verts = ret["verts"]
        for v in verts:
            n = v.co.normalized()
            # Gentle organic scallop ripples
            bump = 1.0 + 0.11 * math.sin(n.x * 4.5 + seed + p_idx) * math.cos(n.y * 4.5 - p_idx)
            bump += 0.06 * math.sin(n.z * 5.0 + p_idx * 2.1)
            v.co = Vector((
                center.x + off.x + v.co.x * prx * bump,
                center.y + off.y + v.co.y * pry * bump,
                center.z + off.z + v.co.z * prz * bump,
            ))

    # 2. Broad, soft overlapping leaf-scallop petals hugging the outer rim (adds hand-crafted botanical detail)
    for i in range(28):
        u = rng.uniform(-0.35, 0.95)
        theta = rng.uniform(0, math.tau)
        s = math.sqrt(max(0.0, 1.0 - u * u))
        dir_v = Vector((s * math.cos(theta), s * math.sin(theta), u))
        pos = Vector((
            center.x + dir_v.x * rx * rng.uniform(0.76, 0.94),
            center.y + dir_v.y * ry * rng.uniform(0.76, 0.94),
            center.z + dir_v.z * rz * rng.uniform(0.74, 0.92),
        ))
        up_ref = Vector((1, 0, 0)) if abs(dir_v.z) > 0.9 else Vector((0, 0, 1))
        t1 = dir_v.cross(up_ref).normalized()
        t2 = dir_v.cross(t1).normalized()
        leaf_sz = rng.uniform(0.26, 0.38) * (rx + ry) * 0.5
        ang = rng.uniform(0, math.tau)
        d_along = (t1 * math.cos(ang) + t2 * math.sin(ang)).normalized()
        d_side = dir_v.cross(d_along).normalized()
        lift = dir_v * (leaf_sz * 0.16)

        v0 = bm.verts.new(pos - d_along * (leaf_sz * 0.15))
        v1 = bm.verts.new(pos + d_along * (leaf_sz * 0.42) + d_side * (leaf_sz * 0.40) + lift)
        v2 = bm.verts.new(pos + d_along * (leaf_sz * 0.95) + lift * 0.25)
        v3 = bm.verts.new(pos + d_along * (leaf_sz * 0.42) - d_side * (leaf_sz * 0.40) + lift)
        try:
            bm.faces.new((v0, v1, v2, v3))
        except ValueError:
            pass

    # Assign smooth height-based storybook greens to every face loop
    for f in bm.faces:
        f.smooth = True
        fc = f.calc_center_median()
        z_norm = (fc.z - center.z) / max(0.01, rz)
        # Subtle warm bronze tint on a few top-outer leaves
        is_shoot = (z_norm > 0.55 and (math.sin(fc.x * 9.0 + fc.y * 7.0 + seed) > 0.78))
        lcol = color_for_height(z_norm, is_shoot=is_shoot)
        for lp in f.loops:
            lp[col_layer] = (*lcol, 1.0)

    bm.to_mesh(mesh)
    bm.free()

    # SPHERICAL NORMAL TRANSFER: smooth outward normals from slightly below cluster center
    normal_origin = Vector((center.x, center.y, center.z - rz * 0.40))
    loop_normals = []
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            n = mesh.vertices[vi].co - normal_origin
            loop_normals.append(n.normalized() if n.length > 1e-6 else Vector((0, 0, 1)))
    mesh.normals_split_custom_set(loop_normals)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_camphor_tree():
    clear_scene()

    mat_bark = make_stylized_material("Mat_Camphor_Bark", color=(0.34, 0.24, 0.17), roughness=0.88, sheen=0.06)

    mat_leaf = bpy.data.materials.new("Mat_Camphor_Foliage")
    mat_leaf.use_nodes = True
    nt = mat_leaf.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.78
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.18
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])

    # 1. Sturdy curved camphor trunk with natural root flare
    trunk_pts = [
        Vector((0.0, 0.0, 0.0)),
        Vector((0.03, -0.02, 0.42)),
        Vector((0.06, 0.02, 0.88)),
        Vector((0.02, 0.04, 1.28)),
    ]
    trunk_rad = [0.24, 0.165, 0.145, 0.115]
    parts = [build_branch_tube("Camphor_Trunk", trunk_pts, trunk_rad, n_seg=10, steps_per_seg=4, material=mat_bark)]

    # 2. Spreading primary limbs
    limbs = [
        ([Vector((0.03, 0.03, 1.05)), Vector((0.36, 0.22, 1.42)), Vector((0.76, 0.44, 1.72))], [0.095, 0.068, 0.038]),
        ([Vector((0.02, 0.03, 1.10)), Vector((-0.38, 0.26, 1.48)), Vector((-0.78, 0.42, 1.78))], [0.092, 0.065, 0.036]),
        ([Vector((0.02, 0.02, 1.12)), Vector((-0.18, -0.38, 1.50)), Vector((-0.42, -0.78, 1.76))], [0.090, 0.062, 0.036]),
        ([Vector((0.04, 0.01, 1.02)), Vector((0.42, -0.30, 1.38)), Vector((0.78, -0.52, 1.62))], [0.088, 0.060, 0.034]),
        ([Vector((0.02, 0.04, 1.24)), Vector((0.04, 0.06, 1.65)), Vector((0.08, -0.04, 2.02))], [0.085, 0.058, 0.034]),
    ]
    for idx, (pts, rads) in enumerate(limbs):
        parts.append(build_branch_tube(f"Camphor_Limb_{idx}", pts, rads, n_seg=7, steps_per_seg=3, material=mat_bark))

    # 3. Bright, lush sunlit storybook camphor green palette (calibrated for AgX!)
    palette = [
        srgb_to_linear((84, 134, 72)),   # 0: warm shaded green (never muddy black!)
        srgb_to_linear((112, 164, 84)),  # 1: rich camphor mid-green
        srgb_to_linear((146, 192, 98)),  # 2: sunlit foliage green
        srgb_to_linear((176, 212, 114)), # 3: bright golden-green crown highlight
        srgb_to_linear((208, 146, 94)),  # 4: warm reddish-bronze young camphor shoot
    ]
    clouds = [
        (Vector((0.05,  0.02, 2.26)), (0.82, 0.78, 0.52), 6, 201),
        (Vector((0.82,  0.46, 1.88)), (0.66, 0.60, 0.44), 5, 202),
        (Vector((-0.82, 0.44, 1.94)), (0.68, 0.62, 0.46), 5, 203),
        (Vector((-0.44,-0.80, 1.90)), (0.68, 0.64, 0.44), 5, 204),
        (Vector((0.80, -0.54, 1.76)), (0.64, 0.58, 0.42), 5, 205),
        (Vector((0.02,  0.62, 2.02)), (0.58, 0.54, 0.40), 4, 206),
        (Vector((-0.10,-0.22, 2.08)), (0.60, 0.58, 0.42), 4, 207),
    ]
    canopy_objs = []
    for idx, (c, r, sp, sd) in enumerate(clouds):
        canopy_objs.append(build_storybook_foliage_cluster(f"Camphor_Cloud_{idx}", c, r, sp, sd, palette, mat_leaf))

    root = bpy.data.objects.new("Taiwan_Camphor", None)
    bpy.context.collection.objects.link(root)

    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    trunk_obj = bpy.context.active_object
    trunk_obj.name = "Camphor_Wood"
    trunk_obj.parent = root

    bpy.ops.object.select_all(action='DESELECT')
    for c in canopy_objs:
        c.select_set(True)
    bpy.context.view_layer.objects.active = canopy_objs[0]
    bpy.ops.object.join()
    canopy_obj = bpy.context.active_object
    canopy_obj.name = "Camphor_Canopy"
    canopy_obj.parent = root

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, "camphor.blend"))
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(MODEL_DIR, "camphor.glb"),
        export_format='GLB',
        export_normals=True,
    )

    setup_studio_render(
        bpy.context.scene,
        target_center=Vector((0.0, 0.0, 1.38)),
        cam_dist=5.2,
        cam_angles=[(145, 18), (35, 22)],
        out_path=os.path.join(PREVIEW_DIR, "camphor_sheet.png"),
        ortho_scale=3.45,
    )
    print("CAMPHOR_V2_DONE")


if __name__ == "__main__":
    build_leopard_cat()
    build_camphor_tree()
