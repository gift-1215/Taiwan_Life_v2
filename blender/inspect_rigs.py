"""Dump bones / bbox / materials of every animal .blend (read-only)."""
import bpy, json, os, sys
D = os.path.dirname(os.path.abspath(__file__))
out = {}
for stem in ["leopardcat", "bear", "muntjac", "civet", "pangolin", "hare", "frog", "turtle", "salmon", "whale"]:
    bpy.ops.wm.open_mainfile(filepath=os.path.join(D, f"{stem}.blend"))
    info = {"bones": [], "meshes": []}
    for ob in bpy.data.objects:
        if ob.type == 'ARMATURE':
            for b in ob.data.bones:
                info["bones"].append([b.name, [round(c, 3) for c in b.head_local], [round(c, 3) for c in b.tail_local],
                                      b.parent.name if b.parent else None])
        elif ob.type == 'MESH':
            bb = [ob.matrix_world @ __import__('mathutils').Vector(c) for c in ob.bound_box]
            info["meshes"].append({"name": ob.name, "tris": sum(len(p.vertices) - 2 for p in ob.data.polygons),
                                   "min": [round(min(v[i] for v in bb), 3) for i in range(3)],
                                   "max": [round(max(v[i] for v in bb), 3) for i in range(3)],
                                   "mats": [m.name for m in ob.data.materials]})
    out[stem] = info
with open("/tmp/tl_rigs.json", "w") as f:
    json.dump(out, f)
print("RIGS_DONE")
