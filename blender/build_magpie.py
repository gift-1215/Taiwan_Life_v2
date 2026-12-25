"""
Taiwan Blue Magpie v2 (臺灣藍鵲, Urocissa caerulea) for Taiwan Life.

Why v2 (problems in v1):
  * Body was a low-segment loft with procedural sine-wave "barb/scallop" normal maps -> faceted
    silhouette and the stripy "AI lines" on the plumage.  v2: one continuous loft, subdivided,
    clean colour regions only (no fake normal maps; Alba-style solid colour).
  * Wings were thin lofted tubes -> read as sticks, especially when spread in flight.
    v2: folded wing built like a real one -- coverts panel on top, six secondaries whose tips
    form the trailing edge, five primaries underneath whose white tips project past the
    secondaries.  The panel lies over the upper flank (tilted ~38 deg), so when the game yaws
    the Wing bone ~85 deg outward it becomes a broad, horizontal-ish flight surface.
  * Toes were flat ovals resting on z=0 -> bird hovered over branches.
    v2: anisodactyl foot (3 forward + hallux) wrapped around a branch of radius BRANCH_R whose
    top is at z=0, matching the game's perch twig.
  * Tail: 12 feathers, strongly graduated; central pair longest with white tips, the others
    blue -> black band -> white tip (林業保育署保育專題；臺北市教材).

Bone names, positions and the coordinate convention (+Y forward, +Z up) are unchanged, so
src/glb-animals.js keeps driving Root/Neck/Head/Tail_1/Tail_2/Wing_L/Wing_R/Leg_L/Leg_R.

Run headless:
  Blender -b --factory-startup --python blender/build_magpie.py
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

STEM = "magpie"
BRANCH_R = 0.048          # perch branch radius in model units (game twig ~0.043 world / 0.94 scale)

# Palette (sRGB hex).  Bill & legs red, iris golden, head-neck-breast black, rest deep blue.
C_BLACK = "#14161c"
C_BACK = "#1e4dbd"
C_FLANK = "#2457c9"
C_BELLY = "#3767c9"
C_WING = "#2a5fd4"
C_COVERT = "#2456c8"
C_WHITE = "#f4f6fa"
C_RED = "#d9262b"
C_CLAW = "#3a2c28"
C_IRIS = "#f2c21c"
C_UNDER = "#c3cad6"       # underside of flight feathers: pale silver-grey (flight photos)
C_UNDER_COV = "#3d4350"   # underwing coverts: dark grey


# -----------------------------------------------------------------------------
# small utilities
# -----------------------------------------------------------------------------
def lin(h):
    return tuple(float(v) ** 2.2 for v in hex_rgb(h))


def sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def reset_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures,
                 bpy.data.cameras, bpy.data.lights, bpy.data.worlds, bpy.data.actions):
        for d in list(coll):
            coll.remove(d)


def mat_basic(name, color=None, image=None, rough=0.68, spec=0.28):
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
    m = ob.modifiers.new("Subd", 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    m.uv_smooth = 'PRESERVE_BOUNDARIES'
    apply_mods(ob)
    for p in ob.data.polygons:
        p.use_smooth = True


def catmull(ctrl, per_seg):
    """Uniform Catmull-Rom through rows of numbers; returns array (N, k)."""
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
    r = f.cross(up_hint)
    if r.length < 1e-6:
        r = Vector((1, 0, 0))
    r.normalize()
    u = r.cross(f).normalized()
    return r, u


def loft(name, centers, shapes, nseg, mat, cap0=True, cap1=True, ring_fn=None):
    """Loft closed rings. shapes[i] = (rx, rtop, rbot). UV: u around (0=top), v along."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    rings = []
    n = len(centers)
    for i, c in enumerate(centers):
        t = (centers[min(n - 1, i + 1)] - centers[max(0, i - 1)])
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


def tube(name, pts, radii, mat, nseg=8, cap0=True, cap1=True):
    centers = [Vector(p) for p in pts]
    shapes = [(r, r, r) for r in radii]
    return loft(name, centers, shapes, nseg, mat, cap0, cap1)


def ellipsoid(name, center, axes, radii, mat, seg=16, rings=10):
    """axes: 3 orthonormal Vectors (X, Y, Z of the ellipsoid)."""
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
    """weights: callable(co) -> dict(bone -> w).  Creates vertex groups on ob."""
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
# textures (clean colour fields, no noise / no fake normal maps)
# -----------------------------------------------------------------------------
def strip_texture(name, stops, h=256):
    """Vertical 4 x h strip; stops = [(v_from, hex)] with 1-texel blends."""
    img = np.ones((h, 4, 4), dtype=np.float32)
    v = (np.arange(h) + 0.5) / h
    col = np.zeros((h, 3), dtype=np.float32)
    col[:] = hex_rgb(stops[0][1])
    for v0, hx in stops[1:]:
        m = sstep(v0 - 0.6 / h, v0 + 0.6 / h, v)[:, None]
        col = col * (1 - m) + hex_rgb(hx)[None, :] * m
    img[:, :, :3] = col[:, None, :]
    return pack_texture(name, img)


def body_texture(ring_y):
    """u around ring (0 = dorsal, 0.5 = ventral), v along spine (0 = rump, 1 = bill base)."""
    W, H = 128, 512
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    ring_v = np.linspace(0, 1, len(ring_y))
    y = np.interp(v, ring_v, ring_y)[:, None]                  # (H,1)
    front = (1 - np.cos(u * math.tau))[None, :] * 0.5          # 0 dorsal .. 1 ventral
    back = hex_rgb(C_BACK)
    flank = hex_rgb(C_FLANK)
    belly = hex_rgb(C_BELLY)
    black = hex_rgb(C_BLACK)
    m_side = sstep(0.18, 0.55, front)[:, :, None]
    m_belly = sstep(0.62, 0.95, front)[:, :, None] * sstep(0.06, -0.06, y)[:, :, None]
    col = back * (1 - m_side) + flank * m_side
    col = col * (1 - m_belly) + belly * m_belly
    # black hood: nape boundary further back on top, reaches down onto the breast below
    yb = 0.150 - 0.085 * front ** 1.15
    m_hood = sstep(yb - 0.007, yb + 0.007, y)[:, :, None]
    col = col * (1 - m_hood) + black * m_hood
    img = np.ones((H, W, 4), dtype=np.float32)
    img[:, :, :3] = col
    return pack_texture("MP2_BodyCol", img)


# -----------------------------------------------------------------------------
# body
# -----------------------------------------------------------------------------
BODY_CTRL = [
    # y,      z,     rx,    rtop,  rbot
    (-0.205, 0.242, 0.032, 0.024, 0.028),   # rump (tail base)
    (-0.168, 0.252, 0.072, 0.060, 0.068),
    (-0.108, 0.273, 0.106, 0.094, 0.108),
    (-0.038, 0.302, 0.121, 0.111, 0.125),
    (0.030, 0.336, 0.123, 0.115, 0.128),    # deepest chest
    (0.090, 0.380, 0.110, 0.104, 0.111),
    (0.138, 0.426, 0.084, 0.082, 0.083),    # short corvid neck
    (0.172, 0.462, 0.073, 0.074, 0.069),    # occiput
    (0.208, 0.486, 0.072, 0.072, 0.066),    # head widest
    (0.240, 0.492, 0.065, 0.063, 0.057),
    (0.263, 0.488, 0.049, 0.045, 0.041),    # lores / forehead
    (0.279, 0.481, 0.030, 0.026, 0.024),    # bill base
]


def build_body(mat):
    S = catmull(BODY_CTRL, 4)
    centers = [Vector((0.0, r[0], r[1])) for r in S]
    shapes = [(r[2], r[3], r[4]) for r in S]

    def ring_fn(i, a, x, z):
        # corvid back is a little flatter than the belly; slight squaring of the flanks
        ca = math.cos(a)
        if ca > 0:
            z *= 1.0 - 0.10 * ca ** 4
        x *= 1.0 + 0.05 * math.sin(a) ** 2 * (1 if abs(ca) < 0.6 else 0)
        return x, z

    body = loft("MP2_Body", centers, shapes, 24, mat, ring_fn=ring_fn)
    subdivide(body, 1)
    return body, S


def body_profile(S):
    ys = S[:, 0]
    order = np.argsort(ys)
    return ys[order], S[order]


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
    return 1.0 - math.sqrt((p.x / rx) ** 2 + (dz / rz) ** 2)   # >0 inside


# -----------------------------------------------------------------------------
# feathers
# -----------------------------------------------------------------------------
def feather(name, root, dirv, across, normal, length, width, mat, uv_span=None,
            curve=0.0, ridge=0.10, thick=0.0032, n_len=12, base_w=0.55, tip_start=0.80,
            taper=0.0, under=None):
    """A real feather card: narrow base, full vane, rounded tip, slight rachis ridge,
    bends toward -normal by `curve` (fraction of length).  uv_span: v counts the last
    `uv_span` units of the feather (tip markings keep a constant size).  taper narrows the
    distal half (emarginated primaries -> separated 'fingers').  under: material for the
    underside (e.g. the pale grey underwing of the flight feathers)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    cols = (-1.0, 0.0, 1.0)          # few, large facets
    n_len = min(n_len, 6)
    grid = []
    vs = []
    for i in range(n_len + 1):
        x = i / n_len
        prof = base_w + (1 - base_w) * float(sstep(0.0, 0.28, x))
        prof *= 1.0 - taper * float(sstep(0.42, 0.78, x))
        if x > tip_start:
            q = (x - tip_start) / (1 - tip_start)
            prof *= max(0.10, math.sqrt(max(0.0, 1 - q * q)))
        hw = 0.5 * width * prof
        droop = -curve * length * x * x
        row = []
        for c in cols:
            lift = (1 - abs(c)) * ridge * width * 0.35
            p = root + dirv * (x * length) + across * (c * hw) + normal * (droop + lift - abs(c) * 0.06 * width)
            row.append(bm.verts.new(p))
        grid.append(row)
        if uv_span:
            vs.append(max(0.0, 1.0 - (length - x * length) / uv_span))
        else:
            vs.append(x)
    nc = len(cols) - 1
    for i in range(n_len):
        for j in range(nc):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            u0, u1 = j / nc, (j + 1) / nc
            for lp, uv in zip(f.loops, ((u0, vs[i]), (u1, vs[i]), (u1, vs[i + 1]), (u0, vs[i + 1]))):
                lp[uvl].uv = uv
    for f in bm.faces:                      # all faces of the sheet wound the same way...
        f.normal_update()
    if sum(f.normal.dot(normal) for f in bm.faces) < 0:   # ...flip the whole sheet if it faces away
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


def panel(name, pos_fn, a_rng, b_fn, nrm_hint, mat, na=14, nb=7, thick=0.004, under=None):
    """Smooth covert panel; pos_fn(a, b, bmax) -> Vector.  a along the wing, b across it."""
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
    """Store twin's vertex positions as the 'Spread' shape key of ob (same topology)."""
    a, b = ob.data.vertices, twin.data.vertices
    assert len(a) == len(b), (ob.name, len(a), len(b))
    if ob.data.shape_keys is None:
        ob.shape_key_add(name="Basis", from_mix=False)
    k = ob.shape_key_add(name="Spread", from_mix=False)
    for i, v in enumerate(b):
        k.data[i].co = v.co
    ob.active_shape_key_index = 0          # keep the folded Basis as the shape everything else sees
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


def wing_frame(s):
    shoulder = Vector((s * 0.090, 0.105, 0.402))
    tip = Vector((s * 0.068, -0.400, 0.298))
    L = (tip - shoulder).normalized()
    tilt = math.radians(38.0)
    D0 = Vector((s * math.cos(tilt), 0.0, -math.sin(tilt)))
    D = (D0 - L * D0.dot(L)).normalized()
    N = L.cross(D) * s
    return shoulder, L, D, N


# Spread wing measured from flight photos (臺灣藍鵲飛行照): each wing about as long as
# bill-to-tail-base, broad rounded wing, chord near the body ~45% of the half-span, 7-8
# separated primary "fingers".  Folded wing ~20 cm = 0.55 u; spread half-span 0.72 u from the
# shoulder -> ~59 cm wingspan.  Undersides: pale grey flight feathers, dark grey coverts.
N_PRIM, N_SEC = 8, 10
SPREAD_DIHEDRAL = math.radians(6.0)


def spread_frame(s):
    S = Vector((s * 0.090, 0.105, 0.402))
    E = Vector((s * math.cos(SPREAD_DIHEDRAL), 0.0, math.sin(SPREAD_DIHEDRAL)))   # out along the span
    C = Vector((0.0, -1.0, 0.0))                                                 # back along the chord
    U = E.cross(C) * (-s)                                                        # up (dorsal)
    if U.z < 0:
        U = -U
    return S, E, C, U


def build_wing(s, mats, prof):
    tag = 'R' if s > 0 else 'L'
    P, L, D, N = wing_frame(s)
    S, E, C, U = spread_frame(s)
    parts = []

    def wrap(b):
        return -0.20 * b * b        # follow the body's curvature as the wing drops down the flank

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
        a = math.radians(ang_deg)              # 0 = straight back, 90 = straight out along the span
        d = (C * math.cos(a) + E * math.sin(a)).normalized()
        root = S + E * t + C * back + U * h
        acr = U.cross(d).normalized()
        nrm = d.cross(acr).normalized()
        if nrm.dot(U) < 0:
            nrm = -nrm
        return root, d, acr, nrm, length

    def pair(name, fold, spread, width_f, width_s, mat, span, curve_f, curve_s, taper_s):
        r, d, a, n, ln = fold
        ob = feather(name, r, d, a, n, ln, width_f, mat, uv_span=span, curve=curve_f, under=mats['under'])
        r, d, a, n, ln = spread
        tw = feather(name + "_sp", r, d, a, n, ln, width_s, mat, uv_span=span, curve=curve_s, taper=taper_s)
        add_spread_key(ob, tw)
        return ob

    # primaries: i = 0 is the outermost (longest folded tip / leading finger when spread)
    f_tipA = np.linspace(0.512, 0.430, N_PRIM)
    f_tipB = np.linspace(0.050, 0.118, N_PRIM)
    f_rootA = np.linspace(0.200, 0.232, N_PRIM)
    f_rootB = np.linspace(0.032, 0.082, N_PRIM)
    s_root = np.linspace(0.425, 0.300, N_PRIM)
    s_ang = np.linspace(97.0, 30.0, N_PRIM)
    s_len = (0.290, 0.330, 0.352, 0.360, 0.355, 0.340, 0.322, 0.300)
    for i in range(N_PRIM):
        parts.append(pair(f"MP2_Prim_{tag}_{i}",
                          fold_geom(f_rootA[i], f_rootB[i], f_tipA[i], f_tipB[i], 0.004 + 0.0012 * i),
                          spread_geom(s_root[i], 0.012, s_ang[i], 0.0010 + 0.0009 * i, s_len[i]),
                          0.044, 0.054, mats['flight'], 0.20, 0.03, 0.02, 0.42))
    # secondaries + tertials: j = 0 next to the primaries, j = N_SEC-1 innermost tertial (on top)
    f_tipA = np.linspace(0.412, 0.330, N_SEC)
    f_tipB = np.linspace(0.128, 0.064, N_SEC)
    f_rootA = np.linspace(0.100, 0.215, N_SEC)[::-1]
    f_rootB = np.linspace(0.070, 0.024, N_SEC)
    s_root = np.linspace(0.290, 0.030, N_SEC)
    s_ang = np.linspace(15.0, 2.0, N_SEC)
    s_len = np.linspace(0.285, 0.240, N_SEC)
    for j in range(N_SEC):
        parts.append(pair(f"MP2_Sec_{tag}_{j}",
                          fold_geom(f_rootA[j], f_rootB[j], f_tipA[j], f_tipB[j], 0.0145 + 0.0011 * j),
                          spread_geom(s_root[j], 0.020, s_ang[j], 0.0090 + 0.0008 * j, s_len[j]),
                          0.052, 0.066, mats['flight'], 0.20, 0.04, 0.025, 0.0))

    # coverts panel: one smooth shield when folded, a band along the leading edge when spread
    A = 0.285

    def b_fn(a):
        t = min(1.0, max(0.0, (a + 0.012) / (A + 0.012)))
        return 0.012 + 0.112 * (math.sin(math.pi * min(1.0, t * 1.25)) ** 0.55) * (1 - 0.55 * t)

    def fold_pos(a, b, bmax):
        t = a / A
        q = b / max(bmax, 1e-4)
        bulge = 0.010 * math.sin(math.pi * min(1.0, max(0.0, t))) * math.sin(math.pi * q * 0.9 + 0.1)
        rise = float(sstep(0.0, 0.45, q))          # leading edge tucks under the back feathers
        return P + L * a + D * b + N * (0.006 + (0.021 + bulge) * rise + wrap(b))

    def spread_pos(a, b, bmax):
        t = (a + 0.012) / (A + 0.012)              # 0 .. 1 along the panel
        q = b / max(bmax, 1e-4)                    # 0 leading edge .. 1 rear edge of the coverts
        span = 0.46 * t                            # shoulder -> beyond the wrist (primary coverts)
        chord = q * (0.150 - 0.070 * t)
        thick = 0.013 * math.sin(math.pi * min(1.0, q * 1.1 + 0.05)) * (1 - 0.4 * t)
        return S + E * span + C * (chord - 0.004) + U * (0.013 + thick)

    pan = panel(f"MP2_Coverts_{tag}", fold_pos, (-0.012, A), b_fn, N, mats['covert'], under=mats['under_cov'])
    tw = panel(f"MP2_Coverts_{tag}_sp", spread_pos, (-0.012, A), b_fn, U, mats['covert'])
    add_spread_key(pan, tw)
    parts.append(pan)

    # keep the visible folded wing outside the body: measure penetration beyond the shoulder
    worst = 0.0
    for ob in parts:
        is_panel = ob.name.startswith("MP2_Coverts")
        for v in ob.data.vertices:
            a = (v.co - P).dot(L)
            if a < 0.10:
                continue
            if is_panel and (v.co - P).dot(D) < 0.045:
                continue          # the panel's leading edge is meant to tuck under the back feathers
            pen = inside_body(v.co, prof)
            if pen > 0:
                worst = max(worst, pen * 0.11)
    if worst > 0:
        shift = N * (worst + 0.004)
        for ob in parts:
            for v in ob.data.vertices:
                v.co += shift
            basis = ob.data.shape_keys.key_blocks["Basis"]
            for kd in basis.data:
                kd.co += shift
    for ob in parts:
        set_group(ob, solid(f"Wing_{tag}"))
    return parts, worst


TAIL_BASE = Vector((0.0, -0.192, 0.240))
TAIL_DIR = Vector((0.0, -1.0, -0.075)).normalized()


def build_tail(mats):
    """12 graduated feathers; the 'Spread' key fans them in flight (black-white 'ladder')."""
    parts = []
    lengths = (1.10, 0.80, 0.64, 0.52, 0.42, 0.34)
    up = Vector((0, 0, 1))

    def geom(k, s, yaw_deg, lat, roll_deg):
        d = Matrix.Rotation(math.radians(s * yaw_deg), 3, 'Z') @ TAIL_DIR
        acr = d.cross(up).normalized() * -1
        acr = Matrix.Rotation(math.radians(-s * roll_deg), 3, d) @ acr
        nrm = acr.cross(d).normalized()
        if nrm.z < 0:
            nrm = -nrm
        root = TAIL_BASE + Vector((s * lat, 0.012 * k, -0.0046 * k))
        return root, d, acr, nrm

    for k, length in enumerate(lengths):
        for s in (-1, 1):
            mat = mats['tail_c'] if k == 0 else mats['tail_o']
            w = 0.050 if k == 0 else 0.046
            nl = 16 if k == 0 else 12
            cv = 0.035 if k == 0 else 0.02
            r, d, a, n = geom(k, s, 0.9 + 1.5 * k, 0.011 + 0.0068 * k, 2.0 + 3.0 * k)
            ob = feather(f"MP2_Tail_{k}_{'R' if s > 0 else 'L'}", r, d, a, n, length, w, mat,
                         uv_span=0.40, curve=cv, n_len=nl, thick=0.003)
            r, d, a, n = geom(k, s, 1.4 + 4.6 * k, 0.012 + 0.0105 * k, 1.0 + 1.5 * k)
            tw = feather("tw", r, d, a, n, length, w, mat, uv_span=0.40, curve=cv, n_len=nl, thick=0.003)
            add_spread_key(ob, tw)

            def wfn(co):
                t = (co - TAIL_BASE).dot(TAIL_DIR)
                w2 = float(sstep(0.36, 0.52, t))
                return {"Tail_1": 1 - w2, "Tail_2": w2}

            set_group(ob, wfn)
            parts.append(ob)
    return parts


# -----------------------------------------------------------------------------
# head details
# -----------------------------------------------------------------------------
def build_bill(mat):
    up_ctrl = [  # y, z, half-width, half-height  (upper mandible, culmen gently decurved, hooked)
        (0.268, 0.491, 0.026, 0.021),
        (0.300, 0.490, 0.021, 0.017),
        (0.333, 0.484, 0.015, 0.0125),
        (0.360, 0.474, 0.009, 0.008),
        (0.378, 0.462, 0.0045, 0.0045),
        (0.386, 0.452, 0.0015, 0.0018),
    ]
    lo_ctrl = [
        (0.268, 0.470, 0.022, 0.0105),
        (0.305, 0.468, 0.016, 0.0085),
        (0.340, 0.465, 0.010, 0.006),
        (0.366, 0.462, 0.0045, 0.0035),
        (0.376, 0.4605, 0.0012, 0.0012),
    ]
    out = []
    for nm, ctrl in (("MP2_BillUp", up_ctrl), ("MP2_BillLo", lo_ctrl)):
        S = catmull(ctrl, 3)
        # A bigger head carries a smaller bill than its scale alone would give.
        centers = [Vector((0, 0.268 + (r[0] - 0.268) * 0.80, 0.482 + (r[1] - 0.482) * 0.84)) for r in S]
        shapes = [(r[2] * 0.84, r[3] * 0.84, r[3] * 0.84) for r in S]
        ob = loft(nm, centers, shapes, 12, mat, cap0=True, cap1=True)
        subdivide(ob, 1)
        set_group(ob, solid("Head"))
        out.append(ob)
    return out


def build_eyes(mats, prof):
    parts = []
    for s in (-1, 1):
        tag = 'R' if s > 0 else 'L'
        y, z = 0.241, 0.500
        ys, S = prof
        zc = np.interp(y, ys, S[:, 1])
        rx = np.interp(y, ys, S[:, 2])
        rt = np.interp(y, ys, S[:, 3])
        x = rx * math.sqrt(max(0.0, 1 - ((z - zc) / rt) ** 2))
        surf = Vector((s * x, y, z))
        n = Vector((s * 1.0, 0.30, 0.12)).normalized()
        t1 = Vector((0, 0, 1)).cross(n).normalized()
        t2 = n.cross(t1).normalized()
        ax = (t1, t2, n)
        parts.append(ellipsoid(f"MP2_EyeBall_{tag}", surf - n * 0.0035, ax, (0.0158, 0.0158, 0.0085), mats['eyeball']))
        parts.append(ellipsoid(f"MP2_Iris_{tag}", surf + n * 0.0013, ax, (0.0128, 0.0128, 0.0050), mats['iris']))
        parts.append(ellipsoid(f"MP2_Pupil_{tag}", surf + n * 0.0040, ax, (0.0055, 0.0055, 0.0030), mats['pupil'], seg=12, rings=8))
        parts.append(ellipsoid(f"MP2_Catch_{tag}", surf + n * 0.0068 + t2 * 0.0045 + t1 * 0.0035 * s,
                               ax, (0.0019, 0.0019, 0.0012), mats['catch'], seg=8, rings=6))
    for ob in parts:
        set_group(ob, solid("Head"))
    return parts


# -----------------------------------------------------------------------------
# legs & perching feet
# -----------------------------------------------------------------------------
def toe_path(base, yaw, length, claw, forward, toe_r, steps=9):
    """Wrap a toe around the branch cylinder (axis along X, top at z=0, centre z=-R)."""
    R = BRANCH_R + toe_r * 0.85
    pts, radii = [], []
    sign = 1.0 if forward else -1.0
    phi0 = math.asin(max(-1.0, min(1.0, base.y / R)))
    total = length + claw
    for k in range(steps + 1):
        t = k / steps
        dist = t * total
        tight = 1.0 if dist <= length else 1.0 + 0.9 * (dist - length) / max(claw, 1e-4)
        phi = phi0 + sign * (min(dist, length) / R + max(0.0, dist - length) / R * tight)
        rr = R * (1.0 - 0.10 * max(0.0, dist - length) / max(claw, 1e-4))
        x = base.x + math.sin(yaw) * dist * 0.85
        pts.append((x, rr * math.sin(phi), -BRANCH_R + rr * math.cos(phi)))
        if dist <= length:
            radii.append(toe_r * (1.0 - 0.25 * dist / length))
        else:
            q = min(1.0, max(0.0, (dist - length) / claw))
            radii.append(max(0.0007, toe_r * 0.72 * (1.0 - q) ** 1.2))
    return pts, radii


def build_leg(s, mats):
    tag = 'R' if s > 0 else 'L'
    bone = f"Leg_{tag}"
    parts = []
    hip = Vector((s * 0.050, -0.020, 0.262))
    ankle = Vector((s * 0.050, -0.012, 0.150))
    foot = Vector((s * 0.050, 0.004, 0.010))
    # feathered tibia: starts deep inside the belly, slim, ends just below the ankle joint so the
    # red tarsus emerges from the feathering (no gap, no hanging "pods")
    th = tube(f"MP2_Thigh_{tag}", [hip, hip.lerp(ankle, 0.5), ankle + Vector((0, 0.001, -0.004))],
              [0.030, 0.021, 0.0125], mats['belly'], nseg=12)
    subdivide(th, 1)

    def wt(co):
        w_root = float(sstep(0.195, 0.235, co.z))
        return {"Root": w_root, bone: 1 - w_root}

    set_group(th, wt)
    parts.append(th)
    tar = tube(f"MP2_Tarsus_{tag}", [ankle + Vector((0, 0, 0.014)), ankle.lerp(foot, 0.5), foot],
               [0.0108, 0.0098, 0.0106], mats['red'], nseg=10)
    subdivide(tar, 1)
    set_group(tar, solid(bone))
    parts.append(tar)
    # anisodactyl toes: middle longest; hallux strong and backward
    toes = (
        (0.0, 0.070, 0.019, True, 0.0080),                  # middle
        (math.radians(-s * 21), 0.054, 0.016, True, 0.0072),  # inner
        (math.radians(s * 23), 0.058, 0.016, True, 0.0072),   # outer
        (math.radians(-s * 6), 0.050, 0.023, False, 0.0084),  # hallux
    )
    for ti, (yaw, length, claw, fwd, tr) in enumerate(toes):
        pts, rad = toe_path(foot, yaw, length, claw, fwd, tr)
        n_toe = sum(1 for k in range(len(pts)) if k / (len(pts) - 1) * (length + claw) <= length) + 1
        toe = tube(f"MP2_Toe_{tag}_{ti}", pts[:n_toe], rad[:n_toe], mats['red'], nseg=8, cap1=False)
        clw = tube(f"MP2_Claw_{tag}_{ti}", pts[n_toe - 2:], rad[n_toe - 2:], mats['claw'], nseg=8, cap0=False)
        for ob in (toe, clw):
            set_group(ob, solid(bone))
            parts.append(ob)
    # small knuckle where the toes meet
    kn = ellipsoid(f"MP2_Knuckle_{tag}", foot + Vector((0, 0.0, 0.001)), (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
                   (0.0125, 0.015, 0.010), mats['red'], seg=12, rings=8)
    set_group(kn, solid(bone))
    parts.append(kn)
    return parts


# -----------------------------------------------------------------------------
# rig, export, previews
# -----------------------------------------------------------------------------
BONES = [
    ("Root", (0, -0.05, 0.30), (0, 0.10, 0.38), None, False),
    ("Neck", (0, 0.10, 0.38), (0, 0.17, 0.45), "Root", True),
    ("Head", (0, 0.17, 0.45), (0, 0.29, 0.49), "Neck", True),
    ("Tail_1", (0, -0.20, 0.235), (0, -0.62, 0.205), "Root", False),
    ("Tail_2", (0, -0.62, 0.205), (0, -1.29, 0.155), "Tail_1", True),
    ("Wing_L", (-0.090, 0.105, 0.402), (-0.068, -0.40, 0.298), "Root", False),
    ("Wing_R", (0.090, 0.105, 0.402), (0.068, -0.40, 0.298), "Root", False),
    ("Leg_L", (-0.052, -0.015, 0.235), (-0.050, 0.004, 0.012), "Root", False),
    ("Leg_R", (0.052, -0.015, 0.235), (0.050, 0.004, 0.012), "Root", False),
]


def body_weights(co):
    y = co.y
    w_head = float(sstep(0.150, 0.195, y))
    w_neck = float(sstep(0.085, 0.130, y)) * (1 - w_head)
    w_root = max(0.0, 1 - w_head - w_neck)
    w_tail = float(sstep(-0.165, -0.205, y)) * 0.5
    out = {"Root": w_root * (1 - w_tail), "Neck": w_neck, "Head": w_head}
    if w_tail > 0:
        out["Tail_1"] = w_root * w_tail
    return out


def make_rig(mesh_ob):
    arm = bpy.data.armatures.new("TaiwanBlueMagpie_Rig")
    ao = link(bpy.data.objects.new("TaiwanBlueMagpie_Rig", arm))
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


def studio(scene):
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
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.90, 0.93, 0.88, 1.0)
    bg.inputs[1].default_value = 0.85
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
    return cam


def shoot(scene, cam, target, az, el, ortho, path, res):
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    cam.data.ortho_scale = ortho
    a, e = math.radians(az), math.radians(el)
    d = 6.0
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


def pose_flight(rig, mesh_ob, open_amount=1.0, lift=0.25, pitch=0.0):
    """Mimic glb-animals.js for the morph-target wing: the 'Spread' shape key opens the wing
    (folded -> spread modelled from flight photos); the Wing bones only flap (roll about the
    forward axis at the shoulder) and pitch slightly."""
    mesh_ob.data.shape_keys.key_blocks["Spread"].value = open_amount
    for tag, s in (("R", 1), ("L", -1)):
        pb = rig.pose.bones[f"Wing_{tag}"]
        rest = rig.data.bones[f"Wing_{tag}"].matrix_local.to_3x3()
        world = Matrix.Rotation(-s * lift, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'X')
        local = rest.inverted() @ world @ rest
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = local.to_quaternion()
    for tag in ("L", "R"):
        pb = rig.pose.bones[f"Leg_{tag}"]
        rest = rig.data.bones[f"Leg_{tag}"].matrix_local.to_3x3()
        local = rest.inverted() @ Matrix.Rotation(-1.15, 3, 'X') @ rest
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = local.to_quaternion()


def clear_pose(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
        pb.location = (0, 0, 0)


def build_magpie(review=True):
    global BONES
    reset_scene()
    scene = bpy.context.scene
    S_tmp = catmull(BODY_CTRL, 4)
    tex_body = body_texture(S_tmp[:, 0])
    mats = {
        'body': mat_basic("MP2_Body", image=tex_body, rough=0.70),
        'covert': mat_basic("MP2_Covert", color=C_COVERT, rough=0.66),
        'belly': mat_basic("MP2_Thigh", color=C_BELLY, rough=0.72),
        'flight': mat_basic("MP2_Flight", image=strip_texture("MP2_FlightTex", [(0.0, C_WING), (0.86, C_WHITE)]), rough=0.62),
        'tail_c': mat_basic("MP2_TailC", image=strip_texture("MP2_TailCTex", [(0.0, C_WING), (0.80, C_WHITE)]), rough=0.62),
        'tail_o': mat_basic("MP2_TailO", image=strip_texture("MP2_TailOTex", [(0.0, C_WING), (0.66, C_BLACK), (0.81, C_WHITE)]), rough=0.62),
        'red': mat_basic("MP2_Red", color=C_RED, rough=0.50, spec=0.35),
        'claw': mat_basic("MP2_Claw", color=C_CLAW, rough=0.45, spec=0.35),
        'eyeball': mat_basic("MP2_EyeRim", color="#0d0b0a", rough=0.35, spec=0.4),
        'iris': mat_basic("MP2_Iris", color=C_IRIS, rough=0.25, spec=0.5),
        'pupil': mat_basic("MP2_Pupil", color="#050404", rough=0.15, spec=0.6),
        'catch': mat_basic("MP2_Catch", color="#ffffff", rough=0.05, spec=0.2),
        'under': mat_basic("MP2_UnderFlight", image=strip_texture("MP2_UnderTex", [(0.0, C_UNDER), (0.86, C_WHITE)]), rough=0.66),
        'under_cov': mat_basic("MP2_UnderCovert", color=C_UNDER_COV, rough=0.70),
    }
    body, S = build_body(mats['body'])
    prof = body_profile(S)
    set_group(body, body_weights)
    parts = [body]
    parts += build_bill(mats['red'])
    parts += build_eyes(mats, prof)
    wing_shift = {}
    for s in (-1, 1):
        wp, worst = build_wing(s, mats, prof)
        wing_shift['R' if s > 0 else 'L'] = round(worst, 4)
        parts += wp
    parts += build_tail(mats)
    for s in (-1, 1):
        parts += build_leg(s, mats)

    BONES = stylize_bird(parts, BONES, {'Root': (1.22, 0.92, 1.12), 'Neck': (1.2, 0.8, 0.85), 'Head': (1.62, 1.42, 1.55), 'Tail': (1.35, 0.74, 1.0), 'Wing': (0.86, 0.92, 1.06), 'Leg': (1.35, 1.2, 0.82)}, tris=900, lift=1.12, vivid=1.12, floor='#1a2036', eye=1.05)
    for p in parts:
        ensure_spread_key(p)       # every part gets Basis + Spread so the join keeps the morph
    mesh_ob = join(parts, "TaiwanBlueMagpie")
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
    stats = {
        "verts": len(me.vertices), "tris": sum(len(p.vertices) - 2 for p in me.polygons),
        "materials": [m.name for m in me.materials], "wing_shift": wing_shift,
        "bbox_min": [round(min(v[i] for v in bb), 3) for i in range(3)],
        "bbox_max": [round(max(v[i] for v in bb), 3) for i in range(3)],
        "groups": sorted(g.name for g in mesh_ob.vertex_groups),
        "spread_verts": moved,
    }
    unweighted = sum(1 for v in me.vertices if not any(g.weight > 0 for g in v.groups))
    stats["unweighted_verts"] = unweighted

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, f"{STEM}.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODEL_DIR, f"{STEM}.glb"), export_format='GLB',
                              export_apply=False, export_skins=True, export_animations=False,
                              export_morph=True, export_morph_normal=True)

    # ---- previews (not saved into the .blend / glb) ----
    cam = studio(scene)
    if os.environ.get("QUICK"):
        return stats
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=3.0, depth=0.02, location=(0, 0, -0.08))
    ground = bpy.context.active_object
    ground.data.materials.append(mat_basic("Ground", color="#e3eadb", rough=0.95, spec=0.02))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=BRANCH_R, depth=0.9, location=(0, 0, -BRANCH_R),
                                        rotation=(0, math.radians(90), 0))
    branch = bpy.context.active_object
    branch.data.materials.append(mat_basic("Branch", color="#8e7457", rough=0.9, spec=0.05))
    for p in branch.data.polygons:
        p.use_smooth = True
    tgt = Vector((0, -0.30, 0.30))
    tiles = [shoot(scene, cam, tgt, az, el, 1.95, os.path.join(PREVIEW_DIR, f"_t{i}.png"), 320)
             for i, (az, el) in enumerate(((142, 16), (90, 10), (35, 18)))]
    save_sheet(tiles, os.path.join(PREVIEW_DIR, f"{STEM}_sheet.png"))
    if review:
        rv = [shoot(scene, cam, tgt, az, el, 1.85, os.path.join(PREVIEW_DIR, f"_r{i}.png"), 520)
              for i, (az, el) in enumerate(((142, 14), (90, 4), (200, 10), (0, 60)))]
        save_sheet(rv, os.path.join(PREVIEW_DIR, f"{STEM}_review_a.png"))
        head = Vector((0, 0.20, 0.40))
        feet = Vector((0, 0.01, 0.03))
        rb = [shoot(scene, cam, head, 120, 8, 0.62, os.path.join(PREVIEW_DIR, "_h0.png"), 520),
              shoot(scene, cam, feet, 70, 6, 0.36, os.path.join(PREVIEW_DIR, "_f0.png"), 520),
              shoot(scene, cam, feet, 160, 18, 0.36, os.path.join(PREVIEW_DIR, "_f1.png"), 520)]
        save_sheet(rb, os.path.join(PREVIEW_DIR, f"{STEM}_review_b.png"))
        branch.hide_render = True
        ground.hide_render = True
        ft = Vector((0, -0.25, 0.40))
        frames = []
        for i, (op, lf, az, el) in enumerate(((1.0, 0.30, 150, 30), (1.0, 0.10, 0, 89), (1.0, -0.15, 180, -25),
                                               (1.0, 0.55, 160, -12), (0.5, 0.20, 140, 25))):
            pose_flight(rig, mesh_ob, op, lf)
            bpy.context.view_layer.update()
            frames.append(shoot(scene, cam, ft, az, el, 2.1, os.path.join(PREVIEW_DIR, f"_k{i}.png"), 420))
        save_sheet(frames, os.path.join(PREVIEW_DIR, f"{STEM}_review_flight.png"))
        mesh_ob.data.shape_keys.key_blocks["Spread"].value = 0.0
        clear_pose(rig)
    return stats


if __name__ == "__main__":
    import json
    st = build_magpie(review="--no-review" not in sys.argv)
    print("MAGPIE_STATS " + json.dumps(st))
