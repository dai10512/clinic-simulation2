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


def cap(body, hair, material):
    """髪の下の頭皮を髪の色で塗る。髪の板のすき間や、頭皮が髪を突き抜けた所から、肌の色が見えないようにする。"""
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
    body.data.materials.append(material)
    count = 0
    for poly in body.data.polygons:
        if all(covered[i] for i in poly.vertices):
            poly.material_index = 1
            count += 1
    print('CAP', hair.name, count, 'of', len(body.data.polygons))
