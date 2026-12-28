# Blender's part of making an animal. For each one it melts the volumes into a single skin (voxel remesh), rounds the
# joins, reduces it to a light mesh and unwraps it for painting.
#   python3 tools/animals/model.py <folder with *.recipe.json>      (needs the `bpy` package, or run inside Blender)
import json, sys, os, glob
import bpy, bmesh
import numpy as np
from mathutils import Vector

def select(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob

def folded(me):
    # How many cells of the sheet are claimed by two parts of the skin.
    n = 256; seen = np.zeros((n, n), np.uint8); uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2) * n
    for a, b, c in uv:
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        X, Y = np.meshgrid(np.arange(max(0, x0), min(n, x1)) + .5, np.arange(max(0, y0), min(n, y1)) + .5)
        if not X.size: continue
        u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        seen[max(0, y0):min(n, y1), max(0, x0):min(n, x1)] += (u > .02) & (v > .02) & (u + v < .98)
    return int((seen > 1).sum())

def unwrap(ob):
    # A flatter limit cuts more seams but cannot fold a patch over itself.
    best = None
    for limit in (1.22, 1.08, .96, .84, .72, .60):
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=limit, island_margin=.012, area_weight=.4, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
        count = folded(ob.data)
        if best is None or count < best[0]: best = (count, limit)
        if count == 0: return
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=best[1], island_margin=.012, area_weight=.4, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); print('folded', best)

def model(name, piece, ground):
    me = bpy.data.meshes.new(name); verts, faces = [], []
    for solid in piece['solids']:
        base = len(verts); verts += solid['verts']; faces += [[i + base for i in f] for f in solid['faces']]
    # The game's y is up; Blender's is z. The turn is undone on the way out.
    me.from_pydata([(x, -z, y) for x, y, z in verts], [], faces); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); select(ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    remesh = ob.modifiers.new('melt', 'REMESH'); remesh.mode = 'VOXEL'; remesh.voxel_size = piece['grain']; remesh.adaptivity = 0
    soft = ob.modifiers.new('round', 'CORRECTIVE_SMOOTH'); soft.factor = .5; soft.iterations = 8; soft.smooth_type = 'LENGTH_WEIGHTED'; soft.use_only_smooth = True
    for m in ('melt', 'round'): bpy.ops.object.modifier_apply(modifier=m)
    if len(ob.data.vertices) > piece['points']:
        light = ob.modifiers.new('light', 'DECIMATE'); light.ratio = piece['points'] / len(ob.data.vertices); light.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='light')
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    unwrap(ob)
    ob.data.shade_smooth()
    return ob

folder = sys.argv[-1]
for path in sorted(glob.glob(os.path.join(folder, '*.recipe.json'))):
    out = path.replace('.recipe.json', '.model.json')
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(path): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    recipe = json.load(open(path)); result = {}
    for name, piece in recipe['pieces'].items():
        ob = model(name, piece, recipe['ground']); me = ob.data; uv = me.uv_layers.active.data
        result[name] = {'verts': [[v.co.x, v.co.z, -v.co.y] for v in me.vertices], 'faces': [list(p.vertices) for p in me.polygons], 'uv': [[[uv[i].uv.x, uv[i].uv.y] for i in p.loop_indices] for p in me.polygons]}
    json.dump(result, open(out, 'w')); print(os.path.basename(path).split('.')[0], {k: len(v['verts']) for k, v in result.items()}, flush=True)
