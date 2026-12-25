"""
Cartoon pass shared by every animal: young proportions, few flat colours, visible facets.

It runs on a finished species model, after its parts are joined and weighted and before the rig is
made, so each build script keeps describing the real animal (markings, ears, tail, horns) and this file
alone decides how far the shape is simplified.  Joints move together with the mesh, so every pose in
src/glb-animals.js still bends the right place.
"""
import math

import bpy
import numpy as np
from mathutils import Vector as V

EYE_PARTS = ("_eyerim", "_iris", "_pupil", "_catch")
# Small parts with a shape of their own keep it: thinning them out only leaves splinters.
SMALL_PARTS = ("_ear", "_claw", "_hoof", "_antler", "_pedicel", "_disk", "_toe", "_web", "_nose", "_fin", "_eartop")


def _smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Shape:
    """Where every point of the real animal goes in the cartoon one, bone by bone."""

    def __init__(self, spec, head=1.4, leg=0.72, leg_thick=1.3, width=1.12, height=1.06, length=0.95, neck=0.85, neck_thick=1.1, muzzle=0.9, head_up=0.0):
        self.bones = {n: (V(h), V(t), p) for n, h, t, p, _ in spec}
        self.head_scale, self.leg, self.leg_thick = head, leg, leg_thick
        self.width, self.height, self.length, self.neck_scale, self.neck_thick = width, height, length, neck, neck_thick
        low = {n.lower(): n for n in self.bones}
        self.muzzle, self.head_up = muzzle, head_up
        self.legs = [n for n in self.bones if n.lower().startswith(("leg", "paw"))]
        self.hip = max((self.bones[n][0].z for n in self.legs), default=0.0)
        self.drop = self.hip * (1 - leg)
        self.neck_name, self.head_name = low.get("neck"), low.get("head")

    def body(self, p):
        return V((p.x * self.width, p.y * self.length, (p.z - self.hip) * self.height + self.hip - self.drop))

    def neck(self, p):
        j = self.bones[self.neck_name][0]
        d = p - j
        return self.body(j) + V((d.x * self.neck_thick, d.y * self.neck_scale, d.z * self.neck_scale))

    def head(self, p):
        j = self.bones[self.head_name][0]
        base = self.neck(j) if self.neck_name else self.body(j)
        d = (p - j) * self.head_scale
        # A shorter face is what makes a young animal's head look round.
        return base + V((d.x, d.y * self.muzzle, d.z + self.head_up))

    def leg_axis(self, name, z):
        """Centre of this leg at height z, following upper and lower bone."""
        name = name.replace("paw_F", "leg_F_lower").replace("paw_B", "leg_B_lower")
        side = name.replace("lower", "upper"), name.replace("upper", "lower")
        pts = []
        for n in side:
            if n in self.bones:
                pts += [self.bones[n][0], self.bones[n][1]]
        pts.sort(key=lambda q: -q.z)
        if z >= pts[0].z:
            return pts[0]
        for a, b in zip(pts, pts[1:]):
            if b.z <= z <= a.z and a.z - b.z > 1e-6:
                return a.lerp(b, (a.z - z) / (a.z - b.z))
        return pts[-1]

    def limb(self, name, p):
        c = self.leg_axis(name, p.z)
        k = self.leg_thick
        # The thigh already sits in the body; it only follows the body's own width.
        k = 1 + (k - 1) * _smooth(self.hip * 1.05, self.hip * 0.7, p.z)
        base = V((c.x * self.width, c.y * self.length, 0))
        return V((base.x + (p.x - c.x) * k, base.y + (p.y - c.y) * k, p.z * self.leg))

    def at(self, bone, p):
        if self.head_name and bone == self.head_name:
            return self.head(p)
        if self.neck_name and bone == self.neck_name:
            return self.neck(p)
        if bone in self.legs:
            return self.limb(bone, p)
        parent = self.bones[bone][2] if bone in self.bones else None
        if self.head_name and parent == self.head_name:
            return self.head(p)
        return self.body(p)


def _material_vertices(me, words):
    slots = {i for i, m in enumerate(me.materials) if m and any(w in m.name.lower() for w in words)}
    return {v for poly in me.polygons if poly.material_index in slots for v in poly.vertices}


def _grow_eyes(me, scale, muzzle=1.0):
    """Bigger eyes, and round again after the face was made shorter."""
    eyes = _material_vertices(me, EYE_PARTS)
    for side in (-1, 1):
        ids = [i for i in eyes if me.vertices[i].co.x * side > 0]
        if not ids:
            continue
        c = sum((me.vertices[i].co for i in ids), V((0, 0, 0))) / len(ids)
        for i in ids:
            d = (me.vertices[i].co - c) * scale
            me.vertices[i].co = c + V((d.x, d.y / muzzle, d.z))
    return eyes


def _grade(me, lift, vivid, floor=None, done=None):
    """Brighter, cleaner coat colours: raise the mid tones and the saturation, leave black and white alone."""
    def tone(c):
        c = np.clip(np.power(np.clip(c, 0, 1), 1 / lift), 0, 1)
        grey = c.mean(axis=-1, keepdims=True)
        c = np.clip(grey + (c - grey) * vivid, 0, 1)
        # Black fur drawn as pure black hides the shape; `floor` is the darkest colour allowed.
        return c if floor is None else np.array(floor) + c * (1 - np.array(floor))
    done = set() if done is None else done
    for m in me.materials:
        if not m or any(w in m.name.lower() for w in EYE_PARTS):
            continue
        socket = m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"]
        if socket.is_linked:
            image = socket.links[0].from_node.image
            if image.name in done:
                continue
            done.add(image.name)
            px = np.array(image.pixels[:], dtype=np.float32).reshape(-1, 4)
            px[:, :3] = tone(px[:, :3])
            image.pixels[:] = px.ravel().tolist()
            image.update()
            image.pack()
        elif m.name not in done:
            done.add(m.name)
            c = np.array(socket.default_value[:3])
            socket.default_value = (*(np.power(tone(np.power(c, 1 / 2.2)), 2.2)), 1.0)


def _blend_joint(me, names, at, radius, rounds=10):
    """Smooth the skin where two parts that were scaled differently meet, so no collar or step is left."""
    links = {}
    for e in me.edges:
        a, b = e.vertices
        links.setdefault(a, []).append(b)
        links.setdefault(b, []).append(a)
    amount = {}
    for v in me.vertices:
        if not any(names[g.group].lower() in ("neck", "chest", "head") for g in v.groups if g.weight > .05):
            continue
        near = 1 - (v.co - at).length / radius
        if near > 0 and len(links.get(v.index, ())) > 2:
            amount[v.index] = min(1.0, near * 1.6) * .6
    for _ in range(rounds):
        moved = {i: sum((me.vertices[n].co for n in links[i]), V((0, 0, 0))) / len(links[i]) for i in amount}
        for i, k in amount.items():
            me.vertices[i].co = me.vertices[i].co.lerp(moved[i], k)


def stylize(ob, spec, eye=1.25, tris=2400, lift=1.0, vivid=1.0, join=0.0, floor=None, **proportions):
    """Reshape the joined mesh in place and return the bone table that fits it."""
    me = ob.data
    if lift != 1 or vivid != 1 or floor:
        _grade(me, lift, vivid, floor and [int(floor[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    shape = Shape(spec, **proportions)
    names = {g.index: g.name for g in ob.vertex_groups}
    eyes = _material_vertices(me, EYE_PARTS)
    for v in me.vertices:
        total, moved = 0.0, V((0, 0, 0))
        for g in v.groups:
            moved += shape.at(names[g.group], v.co.copy()) * g.weight
            total += g.weight
        if total > 0:
            v.co = moved / total
    if shape.neck_name and join:
        _blend_joint(me, names, shape.body(shape.bones[shape.neck_name][0]), join)
    _grow_eyes(me, eye, shape.muzzle if shape.head_name else 1.0)
    me.update()

    # Fewer, larger facets everywhere except the eyes.
    count = sum(len(p.vertices) - 2 for p in me.polygons)
    if count > tris:
        keep = ob.vertex_groups.new(name="_soft")
        fixed = eyes | _material_vertices(me, SMALL_PARTS)
        keep.add([i for i in range(len(me.vertices)) if i not in fixed], 1.0, 'REPLACE')
        mod = ob.modifiers.new("Facets", 'DECIMATE')
        slots = {i for i, m in enumerate(me.materials) if m and any(w in m.name.lower() for w in EYE_PARTS + SMALL_PARTS)}
        small = sum(len(p.vertices) - 2 for p in me.polygons if p.material_index in slots)
        mod.ratio = min(1.0, (tris * 0.62 + small) / count)
        mod.vertex_group = "_soft"
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        ob.vertex_groups.remove(ob.vertex_groups["_soft"])
        me = ob.data
    slots = {i for i, m in enumerate(me.materials) if m and any(w in m.name.lower() for w in EYE_PARTS)}
    for p in me.polygons:
        p.use_smooth = p.material_index in slots
    me.update()

    table = []
    for n, h, t, parent, conn in spec:
        if n in shape.legs:
            hh, tt = shape.limb(n, V(h)), shape.limb(n, V(t))
        elif n == shape.head_name:
            hh, tt = shape.head(V(h)), shape.head(V(t))
        elif n == shape.neck_name:
            hh, tt = shape.neck(V(h)), shape.neck(V(t))
        else:
            hh, tt = shape.at(n, V(h)), shape.at(n, V(t))
            nxt = [c for c, ch, _, cp, cc in spec if cp == n and cc]
            if nxt and n not in shape.legs:
                child = next(s for s in spec if s[0] == nxt[0])
                if (V(child[1]) - V(t)).length < 1e-4:
                    tt = shape.body(V(t))
        table.append((n, tuple(hh), tuple(tt), parent, conn))
    return table


def stylize_bird(parts, spec, scales, tris=900, lift=1.0, vivid=1.0, floor=None, eye=1.0):
    """The same pass for birds, whose folded and spread wings are two stored shapes of one mesh.

    Every bone has a scale (x, y, z) that applies around its own joint, so a bigger head still sits on
    the neck and the wings keep fitting the body in both shapes.  Runs before the parts are joined.
    """
    bones = {n: (V(h), V(t), p) for n, h, t, p, _ in spec}
    size = {n: V(scales.get(n) or scales.get(n.split("_")[0]) or scales["Root"]) for n in bones}
    joints = {}

    def joint(n):
        if n not in joints:
            h, _, parent = bones[n]
            joints[n] = move(parent, h) if parent else h.copy()
        return joints[n]

    def move(n, p):
        h, k = bones[n][0], size[n]
        return joint(n) + V(((p.x - h.x) * k.x, (p.y - h.y) * k.y, (p.z - h.z) * k.z))

    def settle(p):
        return V((p.x, p.y, p.z + rise))

    rise = 0.0
    feet = [n for n in bones if n.lower().startswith(("leg", "foot"))]
    rise = min(bones[n][1].z for n in feet) - min(move(n, bones[n][1]).z for n in feet)
    done, colour = set(), floor and [int(floor[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    for ob in parts:
        me = ob.data
        _grade(me, lift, vivid, colour, done)
        names = {g.index: g.name for g in ob.vertex_groups}

        def to(v, co):
            total = sum(g.weight for g in v.groups)
            return settle(sum((move(names[g.group], co) * g.weight for g in v.groups), V((0, 0, 0))) / total) if total else settle(co)

        if me.shape_keys:
            for key in me.shape_keys.key_blocks:
                for v, kd in zip(me.vertices, key.data):
                    kd.co = to(v, kd.co.copy())
        for v in me.vertices:
            v.co = to(v, v.co.copy())
        me.update()
        count = sum(len(p.vertices) - 2 for p in me.polygons)
        if not me.shape_keys and count > tris:
            mod = ob.modifiers.new("Facets", 'DECIMATE')
            mod.ratio = tris / count
            mod.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier=mod.name)
            me = ob.data
        round_parts = {i for i, m in enumerate(me.materials) if m and any(w in m.name.lower() for w in ("eye", "iris", "pupil", "catch"))}
        for p in me.polygons:
            p.use_smooth = p.material_index in round_parts
        me.update()
    # Folded wings lie on the back: draw them in to the body they were built a little away from.
    from mathutils.bvhtree import BVHTree
    trunk = parts[0].data
    skin = BVHTree.FromPolygons([v.co.copy() for v in trunk.vertices], [tuple(p.vertices) for p in trunk.polygons])

    def lay(p, top, under):
        """A folded feather rests at its own height above the skin; its lower side is hidden inside the body."""
        q, n, _, far = skin.find_nearest(p)
        above = (p - q).dot(n) > 0
        out = (p - q).normalized() if above and far > 1e-6 else n
        height = far if above else -far
        rest = -.012 if under else max(top * .35, min(height, top))
        return p.lerp(q + out * rest, 1 - _smooth(.05, .17, max(0.0, height)))

    # Lowest first: the long wing feathers, the shorter ones over them, and the smooth shoulder cover on top.
    for ob in parts:
        if not any(g.name.startswith("Wing") for g in ob.vertex_groups):
            continue
        me = ob.data
        order = ob.name.split("_")[-1]
        order = int(order) if order.isdigit() else 0
        top = .024 if "Covert" in ob.name else (.012 if "_Sec_" in ob.name else .004) + .0009 * order
        lower = {i for f in me.polygons if f.material_index == 1 for i in f.vertices}
        if me.shape_keys:
            for i, kd in enumerate(me.shape_keys.key_blocks["Basis"].data):
                kd.co = lay(kd.co.copy(), top, i in lower)
        for v in me.vertices:
            v.co = lay(v.co.copy(), top, v.index in lower)
        me.update()
    eyes = [ob for ob in parts if ob.data.materials and any(w in (ob.data.materials[0].name or "").lower() for w in ("eye", "iris", "pupil", "catch"))]
    if eye != 1:
        for side in (-1, 1):
            group = [ob for ob in eyes if sum(v.co.x for v in ob.data.vertices) * side > 0]
            points = [v for ob in group for v in ob.data.vertices]
            if not points:
                continue
            c = sum((v.co for v in points), V((0, 0, 0))) / len(points)
            for v in points:
                v.co = c + (v.co - c) * eye
    return [(n, tuple(settle(joint(n))), tuple(settle(move(n, bones[n][1]))), parent, conn) for n, _, _, parent, conn in spec]
