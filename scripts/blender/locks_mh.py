"""髪の板の上に、毛束（細い帯）を植えて、厚みと毛先の不ぞろいを出す。もみあげとひげの濃さも決める。face_mh.py が使う。

帯の UV は、横が 2 + 番号×2 + 幅の位置、縦が 1 − 根元からの割合。strands.ts は、横が 1.5 を超えたら毛束として描く。
"""
import math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from hair_mh import skull, smooth

# 毛束の数・長さ・幅・持ち上がり（頭の上と、横・後ろの組。m）、髪の端から先へ伸びる長さの上限。
LOCKS = {
    'man': (2600, (.040, .017), (.0036, .0026), (.0066, .0014), .010),
    'doctor': (2600, (.036, .016), (.0034, .0026), (.0055, .0014), .008),
    'older_man': (2200, (.040, .024), (.0030, .0024), (.0034, .0012), .004),
    'woman': (2000, (.085, .085), (.0042, .0042), (.0036, .0030), .010),
    'older_woman': (2000, (.075, .070), (.0040, .0040), (.0046, .0036), .008),
}
PIECES = 4
STEP = .0025


def place(v, head):
    return v.x - head.x, v.z - head.z, -(v.y - head.y)


def sideburn(x, y, z):
    """耳の前のもみあげ。下へ行くほど細く薄い（0〜1）。"""
    front = .019 + .013 * smooth(-.02, .025, y)
    return smooth(front + .004, front - .006, z) * smooth(-.006, .002, z) * smooth(-.032, -.010, y)


def beside(x, y, z):
    """もみあげとして作り直す範囲。髪の板はここで消える。"""
    return smooth(.05, .056, abs(x)) * smooth(-.008, -.002, z) * smooth(.016, .000, y)


def on_ear(p, head):
    x, y, z = place(p, head)
    return abs(x) > .058 and y < .021 and -.036 < z < .002


def trim(amount, body, head):
    """生え際の頭皮の濃さのうち、耳の前をもみあげの形に置き換える。"""
    out = []
    for v, s in zip(body.data.vertices, amount):
        x, y, z = place(v.co, head)
        k = beside(x, y, z) if y > -.06 else 0
        out.append(s * (1 - k) + .74 * sideburn(x, y, z) * k)
    return out


def beard(body, head, mouth):
    """剃ったひげの濃さ（0〜1）。鼻の下・あご・あごの線から、もみあげの下まで。"""
    out = []
    for v in body.data.vertices:
        x, y, z = place(v.co, head)
        a = abs(x)
        if y < -.15 or y > 0 or z < -.01:
            out.append(0)
            continue
        # 頬の境目：口の横では口の高さ、耳の前では目の少し下まで上がる。
        side = smooth(.075, .015, z)
        top = mouth + .004 + (-.026 - mouth - .004) * side
        jaw = smooth(top + .008, top - .010, y) * smooth(-.142, -.118, y) * (1 - .35 * side)
        lip = smooth(.036, .014, a + max(0, y - mouth - .008) * .5) * smooth(mouth + .028, mouth + .014, y) * smooth(mouth + .002, mouth + .008, y) * smooth(.03, .05, z)
        # 人中と、下唇のすぐ脇は薄い。
        lip *= 1 - .12 * math.exp(-(a / .0035) ** 2)
        # 唇には生えない。
        clear = smooth(.86, 1.02, math.hypot(a / .0245, (y - mouth) / .0110))
        out.append(max(jaw, lip) * clear)
    return out


class Flow:
    """髪の画像から読んだ毛の向き（頂点の色、hair_mh.py の feather）を、立体の向きに直して引けるようにする。"""

    def __init__(self, hair, head):
        me = hair.data
        uvs, colors = me.uv_layers.active.data, me.color_attributes['Color'].data
        crown = Vector((head.x, head.y + .035, head.z + .13))
        middle = Vector((head.x, head.y + .03, head.z + .02))
        self.points, self.ways, self.outs, self.areas, faces = [], [], [], [], []
        for f in me.polygons:
            a, b, c = f.loop_indices[:3]
            p, q, r = (me.vertices[me.loops[i].vertex_index].co for i in (a, b, c))
            s, t = uvs[b].uv - uvs[a].uv, uvs[c].uv - uvs[a].uv
            det = s.x * t.y - s.y * t.x
            if abs(det) < 1e-12 or colors[a].color[3] < .3:
                continue
            du = ((q - p) * t.y - (r - p) * s.y) / det
            dv = ((r - p) * s.x - (q - p) * t.x) / det
            c2, s2 = (colors[a].color[i] * 2 - 1 for i in (1, 2))
            turn = math.atan2(-s2, c2) / 2
            way = (du * math.cos(turn) + dv * math.sin(turn)).normalized()
            out = f.normal.copy()
            if out.dot(f.center - middle) < 0:
                out.negate()
            # 毛は、つむじから外と下へ向かう。
            if way.dot((f.center - crown).normalized() + Vector((0, 0, -.35))) < 0:
                way.negate()
            faces.append(tuple(f.vertices))
            self.points.append(f.center.copy())
            self.ways.append(way)
            self.outs.append(out)
            self.areas.append(f.area)
        self.tree = BVHTree.FromPolygons([v.co for v in me.vertices], faces)
        self.near = KDTree(len(self.points))
        for i, p in enumerate(self.points):
            self.near.insert(p, i)
        self.near.balance()

    def at(self, p):
        found = [i for _, i, _ in self.near.find_n(p, 7)]
        first = self.ways[found[0]]
        total = Vector()
        for i in found:
            total += self.ways[i] * (1 if self.ways[i].dot(first) > 0 else -1)
        return total.normalized()


def path(flow, skin, root, out, length, over):
    """面に沿って毛の流れをたどる。面の端から先は、over まで重みで垂れる。"""
    p, n, d = root.copy(), out.copy(), flow.at(root)
    line, gone, free = [(p.copy(), n.copy(), d.copy())], 0, 0
    while gone < length:
        if not free:
            way = flow.at(p)
            d = d + way * (.5 if way.dot(d) > 0 else -.5)
        else:
            d = d + Vector((0, 0, -.12))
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
        if base is not None and (q - base).dot(normal) < .0012:
            q = base + normal * .0012
            n = (n + normal * .5).normalized()
        p = q
        gone += STEP
        line.append((p.copy(), n.copy(), d.copy()))
    return line


def plant(body, hair, head, name, seed=7):
    """髪の板に毛束を植え、もみあげの所では板を消して短い毛に替える。"""
    count, lengths, widths, rises, over = LOCKS[name]
    rng = np.random.default_rng(seed)
    flow = Flow(hair, head)
    short = 'woman' not in name
    # 長い髪は、中に隠れた耳をよけない。
    skin = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons]) if short else skull(body, head)
    me = hair.data
    old = len(me.vertices)
    verts, faces, uvs, tones, outs = [], [], [], [], []

    def ribbon(line, width, rise, number, pieces=PIECES):
        roll = rng.uniform(-.5, .5)
        tone = min(1, max(.15, rng.normal(.5, .11)))
        start = old + len(verts)
        for i in range(pieces + 1):
            t = i / pieces
            k = t * (len(line) - 1)
            j = min(len(line) - 2, int(k))
            p, q = line[j], line[j + 1]
            at, n, d = (p[m].lerp(q[m], k - j) for m in range(3))
            across = Matrix.Rotation(roll, 3, d) @ d.cross(n).normalized()
            at = at + n * (.0004 + rise * t * (1.9 - 1.1 * t))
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
    picks = rng.choice(len(weights), count * 3, p=weights / weights.sum())
    made = 0
    for i in picks:
        if made >= count:
            break
        root, out = flow.points[i], flow.outs[i]
        x, y, z = place(root, head)
        # 内側の板からは植えない。もみあげは、あとで短い毛を植える。
        if flow.tree.ray_cast(root + out * .0015, out, .03)[0] is not None:
            continue
        if short and beside(x, y, z) > .3:
            continue
        up = smooth(.035, .085, y) if short else smooth(.02, .09, y)
        mix = lambda pair: pair[1] + (pair[0] - pair[1]) * up
        line = path(flow, skin, root, out, mix(lengths) * rng.uniform(.65, 1.25), over * rng.uniform(.15, 1) * (.35 if short and y < 0 else 1))
        # 耳の前と上へはみ出した毛は、耳の途中で切れて見えるので植えない。
        if len(line) < 4 or short and any(on_ear(p, head) for p, _, _ in line):
            continue
        ribbon(line, mix(widths) * rng.uniform(.7, 1.25), mix(rises) * rng.uniform(.2, 1.15), int(rng.integers(64)))
        made += 1
    burns = burn(body, head, rng, ribbon) if short else 0

    colors = me.color_attributes['Color'].data
    for loop in me.loops:
        x, y, z = place(me.vertices[loop.vertex_index].co, head)
        c = colors[loop.index].color
        colors[loop.index].color = (c[0], c[1], c[2], 1 - beside(x, y, z) if short and y > -.06 else 1)
    normals = [v.normal.copy() for v in me.vertices]
    join(hair, verts, faces, uvs, tones, normals + outs)
    print('LOCKS', name, made, 'burns', burns, 'verts', len(verts), 'of', len(me.vertices))


def burn(body, head, rng, ribbon):
    """もみあげの短い毛。肌に寝かせ、下と少し後ろへ流す。"""
    me = body.data
    spots = []
    for f in me.polygons:
        x, y, z = place(f.center, head)
        k = sideburn(x, y, z) * beside(x, y, z) if abs(x) > .05 and -.04 < y < .035 else 0
        if k > .08:
            spots.append((f, k ** 1.5 * f.area))
    total = sum(k for _, k in spots)
    n = 1100
    for i in rng.choice(len(spots), n, p=[k / total for _, k in spots]):
        f = spots[i][0]
        corners = [me.vertices[v].co for v in f.vertices[:3]]
        mix = rng.dirichlet((1, 1, 1))
        root = sum((c * float(m) for c, m in zip(corners, mix)), Vector())
        y = root.z - head.z
        length = rng.uniform(.005, .008) + .006 * smooth(-.01, .03, y)
        way = Vector((0, .25 + rng.normal(0, .12), -1))
        way = (way - f.normal * way.dot(f.normal)).normalized()
        line = [(root + f.normal * .0003 + way * length * t, f.normal.copy(), way.copy()) for t in (0, .5, 1)]
        ribbon(line, rng.uniform(.0005, .0010), .0004, int(rng.integers(64)), 2)
    return n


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
