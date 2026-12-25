"""MakeHuman の髪と頭皮をなじませる。people_mh.py と face_mh.py が使う。"""
# 頭皮を髪の色で塗る範囲：髪までの近さ、面の外へ髪を探す長さ、斜めに探す向きの傾き。
# 肌にもぐった髪を外へ出す：肌からの高さと、肌を探す範囲。
LIFT = .002
LIFT_REACH = .02
CAP_NEAR = .003
CAP_REACH = .03
CAP_TILT = .7


def lift(body, hair):
    """肌の内側にもぐった髪の頂点を、肌の少し外へ出す。髪の縁で肌が髪を突き抜けて、肌色の点に見えるのを防ぐ。"""
    from mathutils.bvhtree import BVHTree
    bw = body.matrix_world
    tree = BVHTree.FromPolygons([bw @ v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    hw = hair.matrix_world
    back = hw.inverted()
    count = 0
    for v in hair.data.vertices:
        p = hw @ v.co
        at, normal, _, _ = tree.find_nearest(p, LIFT_REACH)
        if at is None:
            continue
        gap = p - at
        if gap.dot(normal) >= LIFT:
            continue
        # 面の真下・真上にある頂点だけ動かす。耳の縁などの横にある頂点は、内側へ引き込まれて穴になるので動かさない。
        if gap.length > 1e-5 and abs(gap.dot(normal)) < gap.length * .7:
            continue
        v.co = back @ (at + normal * LIFT)
        count += 1
    print('LIFT', hair.name, count, 'of', len(hair.data.vertices))


def near_of(tree, p, reach):
    at, normal, _, _ = tree.find_nearest(p, reach)
    return (None, 0) if at is None else (normal, (p - at).dot(normal))


def outer_ear(v, head):
    x, y, z = abs(v.co.x - head.x), v.co.z - head.z, -(v.co.y - head.y)
    return -.055 < y < .025 and -.045 < z < .03 and x > .0705


def skull(body, head):
    """耳を除いた頭の面。髪は耳の上ではなく、耳の内側の頭に沿わせる。"""
    from mathutils.bvhtree import BVHTree
    faces = [tuple(p.vertices) for p in body.data.polygons if not any(outer_ear(body.data.vertices[i], head) for i in p.vertices)]
    return BVHTree.FromPolygons([v.co for v in body.data.vertices], faces)


def hug(body, hair, head, sides, crown):
    """頭から浮いた短い髪を寄せる。横と後ろは sides、頭の上は crown の割合だけ、浮いた分を残す。"""
    tree = skull(body, head)
    moved = 0
    for v in hair.data.vertices:
        normal, gap = near_of(tree, v.co, .09)
        if normal is None or gap <= .0018:
            continue
        y = v.co.z - head.z
        up = min(1, max(0, (y - .03) / .06))
        up = up * up * (3 - 2 * up)
        # 額の上は、ひさしのように浮かないよう、さらに寄せる。
        front = smooth(.035, .075, -(v.co.y - head.y)) * (1 - smooth(.085, .125, y))
        keep = (sides + (crown - sides) * up) * (1 - .35 * front)
        v.co -= normal * (gap - .0018) * (1 - keep)
        moved += 1
    print('HUG', hair.name, moved, 'of', len(hair.data.vertices))


def slim(hair, head, rate):
    """耳にかかる長い髪は、頭の面に寄せると耳の形が浮き出るので、横幅だけを詰める。"""
    for v in hair.data.vertices:
        v.co.x = head.x + (v.co.x - head.x) * rate


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ears(body, hair, head, covered):
    """長い髪に隠れる耳は、頭に沿わせて寝かせる。短い髪は、耳の穴のあたりへ出ないよう内側へ沈める。"""
    for v in (body if covered else hair).data.vertices:
        x, y, z = v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y)
        side = 1 if x > 0 else -1
        if covered and outer_ear(v, head):
            v.co.x = head.x + side * (.0705 + (abs(x) - .0705) * .1)
        elif not covered and abs(x) > .05:
            inside = smooth(-.05, -.036, y) * (1 - smooth(.002, .014, y)) * smooth(-.05, -.036, z) * (1 - smooth(-.012, -.002, z))
            v.co.x -= side * .014 * inside


def tuck(body, suit, head):
    """服の下の肌を沈め、襟や肩で肌が服を突き抜けないようにする。"""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([v.co for v in suit.data.vertices], [tuple(p.vertices) for p in suit.data.polygons])
    count = 0
    to = []
    for v in body.data.vertices:
        if v.co.z - head.z > -.09:
            continue
        # 肌の少し内側から外を見て、服がすぐ外にあるか、服より外へ出ている所。
        hit = tree.ray_cast(v.co - v.normal * .012, v.normal, .02)
        if hit[0] is not None and hit[3] < .017:
            to.append((v, v.normal * (.017 - hit[3])))
    for v, by in to:
        v.co -= by
        count += 1
    print('TUCK', suit.name, count)


def photo(body, path, face):
    """肌の画像の色を頂点ごとに読み、顔（face の頂点）の中ほどの色を 1 とした比で返す。画像は glb に入れない。"""
    import bpy
    import numpy as np
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.empty(w * h * image.channels, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, image.channels)[:, :, :3].astype(np.float64)
    px = np.where(px <= .04045, px / 12.92, ((px + .055) / 1.055) ** 2.4)
    px = np.stack([blurred(px[:, :, i], 2) for i in range(3)], axis=2)
    me = body.data
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    at = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', at)
    seen = px[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
    total = np.zeros((len(me.vertices), 3))
    np.add.at(total, at, seen)
    color = total / np.maximum(np.bincount(at, minlength=len(me.vertices)), 1)[:, None]
    ratio = color / np.median(color[face], axis=0)
    # 明るさの差を主に使う。色みは半分に弱め、緑や青に寄る所は肌の色までで止める。
    light = np.clip(ratio @ np.array([.3, .5, .2]), .3, 1.3)
    tint = 1 + (ratio / np.maximum(ratio @ np.array([.3, .5, .2]), 1e-4)[:, None] - 1) * .5
    tint[:, 0] = np.maximum(tint[:, 0], .99)
    tint[:, 1:] = np.minimum(tint[:, 1:], 1.01)
    ratio = tint * light[:, None]
    print('PHOTO', path.split('/')[-1], ratio.min(axis=0).round(2), np.percentile(ratio, 98, axis=0).round(2))
    return ratio


def cap(body, hair):
    """髪の下の頭皮の、頂点ごとの塗る濃さ（0〜1）。髪の板のすき間や、頭皮が髪を突き抜けた所から、肌の色が見えないようにする。"""
    from mathutils.bvhtree import BVHTree
    hw = hair.matrix_world
    tree = BVHTree.FromPolygons([hw @ v.co for v in hair.data.vertices], [tuple(p.vertices) for p in hair.data.polygons])
    bw = body.matrix_world
    turn = bw.to_3x3()
    covered = []
    for v in body.data.vertices:
        p = bw @ v.co
        n = (turn @ v.normal).normalized()
        # 面の少し内側から外へ向けて、真上にある髪を探す。横にずれた髪は数えない（髪の縁の外まで塗らないため）。
        hit = tree.ray_cast(p - n * CAP_NEAR, n, CAP_NEAR + CAP_REACH)
        if hit[0] is None:
            covered.append(False)
            continue
        # 髪が頭皮に触れている・めり込んでいる所。
        if hit[3] < CAP_NEAR * 2:
            covered.append(True)
            continue
        # 髪の奥：面の外へまっすぐ行っても、斜めに行っても髪に当たる所だけ。髪の縁の外に塗った面がはみ出ないようにする。
        side = n.orthogonal().normalized()
        up = n.cross(side)
        ways = [(n + (side * a + up * b) * CAP_TILT).normalized() for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        covered.append(all(tree.ray_cast(p + n * .0005, way, CAP_REACH)[0] is not None for way in ways))
    # 隣どうしでならし、生え際がだんだん薄くなるようにする。
    amount = [1.0 if c else 0.0 for c in covered]
    for _ in range(3):
        total = amount[:]
        count = [1] * len(amount)
        for e in body.data.edges:
            a, b = e.vertices
            total[a] += amount[b]
            total[b] += amount[a]
            count[a] += 1
            count[b] += 1
        amount = [t / n for t, n in zip(total, count)]
    print('CAP', hair.name, sum(covered), 'of', len(covered))
    return amount


def blurred(a, r):
    """縦横 2r+1 画素の平均。"""
    import numpy as np
    for axis in (0, 1):
        wide = np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in (0, 1)], mode='edge')
        total = np.cumsum(wide, axis=axis, dtype=np.float64)
        n = a.shape[axis]
        a = (np.take(total, range(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(total, range(n), axis=axis)) / (2 * r + 1)
    return a


def grain(path):
    """髪の画像の、画素ごとの毛の向き（ラジアン。Blender の UV の向き）と、その確かさ（0〜1。透ける所は0）。植える毛束を、写真の毛筋にそろえるのに使う。"""
    import bpy
    import numpy as np
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4).astype(np.float64)
    alpha, light = px[:, :, 3], px[:, :, :3].mean(axis=2)
    # 大きな明暗をならし、毛先の透ける縁は使わない。縁の段差を毛の向きと読み違えないようにする。
    fine = light / np.maximum(blurred(light * alpha, 12) / np.maximum(blurred(alpha, 12), .02), .02)
    gy, gx = np.gradient(fine)
    sure = blurred(alpha, 2) > .97
    parts = [a * sure for a in (gx * gx, gy * gy, gx * gy)]
    # 縁の近くは、少し広い範囲の向きで補う。
    xx, yy, xy = (blurred(blurred(a, 8), 8) + .02 * blurred(blurred(a, 30), 30) for a in parts)
    return np.arctan2(-2 * xy, yy - xx) / 2, np.hypot(xx - yy, 2 * xy) / np.maximum(xx + yy, 1e-12) * np.clip(blurred(alpha, 4) * 2 - .6, 0, 1)


def feather(hair, path):
    """元の髪の画像から、明るさ・毛の流れる向き・濃さ（毛先の透け）を読み、頂点の色に入れる。画像は glb に入れない。
    赤：明るさの半分、緑と青：向きの2倍角（glb の UV は下向き）、濃さ：1 で毛が詰まり、0 で毛がない。"""
    import bpy, bmesh
    import numpy as np
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    alpha = px[:, :, 3].astype(np.float64)
    light = px[:, :, :3].mean(axis=2) * alpha
    cover = blurred(alpha, 5)
    bright = blurred(light, 14) / np.maximum(blurred(alpha, 14), .02)
    bright /= (bright * alpha).sum() / alpha.sum()
    gy, gx = np.gradient(light)
    xx, yy, xy = (blurred(blurred(a, 34), 34) for a in (gx * gx, gy * gy, gx * gy))
    size = np.maximum(np.hypot(xx - yy, 2 * xy), 1e-12)
    c2, s2 = -(xx - yy) / size, 2 * xy / size

    def at(uv):
        return min(h - 1, max(0, int(uv.y * h))), min(w - 1, max(0, int(uv.x * w)))
    bm = bmesh.new()
    bm.from_mesh(hair.data)
    uvs = bm.loops.layers.uv.active
    # 濃さが変わる所だけ面を細かくし、毛先の形を頂点に写せるようにする。
    for limit in (0, 14, 9):
        edges = set()
        for f in bm.faces:
            for loop in f.loops:
                a, b = loop[uvs].uv, loop.link_loop_next[uvs].uv
                if (a - b).length * w < limit:
                    continue
                along = [cover[at(a.lerp(b, k / 4))] for k in range(5)]
                if max(along) - min(along) > .12 or limit == 0:
                    edges.add(loop.edge)
        bmesh.ops.subdivide_edges(bm, edges=list(edges), cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    layer = bm.loops.layers.float_color.new('Color')
    gone = []
    for f in bm.faces:
        most = 0
        for loop in f.loops:
            p = at(loop[uvs].uv)
            most = max(most, cover[p])
            loop[layer] = (min(1, bright[p] / 2), c2[p] / 2 + .5, s2[p] / 2 + .5, cover[p])
        if most < .06:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(hair.data)
    bm.free()
    colors = hair.data.color_attributes
    colors.active_color = colors['Color']
    colors.render_color_index = 0
    hair.data.polygons.foreach_set('use_smooth', [True] * len(hair.data.polygons))
    print('FEATHER', hair.name, len(hair.data.vertices), 'faces', len(hair.data.polygons), 'gone', len(gone))
