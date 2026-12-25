"""
Black-faced Spoonbill (黑面琵鷺, Platalea minor) for Taiwan Life.

Morphology grounded in Taiwan field-survey guides (中華鳥會、台灣黑面琵鷺保育學會、台江國家公園):
  * Graceful wading-bird proportions: long slender black legs, plump tear-drop white torso,
    flexible 3-bone S-curved neck, short tail hidden under folded wingtips.
  * Diagnostic black bare facial skin extending *behind* the eyes (key distinction from
    Eurasian Spoonbill), with adult golden-yellow loral/peri-orbital skin patches and
    ruby-red adult iris.
  * Iconic flat spatulate (spoon-shaped) black bill with transverse grey-slate corrugated
    ridges across the upper mandible and subtle warm ochre-grey tip mottling; separate
    articulated lower mandible (Jaw bone) for water-sweeping, gulping, yawning & calling.
  * Adult breeding / pre-migration plumage accents: flowing golden-yellow nuchal crest plumes
    sweeping off the nape and a soft warm golden-ochre breast band.
  * Layered feather-card wings (8 primaries + 10 secondaries + smooth coverts panel) with a
    'Spread' morph target so folded wings open cleanly into a broad majestic flight wingspan.
  * Articulated 2-segment black wading legs (Leg_Upper -> Leg_Lower -> Foot) with semi-webbed
    toes resting at z=0, enabling realistic wading steps, single-leg resting, and straight-back
    flight leg extension.

Coordinate convention: +Y forward, +Z up, +X right (matching build_magpie.py & glb-animals.js).

Run headless:
  /Applications/Blender/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/build_spoonbill.py
"""

import math
import os
import sys

import bpy
import bmesh
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toon import stylize_bird  # noqa: E402
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import BLENDER_DIR, PREVIEW_DIR, MODEL_DIR, pack_texture, hex_rgb  # noqa: E402

STEM = "spoonbill"

# Palette (sRGB hex) — crisp snowy white, warm golden breeding plumes, matte black face & legs
C_WHITE = "#faf9f3"
C_CREAM = "#f0ede2"
C_SHADOW_W = "#e2e0d6"
C_GOLD_LIGHT = "#f5d47a"
C_GOLD_DEEP = "#e2a93b"
C_FACE_BLK = "#181a21"
C_YELLOW_SKIN = "#eab92a"
C_BILL_DARK = "#20232c"
C_BILL_RIDGE = "#575c68"
C_BILL_TIP = "#9a8f6a"
C_IRIS_RED = "#a3221e"
C_LEG_BLK = "#23252c"
C_LEG_JOINT = "#2e313a"
C_WEB_BLK = "#2a2d35"
C_UNDER_W = "#dfe3ea"
C_UNDER_COV = "#cfd5de"


# -----------------------------------------------------------------------------
# small utilities (matching build_magpie.py style)
# -----------------------------------------------------------------------------
def lin(h):
    return tuple(float(v) ** 2.2 for v in hex_rgb(h))


def sstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def reset_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures,
                 bpy.data.cameras, bpy.data.lights, bpy.data.worlds, bpy.data.actions):
        for d in list(coll):
            coll.remove(d)


def mat_basic(name, color=None, image=None, rough=0.68, spec=0.25):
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


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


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


def ring_frame(tangent, up_hint=Vector((0, 0, 1))):
    f = tangent.normalized()
    # Keep a consistent horizontal right axis (+X) for vertical neck segments too!
    r = Vector((1, 0, 0))
    u = r.cross(f)
    if u.length < 1e-6:
        r = f.cross(up_hint).normalized()
        u = r.cross(f).normalized()
    else:
        u.normalize()
        r = f.cross(u).normalized()
    return r, u


def loft(name, centers, shapes, nseg, mat, cap0=True, cap1=True, ring_fn=None, free_frame=False):
    """Loft closed rings. shapes[i] = (rx, rtop, rbot). UV: u around (0=dorsal/top), v along."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    rings = []
    n = len(centers)
    for i, c in enumerate(centers):
        t = (centers[min(n - 1, i + 1)] - centers[max(0, i - 1)])
        if free_frame:
            f = t.normalized()
            r = f.cross(Vector((0, 0, 1)))
            if r.length < 1e-6:
                r = f.cross(Vector((0, 1, 0)))
            r.normalize()
            u = r.cross(f).normalized()
        else:
            r, u = ring_frame(t)
        rx, rt, rb = shapes[i]
        ring = []
        for s in range(nseg):
            a = s / nseg * math.tau
            ca, sa = math.cos(a), math.sin(a)
            z = ca * (rt if ca >= 0 else rb)
            x = sa * rx
            if ring_fn is not None:
                x, z = ring_fn(i, a, x, z)
            ring.append(bm.verts.new(c + r * x + u * z))
        rings.append(ring)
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
        ctr = bm.verts.new(sum((vv.co for vv in ring), Vector()) / len(ring))
        for s in range(nseg):
            sn = (s + 1) % nseg
            try:
                f = bm.faces.new((ring[sn], ring[s], ctr) if v == 0.0 else (ring[s], ring[sn], ctr))
            except ValueError:
                continue
            for lp in f.loops:
                lp[uvl].uv = (s / nseg, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm, mat)


def tube(name, pts, radii, mat, nseg=10, cap0=True, cap1=True):
    centers = [Vector(p) for p in pts]
    shapes = [(r, r, r) for r in radii]
    return loft(name, centers, shapes, nseg, mat, cap0, cap1, free_frame=True)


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


# -----------------------------------------------------------------------------
# textures (clean painted colour regions — zero stripy normal maps)
# -----------------------------------------------------------------------------
def strip_texture(name, stops, h=256):
    img = np.ones((h, 4, 4), dtype=np.float32)
    v = (np.arange(h) + 0.5) / h
    col = np.zeros((h, 3), dtype=np.float32)
    col[:] = hex_rgb(stops[0][1])
    for v0, hx in stops[1:]:
        m = sstep(v0 - 1.5 / h, v0 + 1.5 / h, v)[:, None]
        col = col * (1 - m) + hex_rgb(hx)[None, :] * m
    img[:, :, :3] = col[:, None, :]
    return pack_texture(name, img)


def body_texture(S):
    """u around ring (0 = dorsal/back, 0.5 = ventral/front), v along spine (0 = rump, 1 = bill base)."""
    W, H = 256, 512
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    ring_v = np.linspace(0, 1, len(S))
    y = np.interp(v, ring_v, S[:, 0])[:, None]
    z = np.interp(v, ring_v, S[:, 1])[:, None]
    front = (1 - np.cos(u * math.tau))[None, :] * 0.5       # 0 = dorsal/back .. 1 = ventral/front
    side = np.abs(np.sin(u * math.tau))[None, :]            # 1 = lateral cheek/flank

    white = hex_rgb(C_WHITE)
    cream = hex_rgb(C_CREAM)
    shadow = hex_rgb(C_SHADOW_W)
    gold_l = hex_rgb(C_GOLD_LIGHT)
    gold_d = hex_rgb(C_GOLD_DEEP)
    face_blk = hex_rgb(C_FACE_BLK)
    yel_skin = hex_rgb(C_YELLOW_SKIN)

    # Subtle warm ivory belly & soft flank shading
    col = white[None, None, :] * np.ones((H, W, 1), dtype=np.float32)
    m_belly = sstep(0.55, 0.95, front) * sstep(0.76, 0.58, z)
    col = col * (1 - m_belly[:, :, None]) + cream[None, None, :] * m_belly[:, :, None]
    m_under = sstep(0.78, 1.0, front) * sstep(0.68, 0.54, z)
    col = col * (1 - m_under[:, :, None] * 0.45) + shadow[None, None, :] * (m_under[:, :, None] * 0.45)

    # Golden-ochre breeding chest band wrapping lower front neck / upper breast
    chest_v = np.exp(-((v[:, None] - 0.52) / 0.075) ** 2)
    chest_front = sstep(0.28, 0.78, front)
    m_chest = np.clip(chest_v * chest_front * 0.85, 0.0, 1.0)
    chest_col = gold_l * 0.65 + gold_d * 0.35
    col = col * (1 - m_chest[:, :, None]) + chest_col[None, None, :] * m_chest[:, :, None]

    # Diagnostic black bare facial mask: extends cleanly around & BEHIND the eye (y = 0.372), plus chin/lores
    # Computed directly in 3D (y, z, side, front) so it encloses the ruby-red eye accurately
    y_mask_edge = 0.382 - 0.052 * (side ** 1.15) - 0.036 * sstep(0.55, 1.0, front)
    m_face = sstep(y_mask_edge - 0.005, y_mask_edge + 0.005, y) * sstep(1.010, 1.035, z)
    col = col * (1 - m_face[:, :, None]) + face_blk[None, None, :] * m_face[:, :, None]

    # Adult golden-yellow peri-orbital / loral skin patches right next to & below the eye inside the black mask
    d_lore = np.sqrt(((y - 0.384) / 0.015) ** 2 + ((front - 0.36) / 0.14) ** 2)
    d_sub = np.sqrt(((y - 0.368) / 0.014) ** 2 + ((front - 0.62) / 0.13) ** 2)
    m_yel = np.maximum(1 - sstep(0.60, 1.05, d_lore), 1 - sstep(0.55, 1.02, d_sub)) * m_face * sstep(0.62, 0.90, side)
    col = col * (1 - m_yel[:, :, None] * 0.92) + yel_skin[None, None, :] * (m_yel[:, :, None] * 0.92)

    img = np.ones((H, W, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0, 1)
    return pack_texture("SP_BodyCol", img)


def bill_texture():
    """Corrugated transverse ridges on upper spoonbill mandible + subtle adult yellow-grey tip."""
    W, H = 128, 512
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    dorsal = (np.cos(u * math.tau)[None, :] + 1.0) * 0.5     # 1 = top surface, 0 = underside

    base = hex_rgb(C_BILL_DARK)
    ridge = hex_rgb(C_BILL_RIDGE)
    tip = hex_rgb(C_BILL_TIP)

    col = base[None, None, :] * np.ones((H, W, 1), dtype=np.float32)
    # Transverse corrugated ridges (橫紋) across proximal 12%..76% of upper mandible
    ridge_zone = sstep(0.08, 0.16, v[:, None]) * (1 - sstep(0.70, 0.80, v[:, None])) * sstep(0.35, 0.75, dorsal)
    waves = 0.5 + 0.5 * np.sin(v[:, None] * 19.0 * math.tau)
    m_ridge = ridge_zone * (waves ** 1.4) * 0.72
    col = col * (1 - m_ridge[:, :, None]) + ridge[None, None, :] * m_ridge[:, :, None]

    # Subtle adult ochre-grey mottling on the broad spoon tip
    tip_zone = sstep(0.80, 0.94, v[:, None]) * sstep(0.30, 0.85, dorsal)
    m_tip = tip_zone * 0.55
    col = col * (1 - m_tip[:, :, None]) + tip[None, None, :] * m_tip[:, :, None]

    img = np.ones((H, W, 4), dtype=np.float32)
    img[:, :, :3] = np.clip(col, 0, 1)
    return pack_texture("SP_BillUpCol", img)


# -----------------------------------------------------------------------------
# body + graceful S-curved neck + head
# -----------------------------------------------------------------------------
BODY_CTRL = [
    # y,      z,     rx,    rtop,  rbot
    (-0.340, 0.575, 0.030, 0.024, 0.026),   # rump (tail base)
    (-0.270, 0.595, 0.095, 0.078, 0.085),
    (-0.165, 0.630, 0.152, 0.125, 0.138),   # mid back / belly
    (-0.040, 0.665, 0.168, 0.138, 0.155),   # widest torso
    (0.085,  0.705, 0.155, 0.126, 0.146),   # full chest
    (0.185,  0.758, 0.112, 0.095, 0.112),   # chest -> neck base (golden band)
    (0.245,  0.825, 0.068, 0.064, 0.068),   # lower neck
    (0.258,  0.905, 0.053, 0.052, 0.054),   # mid neck (slight S-curve back)
    (0.248,  0.985, 0.047, 0.046, 0.048),   # upper neck
    (0.268,  1.052, 0.052, 0.054, 0.048),   # occiput / nape
    (0.318,  1.088, 0.062, 0.062, 0.056),   # cranium widest
    (0.372,  1.084, 0.052, 0.048, 0.045),   # eye / cheek region
    (0.414,  1.072, 0.036, 0.031, 0.029),   # lores / forehead
    (0.436,  1.064, 0.024, 0.019, 0.018),   # bill base
]


def build_body(mat):
    S = catmull(BODY_CTRL, 4)
    centers = [Vector((0.0, r[0], r[1])) for r in S]
    shapes = [(r[2], r[3], r[4]) for r in S]

    def ring_fn(i, a, x, z):
        # Gently flatten the upper back on the torso for natural folded-wing seating
        t = i / max(1, len(S) - 1)
        ca = math.cos(a)
        if t < 0.48 and ca > 0:
            z *= 1.0 - 0.08 * ca ** 4
        return x, z

    body = loft("SP_Body", centers, shapes, 24, mat, ring_fn=ring_fn)
    subdivide(body, 1)
    return body, S


def body_profile(S):
    # Parameterize torso portion (y <= 0.22) for wing-penetration check
    mask = S[:, 1] <= 0.80
    sub = S[mask]
    order = np.argsort(sub[:, 0])
    return sub[order, 0], sub[order]


def inside_body(p, prof):
    ys, S = prof
    if p.y < ys[0] or p.y > ys[-1]:
        return -1.0
    zc = np.interp(p.y, ys, S[:, 1])
    rx = np.interp(p.y, ys, S[:, 2])
    rt = np.interp(p.y, ys, S[:, 3])
    rb = np.interp(p.y, ys, S[:, 4])
    dz = p.z - zc
    rz = rt if dz >= 0 else rb
    return 1.0 - math.sqrt((p.x / max(rx, 1e-4)) ** 2 + (dz / max(rz, 1e-4)) ** 2)


# -----------------------------------------------------------------------------
# feathers & panels (same clean topology + Spread morph target as build_magpie.py)
# -----------------------------------------------------------------------------
def feather(name, root, dirv, across, normal, length, width, mat, uv_span=None,
            curve=0.0, ridge=0.10, thick=0.0036, n_len=12, base_w=0.55, tip_start=0.78,
            taper=0.0, under=None):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    cols = (-1.0, 0.0, 1.0)          # few, large facets
    n_len = min(n_len, 6)
    grid, vs = [], []
    for i in range(n_len + 1):
        x = i / n_len
        prof = base_w + (1 - base_w) * float(sstep(0.0, 0.28, x))
        prof *= 1.0 - taper * float(sstep(0.45, 0.80, x))
        if x > tip_start:
            q = (x - tip_start) / (1 - tip_start)
            prof *= max(0.10, math.sqrt(max(0.0, 1 - q * q)))
        hw = 0.5 * width * prof
        droop = -curve * length * x * x
        row = []
        for c in cols:
            lift = (1 - abs(c)) * ridge * width * 0.32
            p = root + dirv * (x * length) + across * (c * hw) + normal * (droop + lift - abs(c) * 0.05 * width)
            row.append(bm.verts.new(p))
        grid.append(row)
        vs.append(max(0.0, 1.0 - (length - x * length) / uv_span) if uv_span else x)
    nc = len(cols) - 1
    for i in range(n_len):
        for j in range(nc):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            u0, u1 = j / nc, (j + 1) / nc
            for lp, uv in zip(f.loops, ((u0, vs[i]), (u1, vs[i]), (u1, vs[i + 1]), (u0, vs[i + 1]))):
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
            if p.normal.dot(normal) < -0.5:
                p.material_index = 1
    return ob


def panel(name, pos_fn, a_rng, b_fn, nrm_hint, mat, na=14, nb=7, thick=0.0045, under=None):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    na, nb = min(na, 7), min(nb, 3)
    a0, a1 = a_rng
    grid = []
    for i in range(na + 1):
        a = a0 + (a1 - a0) * i / na
        bmax = b_fn(a)
        grid.append([bm.verts.new(pos_fn(a, bmax * j / nb, bmax)) for j in range(nb + 1)])
    for i in range(na):
        for j in range(nb):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            for lp, uv in zip(f.loops, ((i / na, j / nb), ((i + 1) / na, j / nb),
                                        ((i + 1) / na, (j + 1) / nb), (i / na, (j + 1) / nb))):
                lp[uvl].uv = uv
    for f in bm.faces:
        f.normal_update()
    if sum(f.normal.dot(nrm_hint) for f in bm.faces) < 0:
        for f in bm.faces:
            f.normal_flip()
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    ob = obj_from_bm(name, bm, mat)
    if under is not None:
        ob.data.materials.append(under)
        for p in ob.data.polygons:
            if p.normal.dot(nrm_hint) < -0.3:
                p.material_index = 1
    return ob


def add_spread_key(ob, twin):
    a, b = ob.data.vertices, twin.data.vertices
    assert len(a) == len(b), (ob.name, len(a), len(b))
    if ob.data.shape_keys is None:
        ob.shape_key_add(name="Basis", from_mix=False)
    k = ob.shape_key_add(name="Spread", from_mix=False)
    for i, v in enumerate(b):
        k.data[i].co = v.co
    ob.active_shape_key_index = 0
    me = twin.data
    bpy.data.objects.remove(twin, do_unlink=True)
    bpy.data.meshes.remove(me)


def ensure_spread_key(ob):
    if ob.data.shape_keys is None:
        ob.shape_key_add(name="Basis", from_mix=False)
        ob.shape_key_add(name="Spread", from_mix=False)
    ob.active_shape_key_index = 0
    for kb in ob.data.shape_keys.key_blocks:
        kb.value = 0.0
    basis = ob.data.shape_keys.key_blocks["Basis"]
    for v, kd in zip(ob.data.vertices, basis.data):
        v.co = kd.co


# -----------------------------------------------------------------------------
# wings (folded wading silhouette <-> broad majestic white flight wingspan)
# -----------------------------------------------------------------------------
N_PRIM, N_SEC = 8, 10
SPREAD_DIHEDRAL = math.radians(5.0)


def wing_frame(s):
    shoulder = Vector((s * 0.140, 0.088, 0.735))
    tip = Vector((s * 0.062, -0.435, 0.598))
    L = (tip - shoulder).normalized()
    tilt = math.radians(68.0)
    D0 = Vector((s * math.cos(tilt), 0.0, -math.sin(tilt)))
    D = (D0 - L * D0.dot(L)).normalized()
    N = L.cross(D) * s
    return shoulder, L, D, N


def spread_frame(s):
    S = Vector((s * 0.135, 0.095, 0.735))
    E = Vector((s * math.cos(SPREAD_DIHEDRAL), 0.0, math.sin(SPREAD_DIHEDRAL)))
    C = Vector((0.0, -1.0, 0.0))
    U = E.cross(C) * (-s)
    if U.z < 0:
        U = -U
    return S, E, C, U


def build_wing(s, mats, prof):
    tag = 'R' if s > 0 else 'L'
    P, L, D, N = wing_frame(s)
    S, E, C, U = spread_frame(s)
    parts = []

    def wrap(b):
        return -0.34 * b * b

    def fold_geom(ra, rb, ta, tb, h):
        root = P + L * ra + D * rb + N * (h + wrap(rb))
        tipp = P + L * ta + D * tb + N * (h + wrap(tb))
        d = tipp - root
        length = d.length
        d.normalize()
        acr = N.cross(d).normalized()
        nrm = d.cross(acr).normalized()
        if nrm.dot(N) < 0:
            nrm = -nrm
        return root, d, acr, nrm, length

    def spread_geom(t, back, ang_deg, h, length):
        a = math.radians(ang_deg)
        d = (C * math.cos(a) + E * math.sin(a)).normalized()
        root = S + E * t + C * back + U * h
        acr = U.cross(d).normalized()
        nrm = d.cross(acr).normalized()
        if nrm.dot(U) < 0:
            nrm = -nrm
        return root, d, acr, nrm, length

    def pair(name, fold, spread, width_f, width_s, mat, curve_f, curve_s, taper_s):
        r, d, a, n, ln = fold
        ob = feather(name, r, d, a, n, ln, width_f, mat, curve=curve_f, under=mats['under'])
        r, d, a, n, ln = spread
        tw = feather(name + "_sp", r, d, a, n, ln, width_s, mat, curve=curve_s, taper=taper_s)
        add_spread_key(ob, tw)
        return ob

    # 8 primaries: broad snowy white feathers fanning cleanly into wingtip fingers when spread
    f_tipA = np.linspace(0.575, 0.485, N_PRIM)
    f_tipB = np.linspace(0.062, 0.140, N_PRIM)
    f_rootA = np.linspace(0.225, 0.265, N_PRIM)
    f_rootB = np.linspace(0.036, 0.094, N_PRIM)
    s_root = np.linspace(0.515, 0.365, N_PRIM)
    s_ang = np.linspace(95.0, 28.0, N_PRIM)
    s_len = (0.345, 0.395, 0.420, 0.425, 0.415, 0.395, 0.372, 0.348)
    for i in range(N_PRIM):
        parts.append(pair(f"SP_Prim_{tag}_{i}",
                          fold_geom(f_rootA[i], f_rootB[i], f_tipA[i], f_tipB[i], 0.005 + 0.0014 * i),
                          spread_geom(s_root[i], 0.015, s_ang[i], 0.0012 + 0.0010 * i, s_len[i]),
                          0.054, 0.068, mats['flight'], 0.03, 0.025, 0.38))

    # 10 secondaries + tertials
    f_tipA = np.linspace(0.470, 0.375, N_SEC)
    f_tipB = np.linspace(0.152, 0.075, N_SEC)
    f_rootA = np.linspace(0.115, 0.245, N_SEC)[::-1]
    f_rootB = np.linspace(0.082, 0.028, N_SEC)
    s_root = np.linspace(0.352, 0.036, N_SEC)
    s_ang = np.linspace(14.0, 2.0, N_SEC)
    s_len = np.linspace(0.335, 0.275, N_SEC)
    for j in range(N_SEC):
        parts.append(pair(f"SP_Sec_{tag}_{j}",
                          fold_geom(f_rootA[j], f_rootB[j], f_tipA[j], f_tipB[j], 0.017 + 0.0012 * j),
                          spread_geom(s_root[j], 0.022, s_ang[j], 0.010 + 0.0009 * j, s_len[j]),
                          0.064, 0.080, mats['flight'], 0.04, 0.025, 0.0))

    # Smooth coverts shield
    A = 0.335

    def b_fn(a):
        t = min(1.0, max(0.0, (a + 0.015) / (A + 0.015)))
        return 0.016 + 0.135 * (math.sin(math.pi * min(1.0, t * 1.25)) ** 0.55) * (1 - 0.52 * t)

    def fold_pos(a, b, bmax):
        t = a / A
        q = b / max(bmax, 1e-4)
        bulge = 0.014 * math.sin(math.pi * min(1.0, max(0.0, t))) * math.sin(math.pi * q * 0.9 + 0.1)
        rise = float(sstep(0.0, 0.45, q))
        return P + L * a + D * b + N * (0.007 + (0.024 + bulge) * rise + wrap(b))

    def spread_pos(a, b, bmax):
        t = (a + 0.015) / (A + 0.015)
        q = b / max(bmax, 1e-4)
        span = 0.56 * t
        chord = q * (0.185 - 0.085 * t)
        thick = 0.016 * math.sin(math.pi * min(1.0, q * 1.1 + 0.05)) * (1 - 0.4 * t)
        return S + E * span + C * (chord - 0.005) + U * (0.016 + thick)

    pan = panel(f"SP_Coverts_{tag}", fold_pos, (-0.015, A), b_fn, N, mats['covert'], under=mats['under_cov'])
    tw = panel(f"SP_Coverts_{tag}_sp", spread_pos, (-0.015, A), b_fn, U, mats['covert'])
    add_spread_key(pan, tw)
    parts.append(pan)

    # Gently keep folded wing outside the plump white torso without detaching the shoulder
    worst = 0.0
    for ob in parts:
        is_panel = ob.name.startswith("SP_Coverts")
        for v in ob.data.vertices:
            a = (v.co - P).dot(L)
            if a < 0.12:
                continue
            if is_panel and (v.co - P).dot(D) < 0.065:
                continue
            pen = inside_body(v.co, prof)
            if pen > 0:
                worst = max(worst, pen * 0.15)
    if worst > 0:
        shift_mag = min(worst + 0.004, 0.016)
        shift = N * shift_mag
        for ob in parts:
            for v in ob.data.vertices:
                v.co += shift
            basis = ob.data.shape_keys.key_blocks["Basis"]
            for kd in basis.data:
                kd.co += shift

    for ob in parts:
        set_group(ob, solid(f"Wing_{tag}"))
    return parts, worst


# -----------------------------------------------------------------------------
# short wading-bird tail + golden nuchal crest plumes
# -----------------------------------------------------------------------------
def build_tail(mats):
    parts = []
    base = Vector((0.0, -0.325, 0.575))
    tdir = Vector((0.0, -1.0, -0.14)).normalized()
    up = Vector((0, 0, 1))
    for k, length in enumerate((0.205, 0.195, 0.182, 0.168)):
        for s in (-1, 1):
            def geom(yaw_deg, lat):
                d = Matrix.Rotation(math.radians(s * yaw_deg), 3, 'Z') @ tdir
                acr = d.cross(up).normalized() * -1
                nrm = acr.cross(d).normalized()
                if nrm.z < 0:
                    nrm = -nrm
                return base + Vector((s * lat, 0.010 * k, -0.004 * k)), d, acr, nrm

            r, d, a, n = geom(2.5 + 3.8 * k, 0.014 + 0.010 * k)
            ob = feather(f"SP_Tail_{k}_{'R' if s > 0 else 'L'}", r, d, a, n, length, 0.048,
                         mats['flight'], curve=0.04, n_len=8, thick=0.003)
            r, d, a, n = geom(4.5 + 8.5 * k, 0.016 + 0.014 * k)
            tw = feather("tw", r, d, a, n, length, 0.048, mats['flight'], curve=0.03, n_len=8, thick=0.003)
            add_spread_key(ob, tw)
            set_group(ob, solid("Tail"))
            parts.append(ob)
    return parts


def build_crest(mats):
    """Flowing golden-ochre nuchal breeding crest plumes draping softly off the nape."""
    parts = []
    specs = [
        # (x_off, y_off, z_off, yaw_deg, pitch_deg, length, width, curve)
        (0.000, 0.264, 1.112,   0.0,   4.0, 0.168, 0.032, 0.36),
        (-0.014, 0.264, 1.106, -8.0,   2.0, 0.156, 0.030, 0.34),
        (0.014,  0.264, 1.106,  8.0,   2.0, 0.156, 0.030, 0.34),
        (-0.025, 0.258, 1.094, -15.0, -4.0, 0.142, 0.028, 0.32),
        (0.025,  0.258, 1.094,  15.0, -4.0, 0.142, 0.028, 0.32),
        (-0.016, 0.250, 1.084, -10.0, -9.0, 0.130, 0.026, 0.30),
        (0.016,  0.250, 1.084,  10.0, -9.0, 0.130, 0.026, 0.30),
        (0.000,  0.248, 1.088,   0.0, -7.0, 0.145, 0.030, 0.32),
    ]
    for i, (xo, yo, zo, yaw_d, pitch_d, ln, wd, cv) in enumerate(specs):
        root = Vector((xo, yo, zo))
        p = math.radians(pitch_d)
        yw = math.radians(yaw_d)
        # Sweeps backward (-Y) and drapes softly down the nape
        dirv = Vector((math.sin(yw) * math.cos(p), -math.cos(yw) * math.cos(p), math.sin(p))).normalized()
        up = Vector((0, 0, 1))
        acr = dirv.cross(up).normalized()
        nrm = acr.cross(dirv).normalized()
        if nrm.z < 0:
            nrm = -nrm
        ob = feather(f"SP_Crest_{i}", root, dirv, acr, nrm, ln, wd, mats['crest'],
                     curve=cv, ridge=0.04, thick=0.0022, n_len=10, base_w=0.72, tip_start=0.62, taper=0.42)
        set_group(ob, solid("Head"))
        parts.append(ob)
    return parts


# -----------------------------------------------------------------------------
# iconic flat spatulate bill (upper mandible on Head, lower mandible on Jaw)
# -----------------------------------------------------------------------------
def build_bill(mats):
    # Upper mandible: slender middle shaft -> unmistakable broad rounded flat spoon at tip!
    up_ctrl = [
        # y,      z,      rx (half-width), rtop,   rbot
        (0.415, 1.072, 0.026, 0.017, 0.005),
        (0.465, 1.058, 0.021, 0.013, 0.004),
        (0.545, 1.032, 0.018, 0.010, 0.003),
        (0.635, 1.002, 0.021, 0.0085, 0.003),
        (0.700, 0.980, 0.034, 0.0075, 0.003),
        (0.752, 0.963, 0.047, 0.0072, 0.003),   # broadest part of the spoon!
        (0.788, 0.952, 0.040, 0.0062, 0.0028),
        (0.808, 0.946, 0.022, 0.0045, 0.0022),
        (0.816, 0.944, 0.006, 0.0022, 0.0014),
    ]
    # Lower mandible: slightly narrower & nested right beneath upper bill, opens cleanly via Jaw bone
    lo_ctrl = [
        (0.418, 1.056, 0.022, 0.004, 0.011),
        (0.468, 1.044, 0.018, 0.003, 0.0085),
        (0.545, 1.021, 0.016, 0.0028, 0.0065),
        (0.635, 0.992, 0.019, 0.0026, 0.0055),
        (0.698, 0.971, 0.031, 0.0025, 0.0050),
        (0.748, 0.954, 0.043, 0.0024, 0.0048),
        (0.782, 0.944, 0.036, 0.0022, 0.0042),
        (0.802, 0.939, 0.018, 0.0018, 0.0030),
        (0.809, 0.938, 0.005, 0.0012, 0.0018),
    ]
    out = []
    for nm, ctrl, mat, bone in (("SP_BillUp", up_ctrl, mats['bill_up'], "Head"),
                                ("SP_BillLo", lo_ctrl, mats['bill_lo'], "Jaw")):
        S = catmull(ctrl, 3)
        centers = [Vector((0, r[0], r[1])) for r in S]
        shapes = [(r[2], r[3], r[4]) for r in S]

        def bill_ring(i, a, x, z):
            # Flatten the spoon edges nicely like a real spatula
            ca = math.cos(a)
            sa = math.sin(a)
            x = math.copysign(abs(sa) ** 0.82, sa) * abs(x) / max(abs(sa), 1e-6) if abs(sa) > 1e-4 else x
            return x, z

        ob = loft(nm, centers, shapes, 16, mat, cap0=True, cap1=True, ring_fn=bill_ring)
        subdivide(ob, 1)
        set_group(ob, solid(bone))
        out.append(ob)
    return out


# -----------------------------------------------------------------------------
# ruby-red adult eyes seated in the black facial mask
# -----------------------------------------------------------------------------
def build_eyes(mats):
    parts = []
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        surf = Vector((s * 0.049, 0.372, 1.092))
        n = Vector((s * 1.0, 0.32, 0.14)).normalized()
        t1 = Vector((0, 0, 1)).cross(n).normalized()
        t2 = n.cross(t1).normalized()
        ax = (t1, t2, n)
        parts.append(ellipsoid(f"SP_EyeLid_{tag}", surf - n * 0.003, ax, (0.0135, 0.0135, 0.0075), mats['eyelid']))
        parts.append(ellipsoid(f"SP_Iris_{tag}", surf + n * 0.0012, ax, (0.0108, 0.0108, 0.0046), mats['iris']))
        parts.append(ellipsoid(f"SP_Pupil_{tag}", surf + n * 0.0036, ax, (0.0052, 0.0052, 0.0028), mats['pupil'], seg=12, rings=8))
        parts.append(ellipsoid(f"SP_Catch_{tag}", surf + n * 0.0060 + t2 * 0.0038 + t1 * 0.0030 * s,
                               ax, (0.0017, 0.0017, 0.0010), mats['catch'], seg=8, rings=6))
    for ob in parts:
        set_group(ob, solid("Head"))
    return parts


# -----------------------------------------------------------------------------
# long slender black wading legs + semi-webbed feet (resting flat at z = 0)
# -----------------------------------------------------------------------------
def build_leg(s, mats):
    tag = 'R' if s > 0 else 'L'
    b_up = f"Leg_Upper_{tag}"
    b_lo = f"Leg_Lower_{tag}"
    b_ft = f"Foot_{tag}"
    parts = []

    hip = Vector((s * 0.068, -0.045, 0.560))
    feather_end = Vector((s * 0.068, -0.058, 0.455))
    ankle = Vector((s * 0.068, -0.075, 0.295))
    foot = Vector((s * 0.068, -0.015, 0.014))

    # Feathered white upper thigh emerging cleanly from lower belly
    th = tube(f"SP_Thigh_{tag}", [hip + Vector((0, 0, 0.05)), hip, feather_end],
              [0.046, 0.036, 0.018], mats['thigh'], nseg=12)
    subdivide(th, 1)

    def wt_thigh(co):
        w_root = float(sstep(0.525, 0.585, co.z))
        return {"Root": w_root, b_up: 1 - w_root}

    set_group(th, wt_thigh)
    parts.append(th)

    # Bare black tibia (drumstick -> ankle/intertarsal joint)
    tib = tube(f"SP_Tibia_{tag}", [feather_end + Vector((0, 0, 0.018)), feather_end.lerp(ankle, 0.5), ankle],
               [0.0145, 0.0125, 0.0140], mats['leg'], nseg=10)
    subdivide(tib, 1)
    set_group(tib, solid(b_up))
    parts.append(tib)

    # Distinct wading-bird ankle knuckle
    kn_a = ellipsoid(f"SP_Ankle_{tag}", ankle,
                     (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
                     (0.0155, 0.0175, 0.0175), mats['leg_joint'], seg=12, rings=8)
    set_group(kn_a, lambda co: {b_up: 0.5, b_lo: 0.5})
    parts.append(kn_a)

    # Long slender tarsometatarsus (ankle -> foot)
    tar = tube(f"SP_Tarsus_{tag}", [ankle, ankle.lerp(foot, 0.5), foot],
               [0.0125, 0.0105, 0.0115], mats['leg'], nseg=10)
    subdivide(tar, 1)
    set_group(tar, solid(b_lo))
    parts.append(tar)

    # Foot knuckle + 3 long forward toes + 1 rear hallux resting cleanly on z = 0
    kn_f = ellipsoid(f"SP_FootKnuckle_{tag}", foot,
                     (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
                     (0.014, 0.016, 0.011), mats['leg'], seg=10, rings=8)
    set_group(kn_f, solid(b_ft))
    parts.append(kn_f)

    toe_specs = [
        # (yaw_deg, length, base_r)
        (0.0, 0.118, 0.0075),          # middle toe (longest)
        (-s * 26.0, 0.094, 0.0068),    # inner toe
        (s * 28.0, 0.098, 0.0068),     # outer toe
        (180.0 - s * 8.0, 0.044, 0.0065),  # rear hallux
    ]
    fwd_tips = []
    for ti, (yaw_d, ln, tr) in enumerate(toe_specs):
        a = math.radians(yaw_d)
        dx, dy = math.sin(a), math.cos(a)
        p0 = foot + Vector((0, 0, -0.003))
        p1 = foot + Vector((dx * ln * 0.52, dy * ln * 0.52, -0.006))
        p2 = foot + Vector((dx * ln, dy * ln, -0.008))
        t_ob = tube(f"SP_Toe_{tag}_{ti}", [p0, p1, p2], [tr, tr * 0.78, tr * 0.32], mats['leg'], nseg=8)
        set_group(t_ob, solid(b_ft))
        parts.append(t_ob)
        if ti < 3:
            fwd_tips.append(foot + Vector((dx * ln * 0.42, dy * ln * 0.42, -0.0065)))

    # Partial webbing (半蹼) between bases of the 3 forward toes
    for idx_a, idx_b in ((0, 1), (0, 2)):
        bm = bmesh.new()
        v0 = bm.verts.new(foot + Vector((0, 0.005, -0.006)))
        v1 = bm.verts.new(fwd_tips[idx_a])
        v2 = bm.verts.new(fwd_tips[idx_b])
        v_mid = bm.verts.new((fwd_tips[idx_a] + fwd_tips[idx_b]) * 0.46 + foot * 0.08 + Vector((0, 0, -0.006)))
        bm.faces.new((v0, v1, v_mid, v2))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0035)
        web = obj_from_bm(f"SP_Web_{tag}_{idx_a}_{idx_b}", bm, mats['web'])
        set_group(web, solid(b_ft))
        parts.append(web)

    return parts


# -----------------------------------------------------------------------------
# armature rig (3-bone flexible S-neck + articulated Jaw + 2-segment legs + wings)
# -----------------------------------------------------------------------------
BONES = [
    ("Root",        (0.0,   -0.050, 0.655), (0.0,   0.185, 0.758), None,          False),
    ("Neck_1",      (0.0,    0.185, 0.758), (0.0,   0.256, 0.895), "Root",        True),
    ("Neck_2",      (0.0,    0.256, 0.895), (0.0,   0.252, 1.015), "Neck_1",      True),
    ("Neck_3",      (0.0,    0.252, 1.015), (0.0,   0.290, 1.078), "Neck_2",      True),
    ("Head",        (0.0,    0.290, 1.078), (0.0,   0.460, 1.060), "Neck_3",      True),
    ("Jaw",         (0.0,    0.415, 1.055), (0.0,   0.780, 0.945), "Head",        False),
    ("Tail",        (0.0,   -0.325, 0.575), (0.0,  -0.525, 0.545), "Root",        False),
    ("Wing_L",      (-0.135, 0.095, 0.735), (-0.062, -0.435, 0.598), "Root",      False),
    ("Wing_R",      (0.135,  0.095, 0.735), (0.062,  -0.435, 0.598), "Root",      False),
    ("Leg_Upper_L", (-0.068, -0.045, 0.560), (-0.068, -0.075, 0.295), "Root",     False),
    ("Leg_Lower_L", (-0.068, -0.075, 0.295), (-0.068, -0.015, 0.014), "Leg_Upper_L", True),
    ("Foot_L",      (-0.068, -0.015, 0.014), (-0.068,  0.095, 0.008), "Leg_Lower_L", True),
    ("Leg_Upper_R", (0.068,  -0.045, 0.560), (0.068,  -0.075, 0.295), "Root",     False),
    ("Leg_Lower_R", (0.068,  -0.075, 0.295), (0.068,  -0.015, 0.014), "Leg_Upper_R", True),
    ("Foot_R",      (0.068,  -0.015, 0.014), (0.068,   0.095, 0.008), "Leg_Lower_R", True),
]


def body_weights(co):
    # Smooth spine chain weights along Z (for the upright neck) and Y (for torso/head)
    z, y = co.z, co.y
    # Head starts once z > 1.04 and y > 0.265
    w_head = float(sstep(1.035, 1.078, z)) * float(sstep(0.245, 0.295, y))
    # Neck_3: upper neck (z ~ 0.98..1.06)
    w_n3 = float(sstep(0.955, 1.015, z)) * (1 - w_head)
    # Neck_2: mid neck (z ~ 0.85..0.97)
    w_n2 = float(sstep(0.845, 0.905, z)) * (1 - w_n3 - w_head)
    # Neck_1: lower neck / chest transition (z ~ 0.74..0.86, y > 0.14)
    w_n1 = float(sstep(0.735, 0.795, z)) * float(sstep(0.115, 0.195, y)) * (1 - w_n2 - w_n3 - w_head)
    w_root = max(0.0, 1.0 - w_n1 - w_n2 - w_n3 - w_head)
    w_tail = float(sstep(-0.295, -0.340, y)) * 0.45
    out = {}
    if w_root * (1 - w_tail) > 1e-4:
        out["Root"] = w_root * (1 - w_tail)
    if w_root * w_tail > 1e-4:
        out["Tail"] = w_root * w_tail
    if w_n1 > 1e-4:
        out["Neck_1"] = w_n1
    if w_n2 > 1e-4:
        out["Neck_2"] = w_n2
    if w_n3 > 1e-4:
        out["Neck_3"] = w_n3
    if w_head > 1e-4:
        out["Head"] = w_head
    return out


def make_rig(mesh_ob):
    arm = bpy.data.armatures.new("BlackFacedSpoonbill_Rig")
    ao = link(bpy.data.objects.new("BlackFacedSpoonbill_Rig", arm))
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for nm, h, t, parent, conn in BONES:
        b = arm.edit_bones.new(nm)
        b.head, b.tail = Vector(h), Vector(t)
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = conn
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh_ob.parent = ao
    mod = mesh_ob.modifiers.new("Armature", 'ARMATURE')
    mod.object = ao
    mod.use_vertex_groups = True
    return ao


def join(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


# -----------------------------------------------------------------------------
# studio preview renderer
# -----------------------------------------------------------------------------
def studio(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 36
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.02
    world = bpy.data.worlds.new("Studio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.78, 0.88, 0.87, 1.0)  # soft wetland teal-grey so white bird pops!
    bg.inputs[1].default_value = 0.85
    for nm, e, col, rot in (("Key", 2.1, (1.0, 0.97, 0.90), (44, 14, -36)),
                            ("Fill", 0.85, (0.86, 0.94, 1.0), (55, -14, 132)),
                            ("Rim", 0.75, (1.0, 0.95, 0.84), (26, 0, 165))):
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
    return cam


def shoot(scene, cam, target, az, el, ortho, path, res):
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    cam.data.ortho_scale = ortho
    a, e = math.radians(az), math.radians(el)
    d = 7.0
    pos = target + Vector((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
    cam.location = pos
    cam.rotation_euler = (target - pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    os.remove(path)
    return arr


def save_sheet(frames, path):
    sheet = np.concatenate(frames, axis=1)
    h, w, _ = sheet.shape
    out = bpy.data.images.new("Sheet", width=w, height=h, alpha=True)
    out.pixels[:] = sheet.ravel().tolist()
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(out)


def rot_pose_bone(rig, name, rx=0.0, ry=0.0, rz=0.0):
    pb = rig.pose.bones[name]
    rest = rig.data.bones[name].matrix_local.to_3x3()
    world = Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X')
    local = rest.inverted() @ world @ rest
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = local.to_quaternion()


def clear_pose(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
        pb.location = (0, 0, 0)


def build_spoonbill(review=True):
    global BONES
    reset_scene()
    scene = bpy.context.scene
    S_tmp = catmull(BODY_CTRL, 4)
    tex_body = body_texture(S_tmp)
    tex_bill = bill_texture()
    tex_crest = strip_texture("SP_CrestTex", [(0.0, C_WHITE), (0.35, C_GOLD_LIGHT), (0.85, C_GOLD_DEEP)])

    mats = {
        'body': mat_basic("SP_Body", image=tex_body, rough=0.72),
        'covert': mat_basic("SP_Covert", color=C_WHITE, rough=0.68),
        'flight': mat_basic("SP_Flight", color=C_WHITE, rough=0.65),
        'thigh': mat_basic("SP_Thigh", color=C_CREAM, rough=0.72),
        'crest': mat_basic("SP_Crest", image=tex_crest, rough=0.64),
        'bill_up': mat_basic("SP_BillUp", image=tex_bill, rough=0.46, spec=0.35),
        'bill_lo': mat_basic("SP_BillLo", color=C_BILL_DARK, rough=0.48, spec=0.32),
        'eyelid': mat_basic("SP_EyeLid", color="#121318", rough=0.35, spec=0.35),
        'iris': mat_basic("SP_Iris", color=C_IRIS_RED, rough=0.22, spec=0.55),
        'pupil': mat_basic("SP_Pupil", color="#050404", rough=0.12, spec=0.6),
        'catch': mat_basic("SP_Catch", color="#ffffff", rough=0.05, spec=0.2),
        'leg': mat_basic("SP_Leg", color=C_LEG_BLK, rough=0.52, spec=0.30),
        'leg_joint': mat_basic("SP_LegJoint", color=C_LEG_JOINT, rough=0.55, spec=0.28),
        'web': mat_basic("SP_Web", color=C_WEB_BLK, rough=0.62, spec=0.22),
        'under': mat_basic("SP_UnderFlight", color=C_UNDER_W, rough=0.70),
        'under_cov': mat_basic("SP_UnderCovert", color=C_UNDER_COV, rough=0.72),
    }

    body, S = build_body(mats['body'])
    prof = body_profile(S)
    set_group(body, body_weights)
    parts = [body]
    parts += build_bill(mats)
    parts += build_eyes(mats)
    parts += build_crest(mats)
    wing_shift = {}
    for s in (-1, 1):
        wp, worst = build_wing(s, mats, prof)
        wing_shift['R' if s > 0 else 'L'] = round(worst, 4)
        parts += wp
    parts += build_tail(mats)
    for s in (-1, 1):
        parts += build_leg(s, mats)

    BONES = stylize_bird(parts, BONES, {'Root': (1.22, 0.92, 1.10), 'Neck': (1.25, 0.9, 0.72), 'Head': (1.55, 1.12, 1.45), 'Jaw': (1.45, 1.10, 1.30), 'Wing': (0.84, 0.92, 1.04), 'Leg': (1.6, 1.5, 0.74), 'Foot': (1.5, 1.2, 1.0)}, tris=1300, lift=1.0, vivid=1.05, floor='#20222e', eye=1.15)
    for p in parts:
        ensure_spread_key(p)
    mesh_ob = join(parts, "BlackFacedSpoonbill")
    keys = mesh_ob.data.shape_keys
    assert keys is not None and "Spread" in keys.key_blocks, "Spread shape key lost in join"
    mesh_ob.active_shape_key_index = 0
    for v, kd in zip(mesh_ob.data.vertices, keys.key_blocks["Basis"].data):
        v.co = kd.co
    moved = sum(1 for a, b in zip(keys.key_blocks["Basis"].data, keys.key_blocks["Spread"].data)
                if (a.co - b.co).length > 1e-5)

    rig = make_rig(mesh_ob)
    me = mesh_ob.data
    me.validate(verbose=False)
    bb = [mesh_ob.matrix_world @ Vector(c) for c in mesh_ob.bound_box]
    unweighted = sum(1 for v in me.vertices if not any(g.weight > 0 for g in v.groups))
    stats = {
        "verts": len(me.vertices), "tris": sum(len(p.vertices) - 2 for p in me.polygons),
        "materials": len(me.materials), "wing_shift": wing_shift,
        "bbox_min": [round(min(v[i] for v in bb), 3) for i in range(3)],
        "bbox_max": [round(max(v[i] for v in bb), 3) for i in range(3)],
        "groups": sorted(g.name for g in mesh_ob.vertex_groups),
        "spread_verts": moved,
        "unweighted_verts": unweighted,
    }

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, f"{STEM}.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODEL_DIR, f"{STEM}.glb"), export_format='GLB',
                              export_apply=False, export_skins=True, export_animations=False,
                              export_morph=True, export_morph_normal=True)

    # ---- studio previews ----
    cam = studio(scene)
    if os.environ.get("QUICK"):
        return stats
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=3.5, depth=0.02, location=(0, 0, -0.011))
    ground = bpy.context.active_object
    ground.data.materials.append(mat_basic("Water", color="#7ab7b3", rough=0.45, spec=0.35))

    tgt = Vector((0, 0.14, 0.62))
    tiles = [shoot(scene, cam, tgt, az, el, 1.55, os.path.join(PREVIEW_DIR, f"_t{i}.png"), 340)
             for i, (az, el) in enumerate(((142, 16), (90, 8), (35, 18)))]
    save_sheet(tiles, os.path.join(PREVIEW_DIR, f"{STEM}_sheet.png"))

    if review:
        rv = [shoot(scene, cam, tgt, az, el, 1.50, os.path.join(PREVIEW_DIR, f"_r{i}.png"), 480)
              for i, (az, el) in enumerate(((135, 14), (90, 4), (205, 12), (0, 62)))]
        save_sheet(rv, os.path.join(PREVIEW_DIR, f"{STEM}_review_a.png"))

        head_t = Vector((0, 0.50, 1.02))
        foot_t = Vector((0, 0.0, 0.14))
        rb = [shoot(scene, cam, head_t, 118, 8, 0.66, os.path.join(PREVIEW_DIR, "_h0.png"), 480),
              shoot(scene, cam, head_t, 155, 22, 0.62, os.path.join(PREVIEW_DIR, "_h1.png"), 480),
              shoot(scene, cam, foot_t, 125, 16, 0.45, os.path.join(PREVIEW_DIR, "_f0.png"), 480)]
        save_sheet(rb, os.path.join(PREVIEW_DIR, f"{STEM}_review_b.png"))

        # Flight & One-leg pose check
        ground.hide_render = True
        mesh_ob.data.shape_keys.key_blocks["Spread"].value = 1.0
        rot_pose_bone(rig, "Wing_R", ry=-0.22)
        rot_pose_bone(rig, "Wing_L", ry=0.22)
        rot_pose_bone(rig, "Neck_1", rx=-0.62)
        rot_pose_bone(rig, "Neck_2", rx=-0.38)
        rot_pose_bone(rig, "Head", rx=0.52)
        rot_pose_bone(rig, "Leg_Upper_L", rx=-1.38)
        rot_pose_bone(rig, "Leg_Upper_R", rx=-1.38)
        bpy.context.view_layer.update()
        ft = Vector((0, 0.15, 0.72))
        fl = [shoot(scene, cam, ft, 145, 26, 2.35, os.path.join(PREVIEW_DIR, "_fl0.png"), 440),
              shoot(scene, cam, ft, 0, 88, 2.35, os.path.join(PREVIEW_DIR, "_fl1.png"), 440)]
        save_sheet(fl, os.path.join(PREVIEW_DIR, f"{STEM}_review_flight.png"))
        mesh_ob.data.shape_keys.key_blocks["Spread"].value = 0.0
        clear_pose(rig)

    return stats


if __name__ == "__main__":
    import json
    st = build_spoonbill(review="--no-review" not in sys.argv)
    print("SPOONBILL_STATS " + json.dumps(st))
