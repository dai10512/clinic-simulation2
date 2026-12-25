# 家具の部品（角の丸い箱・管・円柱）。furniture.py と fixtures.py が使う。
# 座標は three.js の向き（y が上、+z が正面）で書き、Blender の向きへ直して置く。
import math

import bpy
from mathutils import Vector

COLORS = {
    'cloth': '#326863', 'metal': '#b2b8bc', 'frame': '#303b44', 'plastic': '#303b44',
    'pad': '#85989b', 'linen': '#fbfaf6', 'base': '#ffffff', 'oak': '#c2a486', 'side': '#ffffff',
    'white': '#ffffff', 'mint': '#9eaba8', 'teal': '#326863', 'tan': '#bb936a', 'body': '#afb2b1',
    'counter': '#f6f5f1', 'mirror': '#b8c2c6', 'screen': '#cdcfca', 'pale': '#d4d7d6', 'wicker': '#c4a589', 'weave': '#a37f62',
    'pot': '#fcf6ed', 'soil': '#675341', 'leaf0': '#48624a', 'leaf1': '#859361', 'leaf2': '#597754',
    'hem': '#918f86', 'curtain': '#d6d4cb', 'wheel': '#26292c',
    'paint': '#e9e7e2', 'window': '#1a2226', 'trim': '#1b1d1f', 'tire': '#232425', 'rim': '#b9bec2',
    'lamp': '#eef2f4', 'tail': '#a3221c', 'plate': '#f4f4ef',
}


def B(p):
    x, y, z = p
    return Vector((x, -z, y))


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    h = COLORS[name].lstrip('#')
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb]
    mat.diffuse_color = (*lin, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*lin, 1)
    bsdf.inputs['Roughness'].default_value = .3 if name == 'metal' else .9 if name in ('cloth', 'pad', 'curtain') else .5
    if name == 'metal':
        bsdf.inputs['Metallic'].default_value = .6
    return mat


PARTS = []


def meters(obj, size):
    """木目の UV を実寸（m）で入れ、どの面も長い辺に沿わせる。three 側の oak は実寸で模様を繰り返す。"""
    w, h, d = size
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
    for poly in obj.data.polygons:
        n = [abs(c) for c in poly.normal]
        # Blender の (x, y, z) は three の (幅, 奥行き, 高さ)。
        axis = n.index(max(n))
        a, b = ((1, 2), (0, 2), (0, 1))[axis]
        long = (w, d, h)
        if long[b] > long[a]:
            a, b = b, a
        for i in poly.loop_indices:
            co = obj.data.vertices[obj.data.loops[i].vertex_index].co
            uv.data[i].uv = (co[a], co[b])


def keep(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(material(mat))
    PARTS.append(obj)
    return obj


def apply_mods(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def rbox(center, size, bevel, mat, rx=0.0, ry=0.0, segments=3, subdiv=0, bend=0.0):
    """角を丸めた箱。size は three の (幅, 高さ, 奥行き)。bend は左右の端を後ろへ反らせる量。"""
    w, h, d = size
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)
    if bend:
        # 横に細かく切ってから、端ほど後ろ（three の -z、Blender の +y）へ下げる。
        mod = obj.modifiers.new('cut', 'SUBSURF')
        mod.subdivision_type = 'SIMPLE'
        mod.levels = 3
        apply_mods(obj)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
    if subdiv:
        mod = obj.modifiers.new('sub', 'SUBSURF')
        mod.levels = subdiv
    apply_mods(obj)
    if bend:
        for v in obj.data.vertices:
            t = v.co.x / (w / 2)
            v.co.y += bend * t * t
    if mat == 'oak':
        meters(obj, size)
    obj.rotation_euler = (rx, 0, ry)
    obj.location = B(center)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    return keep(obj, mat)


def tube(points, radius, mat, resolution=10):
    """three の座標の点を通る管。"""
    curve = bpy.data.curves.new('tube', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for p, q in zip(spline.points, points):
        p.co = (*B(q), 1)
    obj = bpy.data.objects.new('tube', curve)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.object
    return keep(obj, mat)


def bent(points, radius, mat, corner=.04):
    """角を丸めて曲げた管（椅子の脚や枠）。"""
    out = [Vector(points[0])]
    for i in range(1, len(points) - 1):
        a, b, c = Vector(points[i - 1]), Vector(points[i]), Vector(points[i + 1])
        p = b + (a - b).normalized() * min(corner, (a - b).length / 2)
        q = b + (c - b).normalized() * min(corner, (c - b).length / 2)
        for k in range(7):
            t = k / 6
            out.append((1 - t) ** 2 * p + 2 * (1 - t) * t * b + t * t * q)
    out.append(Vector(points[-1]))
    return tube([tuple(v) for v in out], radius, mat)


def cyl(center, radius, height, mat, axis='Y', vertices=24, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=height, vertices=vertices)
    obj = bpy.context.object
    if axis == 'X':
        obj.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Z':
        obj.rotation_euler = (math.pi / 2, 0, 0)
    obj.location = B(center)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        apply_mods(obj)
    return keep(obj, mat)


def finish(name):
    """ここまでに作った部品を1つにまとめ、家具の名前を付ける。"""
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    PARTS.clear()
    return obj
