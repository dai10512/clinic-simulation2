# 部屋の家具（椅子・医師の椅子・ベッド・待合の長椅子・カーテン）を Blender で作り、glb に書き出す。
# 使い方: blender -b --factory-startup --python scripts/blender/furniture.py -- <出力.glb> [見本.png]
#
# 寸法と原点は src/presentation/scene/furniture.ts・rooms.ts・equipment.ts の組み立てに合わせる。
# 座標は three.js の向き（y が上、+z が家具の正面）で書き、Blender の向きへ直して置く。
# 材質の名前は役割（cloth・metal・frame など）で、色は three.js 側で置き場所ごとに入れる。
import math
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else 'furniture.glb'
PREVIEW = ARGS[1] if len(ARGS) > 1 else None

COLORS = {
    'cloth': '#326863', 'metal': '#b2b8bc', 'frame': '#303b44', 'plastic': '#303b44',
    'pad': '#85989b', 'linen': '#fbfaf6', 'base': '#ffffff', 'oak': '#c2a486', 'side': '#ffffff',
    'hem': '#918f86', 'curtain': '#d6d4cb', 'wheel': '#26292c',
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


# ---- 家具 ----

def chair():
    """患者の椅子。ローカルの +z が正面。"""
    rbox((0, .452, .006), (.5, .085, .47), .036, 'cloth', subdiv=1)
    rbox((0, .402, .006), (.47, .022, .44), .008, 'frame')
    rbox((0, .77, -.236), (.49, .36, .06), .028, 'cloth', rx=-.11, subdiv=1, bend=.035)
    rbox((0, .77, -.27), (.43, .3, .012), .005, 'frame', rx=-.11, bend=.03)
    for s in (-1, 1):
        # 前脚から座面の下を通り、背もたれを支える1本の管。
        bent([(s * .2, 0, .2), (s * .2, .39, .2), (s * .2, .39, -.19), (s * .2, .62, -.215), (s * .19, .93, -.25)], .013, 'metal', .05)
        bent([(s * .21, 0, -.21), (s * .2, .38, -.185)], .013, 'metal')
        for z in (.2, -.21):
            cyl((s * (.2 if z > 0 else .21), .006, z), .016, .012, 'wheel')
    bent([(-.2, .17, .2), (.2, .17, .2)], .008, 'metal')
    return finish('chair')


def office_chair():
    """医師の椅子。五本脚とキャスター、肘掛け付き。"""
    # 座面は前の縁を下げ、腿が当たらない形にする。
    seat = rbox((0, .455, .004), (.51, .095, .48), .04, 'cloth', subdiv=1)
    for v in seat.data.vertices:
        front = max(0, -v.co.y - .14) / .1
        v.co.z -= .03 * min(1, front) ** 2
    rbox((0, .395, 0), (.42, .035, .38), .01, 'plastic')
    rbox((0, .79, -.25), (.48, .43, .075), .034, 'cloth', rx=-.11, subdiv=1, bend=.045)
    rbox((0, .79, -.282), (.42, .38, .016), .006, 'plastic', rx=-.11, bend=.04)
    bent([(0, .385, -.12), (0, .44, -.26), (0, .6, -.29)], .022, 'plastic', .06)
    cyl((0, .27, 0), .03, .23, 'metal')
    cyl((0, .17, 0), .042, .12, 'plastic')
    for i in range(5):
        a = i * math.pi * .4
        ex, ez = math.sin(a) * .27, math.cos(a) * .27
        bent([(0, .1, 0), (ex * .9, .085, ez * .9), (ex, .07, ez)], .02, 'plastic', .05)
        cyl((ex, .033, ez), .032, .028, 'wheel', axis='X')
        cyl((ex, .065, ez), .009, .03, 'metal')
    cyl((0, .1, 0), .055, .04, 'plastic', bevel=.01)
    for s in (-1, 1):
        bent([(s * .2, .41, -.03), (s * .263, .45, -.02), (s * .263, .64, .0)], .014, 'metal', .04)
        rbox((s * .263, .66, .012), (.067, .04, .3), .018, 'plastic', subdiv=1)
    return finish('office_chair')


def bed():
    """診察台。マットは pad、枕と足元の掛け布は linen。"""
    for dx in (-.325, .325):
        for dz in (-.86, .86):
            bent([(dx, .045, dz), (dx, .52, dz)], .022, 'metal')
            cyl((dx, .028, dz), .034, .05, 'wheel', bevel=.008)
    for dz in (-.86, .86):
        bent([(-.325, .5, dz), (.325, .5, dz)], .018, 'metal')
    for dx in (-.325, .325):
        bent([(dx, .5, -.86), (dx, .5, .86)], .018, 'metal')
        bent([(dx, .14, -.86), (dx, .14, .86)], .012, 'metal')
    rbox((0, .555, 0), (.78, .07, 1.98), .02, 'base')
    rbox((0, .676, 0), (.84, .15, 2.05), .05, 'pad', segments=4, subdiv=1)
    pillow = rbox((0, .805, -.744), (.58, .1, .38), .045, 'linen', segments=4, subdiv=2)
    for v in pillow.data.vertices:
        # 中央をくぼませ、縁をふくらませる。
        rx, ry = v.co.x / .29, (v.co.y + .744) / .19
        v.co.z -= .02 * max(0, 1 - rx * rx - ry * ry) * (1 if v.co.z > .8 else 0)
    # 足元の掛け布。上は平らで、両脇は少し垂れる。
    rbox((0, .762, .615), (.86, .03, .47), .012, 'linen', subdiv=1)
    for s in (-1, 1):
        rbox((s * .43, .69, .615), (.016, .16, .47), .006, 'linen', subdiv=1)
    return finish('bed')


def bench():
    """待合の長椅子（4 人掛け）。座面ごとに分かれたクッション。"""
    spacing = .607
    for x in (-1, 1):
        for dz in (-.212, .212):
            bent([(x, 0, dz), (x, .31, dz)], .024, 'metal')
            cyl((x, .008, dz), .03, .016, 'wheel')
        bent([(x, .1, -.212), (x, .1, .212)], .012, 'metal')
    bent([(-1, .1, 0), (1, .1, 0)], .014, 'metal')
    rbox((0, .359, 0), (2.491, .09, .58), .012, 'oak')
    for i in range(4):
        x = (i - 1.5) * spacing
        rbox((x, .47, .005), (.585, .13, .57), .05, 'cloth', segments=4, subdiv=1)
        rbox((x, .735, -.257), (.585, .55, .11), .045, 'cloth', rx=-.12, segments=4, subdiv=1)
    rbox((0, .73, -.33), (2.45, .5, .04), .015, 'side', rx=-.12)
    for x in (-1.225, 1.225):
        rbox((x, .5, 0), (.045, .29, .47), .012, 'side')
        rbox((x, .667, 0), (.075, .045, .54), .018, 'oak')
    return finish('bench')


def curtain():
    """カーテンの布1枚（ひだ 8 つ、幅 .864）。原点は左端の床。x の正の向きへ伸びる。"""
    folds, step = 8, .108
    width = folds * step
    nx = folds * 12
    rows = [.17, .21, .25, .7, 1.2, 1.7, 2.2, 2.31, 2.37]
    verts, faces, mats = [], [], []
    for y in rows:
        for i in range(nx + 1):
            x = width * i / nx
            # ひだは上で深く、下で少し開いてゆるむ。
            amp = .026 + .006 * (1 - (y - .17) / 2.2)
            z = amp * math.sin(2 * math.pi * x / step)
            verts.append(B((x, y, z)))
    for j in range(len(rows) - 1):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
            mats.append(1 if j in (0, 1, 7) else 0)
    mesh = bpy.data.meshes.new('curtain')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material('curtain'))
    mesh.materials.append(material('hem'))
    for p, m in zip(mesh.polygons, mats):
        p.material_index = m
    obj = bpy.data.objects.new('curtain', mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new('thick', 'SOLIDIFY')
    mod.thickness = .006
    mod.offset = 0
    apply_mods(obj)
    PARTS.append(obj)
    for i in range(folds):
        x = (i + .5) * step
        bent([(x - step / 4, 2.38, 0), (x, 2.43, 0), (x, 2.6, 0)], .004, 'metal', .03)
        cyl((x, 2.62, 0), .009, .03, 'metal')
    return finish('curtain')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = [chair(), office_chair(), bed(), bench(), curtain()]
    for o in objs:
        print('asset', o.name, len(o.data.vertices), 'verts', [m.name for m in o.data.materials])
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True,
                              export_materials='EXPORT', export_yup=True, export_texcoords=True,
                              export_normals=True, export_animations=False)
    print('wrote', OUT)
    if PREVIEW:
        preview(objs)


def preview(objs):
    scene = bpy.context.scene
    spots = {'chair': (-1.6, 0, 0), 'office_chair': (-.9, 0, 0), 'bed': (.1, 0, 0),
             'bench': (0, 0, 2.0), 'curtain': (1.0, 0, -.6)}
    for o in objs:
        o.location = B(spots[o.name])
    bpy.ops.mesh.primitive_plane_add(size=12)
    floor = bpy.context.object
    floor.data.materials.append(material('linen'))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 32
    scene.collection.objects.link(cam)
    cam.location = (1.6, -4.6, 2.2)
    cam.rotation_euler = (Vector((-.2, -.6, .5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (math.radians(45), 0, math.radians(35))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.8, .8, .78, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .6
    scene.world = world
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print('preview', PREVIEW)


main()
