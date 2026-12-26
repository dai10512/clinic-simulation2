"""髪の板の上に、毛束（細い帯）を植えて、厚みと毛先の不ぞろいを出す。face_mh.py が使う。

帯の UV は、横が 2 + 番号×2 + 幅の位置、縦が 1 − 根元からの割合。strands.ts は、横が 1.5 を超えたら毛束として描く。
"""
import math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from hair_mh import grain, skull, smooth
from fringe_mh import FRINGE, fringe, front
from side_mh import around, burn, off_ear, place

# 毛束の数・長さ・幅・持ち上がり（頭の上と、横・後ろの組。m）、髪の端から先へ伸びる長さの上限。
LOCKS = {
    'man': (2600, (.040, .017), (.0036, .0026), (.0034, .0010), .007),
    'doctor': (2600, (.036, .016), (.0034, .0026), (.0031, .0010), .006),
    'older_man': (2200, (.040, .024), (.0030, .0024), (.0022, .0010), .004),
    'woman': (2000, (.085, .085), (.0042, .0042), (.0036, .0030), .010),
    'older_woman': (2000, (.075, .070), (.0040, .0040), (.0046, .0036), .008),
}
PIECES = 4
STEP = .0025


def over_ear(p, head):
    x, y, z = place(p, head)
    return abs(x) > .05 and off_ear(y, z)[0] < .001


class Flow:
    """髪の画像から読んだ毛の向き（hair_mh.py の grain）を、立体の向きに直して引けるようにする。
    板に貼る写真と毛束の向きがずれると、別の毛を上に貼ったように見えるので、真下の画素の向きをそのまま使う。"""

    def __init__(self, hair, head, picture):
        self.grain, self.sure = grain(picture)
        me = hair.data
        uvs, colors = me.uv_layers.active.data, me.color_attributes['Color'].data
        self.crown = Vector((head.x, head.y + .035, head.z + .13))
        middle = Vector((head.x, head.y + .03, head.z + .02))
        self.points, self.maps, self.outs, self.areas, faces = [], [], [], [], []
        for f in me.polygons:
            a, b, c = f.loop_indices[:3]
            p, q, r = (me.vertices[me.loops[i].vertex_index].co for i in (a, b, c))
            s, t = uvs[b].uv - uvs[a].uv, uvs[c].uv - uvs[a].uv
            det = s.x * t.y - s.y * t.x
            if abs(det) < 1e-12 or colors[a].color[3] < .3:
                continue
            du = ((q - p) * t.y - (r - p) * s.y) / det
            dv = ((r - p) * s.x - (q - p) * t.x) / det
            out = f.normal.copy()
            if out.dot(f.center - middle) < 0:
                out.negate()
            faces.append(tuple(f.vertices))
            self.points.append(f.center.copy())
            self.maps.append((p.copy(), uvs[a].uv.copy(), s.copy(), t.copy(), q - p, r - p, du, dv))
            self.outs.append(out)
            self.areas.append(f.area)
        self.tree = BVHTree.FromPolygons([v.co for v in me.vertices], faces)

    def at(self, p):
        """いちばん近い板の、真下の画素の毛の向きと確かさ。つむじから外と下へ向ける。"""
        at, _, i, _ = self.tree.find_nearest(p)
        o, uv, s, t, e1, e2, du, dv = self.maps[i]
        # 面の上の位置を、画像の上の位置に直す。
        d = at - o
        a, b, c = e1.dot(e1), e1.dot(e2), e2.dot(e2)
        det = a * c - b * b or 1e-12
        j, k = (c * d.dot(e1) - b * d.dot(e2)) / det, (a * d.dot(e2) - b * d.dot(e1)) / det
        spot = uv + s * j + t * k
        h, w = self.grain.shape
        spot = min(h - 1, max(0, int(spot.y * h))), min(w - 1, max(0, int(spot.x * w)))
        turn = self.grain[spot]
        way = (du * math.cos(turn) + dv * math.sin(turn)).normalized()
        return way if way.dot((at - self.crown).normalized() + Vector((0, 0, -.35))) > 0 else -way, self.sure[spot]


def path(flow, skin, root, out, length, over, tight):
    """面に沿って毛の流れをたどる。面の端から先は、over まで重みで垂れる。"""
    p, n, d = root.copy(), out.copy(), flow.at(root)[0]
    line, gone, free = [(p.copy(), n.copy(), d.copy())], 0, 0
    while gone < length:
        if not free:
            # 写真の毛筋がはっきりした所ほど、強く従う。
            way, sure = flow.at(p)
            pull = .2 + 2.6 * sure
            d = d + way * (pull if way.dot(d) > 0 else -pull)
        else:
            # 板の端から先は、写真の毛先の向きのまま伸ばす。長い髪だけ重みで垂らす。
            d = d + Vector((0, 0, -.03 if tight else -.12))
        d = (d - n * d.dot(n)).normalized()
        q = p + d * STEP
        at, normal, _, far = flow.tree.find_nearest(q)
        if at is None:
            break
        if far < .0022 and not free:
            q = at
            n = (n + (normal if normal.dot(n) > 0 else -normal) * .6).normalized()
        else:
            free += STEP
            if free > over:
                break
        base, normal, _, _ = skin.find_nearest(q, .03)
        # 板から出た先は、頭のほうへ戻して、輪郭から離れさせない。
        if free and base is not None and tight:
            d = (d - normal * .1).normalized()
        if base is not None and (q - base).dot(normal) < .0012:
            q = base + normal * .0012
            n = (n + normal * .5).normalized()
        p = q
        gone += STEP
        line.append((p.copy(), n.copy(), d.copy()))
    return line


def crosses(flow, line):
    """写真の毛筋を横切る毛束か。別の板に乗り移った所や、板の端で向きの読めない所で起きる。"""
    # 写真が透けている所に植えると、離れて生えた毛に見える。
    if flow.at(line[0][0])[1] < .05:
        return True
    total = weight = 0
    for p, n, d in line:
        way, sure = flow.at(p)
        flat = way - n * way.dot(n)
        total += sure * abs(d.dot(flat)) / max(flat.length, 1e-6)
        weight += sure
    return total < .93 * weight


def plant(body, hair, head, name, picture, seed=7):
    """髪の板に毛束を植え、耳のまわりでは板を消して短い毛に替える。"""
    count, lengths, widths, rises, over = LOCKS[name]
    rng = np.random.default_rng(seed)
    flow = Flow(hair, head, picture)
    short = 'woman' not in name
    # 長い髪は、中に隠れた耳をよけない。
    skin = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons]) if short else skull(body, head)
    me = hair.data
    old = len(me.vertices)
    verts, faces, uvs, tones, outs = [], [], [], [], []

    def ribbon(line, width, rise, number, pieces=PIECES, light=0):
        roll = rng.uniform(-.5, .5)
        tone = min(1, max(.15, rng.normal(.5, .11) + light))
        start = old + len(verts)
        for i in range(pieces + 1):
            t = i / pieces
            k = t * (len(line) - 1)
            j = min(len(line) - 2, int(k))
            p, q = line[j], line[j + 1]
            at, n, d = (p[m].lerp(q[m], k - j) for m in range(3))
            across = Matrix.Rotation(roll, 3, d) @ d.cross(n).normalized()
            at = at + n * (.0004 + rise * t * (2.7 - 2.4 * t))
            half = width / 2 * (1 - .8 * t ** 2.2)
            for side in (0, 1):
                verts.append(at + across * half * (side * 2 - 1))
                uvs.append((2 + number * 2 + side, 1 - t))
                tones.append((tone, .5, .5, 1))
                outs.append((n + across * (side * 2 - 1) * .35).normalized())
        for i in range(pieces):
            a = start + i * 2
            faces.append((a, a + 1, a + 3, a + 2))

    weights = np.array(flow.areas)
    picks = rng.choice(len(weights), count * 5, p=weights / weights.sum())
    made = 0
    for i in picks:
        if made >= count:
            break
        root, out = flow.points[i], flow.outs[i]
        x, y, z = place(root, head)
        # 内側の板からは植えない。耳のまわりは、あとで短い毛を植える。
        if flow.tree.ray_cast(root + out * .0015, out, .03)[0] is not None:
            continue
        if short and around(x, y, z) > rng.uniform(.2, .95):
            continue
        up = smooth(.035, .085, y) if short else smooth(.02, .09, y)
        mix = lambda pair: pair[1] + (pair[0] - pair[1]) * up
        # 短い髪の横と後ろ、長い髪の額の上では、板の端からあまり先へ出さない。
        near = (y < 0 or z < .055) if short else (y > 0 and z > .045)
        ahead = .15 if name in FRINGE and front(x, y, z) else .35 if near else 1
        line = path(flow, skin, root, out, mix(lengths) * rng.uniform(.65, 1.25), over * rng.uniform(.15, 1) * ahead, short)
        # 耳にかぶさる毛は、途中で切れて見えるので植えない。
        if len(line) < 4 or short and any(over_ear(p, head) for p, _, _ in line):
            continue
        if crosses(flow, line):
            continue
        ribbon(line, mix(widths) * rng.uniform(.7, 1.25), mix(rises) * rng.uniform(.2, 1.15), int(rng.integers(64)))
        made += 1
    edge = fringe(body, head, name, rng, ribbon, flow, skin)
    burns = burn(body, head, rng, ribbon, flow) if short else 0

    colors = me.color_attributes['Color'].data
    for loop in me.loops:
        x, y, z = place(me.vertices[loop.vertex_index].co, head)
        c = colors[loop.index].color
        colors[loop.index].color = (c[0], c[1], c[2], 1 - around(x, y, z) if short and y > -.07 else 1)
    normals = [v.normal.copy() for v in me.vertices]
    join(hair, verts, faces, uvs, tones, normals + outs)
    print('LOCKS', name, made, 'fringe', edge, 'burns', burns, 'verts', len(verts), 'of', len(me.vertices))


def join(hair, verts, faces, uvs, tones, normals):
    """帯を髪の形に足す。骨は頭だけ、面の向きは植えた面に合わせる。"""
    import bmesh
    me = hair.data
    group = hair.vertex_groups['head'].index
    bm = bmesh.new()
    bm.from_mesh(me)
    uv, color = bm.loops.layers.uv.active, bm.loops.layers.float_color['Color']
    deform = bm.verts.layers.deform.verify()
    first = len(bm.verts)
    fresh = [bm.verts.new(v) for v in verts]
    for v in fresh:
        v[deform][group] = 1
    for face in faces:
        f = bm.faces.new([fresh[i - first] for i in face])
        f.smooth = True
        for loop, i in zip(f.loops, face):
            loop[uv].uv = uvs[i - first]
            loop[color] = tones[i - first]
    bm.to_mesh(me)
    bm.free()
    me.normals_split_custom_set_from_vertices(normals)
