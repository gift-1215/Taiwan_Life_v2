"""
Shared modelling kit for Taiwan Life animals (v2, Dec 2026).

Principles (see build_magpie.py for the first species made this way):
  * every visible surface is one smooth, subdivided loft or tube -- no piles of overlapping spheres;
  * colour comes from clean painted textures whose colour is a function of 3D position, so
    spots, stripes and masks run continuously over body, legs and tail;
  * NO procedural "fur" normal maps (those sine-wave maps were the stripy "AI lines");
  * bone names / positions follow each species' old rig so src/glb-animals.js keeps working;
  * vertex weights are assigned explicitly (chains along spine, legs, tail), not by bone heat.
"""

import math
import os
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from toon import stylize  # noqa: E402
from common import BLENDER_DIR, PREVIEW_DIR, MODEL_DIR, pack_texture, hex_rgb  # noqa: E402,F401

V = Vector


# -----------------------------------------------------------------------------
# basics
# -----------------------------------------------------------------------------
def lin(h):
    return tuple(float(v) ** 2.2 for v in hex_rgb(h))


def rgb(h):
    return hex_rgb(h).astype(np.float32)


def sstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def mix(a, b, m):
    m = np.asarray(m)[..., None] if np.ndim(m) else m
    return a * (1 - m) + b * m


def reset_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures,
                 bpy.data.cameras, bpy.data.lights, bpy.data.worlds, bpy.data.actions):
        for d in list(coll):
            coll.remove(d)


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mat_basic(name, color=None, image=None, rough=0.72, spec=0.25):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = spec
    if image is not None:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image
        t.interpolation = 'Linear'
        t.extension = 'EXTEND'
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*lin(color), 1.0)
    m.use_backface_culling = False
    return m


def obj_from_bm(name, bm, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    ob = link(bpy.data.objects.new(name, me))
    if mat is not None:
        me.materials.append(mat)
    return ob


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def subdivide(ob, levels=1):
    if levels <= 0:
        return
    m = ob.modifiers.new("Subd", 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    m.uv_smooth = 'PRESERVE_BOUNDARIES'
    apply_mods(ob)
    for p in ob.data.polygons:
        p.use_smooth = True


def catmull(ctrl, per_seg):
    P = np.asarray(ctrl, dtype=float)
    if len(P) < 2:
        return P
    P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(per_seg):
            t = k / per_seg
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2])
    return np.array(out)


def ring_frame(tangent, up_hint=V((0, 0, 1))):
    f = tangent.normalized()
    r = f.cross(up_hint)
    if r.length < 1e-6:
        r = f.cross(V((0, 1, 0)))
    r.normalize()
    u = r.cross(f).normalized()
    return r, u


# -----------------------------------------------------------------------------
# lofts (bodies, legs, tails, ears)
# -----------------------------------------------------------------------------
class Part:
    """A lofted part: object + the pre-subdivision ring grid used for texture painting."""

    def __init__(self, name, ob, grid, centers, kind):
        self.name, self.ob, self.grid, self.centers, self.kind = name, ob, grid, centers, kind


def loft(name, centers, shapes, nseg=20, cap0=True, cap1=True, ring_fn=None, up_hint=V((0, 0, 1)),
         subdiv=1, kind="fur"):
    """centers: list of Vector; shapes: (rx, rtop, rbot) per ring.
    UV: u around the ring (0 = 'up' side), v along (0 -> first ring)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    rings, grid = [], []
    n = len(centers)
    for i, c in enumerate(centers):
        t = centers[min(n - 1, i + 1)] - centers[max(0, i - 1)]
        r, u = ring_frame(t, up_hint)
        rx, rt, rb = shapes[i]
        ring, row = [], []
        for s in range(nseg):
            a = s / nseg * math.tau
            ca, sa = math.cos(a), math.sin(a)
            z = ca * (rt if ca >= 0 else rb)
            x = sa * rx
            if ring_fn is not None:
                x, z = ring_fn(i, a, x, z)
            p = c + r * x + u * z
            ring.append(bm.verts.new(p))
            row.append(tuple(p))
        rings.append(ring)
        grid.append(row)
    for i in range(n - 1):
        v0, v1 = i / (n - 1), (i + 1) / (n - 1)
        for s in range(nseg):
            sn = (s + 1) % nseg
            f = bm.faces.new((rings[i][s], rings[i + 1][s], rings[i + 1][sn], rings[i][sn]))
            u0, u1 = s / nseg, (s + 1) / nseg
            for lp, uv in zip(f.loops, ((u0, v0), (u0, v1), (u1, v1), (u1, v0))):
                lp[uvl].uv = uv
    for ring, cap, v in ((rings[0], cap0, 0.0), (rings[-1], cap1, 1.0)):
        if not cap:
            continue
        ctr = bm.verts.new(sum((vv.co for vv in ring), V()) / len(ring))
        for s in range(nseg):
            sn = (s + 1) % nseg
            try:
                f = bm.faces.new((ring[sn], ring[s], ctr) if v == 0.0 else (ring[s], ring[sn], ctr))
            except ValueError:
                continue
            for lp in f.loops:
                lp[uvl].uv = (s / nseg, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm)
    subdivide(ob, subdiv)
    return Part(name, ob, np.array(grid), np.array([tuple(c) for c in centers]), kind)


def path(ctrl_pts, radii, per_seg=3):
    """Smooth a polyline of points (and per-point radii or shapes) with Catmull-Rom."""
    data = [list(p) + (list(r) if isinstance(r, (tuple, list)) else [r]) for p, r in zip(ctrl_pts, radii)]
    S = catmull(data, per_seg)
    pts = [V(row[:3]) for row in S]
    rs = [tuple(row[3:]) if len(row) > 4 else float(row[3]) for row in S]
    return pts, rs


def tube(name, ctrl_pts, radii, nseg=12, per_seg=3, cap0=True, cap1=True, subdiv=1, up_hint=V((0, 0, 1)),
         flat=None, kind="fur"):
    """radii: float (round) or (rx, rtop, rbot) per control point.  flat: optional callable(i,a,x,z)."""
    pts, rs = path(ctrl_pts, radii, per_seg)
    shapes = [(r, r, r) if not isinstance(r, tuple) else r for r in rs]
    return loft(name, pts, shapes, nseg, cap0, cap1, ring_fn=flat, up_hint=up_hint, subdiv=subdiv, kind=kind)


def ellipsoid(name, center, axes, radii, mat, seg=16, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    M = Matrix((
        (axes[0].x * radii[0], axes[1].x * radii[1], axes[2].x * radii[2], center.x),
        (axes[0].y * radii[0], axes[1].y * radii[1], axes[2].y * radii[2], center.y),
        (axes[0].z * radii[0], axes[1].z * radii[1], axes[2].z * radii[2], center.z),
        (0, 0, 0, 1)))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm, mat)


def frame_from(normal, up=V((0, 0, 1))):
    n = normal.normalized()
    t1 = up.cross(n)
    if t1.length < 1e-5:
        t1 = V((1, 0, 0)).cross(n)
    t1.normalize()
    t2 = n.cross(t1).normalized()
    return t1, t2, n


def card(name, root, dirv, across, normal, length, width, mat, under=None, profile=None,
         curve=0.0, cup=0.0, thick=0.004, n_len=10, cols=(-1.0, -0.5, 0.0, 0.5, 1.0), pointed=False):
    """Thin shaped sheet (ears, fins, flippers, scales).  profile(x)->half-width factor (0..1).
    curve bends toward -normal along length, cup bends edges toward +normal (cupped ear);
    pointed lets the cup flatten out with the width, so the tip is sharp from the side as well.
    UV: u across (0..1), v along (0..1).  under: material for the back face."""
    if profile is None:
        def profile(x):
            return max(0.08, math.sin(math.pi * min(1.0, 0.15 + 0.85 * x)) ** 0.7)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    for i in range(n_len + 1):
        x = i / n_len
        hw = 0.5 * width * profile(x)
        row = []
        for c in cols:
            p = root + dirv * (x * length) + across * (c * hw) + normal * (-curve * length * x * x + cup * width * c * c * (profile(x) if pointed else 1.0))
            row.append(bm.verts.new(p))
        grid.append(row)
    nc = len(cols) - 1
    for i in range(n_len):
        for j in range(nc):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            u0, u1 = j / nc, (j + 1) / nc
            v0, v1 = i / n_len, (i + 1) / n_len
            for lp, uv in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                lp[uvl].uv = uv
    for f in bm.faces:
        f.normal_update()
    if sum(f.normal.dot(normal) for f in bm.faces) < 0:
        for f in bm.faces:
            f.normal_flip()
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    ob = obj_from_bm(name, bm, mat)
    if under is not None:
        ob.data.materials.append(under)
        for p in ob.data.polygons:
            if p.normal.dot(normal) < -0.4:
                p.material_index = 1
    return ob


# -----------------------------------------------------------------------------
# painted textures: colour = fn(P, N, U, Vv) evaluated on the loft grid
# -----------------------------------------------------------------------------
def sample_grid(part, W, H):
    G = part.grid                                   # (n, nseg, 3)
    n, nseg, _ = G.shape
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    fi = v * (n - 1)
    i0 = np.clip(np.floor(fi).astype(int), 0, n - 2)
    ti = (fi - i0)[:, None, None]
    fj = u * nseg
    j0 = np.floor(fj).astype(int) % nseg
    j1 = (j0 + 1) % nseg
    tj = (fj - np.floor(fj))[None, :, None]
    A = G[i0][:, j0] * (1 - tj) + G[i0][:, j1] * tj
    B = G[i0 + 1][:, j0] * (1 - tj) + G[i0 + 1][:, j1] * tj
    P = A * (1 - ti) + B * ti                       # (H, W, 3)
    C = part.centers
    Cc = (C[i0] * (1 - ti[:, :, 0]) + C[i0 + 1] * ti[:, :, 0])[:, None, :]   # (H,1,3)
    N = P - Cc
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    U, VV = np.meshgrid(u, v)
    return P, N, U, VV


def paint(part, fn, W=256, H=512, name=None):
    P, N, U, VV = sample_grid(part, W, H)
    col = fn(P, N, U, VV, part.name)
    img = np.ones((H, W, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0, 1)
    return pack_texture(name or f"{part.name}_Col", img)


def paint_part(part, fn, W=256, H=512, rough=0.78, spec=0.22):
    img = paint(part, fn, W, H)
    m = mat_basic(f"{part.name}_Mat", image=img, rough=rough, spec=spec)
    part.ob.data.materials.append(m)
    return m


def uv_texture(name, fn, W=128, H=128):
    """Texture from a function of (u, v) arrays -> (H, W, 3)."""
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    U, VV = np.meshgrid(u, v)
    img = np.ones((H, W, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(fn(U, VV), 0, 1)
    return pack_texture(name, img)


def spots(Y, T, centers, sy, st, soft=0.25):
    """Elliptical spots in (y, angle) space; returns mask 0..1."""
    m = np.zeros_like(Y)
    for (yc, tc, ky) in centers:
        d = np.sqrt(((Y - yc) / (sy * ky)) ** 2 + (np.angle(np.exp(1j * (T - tc))) / st) ** 2)
        m = np.maximum(m, 1 - sstep(1 - soft, 1 + soft * 0.3, d))
    return m


# -----------------------------------------------------------------------------
# placement helpers
# -----------------------------------------------------------------------------
def surface_hit(ob, origin, direction, dist=2.0):
    ok, loc, nrm, _ = ob.ray_cast(origin, direction.normalized(), distance=dist)
    return (V(loc), V(nrm)) if ok else (None, None)


def eye(prefix, part_ob, inside_pt, out_dir, radius, iris_hex, pupil="round", lid_hex="#1a1410",
        sink=0.45, flatten=0.55, catch=True, iris_frac=0.86):
    """Eye seated in the head surface found by ray-casting from inside the head."""
    hit, nrm = surface_hit(part_ob, inside_pt, out_dir)
    if hit is None:
        raise RuntimeError(f"{prefix}: eye ray missed the head")
    n = (nrm * 0.6 + out_dir.normalized() * 0.4).normalized()
    t1, t2, n = frame_from(n)
    c = hit - n * radius * sink
    mats = {
        'lid': mat_basic(f"{prefix}_EyeRim", color=lid_hex, rough=0.5, spec=0.3),
        'iris': mat_basic(f"{prefix}_Iris", color=iris_hex, rough=0.22, spec=0.5),
        'pupil': mat_basic(f"{prefix}_Pupil", color="#050404", rough=0.12, spec=0.6),
        'catch': mat_basic(f"{prefix}_Catch", color="#ffffff", rough=0.05, spec=0.2),
    }
    parts = [ellipsoid(f"{prefix}_Lid", c, (t1, t2, n), (radius * 1.12, radius * 1.12, radius * flatten), mats['lid'])]
    front = c + n * radius * flatten * 0.86
    parts.append(ellipsoid(f"{prefix}_IrisB", front - n * radius * 0.10, (t1, t2, n),
                           (radius * iris_frac, radius * iris_frac, radius * 0.24), mats['iris']))
    if pupil == "vslit":
        pr = (radius * 0.34, radius * 0.66)
    elif pupil == "hslit":
        pr = (radius * 0.64, radius * 0.40)
    else:
        pr = (radius * 0.42, radius * 0.42)
    parts.append(ellipsoid(f"{prefix}_PupilB", front + n * radius * 0.02, (t1, t2, n),
                           (pr[0], pr[1], radius * 0.16), mats['pupil'], seg=14, rings=8))
    if catch:
        parts.append(ellipsoid(f"{prefix}_CatchB", front + n * radius * 0.12 + t2 * radius * 0.30 + t1 * radius * 0.22,
                               (t1, t2, n), (radius * 0.13, radius * 0.13, radius * 0.06), mats['catch'], seg=8, rings=6))
    return parts


# -----------------------------------------------------------------------------
# weights
# -----------------------------------------------------------------------------
def set_group(ob, weights):
    groups = {}
    for v in ob.data.vertices:
        for bone, w in weights(v.co).items():
            if w <= 1e-4:
                continue
            g = groups.get(bone)
            if g is None:
                g = groups[bone] = ob.vertex_groups.new(name=bone)
            g.add([v.index], float(w), 'REPLACE')


def solid(bone):
    return lambda co: {bone: 1.0}


def chain(bones, blend=0.04):
    """bones: list of (name, head, tail) along a chain.  A vertex takes the bone of the nearest
    segment; within +-blend (arc length) of a joint it blends smoothly into the neighbour."""
    segs = [(nm, V(h), V(t)) for nm, h, t in bones]
    lens = [(t - h).length for _, h, t in segs]
    starts = list(np.cumsum([0.0] + lens[:-1]))
    ends = [s0 + L for s0, L in zip(starts, lens)]

    def w(co):
        best = None
        for k, (nm, h, t) in enumerate(segs):
            d = t - h
            tt = max(0.0, min(1.0, (co - h).dot(d) / max(d.length_squared, 1e-9)))
            dist = (co - (h + d * tt)).length
            if best is None or dist < best[0] - 1e-6:
                best = (dist, k, starts[k] + tt * lens[k])
        _, k, s = best
        if k + 1 < len(segs) and s > ends[k] - blend:
            t = float(sstep(ends[k] - blend, ends[k] + blend, s))
            return {segs[k][0]: 1 - t, segs[k + 1][0]: t} if t > 1e-4 else {segs[k][0]: 1.0}
        if k > 0 and s < starts[k] + blend:
            t = float(sstep(starts[k] - blend, starts[k] + blend, s))
            return {segs[k - 1][0]: 1 - t, segs[k][0]: t}
        return {segs[k][0]: 1.0}
    return w


def bone_table(spec):
    return {nm: (V(h), V(t)) for nm, h, t, _, _ in spec}


def chain_of(spec, names, blend=0.04):
    tb = bone_table(spec)
    return chain([(nm, *tb[nm]) for nm in names], blend)


# -----------------------------------------------------------------------------
# assembly, rig, export, previews
# -----------------------------------------------------------------------------
def join(parts, name):
    obs = [p.ob if isinstance(p, Part) else p for p in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def make_rig(mesh_ob, spec, name):
    arm = bpy.data.armatures.new(name)
    ao = link(bpy.data.objects.new(name, arm))
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for nm, h, t, parent, conn in spec:
        b = arm.edit_bones.new(nm)
        b.head, b.tail = V(h), V(t)
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = conn
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh_ob.parent = ao
    mod = mesh_ob.modifiers.new("Armature", 'ARMATURE')
    mod.object = ao
    mod.use_vertex_groups = True
    return ao


def finalize(parts, spec, mesh_name, stem, style=None):
    """`style`: options for the cartoon pass in toon.py; None keeps the natural model."""
    mesh_ob = join(parts, mesh_name)
    if style is not None:
        spec = stylize(mesh_ob, spec, **style)
    rig = make_rig(mesh_ob, spec, f"{mesh_name}_Rig")
    me = mesh_ob.data
    me.validate(verbose=False)
    bb = [mesh_ob.matrix_world @ V(c) for c in mesh_ob.bound_box]
    unweighted = sum(1 for v in me.vertices if not any(g.weight > 0 for g in v.groups))
    stats = {
        "stem": stem, "verts": len(me.vertices), "tris": sum(len(p.vertices) - 2 for p in me.polygons),
        "materials": len(me.materials), "unweighted_verts": unweighted,
        "bbox_min": [round(min(v[i] for v in bb), 3) for i in range(3)],
        "bbox_max": [round(max(v[i] for v in bb), 3) for i in range(3)],
        "groups": sorted(g.name for g in mesh_ob.vertex_groups),
    }
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, f"{stem}.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODEL_DIR, f"{stem}.glb"), export_format='GLB',
                              export_apply=False, export_skins=True, export_animations=False)
    return mesh_ob, rig, stats


def studio(scene, ground_z=0.0, ground=True, bg=(0.90, 0.93, 0.88)):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.05
    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    b = world.node_tree.nodes.get("Background")
    b.inputs[0].default_value = (*bg, 1.0)
    b.inputs[1].default_value = 0.85
    for nm, e, col, rot in (("Key", 2.2, (1.0, 0.97, 0.90), (44, 14, -36)),
                            ("Fill", 0.9, (0.86, 0.94, 1.0), (55, -14, 132)),
                            ("Rim", 0.8, (1.0, 0.95, 0.84), (26, 0, 165))):
        ld = bpy.data.lights.new(nm, 'SUN')
        ld.energy = e
        ld.color = col
        ld.angle = math.radians(18)
        lo = link(bpy.data.objects.new(nm, ld))
        lo.rotation_euler = [math.radians(a) for a in rot]
    cd = bpy.data.cameras.new("Cam")
    cd.type = 'ORTHO'
    cam = link(bpy.data.objects.new("Cam", cd))
    scene.camera = cam
    g = None
    if ground:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=6.0, depth=0.02, location=(0, 0, ground_z - 0.011))
        g = bpy.context.active_object
        g.data.materials.append(mat_basic("Ground", color="#e3eadb", rough=0.95, spec=0.02))
    return cam, g


def shoot(scene, cam, target, az, el, ortho, path_png, res):
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    cam.data.ortho_scale = ortho
    a, e = math.radians(az), math.radians(el)
    d = 8.0
    pos = target + V((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
    cam.location = pos
    cam.rotation_euler = (target - pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = path_png
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path_png)
    w, h = img.size
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    os.remove(path_png)
    return arr


def save_sheet(frames, path_png):
    sheet = np.concatenate(frames, axis=1)
    h, w, _ = sheet.shape
    out = bpy.data.images.new("Sheet", width=w, height=h, alpha=True)
    out.pixels[:] = sheet.ravel().tolist()
    out.filepath_raw = path_png
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(out)


def previews(stem, target, ortho, review_views=None, closeups=None, ground_z=0.0, extra=None):
    """Standard 320px 3-tile sheet for the gallery + larger review sheets for checking.
    QUICK=1 only draws one small sheet, for trying out proportions."""
    scene = bpy.context.scene
    if os.environ.get("QUICK"):
        cam, g = studio(scene, ground_z)
        scene.cycles.samples = 12
        scene.view_settings.exposure = -0.55
        t = V(target)
        save_sheet([shoot(scene, cam, t, az, el, ortho * 0.72, os.path.join(PREVIEW_DIR, f"_q{i}.png"), 420)
                    for i, (az, el) in enumerate(((142, 16), (90, 6), (180, 6)))], os.path.join(PREVIEW_DIR, f"{stem}_quick.png"))
        return
    cam, g = studio(scene, ground_z)
    t = V(target)
    tiles = [shoot(scene, cam, t, az, el, ortho, os.path.join(PREVIEW_DIR, f"_t{i}.png"), 320)
             for i, (az, el) in enumerate(((142, 16), (90, 10), (35, 18)))]
    save_sheet(tiles, os.path.join(PREVIEW_DIR, f"{stem}_sheet.png"))
    rv = review_views or ((142, 14), (90, 4), (180, 6), (0, 70))
    frames = [shoot(scene, cam, t, az, el, ortho * 0.95, os.path.join(PREVIEW_DIR, f"_r{i}.png"), 480)
              for i, (az, el) in enumerate(rv)]
    save_sheet(frames, os.path.join(PREVIEW_DIR, f"{stem}_review_a.png"))
    if closeups:
        frames = [shoot(scene, cam, V(tg), az, el, orr, os.path.join(PREVIEW_DIR, f"_c{i}.png"), 480)
                  for i, (tg, az, el, orr) in enumerate(closeups)]
        save_sheet(frames, os.path.join(PREVIEW_DIR, f"{stem}_review_b.png"))
    if extra:
        extra(scene, cam, g)
