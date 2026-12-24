# 人物の体・髪・服を Blender で作り、骨入りの glb に書き出す。
# 使い方: blender -b --factory-startup --python scripts/blender/people.py -- <出力.glb> [見本.png]
#
# 座標は three.js の向き（y が上、+z が正面、+x が本人の左）で考え、最後に Blender の向きへ直す。
# 関節の位置は src/presentation/scene/people/figure.ts と同じ。腕だけは、少し外へ開いた形で作る
# （three.js 側で、肩を ARM_OPEN だけ開いた姿勢を基準にして骨に結びつける）。
import math
import sys

import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else 'figures.glb'
PREVIEW = ARGS[1] if len(ARGS) > 1 else None

STANDING = .968
HEAD = (0, STANDING + .677, .011)
SHOULDER = (.193, STANDING + .397)
UPPER, LOWER = .267, .216
HIP_X, THIGH, SHIN = .096, .425, .455
ARM_OPEN = .12


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spow(v, p):
    return math.copysign(abs(v) ** p, v)


def to_blender(p):
    x, y, z = p
    return (x, -z, y)


class Part:
    """頂点・面・材質・骨の重みを、three.js の座標でためる。"""

    def __init__(self, name):
        self.name = name
        self.verts = []
        self.weights = []
        self.faces = []
        self.mats = []
        self.materials = []

    def mat(self, name):
        if name not in self.materials:
            self.materials.append(name)
        return self.materials.index(name)

    def vert(self, p, w):
        self.verts.append(p)
        self.weights.append(w)
        return len(self.verts) - 1

    def face(self, idx, material):
        self.faces.append(idx)
        self.mats.append(self.mat(material))

    def loft(self, rings, weights, materials, cap_start=True, cap_end=True):
        """同じ点数の輪を順につなぐ。materials[i] は輪 i と i+1 の間の帯の材質。"""
        n = len(rings[0])
        first = len(self.faces)
        ids = [[self.vert(p, weights[i]) for p in ring] for i, ring in enumerate(rings)]
        for i in range(len(rings) - 1):
            for j in range(n):
                a, b = ids[i][j], ids[i][(j + 1) % n]
                c, d = ids[i + 1][(j + 1) % n], ids[i + 1][j]
                self.face((a, b, c, d), materials[i])
        for end, cap, ring, w, m in ((0, cap_start, ids[0], weights[0], materials[0]),
                                     (1, cap_end, ids[-1], weights[-1], materials[-1])):
            if not cap:
                continue
            pts = rings[0] if end == 0 else rings[-1]
            center = tuple(sum(p[k] for p in pts) / n for k in range(3))
            c = self.vert(center, w)
            for j in range(n):
                a, b = ring[j], ring[(j + 1) % n]
                self.face((c, b, a) if end == 0 else (c, a, b), m)
        self.outward(first)

    def outward(self, first):
        """first 番目からの面を外向きにそろえる。内向きの面は画面で描かれず、体が透けて見える。"""
        used = {i for f in self.faces[first:] for i in f}
        center = sum((Vector(self.verts[i]) for i in used), Vector()) / len(used)
        volume = 0
        for f in self.faces[first:]:
            p = [Vector(self.verts[i]) - center for i in f]
            for k in range(1, len(p) - 1):
                volume += p[0].dot(p[k].cross(p[k + 1]))
        if volume < 0:
            self.faces[first:] = [f[::-1] for f in self.faces[first:]]

    def transform(self, start, fn):
        for i in range(start, len(self.verts)):
            self.verts[i] = fn(self.verts[i])


def hring(y, rx, zf, zb=None, cx=0, cz=0, n=36, p=2.0):
    """水平な輪。後ろから始め、左回り。前後で奥行きを変えられる。"""
    zb = zf if zb is None else zb
    out = []
    for j in range(n):
        t = -math.pi / 2 + 2 * math.pi * j / n
        c, s = math.cos(t), math.sin(t)
        out.append((cx + rx * spow(c, 2 / p), y, cz + (zf if s > 0 else zb) * spow(s, 2 / p)))
    return out


def lerp_profile(profile, steps):
    """(y, ...) の表を、なめらかに細かくする（Catmull-Rom）。"""
    out = []
    for i in range(len(profile) - 1):
        p0 = profile[max(0, i - 1)]
        p1, p2 = profile[i], profile[i + 1]
        p3 = profile[min(len(profile) - 1, i + 2)]
        for k in range(steps):
            t = k / steps
            row = []
            for a, b, c, d in zip(p0, p1, p2, p3):
                row.append(.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t +
                                 (-a + 3 * b - 3 * c + d) * t ** 3))
            out.append(row)
    out.append(list(profile[-1]))
    return out


def side_name(s):
    return 'L' if s > 0 else 'R'


def arm_rotate(s, start, part):
    """作った腕を、肩を中心に外へ ARM_OPEN だけ開く。"""
    a = s * ARM_OPEN
    sx, sy = s * SHOULDER[0], SHOULDER[1]

    def fn(p):
        dx, dy = p[0] - sx, p[1] - sy
        return (sx + dx * math.cos(a) - dy * math.sin(a), sy + dx * math.sin(a) + dy * math.cos(a), p[2])
    part.transform(start, fn)


# ---- 体（肌・服・ズボン・靴） ----

def torso(part, shell=0.0, skirt=False, mats=None):
    """胴。shell を足すと白衣のように一回り大きくなる。"""
    rows = [
        # y, 横, 前, 後ろ, 前後のずれ
        (.865, .118, .085, .095, 0),
        (.905, .160, .106, .121, -.004),
        (.965, .170, .109, .127, -.006),
        (1.03, .158, .101, .112, -.004),
        (1.10, .143, .095, .098, 0),
        (1.18, .147, .103, .099, .004),
        (1.26, .158, .113, .103, .008),
        (1.33, .168, .113, .104, .006),
        (1.375, .188, .102, .100, .002),
        (1.408, .170, .086, .088, -.002),
        (1.437, .124, .070, .076, -.005),
        (1.458, .084, .058, .064, -.006),
        (1.474, .058, .050, .054, -.006),
    ]
    if skirt:
        rows = [(.70, .205, .150, .160, -.004), (.80, .196, .140, .152, -.006)] + rows[2:]
    rows = lerp_profile(rows, 2)
    rings, weights, materials = [], [], []
    for y, rx, zf, zb, cz in rows:
        k = shell * (1 if y < 1.40 else .75)
        rings.append(hring(y, rx + k, zf + k, zb + k, cz=cz, n=40, p=2.15))
        w = {}
        chest = smooth(1.0, 1.13, y)
        w['hips'] = 1 - chest
        w['chest'] = chest
        weights.append(w)
        materials.append(mats(y) if mats else 'shirt')
    start = len(part.verts)
    part.loft(rings, weights, materials, cap_start=not skirt, cap_end=False)
    # 肩のまわりは腕にも少しついていく。骨盤の下は太ももにも少しついていく。
    for i in range(start, len(part.verts)):
        x, y, z = part.verts[i]
        w = dict(part.weights[i])
        sh = .5 * smooth(.11, .18, abs(x)) * smooth(1.25, 1.36, y)
        if sh:
            for k in w:
                w[k] *= 1 - sh
            w['shoulder.' + side_name(x)] = sh
        if skirt:
            th = smooth(.93, .76, y)
        else:
            th = .5 * smooth(.95, .87, y) * smooth(.02, .09, abs(x))
        if th:
            left = smooth(-.07, .07, x)
            for k in w:
                w[k] *= 1 - th
            w['hip.L'] = w.get('hip.L', 0) + th * left
            w['hip.R'] = w.get('hip.R', 0) + th * (1 - left)
        part.weights[i] = w
    return start


def leg(part, s):
    x0 = s * HIP_X
    knee_y = STANDING - THIGH
    rows = [
        # y, 横, 前後
        (1.00, .060, .060),
        (.960, .086, .090),
        (.880, .088, .092),
        (.760, .079, .084),
        (.640, .068, .072),
        (.560, .058, .062),
        (.500, .056, .060),
        (.400, .060, .062),
        (.280, .052, .054),
        (.160, .046, .050),
        (.110, .047, .052),
        (.095, .040, .045),
    ]
    rows = lerp_profile(rows, 2)
    rings, weights = [], []
    side = side_name(s)
    for y, rx, rz in rows:
        rings.append(hring(y, rx, rz, cx=x0 + s * .004 * smooth(.9, .5, y), cz=.004 * smooth(.6, .3, y), n=28))
        top = smooth(.99, .90, y)
        bend = smooth(knee_y + .07, knee_y - .06, y)
        w = {'hips': 1 - top}
        w['hip.' + side] = top * (1 - bend)
        w['knee.' + side] = top * bend
        weights.append(w)
    part.loft(rings, weights, ['pants'] * len(rings))


def shoe(part, s):
    """足首の下に、底の平らな靴を作る。"""
    side = side_name(s)
    x0 = s * HIP_X
    ankle = STANDING - THIGH - SHIN
    floor = ankle - .092
    rows = [
        # z, 幅, 甲の高さ
        (-.082, .030, .055),
        (-.074, .046, .085),
        (-.052, .052, .100),
        (-.010, .053, .104),
        (.040, .054, .085),
        (.090, .056, .064),
        (.130, .052, .052),
        (.160, .042, .044),
        (.178, .024, .034),
    ]
    rows = lerp_profile(rows, 2)
    rings = []
    for z, w, h in rows:
        ring = []
        n = 32
        for j in range(n):
            t = -math.pi / 2 + 2 * math.pi * j / n
            c, sn = math.cos(t), math.sin(t)
            # 下半分は平らに近く、上半分は丸く。
            px = spow(c, .55 if sn < 0 else .9)
            py = spow(sn, .3) if sn < 0 else spow(sn, .9)
            yy = floor + h * .5 + py * h * .5
            ring.append((x0 + s * .006 + w * px, max(floor, yy), z))
        rings.append(ring)
    weights = [{'ankle.' + side: 1}] * len(rings)
    # 靴底は帯ごとに分けず、低い面だけを底の色にする。
    start = len(part.verts)
    part.loft(rings, weights, ['shoe'] * len(rings))
    for f in range(len(part.faces)):
        if min(part.faces[f]) < start:
            continue
        if max(part.verts[i][1] for i in part.faces[f]) < floor + .018:
            part.mats[f] = part.mat('sole')


def arm(part, s, sleeve='shirt', extra=0.0, cuff='cuff', short=False):
    """肩から手首まで。袖の先は袖口の色。"""
    side = side_name(s)
    sx, sy = s * SHOULDER[0], SHOULDER[1]
    rows = [
        # 肩からの下がり, 横, 前後
        (-.022, .018, .020),
        (-.008, .034, .038),
        (.016, .045, .049),
        (.060, .048, .051),
        (.130, .046, .049),
        (.210, .044, .047),
        (.267, .042, .044),
        (.330, .042, .043),
        (.420, .036, .038),
        (.455, .040, .041),
        (.478, .040, .041),
        (.486, .028, .030),
    ]
    rows = lerp_profile(rows, 2)
    rings, weights, mats = [], [], []
    for d, rx, rz in rows:
        rings.append(hring(sy - d, rx + extra, rz + extra, cx=sx, n=28))
        bend = smooth(UPPER - .05, UPPER + .05, d)
        top = smooth(-.04, .0, d)
        w = {'chest': 1 - top, 'shoulder.' + side: top * (1 - bend), 'elbow.' + side: top * bend}
        weights.append(w)
        if d > .45:
            mats.append(cuff)
        elif short and d > .16:
            mats.append('forearm')
        else:
            mats.append(sleeve)
    start = len(part.verts)
    part.loft(rings, weights, mats)
    arm_rotate(s, start, part)


def hand(part, s):
    side = side_name(s)
    sx = s * SHOULDER[0]
    wy = SHOULDER[1] - UPPER - LOWER
    start = len(part.verts)
    w = {'wrist.' + side: 1}
    # 手のひらは体の内側を向く。親指は前。
    palm = lerp_profile([
        (.000, .019, .029),
        (-.020, .021, .038),
        (-.050, .019, .044),
        (-.074, .016, .043),
        (-.086, .012, .037),
    ], 2)
    rings = [hring(wy + d, rx, rz, cx=sx - s * .004, cz=.004, n=24, p=2.6) for d, rx, rz in palm]
    part.loft(rings, [w] * len(rings), ['skin'] * len(rings))
    # 指は軽く曲げて、手のひらの側へ寄せる。
    for k, (z, length) in enumerate(((.029, .064), (.011, .073), (-.007, .070), (-.024, .056))):
        f0 = len(part.verts)
        rows = [(0, .0088), (-.02, .0094), (-.04, .0088), (-length + .009, .0080), (-length + .003, .0062), (-length, .003)]
        rings = [hring(wy - .072 + d, r, r, cx=sx - s * .003, cz=.004 + z, n=12) for d, r in rows]
        part.loft(rings, [w] * len(rings), ['skin'] * len(rings))

        def curl(p, k=k):
            depth = max(0, (wy - .075) - p[1])
            return (p[0] - s * (1.1 * depth ** 2 + .05 * depth), p[1] + .55 * depth ** 2, p[2])
        part.transform(f0, curl)
    # 親指
    t0 = len(part.verts)
    rows = [(0, .013), (-.02, .012), (-.035, .010), (-.048, .006)]
    rings = [hring(-d * .0, r, r * 1.05, n=12) for d, r in rows]
    for i, (d, r) in enumerate(rows):
        rings[i] = [(x, d, z) for (x, _, z) in rings[i]]
    part.loft(rings, [w] * len(rings), ['skin'] * len(rings))
    rot = Matrix.Rotation(-.55, 3, 'X') @ Matrix.Rotation(s * .35, 3, 'Z')
    base = Vector((sx - s * .012, wy - .03, .03))
    part.transform(t0, lambda p: tuple(base + rot @ Vector(p)))
    arm_rotate(s, start, part)


def neck_and_head(part):
    hx, hy, hz = HEAD
    # 首
    rows = [(1.42, .050, .048), (1.47, .049, .046), (1.52, .046, .044), (1.57, .047, .045)]
    rings = [hring(y, rx, rz, cz=hz - .012, n=24) for y, rx, rz in rows]
    weights = [{'chest': 1 - smooth(1.49, 1.555, y), 'head': smooth(1.49, 1.555, y)} for y, _, _ in rows]
    part.loft(rings, weights, ['skin'] * len(rows))
    # 頭の輪郭は figure の顔と同じ（目・眉・口は three.js 側で上に乗せる）。
    profile = [(-.139, 0), (-.132, .047), (-.107, .087), (-.063, .115), (-.013, .126),
               (.053, .128), (.092, .117), (.128, .084), (.150, 0)]
    prof = lerp_profile([(y, r) for y, r in profile], 4)
    rings = []
    for y, r in prof:
        r = max(r, .002)
        # あごを少し細く、頬はそのまま。
        jaw = smooth(-.04, -.12, y)
        rings.append(hring(hy + y, r * (1 - .1 * jaw), .94 * r, .94 * r * (1 + .03 * smooth(0, .1, y)),
                           cx=hx, cz=hz + .012 * jaw * smooth(-.139, -.1, y), n=40))
    part.loft(rings[1:-1], [{'head': 1}] * (len(rings) - 2), ['skin'] * (len(rings) - 2))
    # 鼻と耳
    blob(part, (0, hy - .035, hz + .110), (.0145, .017, .015), {'head': 1}, 'skin')
    for s in (-1, 1):
        blob(part, (s * .124, hy - .02, hz - .004), (.019, .034, .022), {'head': 1}, 'skin',
             rot=Matrix.Rotation(s * .25, 3, 'Y'))


def blob(part, center, radii, w, material, rot=None, n=20, m=12, p=2.0):
    """楕円体。p を大きくすると角の丸い箱に近づく。"""
    start = len(part.verts)
    rings = []
    for i in range(1, m):
        phi = math.pi * i / m
        y = -math.cos(phi) * radii[1]
        r = math.sin(phi)
        rings.append(hring(y, r * radii[0], r * radii[2], n=n, p=p))
    part.loft(rings, [w] * len(rings), [material] * len(rings))
    rot = rot or Matrix.Identity(3)
    c = Vector(center)
    part.transform(start, lambda p: tuple(c + rot @ Vector(p)))


def body():
    part = Part('body')

    def mats(y):
        return 'pants' if y < 1.035 else 'shirt'
    torso(part, mats=mats)
    for s in (-1, 1):
        leg(part, s)
        shoe(part, s)
        arm(part, s, short=True)
        hand(part, s)
    neck_and_head(part)
    # ベルト
    belt = len(part.verts)
    part.loft([hring(y, .163, .106, .117, cz=-.004, n=40) for y in (1.018, 1.026, 1.042, 1.05)],
              [{'hips': 1}] * 4, ['belt'] * 4, cap_start=False, cap_end=False)
    return part


def coat():
    """医師の白衣。前が開き、腰の下まで。"""
    part = Part('coat')

    def mats(y):
        return 'coat'
    torso(part, shell=.016, skirt=True, mats=mats)
    # 前の合わせ：正面の列を開きの縁（上は襟の V 字、胸は閉じ、裾は少し開く）にそろえ、縁の間の面を消す。
    # 面の単位で消すだけだと、縁がギザギザになって細い線が残る。
    n, mid = 40, 20
    closed = {}
    for row in range(len(part.verts) // n):
        ring = part.verts[row * n:(row + 1) * n]
        y, rx = ring[0][1], ring[n // 4][0]
        cz = ring[n // 4][2]
        zf = ring[mid][2] - cz
        gap = min(.07 * smooth(1.20, 1.45, y) + .012 * smooth(.95, .85, y), .6 * rx)
        side = ring[mid - 7][0]
        # 襟元の細い段では縁が脇の列を追い越して面が折り返り、白衣の前に細い線が出る。脇より内側に収める。
        lapel = min(gap + .022, .75 * rx, .8 * side)
        gap = min(gap, .75 * lapel)
        xs = {2: gap, 3: lapel, **{k: lapel + (side - lapel) * (k - 3) / 4 for k in (4, 5, 6)}}
        for k, x in xs.items():
            z = cz + zf * (1 - (x / rx) ** 2.15) ** (1 / 2.15)
            part.verts[row * n + mid - k] = (x, y, z)
            part.verts[row * n + mid + k] = (-x, y, z)
        if gap < 1e-4:
            closed[row * n + mid + 2] = row * n + mid - 2
    keep_f, keep_m = [], []
    for f, m in zip(part.faces, part.mats):
        cols = [abs(i % n - mid) for i in f]
        if max(cols) <= 2:
            continue
        cy = sum(part.verts[i][1] for i in f) / len(f)
        keep_f.append(tuple(closed.get(i, i) for i in f))
        keep_m.append(part.mat('lapel') if max(cols) <= 3 and cy > 1.2 else m)
    part.faces, part.mats = keep_f, keep_m
    for s in (-1, 1):
        arm(part, s, sleeve='coat', extra=.012, cuff='coat')
        # 胸ポケット
        # 胸と腰のポケットの口（体の面に沿わせる）
        blob(part, (s * .098, 1.25, .124), (.034, .0035, .004), {'chest': 1}, 'lapel', n=12, m=4,
             rot=Matrix.Rotation(s * .5, 3, 'Y'))
        blob(part, (s * .112, .90, .122), (.044, .0035, .004), {'hips': 1}, 'lapel', n=12, m=4,
             rot=Matrix.Rotation(s * .55, 3, 'Y'))
    for y in (1.17, 1.08, .99):
        blob(part, (0, y, .135 + .004 * smooth(1.0, 1.15, y)), (.008, .008, .004), {'chest': smooth(1.0, 1.13, y), 'hips': 1 - smooth(1.0, 1.13, y)}, 'button', n=12, m=6)
    return part


def collar(trim):
    part = Part('collar')
    rows = [(1.430, .088, .078, .086), (1.448, .086, .076, .084), (1.468, .074, .062, .070), (1.480, .066, .055, .062)]
    part.loft([hring(y, rx, zf, zb, cz=-.006, n=40) for y, rx, zf, zb in rows],
              [{'chest': 1}] * len(rows), [trim] * len(rows), cap_start=False, cap_end=False)
    return part


def tag(name='tag', z=.125):
    part = Part(name)
    blob(part, (.104, 1.30, z), (.04, .028, .006), {'chest': 1}, 'tag', n=16, m=6)
    blob(part, (.104, 1.318, z + .005), (.038, .007, .004), {'chest': 1}, 'tagband', n=16, m=4)
    return part


def buttons():
    part = Part('buttons')
    for y in (1.29, 1.22, 1.15):
        blob(part, (0, y, .119 + .006 * smooth(1.1, 1.3, y)), (.009, .009, .004), {'chest': 1}, 'button', n=12, m=6)
    return part


def glasses():
    part = Part('glasses')
    hx, hy, hz = HEAD
    for s in (-1, 1):
        start = len(part.verts)
        first = len(part.faces)
        ring_n, tube_n = 28, 8
        ids = []
        for i in range(ring_n):
            a = 2 * math.pi * i / ring_n
            row = []
            for j in range(tube_n):
                b = 2 * math.pi * j / tube_n
                r = .036 + .0036 * math.cos(b)
                row.append(part.vert((s * .05 + r * math.cos(a), hy - .007 + .79 * r * math.sin(a), hz + .121 + .0036 * math.sin(b)),
                                     {'head': 1}))
            ids.append(row)
        for i in range(ring_n):
            for j in range(tube_n):
                a, b = ids[i][j], ids[i][(j + 1) % tube_n]
                c, d = ids[(i + 1) % ring_n][(j + 1) % tube_n], ids[(i + 1) % ring_n][j]
                part.face((a, b, c, d), 'frame')
        part.outward(first)
        # つる
        rows = [(s * .086, hz + .118), (s * .118, hz + .09), (s * .127, hz + .02), (s * .125, hz - .04)]
        rings = [hring(hy - .002, .003, .003, cx=x, cz=z, n=8) for x, z in rows]
        # 水平な輪を、つるの向きに合わせて立てる代わりに、細い円柱を少しずつ置く。
        for (x, z) in rows:
            blob(part, (x, hy - .002, z), (.004, .004, .02), {'head': 1}, 'frame', n=8, m=4)
    blob(part, (0, hy - .002, hz + .126), (.016, .003, .003), {'head': 1}, 'frame', n=8, m=4)
    return part


# ---- 髪（メタボールでまとめる） ----

def hair_meta(name, balls, negatives=()):
    """three.js の座標（頭の関節が原点）で、楕円体をメタボールとしてつなげる。"""
    hx, hy, hz = HEAD
    mb = bpy.data.metaballs.new(name)
    mb.resolution = .0085
    mb.render_resolution = .0085
    mb.threshold = .6
    obj = bpy.data.objects.new(name + '_meta', mb)
    bpy.context.scene.collection.objects.link(obj)
    for (x, y, z, w, h, d, ry, rz), sign in [(b, 1) for b in balls] + [(b, -1) for b in negatives]:
        el = mb.elements.new()
        el.type = 'ELLIPSOID'
        el.co = to_blender((hx + x, hy + y, hz + z))
        el.radius = META_K
        el.size_x, el.size_y, el.size_z = w / 2, d / 2, h / 2
        el.stiffness = 2.2
        el.use_negative = sign < 0
        # three の YXZ 回転（ry → rz）を Blender の軸に直す。
        q = (Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rz, 4, 'Y')).to_quaternion()
        el.rotation = q
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    bpy.data.objects.remove(obj)
    return mesh


def calibrate():
    mb = bpy.data.metaballs.new('cal')
    mb.resolution = .02
    mb.threshold = .6
    obj = bpy.data.objects.new('cal', mb)
    bpy.context.scene.collection.objects.link(obj)
    el = mb.elements.new()
    el.type = 'ELLIPSOID'
    el.radius = 1
    el.size_x = el.size_y = el.size_z = 1
    el.stiffness = 2.2
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ext = max(v.co.x for v in mesh.vertices)
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(mesh)
    return ext


def hair_styles():
    short = [
        (0, .05, -.028, .27, .25, .236, 0, 0),
        (0, .112, -.003, .258, .11, .222, 0, 0),
        (-.114, .057, .02, .052, .14, .112, -.13, -.15),
        (.114, .057, .02, .052, .14, .112, .13, .15),
        (-.043, .119, .079, .205, .085, .099, -.31, .39),
        (.082, .114, .056, .124, .084, .125, .36, -.67),
        # 毛束：前髪の房、つむじ、後ろのはね。輪郭を崩して、かぶり物に見えないようにする。
        (-.075, .098, .112, .07, .05, .05, -.5, .75),
        (-.02, .112, .118, .075, .048, .05, -.1, .35),
        (.04, .108, .112, .07, .045, .05, .35, -.3),
        # 後ろは大きくゆるい面だけにして、でこぼこを出さない。
        (0, .13, -.06, .2, .07, .16, 0, 0),
        (0, .05, -.12, .2, .1, .08, 0, 0),
    ]
    older = [list(b) for b in short]
    older[4] = (-.043, .124, .079, .205, .085, .099, -.31, .21)
    long = short + [
        (0, -.024, -.067, .302, .35, .205, 0, 0),
        (-.128, -.024, -.027, .062, .301, .156, 0, -.09),
        (.128, -.024, -.027, .062, .301, .156, 0, .09),
        # 毛先の房
        (-.085, -.185, -.07, .09, .07, .1, -.2, -.25),
        (.085, -.185, -.07, .09, .07, .1, .2, .25),
        (0, -.2, -.105, .12, .06, .08, 0, 0),
        (-.125, -.13, .0, .05, .1, .07, 0, -.2),
        (.125, -.13, .0, .05, .1, .07, 0, .2),
    ]
    bun = short + [(0, .076, -.161, .16, .151, .136, 0, 0)]
    # 顔の前に出ないよう、顔の面を負のメタボールで削る。
    face_cut = [(0, -.045, .17, .23, .2, .12, 0, 0)]
    # 襟足を短く刈り上げる（長い髪には使わない）。
    nape = face_cut + [(0, -.1, -.11, .27, .1, .15, 0, 0), (0, -.07, -.16, .22, .08, .1, 0, 0),
                       (-.14, -.06, -.07, .08, .1, .12, 0, 0), (.14, -.06, -.07, .08, .1, .12, 0, 0)]
    return {
        'hair_short': (short, nape),
        'hair_older': (older, nape),
        'hair_long': (long, face_cut),
        'hair_bun': (bun, nape),
    }


def grey_sides():
    return [(-.123, .036, .04, .034, .112, .061, -.29, -.12), (.123, .036, .04, .034, .112, .061, .29, .12)]


# ---- Blender に出す ----

BONES = {
    'hips': (None, (0, STANDING, 0), (0, STANDING + .2, 0)),
    'chest': ('hips', (0, STANDING, 0), (0, STANDING + .4, 0)),
    'head': ('chest', HEAD, (HEAD[0], HEAD[1] + .2, HEAD[2])),
}
for _s in (-1, 1):
    _n = side_name(_s)
    _a = _s * ARM_OPEN
    _sh = (_s * SHOULDER[0], SHOULDER[1], 0)
    _el = (_sh[0] + UPPER * math.sin(_a), _sh[1] - UPPER * math.cos(_a), 0)
    _wr = (_el[0] + LOWER * math.sin(_a), _el[1] - LOWER * math.cos(_a), 0)
    _hd = (_wr[0] + .1 * math.sin(_a), _wr[1] - .1 * math.cos(_a), 0)
    BONES['shoulder.' + _n] = ('chest', _sh, _el)
    BONES['elbow.' + _n] = ('shoulder.' + _n, _el, _wr)
    BONES['wrist.' + _n] = ('elbow.' + _n, _wr, _hd)
    _hp = (_s * HIP_X, STANDING, 0)
    _kn = (_s * HIP_X, STANDING - THIGH, 0)
    _an = (_s * HIP_X, STANDING - THIGH - SHIN, 0)
    BONES['hip.' + _n] = ('hips', _hp, _kn)
    BONES['knee.' + _n] = ('hip.' + _n, _kn, _an)
    BONES['ankle.' + _n] = ('knee.' + _n, _an, (_an[0], _an[1] - .05, .12))


def make_armature():
    arm_data = bpy.data.armatures.new('rig')
    rig = bpy.data.objects.new('rig', arm_data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, head, tail) in BONES.items():
        b = arm_data.edit_bones.new(name)
        b.head = to_blender(head)
        b.tail = to_blender(tail)
        if parent:
            b.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


MATERIAL_COLORS = {
    'skin': '#f4c3ab', 'shirt': '#627f98', 'forearm': '#627f98', 'cuff': '#f3f1ed', 'pants': '#5c5149',
    'shoe': '#493d3c', 'sole': '#2d2826', 'belt': '#3a3330', 'hair': '#9a9996', 'hairlight': '#cfcecb',
    'coat': '#ffffff', 'lapel': '#f2f5f6', 'collar': '#f1efeb', 'tag': '#ffffff', 'tagband': '#326863',
    'button': '#eadac8', 'pocket': '#f4f6f7', 'frame': '#303b44', 'eye': '#3a2c2b', 'lip': '#864f49',
}


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    h = MATERIAL_COLORS.get(name, '#cccccc').lstrip('#')
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb]
    mat.diffuse_color = (*lin, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (*lin, 1)
        bsdf.inputs['Roughness'].default_value = .55 if name.startswith('hair') else .7
    return mat


def to_object(part, rig):
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata([to_blender(p) for p in part.verts], [], part.faces)
    for name in part.materials:
        mesh.materials.append(material(name))
    for poly, m in zip(mesh.polygons, part.mats):
        poly.material_index = m
        poly.use_smooth = True
    mesh.validate()
    obj = bpy.data.objects.new(part.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    groups = {}
    for i, w in enumerate(part.weights):
        total = sum(w.values()) or 1
        for bone, value in w.items():
            if value <= 1e-4:
                continue
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i], value / total, 'REPLACE')
    bind(obj, rig)
    return obj


def mesh_object(name, mesh, bone, rig):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for p in mesh.polygons:
        p.use_smooth = True
    g = obj.vertex_groups.new(name=bone)
    g.add(list(range(len(mesh.vertices))), 1, 'REPLACE')
    bind(obj, rig)
    return obj


def bind(obj, rig):
    obj.parent = rig
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = rig


def main():
    global META_K
    bpy.ops.wm.read_factory_settings(use_empty=True)
    META_K = 1 / calibrate()
    rig = make_armature()
    objs = [to_object(body(), rig), to_object(coat(), rig), to_object(tag(), rig), to_object(tag('tag_coat', .146), rig),
            to_object(buttons(), rig), to_object(glasses(), rig), to_object(collar('collar'), rig)]
    for name, (balls, cut) in hair_styles().items():
        mesh = hair_meta(name, balls, cut)
        mesh.materials.append(material('hair'))
        objs.append(mesh_object(name, mesh, 'head', rig))
    mesh = hair_meta('hair_grey', grey_sides())
    mesh.materials.append(material('hairlight'))
    objs.append(mesh_object('hair_grey', mesh, 'head', rig))
    for o in objs:
        print('part', o.name, len(o.data.vertices), 'verts')
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_skins=True,
                              export_animations=False, export_materials='EXPORT', export_yup=True,
                              export_apply=False, export_normals=True, export_texcoords=False)
    print('wrote', OUT)
    if PREVIEW:
        objs.append(to_object(face_preview(), rig))
        preview(rig, objs)


def face_preview():
    """見本だけに出す目・眉・口（ゲームでは three.js の顔がこの位置に乗る）。"""
    part = Part('face')
    hx, hy, hz = HEAD
    w = {'head': 1}
    for s in (-1, 1):
        blob(part, (s * .045, hy - .006, hz + .111), (.0105, .0145, .007), w, 'eye', n=12, m=8)
        blob(part, (s * .047, hy + .035, hz + .113), (.0245, .005, .005), w, 'hair', n=12, m=6,
             rot=Matrix.Rotation(-.11 * s, 3, 'Z'))
    blob(part, (0, hy - .078, hz + .101), (.019, .004, .0045), w, 'lip', n=12, m=6)
    return part


def preview(rig, objs):
    """見本：骨は基準の姿勢のまま、正面と斜めから撮る。"""
    scene = bpy.context.scene
    for o in objs:
        o.hide_render = o.name not in ('body', 'face', 'hair_older', 'hair_grey', 'glasses', 'collar', 'buttons')
    # 2 体目：医師
    show = {'body', 'face', 'coat', 'hair_short', 'tag_coat'}
    copies = []
    for o in objs:
        if o.name in show:
            c = o.copy()
            c.data = o.data.copy()
            if o.name == 'body':
                for i, m in enumerate(c.data.materials):
                    if m.name in ('shirt', 'forearm'):
                        c.data.materials[i] = material('coat')
            scene.collection.objects.link(c)
            c.hide_render = False
            c.location.x = .75
            copies.append(c)
    hair_dark = bpy.data.materials.new('hair_dark')
    hair_dark.use_nodes = True
    hair_dark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.03, .025, .022, 1)
    hair_dark.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5
    for c in copies:
        if c.name.startswith('hair_short'):
            c.data.materials[0] = hair_dark
    # 3 体目：長い髪の患者
    for o in objs:
        if o.name in ('body', 'face', 'hair_long', 'collar', 'buttons'):
            c = o.copy()
            c.data = o.data.copy()
            scene.collection.objects.link(c)
            c.hide_render = False
            c.location.x = -.75
            if o.name == 'hair_long':
                c.data.materials[0] = hair_dark
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = 50
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (1.3, -2.9, 1.5)
    look = Vector((0, 0, .95)) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))
    fill.data.energy = 220
    fill.data.size = 3
    fill.location = (-2.5, -2, 2.4)
    fill.rotation_euler = Vector((2.5, 2, -1.4)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(fill)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.82, .82, .8, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .55
    scene.world = world
    bpy.ops.mesh.primitive_plane_add(size=8)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1200, 900
    scene.render.filepath = PREVIEW
    scene.view_settings.view_transform = 'Standard'
    bpy.ops.render.render(write_still=True)
    cam.location = (.75 + .9, -1.5, 1.45)
    look = Vector((.75, 0, 1.25)) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = PREVIEW.replace('.png', '-close.png')
    bpy.ops.render.render(write_still=True)
    cam.location = (-1.2, 2.6, 1.5)
    look = Vector((0, 0, 1.0)) - cam.location
    cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = PREVIEW.replace('.png', '-back.png')
    bpy.ops.render.render(write_still=True)
    print('preview', PREVIEW)


META_K = 1.0
main()
