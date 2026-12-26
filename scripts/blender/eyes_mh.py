"""MakeHuman の頭に、閉じるまぶた（シェイプキー）と、まぶたに生えたまつげを付ける。face_mh.py が使う。

目玉は face.ts が、まぶたの奥に本物の大きさの球で置く。球の中心の横の位置は、目の開きの真ん中（center）。
EYE の行に出る ball の値を、face.ts の ballX に写す。
"""
import math
import numpy as np

# 目玉の半径。
RADIUS = .0143


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def center(xs):
    return (xs[0] + xs[-1]) / 2 - .0003


def bulge(c, x, y):
    """中心が c の目玉の面の、前への出方。"""
    return math.sqrt(max(0, RADIUS ** 2 - (x - c) ** 2 - y ** 2))


def opening(body, head, s):
    """まぶたの縁：横の位置ごとの、開きの上と下の端と、縁の奥行き。"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])

    def front(x, y):
        hit = tree.ray_cast(Vector((head.x + s * x, head.y - .3, head.z + y)), Vector((0, 1, 0)))[0]
        return -1 if hit is None else -(hit.y - head.y)
    xs, tops, lows, ups, downs = [], [], [], [], []
    for i in range(16 * 4, 46 * 4):
        x = i / 4000
        hole = [y / 10000 for y in range(-80, 80, 2) if front(x, y / 10000) < .05]
        if len(hole) < 3:
            continue
        xs.append(x)
        tops.append(hole[-1])
        lows.append(hole[0])
        ups.append(front(x, hole[-1] + .0006))
        downs.append(front(x, hole[0] - .0006))

    def even(a):
        # 面の角の段をならす。
        a = np.array(a)
        for _ in range(12):
            a[1:-1] = (a[:-2] + 2 * a[1:-1] + a[2:]) / 4
        return a
    rim = [np.array(xs)] + [even(a) for a in (tops, lows, ups, downs)]
    print('EYE', s, 'ball', round(center(xs), 4), 'x', round(xs[0], 4), round(xs[-1], 4), 'top', rim[1].max().round(4), 'low', rim[2].min().round(4))
    return rim


def blink(body, head, rims):
    """上まぶたを目玉に沿って下ろすシェイプキー。左・右の順。"""
    me = body.data
    body.shape_key_add(name='開', from_mix=False)
    for s, side in ((1, '左'), (-1, '右')):
        xs, tops, lows, *_ = rims[s]
        c = center(xs)
        key = body.shape_key_add(name=side + 'を閉じる', from_mix=False)
        count = 0
        for v in me.vertices:
            x, y, z = s * (v.co.x - head.x), v.co.z - head.z, -(v.co.y - head.y)
            # 縁の外の上のまぶたのほか、縁の裏の面も一緒に動かす。
            if not (xs[0] - .005 < x < xs[-1] + .006 and -.007 < y < .015 and z > .05):
                continue
            top, low = np.interp(x, xs, tops), np.interp(x, xs, lows)
            end = smooth(xs[0] - .005, xs[0] - .0005, x) * (1 - smooth(xs[-1] + .0008, xs[-1] + .006, x))
            middle = low + (top - low) * .4
            if y > middle:
                # 縁は下の縁を少し越えるまで（すき間から目玉がのぞかないように）。上へ行くほど小さく動き、眉の下では動かない。
                to = (low - top - .001) * (1 - smooth(top + .0005, .0135, y)) * end
            else:
                to = .0007 * (1 - smooth(0, .003, low - y)) * end
            if abs(to) < 1e-5:
                continue
            key.data[v.index].co.z += to
            # 目玉のふくらみに沿って前へ出す。
            key.data[v.index].co.y -= max(0, bulge(c, x, y + to) - bulge(c, x, y)) + .0008 * min(1, abs(to) / .004)
            count += 1
        print('BLINK', side, count)


def lashes(body, rig, head, rims, woman):
    """まぶたの縁に生えた毛。まぶたと同じ名前のシェイプキーで、一緒に閉じる。"""
    import bpy
    points, closed, faces = [], {1: {}, -1: {}}, []

    def hair(s, x, upper, k, length, width, lean, rise):
        xs, tops, lows, ups, downs = rims[s]
        top, low = np.interp(x, xs, tops), np.interp(x, xs, lows)
        z = np.interp(x, xs, ups if upper else downs)

        def curve(y, z, rise, bend):
            for i in range(4):
                t = i / 3
                # 根元から前へ伸び、先へ向かって反る。
                yield (x + lean * length * t, y + length * (rise * t + bend * t * t), z + length * .8 * t * (1 - .25 * t))
        start = len(points)
        here = list(curve(top + .0001, z - .0004, rise, .45) if upper else curve(low - .0001, z - .0004, -rise, -.1))
        down = list(curve(low - .0002, z + max(0, bulge(center(xs), x, low) - bulge(center(xs), x, top)) + .0012, -.35, -.05)) if upper else here
        for i, (p, q) in enumerate(zip(here, down)):
            half = width * (1 - .85 * i / 3) / 2
            for side in (-1, 1):
                closed[s][len(points)] = (s * (q[0] + side * half), q[1], q[2])
                points.append((s * (p[0] + side * half), p[1], p[2]))
        for i in range(3):
            a = start + i * 2
            quad = (a, a + 1, a + 3, a + 2)
            faces.append(quad if s > 0 else quad[::-1])
    def root(s):
        """上まぶたの縁の、毛の根元が詰まって見える細い線。これがないと、離れて見たときにまつげが消える。"""
        xs, tops, lows, ups, _ = rims[s]
        n = 24
        start = len(points)
        for i in range(n + 1):
            t = i / n
            x = xs[0] + .0003 + (xs[-1] - xs[0]) * t
            top, low, z = (np.interp(x, xs, a) for a in (tops, lows, ups))
            # 目頭と目じりへ細くする。
            half = (.00042 if woman else .00032) * math.sin(math.pi * min(1, .06 + .86 * t)) ** .6
            out = max(0, bulge(center(xs), x, low) - bulge(center(xs), x, top))
            for side in (-1, 1):
                closed[s][len(points)] = (s * x, low - .0002 + side * half, z + out + .0010)
                points.append((s * x, top + .0002 + side * half, z + .0005 - side * .0002))
        for i in range(n):
            a = start + i * 2
            quad = (a, a + 2, a + 3, a + 1)
            faces.append(quad if s > 0 else quad[::-1])
    long = 1.3 if woman else .8
    for s in (1, -1):
        root(s)
        xs = rims[s][0]
        first, last = xs[0] + .0004, xs[-1] + .0002
        for n, upper in ((112, True), (46, False)):
            for i in range(n):
                t = min(1, max(0, (i + .5 + .8 * ((i * .618) % 1 - .5)) / n))
                r = (i * .7549) % 1
                # 目頭は短く、目じりへ長く、外へ開く。
                length = long * (.0014 + .0038 * smooth(-.05, .75, t)) * (.5 + .75 * r) if upper else (.0014 + .0012 * t) * (.7 + .6 * r)
                hair(s, first + (last - first) * t, upper, i, length, .0003 if upper else .00016,
                     -.25 + .85 * t + .6 * ((i * .3247) % 1 - .5), .02 + .36 * ((i * .569) % 1))
    me = bpy.data.meshes.new('lash')
    me.from_pydata([(head.x + x, head.y - z, head.z + y) for x, y, z in points], [], faces)
    obj = bpy.data.objects.new('lash', me)
    bpy.context.scene.collection.objects.link(obj)
    me.materials.append(bpy.data.materials.new('lash'))
    obj.vertex_groups.new(name='head').add(range(len(points)), 1, 'REPLACE')
    obj.parent = rig
    obj.matrix_parent_inverse = body.matrix_parent_inverse
    obj.matrix_basis = body.matrix_basis
    obj.modifiers.new('rig', 'ARMATURE').object = rig
    obj.shape_key_add(name='開', from_mix=False)
    for s, side in ((1, '左'), (-1, '右')):
        key = obj.shape_key_add(name=side + 'を閉じる', from_mix=False)
        for i, (x, y, z) in closed[s].items():
            key.data[i].co = (head.x + x, head.y - z, head.z + y)
    print('LASH', len(points))
    return obj
