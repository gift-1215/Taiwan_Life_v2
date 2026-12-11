"""Shared helper for fins / flukes: a thin sheet defined by a point function f(u, v)."""
import bmesh

from wildlife_kit import obj_from_bm


def sheet(name, fn, nu, nv, mat, thick=0.004, uv=True):
    """fn(u, v) -> Vector, u in [-1, 1] (across), v in [0, 1] (root -> free edge)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap") if uv else None
    grid = []
    for i in range(nv + 1):
        v = i / nv
        row = []
        for j in range(nu + 1):
            u = -1 + 2 * j / nu
            row.append(bm.verts.new(fn(u, v)))
        grid.append(row)
    for i in range(nv):
        for j in range(nu):
            f = bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            if uvl is not None:
                for lp, (a, b) in zip(f.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))):
                    lp[uvl].uv = (a / nu, b / nv)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if thick > 0:
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    return obj_from_bm(name, bm, mat)
