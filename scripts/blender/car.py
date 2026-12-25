# 駐車場の車（小さめの5ドア）。前後に並べた断面をなめらかにつなぎ、窓・灯火・ドアのすき間は、その面から切り出して重ねる。
# 座標は three.js の向き（y が上、+z が車の前）。特定の車種には似せない。
import math

import bpy
from mathutils import Vector

from parts import B, PARTS, apply_mods, cyl, finish, material, rbox, tube

# 断面：前後の位置、幅の半分、屋根（ボンネット）の高さ、床の高さ、屋根の幅の半分（0 はボンネットや荷室の下）
SECTIONS = [
    (2.03, .58, .60, .32, 0), (2.0, .72, .67, .25, 0), (1.86, .81, .755, .2, 0), (1.5, .85, .865, .18, 0),
    (1.08, .86, .945, .18, 0), (.98, .86, .97, .18, 0), (.28, .862, 1.40, .18, .61), (-.15, .862, 1.49, .18, .63),
    (-.85, .862, 1.495, .18, .63), (-1.45, .855, 1.44, .18, .61), (-1.72, .845, 1.375, .19, .585),
    (-1.93, .825, .98, .21, 0), (-2.0, .78, .80, .25, 0), (-2.03, .66, .66, .32, 0),
]


def ring(z, w, top, low, roof):
    if roof:
        side = [(.985 * w, .90), (.955 * w, .955), (roof + .035, top - .085), (roof * .86, top - .018), (roof * .45, top + .004)]
    else:
        side = [(.985 * w, top - .13), (.955 * w, top - .055), (.84 * w, top - .015), (.6 * w, top), (.3 * w, top + .012)]
    right = [(.5 * w, low), (.93 * w, low), (w * .985, low + .1), (w, (low + top * .62) / 1.7 if not roof else .58)] + side
    points = [(0, low)] + right + [(0, top + (.01 if roof else .017))] + [(-x, y) for x, y in reversed(right)]
    return [B((x, y, z)) for x, y in points]


def shell():
    rings = [ring(*s) for s in SECTIONS]
    n = len(rings[0])
    verts = [v for r in rings for v in r]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
             for i in range(len(rings) - 1) for j in range(n)]
    faces += [tuple(reversed(range(n))), tuple((len(rings) - 1) * n + j for j in range(n))]
    me = bpy.data.meshes.new('shell')
    me.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('shell', me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = obj.modifiers.new('sub', 'SUBSURF')
    mod.levels = 2
    apply_mods(obj)
    me.materials.append(material('paint'))
    return obj


def prism(outline, axis, near, far):
    """横（x 軸）か前後（z 軸）から見た輪郭を、near から far まで伸ばした柱。"""
    put = (lambda a, b, t: B((t, b, a))) if axis == 'x' else (lambda a, b, t: B((a, b, t)))
    n = len(outline)
    verts = [put(a, b, t) for t in (near, far) for a, b in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me = bpy.data.meshes.new('cut')
    me.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('cut', me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.materials.append(material('trim'))
    return obj


def cut(obj, tool, how):
    mod = obj.modifiers.new('cut', 'BOOLEAN')
    mod.operation = how
    mod.solver = 'EXACT'
    mod.material_mode = 'TRANSFER'
    mod.object = tool
    apply_mods(obj)
    bpy.data.objects.remove(tool)


def patch(body, outline, axis, near, far, mat, out):
    """body の面を輪郭どおりに切り出し、out だけ浮かせて重ねる。"""
    obj = body.copy()
    obj.data = body.data.copy()
    bpy.context.scene.collection.objects.link(obj)
    cut(obj, prism(outline, axis, near, far), 'INTERSECT')
    me = obj.data
    skin = [i for i, m in enumerate(me.materials) if m and m.name == 'paint']
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in skin], context='FACES')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * out
    # 縁を内側へ折り、浮いて見えないようにする。
    edges = [e for e in bm.edges if e.is_boundary]
    made = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
    for v in [g for g in made if isinstance(g, bmesh.types.BMVert)]:
        v.co -= v.normal * (out + .004)
    for f in bm.faces:
        f.material_index = 0
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(material(mat))
    PARTS.append(obj)


def rounded(points, r=.03, steps=4):
    out = []
    n = len(points)
    for i in range(n):
        a, b, c = (Vector((*points[(i + k) % n], 0)) for k in (-1, 0, 1))
        p = b + (a - b).normalized() * min(r, (a - b).length / 2.1)
        q = b + (c - b).normalized() * min(r, (c - b).length / 2.1)
        for k in range(steps + 1):
            t = k / steps
            v = (1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q
            out.append((v.x, v.y))
    return out


def line(points, width=.006):
    """折れ線に沿う細い帯の輪郭。"""
    left, right = [], []
    for i, p in enumerate(points):
        a = Vector(points[max(i - 1, 0)])
        b = Vector(points[min(i + 1, len(points) - 1)])
        d = (b - a).normalized()
        left.append((p[0] - d.y * width / 2, p[1] + d.x * width / 2))
        right.append((p[0] + d.y * width / 2, p[1] - d.x * width / 2))
    return left + right[::-1]


def wheel(s, z):
    x = s * .765
    cyl((x, .305, z), .305, .2, 'tire', axis='X', vertices=48, bevel=.035)
    cyl((x + s * .096, .305, z), .213, .012, 'rim', axis='X', vertices=40, bevel=.003)
    cyl((x + s * .099, .305, z), .192, .012, 'trim', axis='X', vertices=40)
    for i in range(10):
        a = i * math.tau / 10 + .1
        dx = .02 if i % 2 else -.02
        p = [(x + s * .106, .305 + math.sin(a + dx) * r, z + math.cos(a + dx) * r) for r in (.03, .2)]
        tube(p, .0125, 'rim')
    cyl((x + s * .106, .305, z), .034, .02, 'rim', axis='X', vertices=24, bevel=.004)


def car():
    body = shell()
    whole = body.copy()
    whole.data = body.data.copy()
    for s in (-1, 1):
        for z in (1.27, -1.25):
            arch = [(z + .355 * math.cos(a), .305 + .355 * math.sin(a)) for a in (i * math.tau / 48 for i in range(48))]
            cut(body, prism(arch, 'x', s * .56, s * 1.1), 'DIFFERENCE')
            wheel(s, z)
            # タイヤの周りの黒い縁
            rim = [(z + r * math.cos(a), .305 + r * math.sin(a))
                   for r, turn in ((.385, 1), (.352, -1)) for a in (math.pi * (.5 - turn * (.5 - i / 24)) for i in range(25))]
            patch(whole, rim, 'x', s * .5, s * 1.1, 'trim', .006)
        # 窓。黒い枠の上に、少し内側のガラスを重ねる。
        frame = [(.80, .985), (.18, 1.352), (-.1, 1.405), (-.85, 1.405), (-1.33, 1.355), (-1.60, 1.16), (-1.56, 1.0)]
        patch(whole, rounded(frame), 'x', s * .3, s * 1.1, 'trim', .003)
        for pane in ([(.70, 1.005), (.17, 1.328), (-.1, 1.383), (-.30, 1.383), (-.30, 1.005)],
                     [(-.37, 1.005), (-.37, 1.383), (-.84, 1.383), (-1.12, 1.35), (-1.12, 1.01)],
                     [(-1.17, 1.012), (-1.17, 1.342), (-1.32, 1.325), (-1.555, 1.15), (-1.525, 1.02)]):
            patch(whole, rounded(pane, .022), 'x', s * .3, s * 1.1, 'window', .0055)
        # ドアのすき間と、下の黒い縁
        for seam in ([(.80, .98), (.84, .80), (.80, .40), (.76, .30)], [(-.335, .99), (-.335, .30)],
                     [(-1.15, .99), (-1.13, .82), (-.98, .66), (-.86, .46), (-.82, .30)], [(.76, .30), (-.82, .30)]):
            patch(whole, line(seam), 'x', s * .5, s * 1.1, 'trim', .0012)
        patch(whole, [(.92, .165), (.92, .262), (-.89, .262), (-.89, .165)], 'x', s * .5, s * 1.1, 'trim', .005)
        for z in (-.2, -1.0):
            rbox((s * .862, .845, z), (.03, .026, .17), .011, 'paint')
        # サイドミラー
        rbox((s * .925, 1.03, .62), (.19, .125, .085), .04, 'paint', segments=4)
        rbox((s * .93, 1.03, .574), (.15, .092, .01), .004, 'window')
        rbox((s * .83, .985, .63), (.1, .03, .05), .012, 'trim')
        # 前照灯・尾灯
        lamp = [(s * .43, .60), (s * .86, .655), (s * .86, .755), (s * .60, .705), (s * .44, .655)]
        patch(whole, rounded(lamp, .02), 'z', 1.64, 2.2, 'trim', .003)
        inner = [(s * .47, .615), (s * .80, .66), (s * .80, .73), (s * .61, .69), (s * .475, .65)]
        patch(whole, rounded(inner, .015), 'z', 1.67, 2.2, 'lamp', .006)
        tail = [(s * .57, .80), (s * .9, .80), (s * .9, 1.02), (s * .72, 1.0), (s * .60, .88)]
        patch(whole, rounded(tail, .02), 'z', -2.2, -1.8, 'tail', .005)
        patch(whole, rounded([(s * .56, .33), (s * .74, .33), (s * .74, .40), (s * .56, .40)], .015), 'z', 1.3, 2.2, 'trim', .004)
    # 前後のガラス
    patch(whole, rounded([(-.735, .985), (.735, .985), (.585, 1.40), (-.585, 1.40)], .05), 'z', .1, 1.5, 'trim', .003)
    patch(whole, rounded([(-.69, 1.01), (.69, 1.01), (.555, 1.377), (-.555, 1.377)], .05), 'z', .1, 1.5, 'window', .0055)
    patch(whole, rounded([(-.68, 1.03), (.68, 1.03), (.55, 1.345), (-.55, 1.345)], .06), 'z', -2.2, -1.4, 'window', .004)
    # 正面の空気取り入れ口・ボンネットと荷室のすき間・ナンバープレート
    patch(whole, rounded([(-.47, .30), (.47, .30), (.52, .44), (-.52, .44)], .03), 'z', 1.3, 2.2, 'trim', .004)
    patch(whole, rounded([(-.40, .595), (.40, .595), (.40, .625), (-.40, .625)], .01), 'z', 1.3, 2.2, 'trim', .004)
    for seam in ([(-.79, .775), (-.6, .725), (0, .705), (.6, .725), (.79, .775)],):
        patch(whole, line(seam), 'z', 1.2, 2.2, 'trim', .0012)
    patch(whole, line([(-.70, 1.0), (-.56, .6), (-.5, .54), (.5, .54), (.56, .6), (.70, 1.0)]), 'z', -2.2, -1.5, 'trim', .0012)
    patch(whole, rounded([(-.6, .28), (.6, .28), (.64, .40), (-.64, .40)], .03), 'z', -2.2, -1.5, 'trim', .004)
    rbox((0, .515, 2.035), (.33, .165, .012), .004, 'plate')
    rbox((0, .70, -2.03), (.33, .165, .012), .004, 'plate')
    for s in (-1, 1):
        tube([(s * .08, .985, 1.0), (s * .08 - .5 * (s > 0) - .42 * (s < 0) + .1, 1.03, .93)], .006, 'trim')
    bpy.data.objects.remove(whole)
    PARTS.append(body)
    return finish('car')
