"""
Shared modeling, organic non-plastic storybook materials (with baked Normal & Roughness maps),
paw/claw sculpting, rigging, and studio rendering utilities for Taiwan Life (Blender 5.x).
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler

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


def hex_rgb(h):
    """Return sRGB float32 array in [0, 1] for texture pixel painting."""
    h = h.lstrip("#")
    return np.array([int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def hex_linear(h):
    """Return linear RGB tuple for Blender material Base Color inputs."""
    rgb = hex_rgb(h)
    return tuple(float(v ** 2.2) for v in rgb)


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def pack_texture(name, img_np, non_color=False):
    """Pack float32 (H, W, 4) array into a Blender Image (sRGB or Non-Color)."""
    h, w, _ = img_np.shape
    b_img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    if non_color:
        try:
            b_img.colorspace_settings.name = 'Non-Color'
        except Exception:
            pass
    b_img.pixels[:] = np.clip(img_np, 0.0, 1.0).ravel().tolist()
    b_img.pack()
    return b_img


def pack_normal_map(name, height_np, strength=2.4):
    """
    Convert a 2D float32 heightfield (H, W) in [0, 1] into a tangent-space RGB Normal Map
    that renders in Blender Cycles AND exports natively into glTF 2.0 (.glb) for Three.js.
    """
    h, w = height_np.shape
    gy, gx = np.gradient(height_np.astype(np.float32))
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, 0] = nx * inv_len * 0.5 + 0.5
    rgba[:, :, 1] = ny * inv_len * 0.5 + 0.5
    rgba[:, :, 2] = nz * inv_len * 0.5 + 0.5
    return pack_texture(name, rgba, non_color=True)


def pack_roughness_map(name, rough_np):
    """Pack a 2D float32 roughness field (H, W) in [0, 1] into a Non-Color Blender Image."""
    h, w = rough_np.shape
    r = np.clip(rough_np.astype(np.float32), 0.05, 0.99)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, 0] = r
    rgba[:, :, 1] = r
    rgba[:, :, 2] = r
    return pack_texture(name, rgba, non_color=True)


def fur_micro_maps(prefix, size=512, seed=11, base_rough=0.84, rough_var=0.10, strength=2.0):
    """Generate directional fine-fur Normal Map + velvety matte Roughness Map."""
    rng = np.random.default_rng(seed)
    # Multi-frequency directional fur strands along V
    u = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    v = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    noise = rng.normal(0.0, 1.0, (size // 4, size // 2)).astype(np.float32)
    # Upsample smoothly by repeating + sine strand modulation
    n_up = np.repeat(np.repeat(noise, 4, axis=0), 2, axis=1)
    strands = (
        0.45 * np.sin(u * math.tau * 64.0 + n_up * 1.4) +
        0.35 * np.sin(u * math.tau * 112.0 + v * 14.0 + n_up * 2.2) +
        0.20 * np.cos(v * math.tau * 22.0 + n_up)
    )
    height = 0.5 + 0.25 * strands
    rough = np.clip(base_rough + rough_var * (0.5 - height), 0.55, 0.97)
    return (
        pack_normal_map(f"{prefix}_Nrm", height, strength=strength),
        pack_roughness_map(f"{prefix}_Rgh", rough),
    )


def make_vibrant_material(name, image=None, hex_color=None, roughness=0.82, sheen=0.40,
                          specular=0.14, normal_map=None, normal_strength=0.65,
                          roughness_map=None, metallic=0.0):
    """
    Organic, non-plastic storybook material:
    - Low organic specular (no injection-molded plastic glare!)
    - Supports tangent-space Normal Maps & Roughness Maps that export cleanly into .glb!
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.65

    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    elif hex_color is not None:
        bsdf.inputs["Base Color"].default_value = (*hex_linear(hex_color), 1.0)

    if roughness_map is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = roughness_map
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_map is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = normal_map
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_loft_mesh(name, rings, cap_start=True, cap_end=True, uv_v_range=(0.0, 1.0), uv_u_range=(0.0, 1.0), smooth=True):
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
        ca, sa = math.cos(a), math.sin(a)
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


def add_sphere_part(name, loc, scale, mat, rot=(0, 0, 0), segs=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = Euler(rot, 'XYZ')
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def add_cone_part(name, loc, scale, mat, rot=(0, 0, 0), verts=10):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=1.0, radius2=0.12, depth=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = Euler(rot, 'XYZ')
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def add_paw_toes(parts, prefix, paw_center, toe_count, spread_x, toe_len, toe_rad, mat_toe, mat_claw=None, claw_len=0.0):
    """Sculpt distinct, charming toe lobes (and optional claws!) at the front of a mammal's paw."""
    cx, cy, cz = paw_center
    for i in range(toe_count):
        t = (i / max(1, toe_count - 1)) * 2.0 - 1.0
        tx = cx + t * spread_x
        arch = 1.0 - 0.35 * (t * t)
        ty = cy + toe_len * 0.62 * arch
        tz = cz + toe_rad * 0.85
        yaw = -t * 0.22
        parts.append(add_sphere_part(
            f"{prefix}_Toe_{i}", (tx, ty, tz),
            (toe_rad * 0.92, toe_len * 0.65, toe_rad * 0.82),
            mat_toe, rot=(0.0, 0.0, yaw), segs=10, rings=6
        ))
        if mat_claw is not None and claw_len > 0:
            cl_y = ty + toe_len * 0.58 + claw_len * 0.35
            cl_z = tz - toe_rad * 0.15
            parts.append(add_cone_part(
                f"{prefix}_Claw_{i}", (tx + math.sin(-yaw) * claw_len * 0.3, cl_y, cl_z),
                (toe_rad * 0.42, toe_rad * 0.36, claw_len),
                mat_claw, rot=(math.radians(-105), 0.0, yaw), verts=8
            ))


def add_split_hoof(parts, prefix, hoof_center, width, length, height, mat_hoof):
    """Sculpt a clean two-toed muntjac split hoof."""
    cx, cy, cz = hoof_center
    for s in (-1, 1):
        parts.append(add_cone_part(
            f"{prefix}_Hoof_{s}", (cx + s * width * 0.46, cy + length * 0.20, cz + height * 0.48),
            (width * 0.46, length * 0.68, height),
            mat_hoof, rot=(math.radians(-16), 0.0, -s * 0.12), verts=8
        ))


def add_expressive_eyes(parts, prefix, x, y, z, radius, iris_hex, yaw_deg=24, pitch_deg=-6,
                        pupil_aspect=(0.55, 0.72), rim_hex="#18120e", catch=True):
    """Bright, lively, storybook eyes — recessed neatly, warm iris, crisp dark rim, single lively catchlight."""
    mat_rim = make_vibrant_material(f"{prefix}_EyeRim", hex_color=rim_hex, roughness=0.55, sheen=0.0, specular=0.10)
    mat_iris = make_vibrant_material(f"{prefix}_Iris", hex_color=iris_hex, roughness=0.22, sheen=0.0, specular=0.40)
    mat_pupil = make_vibrant_material(f"{prefix}_Pupil", hex_color="#080606", roughness=0.12, sheen=0.0, specular=0.55)
    mat_catch = make_vibrant_material(f"{prefix}_Catch", hex_color="#ffffff", roughness=0.05, sheen=0.0, specular=0.2)

    for side in (-1, 1):
        tag = 'R' if side > 0 else 'L'
        eye_pos = Vector((side * x, y, z))
        rot = (math.radians(pitch_deg), math.radians(side * 5), math.radians(-side * yaw_deg))
        rot_m = Euler(rot, 'XYZ').to_matrix()

        parts.append(add_sphere_part(f"{prefix}_Rim_{tag}", eye_pos,
                                     (radius * 1.12, radius * 0.52, radius * 1.00), mat_rim, rot=rot))
        iris_pos = eye_pos + rot_m @ Vector((0, radius * 0.24, 0))
        parts.append(add_sphere_part(f"{prefix}_Iris_{tag}", iris_pos,
                                     (radius * 0.92, radius * 0.42, radius * 0.84), mat_iris, rot=rot))
        pup_pos = eye_pos + rot_m @ Vector((0, radius * 0.42, 0))
        parts.append(add_sphere_part(f"{prefix}_Pup_{tag}", pup_pos,
                                     (radius * pupil_aspect[0], radius * 0.28, radius * pupil_aspect[1]), mat_pupil, rot=rot))
        if catch:
            cl_pos = eye_pos + rot_m @ Vector((-radius * 0.24, radius * 0.58, radius * 0.26))
            parts.append(add_sphere_part(f"{prefix}_CL_{tag}", cl_pos,
                                         (radius * 0.20, radius * 0.14, radius * 0.20), mat_catch, segs=8, rings=6))


def finalize_and_export(name, parts, root_part, bones_spec, filename_stem, render_center, cam_dist,
                        ortho_scale, angles=None):
    """
    Join mesh parts, create armature, bind automatic weights, save .blend & .glb,
    and render a bright sunlit turnaround preview PNG.
    """
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = root_part
    bpy.ops.object.join()
    mesh_obj = bpy.context.active_object
    mesh_obj.name = name

    if bones_spec:
        arm_data = bpy.data.armatures.new(f"{name}_Rig")
        arm_obj = bpy.data.objects.new(f"{name}_Rig", arm_data)
        bpy.context.collection.objects.link(arm_obj)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.mode_set(mode='EDIT')
        eb = arm_data.edit_bones
        for bname, h_pt, t_pt, parent, conn in bones_spec:
            b = eb.new(bname)
            b.head = Vector(h_pt)
            b.tail = Vector(t_pt)
            if parent:
                b.parent = eb[parent]
                b.use_connect = conn
        bpy.ops.object.mode_set(mode='OBJECT')

        bpy.ops.object.select_all(action='DESELECT')
        mesh_obj.select_set(True)
        arm_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    mesh_obj.data.validate(verbose=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, f"{filename_stem}.blend"))
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(MODEL_DIR, f"{filename_stem}.glb"),
        export_format='GLB',
        export_apply=False,
        export_skins=bool(bones_spec),
    )

    if angles is None:
        angles = [(142, 16), (90, 10), (35, 18)]

    render_frames(
        bpy.context.scene,
        target_center=Vector(render_center),
        cam_dist=cam_dist,
        cam_angles=angles,
        out_path=os.path.join(PREVIEW_DIR, f"{filename_stem}_sheet.png"),
        ortho_scale=ortho_scale,
    )
    return os.path.join(PREVIEW_DIR, f"{filename_stem}_sheet.png")


def render_frames(scene, target_center, cam_dist, cam_angles, out_path, ortho_scale=1.6, res=320):
    """Bright, soft sunlit diorama studio render using Cycles CPU (headless-safe)."""
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 18
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 1
    scene.cycles.transmission_bounces = 0
    scene.cycles.transparent_max_bounces = 2

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False

    scene.view_settings.view_transform = 'Standard'
    try:
        scene.view_settings.look = 'None'
    except Exception:
        pass
    scene.view_settings.exposure = 0.08

    world = bpy.data.worlds.new("SunnyWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.92, 0.95, 0.90, 1.0)
        bg.inputs[1].default_value = 0.85

    def add_sun(name, energy, color, rot_deg):
        ldata = bpy.data.lights.new(name, type='SUN')
        ldata.energy = energy
        ldata.color = color
        ldata.angle = math.radians(22.0)  # softer, broader sun = zero harsh plastic specular dots!
        lobj = bpy.data.objects.new(name, ldata)
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], 'XYZ')
        scene.collection.objects.link(lobj)

    add_sun("KeySun", 2.0, (1.0, 0.97, 0.90), (44, 14, -36))
    add_sun("FillSun", 0.95, (0.86, 0.94, 1.0), (50, -14, 132))
    add_sun("RimSun", 0.75, (1.0, 0.95, 0.84), (26, 0, 165))

    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=cam_dist * 0.72, depth=0.02, location=(0, 0, -0.011))
    ground = bpy.context.active_object
    gmat = make_vibrant_material("SunnyGround", hex_color="#e5ecdc", roughness=0.96, sheen=0.0, specular=0.02)
    ground.data.materials.append(gmat)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    frames = []
    for idx, (az_deg, el_deg) in enumerate(cam_angles):
        az, el = math.radians(az_deg), math.radians(el_deg)
        pos = target_center + Vector((
            cam_dist * math.cos(el) * math.sin(az),
            -cam_dist * math.cos(el) * math.cos(az),
            cam_dist * math.sin(el),
        ))
        cam_obj.location = pos
        cam_obj.rotation_euler = (target_center - pos).normalized().to_track_quat('-Z', 'Y').to_euler()
        tmp = os.path.join(PREVIEW_DIR, f"_tmp_{idx}.png")
        scene.render.filepath = tmp
        bpy.ops.render.render(write_still=True)

        img = bpy.data.images.load(tmp)
        w, h = img.size
        frames.append(np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4)))
        bpy.data.images.remove(img)
        os.remove(tmp)

    sheet = np.concatenate(frames, axis=1)
    sh, sw, _ = sheet.shape
    out_img = bpy.data.images.new("SheetOut", width=sw, height=sh, alpha=True)
    out_img.pixels[:] = sheet.ravel().tolist()
    out_img.filepath_raw = out_path
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)
