# 人物の体・髪・服を Blender で作り、骨入りの glb に書き出す。
# 使い方: blender -b --factory-startup --python scripts/blender/people.py -- <出力.glb> [見本.png]
#
# 座標は three.js の向き（y が上、+z が正面、+x が本人の左）で考え、最後に Blender の向きへ直す。
# 関節の位置は src/presentation/scene/people/figure.ts と同じ。腕だけは、少し外へ開いた形で作る
# （three.js 側で、肩を ARM_OPEN だけ開いた姿勢を基準にして骨に結びつける）。
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from head import build_head  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else 'figures.glb'
PREVIEW = ARGS[1] if len(ARGS) > 1 else None

STANDING = .968
HEAD = (0, STANDING + .677, .011)
# 肩峰は身長の約 0.818、上腕 0.186・前腕 0.146（Drillis & Contini）。手首の高さは前と同じ約 0.88 m。
# 肩の x は、肩峰幅が日本人の成人男性の目安（約 39 cm）になる値。
SHOULDER = (.176, STANDING + .467)
UPPER, LOWER = .31, .245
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
        self.colors = []
        self.faces = []
        self.mats = []
        self.materials = []

    def mat(self, name):
        if name not in self.materials:
            self.materials.append(name)
        return self.materials.index(name)

    def vert(self, p, w, c=None):
        self.verts.append(p)
        self.weights.append(w)
        self.colors.append(c)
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

def torso(part, shell=0.0, skirt=False, mats=None, hem=None):
    """胴。shell を足すと白衣のように一回り大きくなる。hem を渡すと、その高さで裾を開けて切る（カーディガン）。"""
    rows = [
        # y, 横, 前, 後ろ, 前後のずれ
        (.865, .118, .085, .095, 0),
        (.905, .160, .106, .121, -.004),
        (.965, .170, .109, .127, -.006),
        (1.03, .158, .101, .112, -.004),
        (1.10, .143, .095, .098, 0),
        (1.18, .147, .103, .099, .004),
        (1.26, .158, .112, .102, .008),
        (1.33, .165, .112, .102, .006),
        (1.39, .166, .104, .099, .003),
        (1.428, .172, .095, .093, 0),
        (1.452, .164, .084, .086, -.002),
        (1.470, .130, .071, .077, -.005),
        (1.486, .086, .058, .064, -.006),
        (1.498, .060, .050, .054, -.006),
    ]
    if skirt:
        rows = [(.70, .205, .150, .160, -.004), (.80, .196, .140, .152, -.006)] + rows[2:]
    rows = lerp_profile(rows, 2)
    if hem:
        rows = [r for r in rows if r[0] >= hem]
    rings, weights, materials = [], [], []
    for y, rx, zf, zb, cz in rows:
        k = shell * (1 if y < 1.44 else .75)
        rings.append(hring(y, rx + k, zf + k, zb + k, cz=cz, n=40, p=2.15))
        w = {}
        chest = smooth(1.0, 1.13, y)
        w['hips'] = 1 - chest
        w['chest'] = chest
        weights.append(w)
        materials.append(mats(y) if mats else 'shirt')
    start = len(part.verts)
    part.loft(rings, weights, materials, cap_start=not (skirt or hem), cap_end=False)
    # 肩のまわりは腕にも少しついていく。骨盤の下は太ももにも少しついていく。
    for i in range(start, len(part.verts)):
        x, y, z = part.verts[i]
        w = dict(part.weights[i])
        sh = .5 * smooth(.10, .165, abs(x)) * smooth(1.32, 1.43, y)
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
        (-.012, .018, .020),
        (-.001, .034, .038),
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
    # 上の値は上腕 .267・前腕 .216 で決めた形。今の長さに合わせて伸ばす。
    rows = [(d * UPPER / .267 if d <= .267 else UPPER + (d - .267) * LOWER / .216, rx, rz) for d, rx, rz in rows]
    # 上腕は日本人の目安（周り約 27 cm）に合わせて細くする。肘から先はそのまま。
    rows = [(d, rx * (1 - .07 * smooth(UPPER + .03, UPPER - .03, d)), rz * (1 - .07 * smooth(UPPER + .03, UPPER - .03, d))) for d, rx, rz in rows]
    rows = lerp_profile(rows, 2)
    rings, weights, mats = [], [], []
    for d, rx, rz in rows:
        # 白衣の袖は肩の上で細め、肩パッドのような角を作らない。
        e = extra * (.35 + .65 * smooth(.0, .09, d))
        rings.append(hring(sy - d, rx + e, rz + e, cx=sx, n=28))
        bend = smooth(UPPER - .05, UPPER + .05, d)
        top = smooth(-.04, .0, d)
        w = {'chest': 1 - top, 'shoulder.' + side: top * (1 - bend), 'elbow.' + side: top * bend}
        weights.append(w)
        if d > UPPER + .183 * LOWER / .216:
            mats.append(cuff)
        elif short and d > .16 * UPPER / .267:
            mats.append('forearm')
        else:
            mats.append(sleeve)
    start = len(part.verts)
    part.loft(rings, weights, mats)
    arm_rotate(s, start, part)


# 指の骨：四指は付け根（指）と中ほど（指先）の2つ、親指は1つ。figure.ts の指の関節と同じ位置。
KNUCKLE = .075
TIP = .034
THUMB = (-.012, -.03, .03)


def finger_weight(side, depth):
    """手首から下へ depth 下がった点の重み。付け根と中ほどで、隣の骨へなめらかに移す。"""
    a = smooth(KNUCKLE - .012, KNUCKLE + .006, depth)
    b = smooth(KNUCKLE + TIP - .008, KNUCKLE + TIP + .006, depth)
    return {'wrist.' + side: 1 - a, 'finger.' + side: a * (1 - b), 'tip.' + side: a * b}


def hand(part, s):
    side = side_name(s)
    sx = s * SHOULDER[0]
    wy = SHOULDER[1] - UPPER - LOWER
    start = len(part.verts)
    # 手のひらは体の内側を向く。親指は前。下の端は指の付け根の骨にも少しついていく。
    palm = lerp_profile([
        (.000, .019, .029),
        (-.020, .021, .038),
        (-.050, .019, .044),
        (-.074, .016, .043),
        (-.086, .012, .037),
    ], 2)
    rings = [hring(wy + d, rx, rz, cx=sx - s * .004, cz=.004, n=24, p=2.6) for d, rx, rz in palm]
    part.loft(rings, [finger_weight(side, -d) for d, _, _ in palm], ['skin'] * len(rings))
    # 指はほぼまっすぐに作り、曲げは骨に任せる（座る・握る・打鍵で曲げ方を変える）。小指ほど少し曲げておく。
    for k, (z, length) in enumerate(((.029, .064), (.011, .073), (-.007, .070), (-.024, .056))):
        f0 = len(part.verts)
        rows = [(0, .0088), (-.02, .0094), (-.04, .0088), (-length + .009, .0080), (-length + .003, .0062), (-length, .003)]
        rows = lerp_profile(rows, 2)
        rings = [hring(wy - .072 + d, r, r, cx=sx - s * .003, cz=.004 + z, n=12) for d, r in rows]
        part.loft(rings, [finger_weight(side, .072 - d) for d, _ in rows], ['skin'] * len(rings))

        def curl(p, k=k):
            depth = max(0, (wy - KNUCKLE) - p[1])
            bend = .35 + .2 * k
            return (p[0] - s * bend * (1.1 * depth ** 2 + .05 * depth), p[1] + bend * .55 * depth ** 2, p[2])
        part.transform(f0, curl)
    # 親指
    t0 = len(part.verts)
    rows = [(0, .013), (-.02, .012), (-.035, .010), (-.048, .006)]
    rings = [hring(-d * .0, r, r * 1.05, n=12) for d, r in rows]
    for i, (d, r) in enumerate(rows):
        rings[i] = [(x, d, z) for (x, _, z) in rings[i]]
    tw = [{'wrist.' + side: 1 - t, 'thumb.' + side: t} for t in (.15, .7, 1, 1)]
    part.loft(rings, tw, ['skin'] * len(rings))
    rot = Matrix.Rotation(-.55, 3, 'X') @ Matrix.Rotation(s * .35, 3, 'Z')
    base = Vector((sx + s * THUMB[0], wy + THUMB[1], THUMB[2]))
    part.transform(t0, lambda p: tuple(base + rot @ Vector(p)))
    arm_rotate(s, start, part)


def neck(part):
    hx, hy, hz = HEAD
    # 首。上の端は頭の中に隠れる。後ろ（うなじ）を少し高く。
    rows = [(1.44, .060, .055), (1.49, .058, .053), (1.53, .055, .051), (1.575, .053, .048)]
    rings = [hring(y, rx, rz, cz=hz - .016, n=24) for y, rx, rz in rows]
    weights = [{'chest': 1 - smooth(1.50, 1.56, y), 'head': smooth(1.50, 1.56, y)} for y, _, _ in rows]
    part.loft(rings, weights, ['skin'] * len(rows))


def head_part(kind):
    part = Part(kind)
    build_head(part, kind, HEAD, {'head': 1})
    return part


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
    neck(part)
    # ベルト
    belt = len(part.verts)
    part.loft([hring(y, .163, .106, .117, cz=-.004, n=40) for y in (1.018, 1.026, 1.042, 1.05)],
              [{'hips': 1}] * 4, ['belt'] * 4, cap_start=False, cap_end=False)
    return part


def coat(name='coat', knit=False):
    """医師の白衣。前が開き、腰の下まで。knit なら患者の前開きのカーディガン（腰まで、ボタンを留める）。"""
    part = Part(name)
    cloth = 'knit' if knit else 'coat'

    def mats(y):
        return cloth
    if knit:
        torso(part, shell=.009, mats=mats, hem=.93)
    else:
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
        if knit:
            # カーディガンは胸の下まで V に開き、裾は閉じる。
            gap = min(.055 * smooth(1.16, 1.46, y), .6 * rx)
        else:
            gap = min(.07 * smooth(1.24, 1.50, y) + .012 * smooth(.95, .85, y), .6 * rx)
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
        keep_m.append(part.mat('lapel') if max(cols) <= 3 and cy > 1.2 and not knit else m)
    part.faces, part.mats = keep_f, keep_m
    if knit:
        for s in (-1, 1):
            arm(part, s, sleeve='knit', extra=.007, cuff='knit')
        # 裾のゴム編みと、前のボタン。
        part.loft([hring(y, .171, .118, .125, cz=-.004, n=40) for y in (.93, .945, .96)],
                  [{'hips': 1}] * 3, ['knit'] * 3, cap_start=False, cap_end=False)
        for y in (1.11, 1.03, .96):
            w = smooth(1.0, 1.13, y)
            blob(part, (0, y, .122 + .004 * smooth(1.0, 1.15, y)), (.008, .008, .004), {'chest': w, 'hips': 1 - w}, 'button', n=12, m=6)
        return part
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
    rows = [(1.462, .090, .079, .087), (1.476, .088, .075, .083), (1.490, .078, .063, .071), (1.501, .071, .056, .063)]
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
    """細い金属枠の眼鏡。レンズは目の前、つるは耳の上まで。"""
    part = Part('glasses')
    hx, hy, hz = HEAD
    lens_z = hz + .088
    for s in (-1, 1):
        first = len(part.faces)
        ring_n, tube_n = 32, 6
        ids = []
        for i in range(ring_n):
            a = 2 * math.pi * i / ring_n
            row = []
            for j in range(tube_n):
                b = 2 * math.pi * j / tube_n
                r = .0215 + .0012 * math.cos(b)
                # 角を少し残した丸み（ボストン型）。外側の上を少し高く。
                ca, sa = math.cos(a), math.sin(a)
                px = spow(ca, .85) * r * 1.08
                py = spow(sa, .85) * r * .82 + .002 * ca * s * max(0, sa)
                row.append(part.vert((s * .032 + px, hy - .001 + py, lens_z + .0012 * math.sin(b) - .004 * (px * s) / .023),
                                     {'head': 1}))
            ids.append(row)
        for i in range(ring_n):
            for j in range(tube_n):
                a, b = ids[i][j], ids[i][(j + 1) % tube_n]
                c, d = ids[(i + 1) % ring_n][(j + 1) % tube_n], ids[(i + 1) % ring_n][j]
                part.face((a, b, c, d), 'frame')
        part.outward(first)
        # つる：レンズの外から耳の上へ、細い棒をつなぐ。
        pts = [(s * .0555, hy + .004, lens_z - .006), (s * .07, hy + .004, lens_z - .03),
               (s * .078, hy + .002, hz - .02), (s * .079, hy - .006, hz - .045)]
        for (x0, y0, z0), (x1, y1, z1) in zip(pts, pts[1:]):
            first = len(part.faces)
            rows = []
            for k in range(5):
                t = k / 4
                cx, cy, cz = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t
                rows.append([(cx + .0012 * math.cos(2 * math.pi * q / 6), cy + .0012 * math.sin(2 * math.pi * q / 6), cz)
                             for q in range(6)])
            part.loft(rows, [{'head': 1}] * len(rows), ['frame'] * len(rows))
    # ブリッジ
    rows = []
    for k in range(7):
        x = -.011 + .022 * k / 6
        y = hy + .004 + .003 * (1 - (x / .011) ** 2)
        rows.append([(x, y + .0011 * math.sin(2 * math.pi * q / 6), lens_z + .002 + .0011 * math.cos(2 * math.pi * q / 6))
                     for q in range(6)])
    part.loft(rows, [{'head': 1}] * 7, ['frame'] * 7)
    return part


# ---- 髪（メタボールでまとめる） ----

def hair_meta(name, balls, negatives=()):
    """three.js の座標（頭の関節が原点）で、楕円体をメタボールとしてつなげる。"""
    hx, hy, hz = HEAD
    mb = bpy.data.metaballs.new(name)
    mb.resolution = .0055
    mb.render_resolution = .0055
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
    """(x, y, z, 幅, 高さ, 奥行き, y 回り, z 回り)。頭の関節（目の高さ）が原点。頭の骨は幅 0.155・高さ 0.23。"""
    cap = [
        (0, .032, -.016, .17, .182, .224, 0, 0),
        (0, .03, -.075, .16, .14, .1, 0, 0),
    ]
    # 男性：横分け。分け目の左右で少し高さを変え、前髪を額の上で流す。
    # 天辺を平らにしないよう、帽子の上に足す球は小さく、前に寄せる。
    short = [
        (0, .032, -.016, .166, .186, .222, 0, 0),
        (0, .028, -.075, .156, .136, .1, 0, 0),
        (-.022, .082, .05, .1, .04, .08, -.3, .2),
        (.03, .078, .046, .08, .036, .08, .3, -.3),
    ]
    face = (0, -.035, .1, .15, .17, .12, 0, 0)
    ears = [(-.088, -.025, -.005, .05, .065, .06, 0, 0), (.088, -.025, -.005, .05, .065, .06, 0, 0)]
    nape = [(0, -.085, -.09, .2, .09, .13, 0, 0),
            (-.08, -.06, .04, .05, .07, .08, 0, 0), (.08, -.06, .04, .05, .07, .08, 0, 0)]
    # 高齢：少し薄く、生え際を上げる。こめかみは hair_grey で明るく。
    older = [
        (0, .03, -.018, .168, .186, .222, 0, 0),
        (0, .028, -.075, .158, .135, .1, 0, 0),
        (0, .078, -.012, .145, .065, .18, 0, 0),
        (-.02, .09, .035, .1, .04, .08, -.3, .15),
    ]
    older_face = (0, -.028, .1, .15, .19, .12, 0, 0)
    # 女性の患者：あごの下までのボブ。前髪を斜めに流す。
    long = cap + [
        (0, .072, -.022, .146, .065, .17, 0, 0),
        (0, -.04, -.07, .18, .2, .11, 0, 0),
        (-.074, -.045, -.002, .04, .2, .11, 0, -.05),
        (.074, -.045, -.002, .04, .2, .11, 0, .05),
        (-.062, -.128, -.04, .07, .05, .1, 0, 0),
        (.062, -.128, -.04, .07, .05, .1, 0, 0),
        (0, -.132, -.08, .12, .05, .08, 0, 0),
        (-.022, .066, .088, .1, .035, .03, -.3, .25),
        (.03, .072, .083, .07, .03, .03, .3, -.2),
    ]
    long_face = [(0, -.03, .105, .13, .16, .1, 0, 0)]
    # 女性の職員：後ろでまとめる。
    bun = cap + [(0, .072, -.01, .148, .065, .186, 0, 0), (0, .035, -.127, .068, .064, .058, 0, 0)]
    # 男性の別の形：短く刈り込み、前を少しだけ立てる。
    crop = [
        (0, .034, -.018, .161, .176, .214, 0, 0),
        (0, .026, -.074, .15, .128, .094, 0, 0),
        (.004, .084, .04, .118, .03, .07, 0, 0),
    ]
    # 年配の女性：短めのパーマ。小さな房を頭のまわりに並べる。
    perm = [(0, .036, -.018, .16, .17, .212, 0, 0), (0, .026, -.072, .152, .13, .1, 0, 0)]
    for k in range(14):
        t = 2 * math.pi * k / 14
        if math.sin(t) > .55:
            continue
        perm.append((.084 * math.cos(t), .045 + .02 * (k % 2), .07 * math.sin(t) - .02, .062, .07, .062, 0, 0))
    perm += [(-.03, .095, .02, .07, .05, .07, 0, 0), (.032, .098, -.02, .07, .05, .07, 0, 0), (0, .1, -.06, .07, .05, .07, 0, 0)]
    # 女性の患者の別の形：後ろで一つに結ぶ。
    pony = cap + [
        (0, .072, -.018, .148, .066, .18, 0, 0),
        (0, .005, -.128, .055, .055, .05, 0, 0),
        (0, -.055, -.138, .046, .085, .045, 0, 0),
        (0, -.115, -.128, .036, .07, .036, 0, 0),
    ]
    return {
        'hair_crop': (crop, [face] + ears + nape),
        'hair_perm': (perm, [older_face] + ears),
        'hair_pony': (pony, [face] + ears),
        'hair_short': (short, [face] + ears + nape),
        'hair_older': (older, [older_face] + ears + nape),
        'hair_long': (long, long_face),
        'hair_bun': (bun, [face] + ears + nape),
    }


def grey_sides():
    return [(-.077, .015, -.025, .014, .06, .07, 0, 0), (.077, .015, -.025, .014, .06, .07, 0, 0)]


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
    _d = (math.sin(_a), -math.cos(_a), 0)
    _kn1 = tuple(w + KNUCKLE * d for w, d in zip(_wr, _d))
    _kn2 = tuple(w + (KNUCKLE + TIP) * d for w, d in zip(_wr, _d))
    BONES['finger.' + _n] = ('wrist.' + _n, _kn1, _kn2)
    BONES['tip.' + _n] = ('finger.' + _n, _kn2, tuple(w + (KNUCKLE + TIP + .035) * d for w, d in zip(_wr, _d)))
    _c, _sn = math.cos(_a), math.sin(_a)
    _tx, _ty = _s * THUMB[0], THUMB[1]
    _th = (_wr[0] + _tx * _c - _ty * _sn, _wr[1] + _tx * _sn + _ty * _c, THUMB[2])
    BONES['thumb.' + _n] = ('wrist.' + _n, _th, (_th[0], _th[1] - .04, _th[2] + .02))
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
    'coat': '#ffffff', 'knit': '#7a6a5a', 'lapel': '#f2f5f6', 'collar': '#f1efeb', 'tag': '#ffffff', 'tagband': '#326863',
    'button': '#eadac8', 'pocket': '#f4f6f7', 'frame': '#303b44', 'eye': '#3a2c2b', 'lip': '#864f49',
    'eyewhite': '#efe8e0', 'brow': '#3d302c', 'mouth': '#7a4a44',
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
    if any(c is not None for c in part.colors):
        # 肌の色に掛ける倍率（唇・頬・しわ）。three.js では vertexColors で使う。
        attr = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(part.colors):
            r, g, b = c or (1, 1, 1)
            attr.data[i].color = (r, g, b, 1)
        mesh.color_attributes.active_color = attr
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
    objs = [to_object(body(), rig), to_object(coat(), rig), to_object(coat('cardigan', knit=True), rig), to_object(tag(), rig), to_object(tag('tag_coat', .146), rig),
            to_object(buttons(), rig), to_object(glasses(), rig), to_object(collar('collar'), rig)]
    objs += [to_object(head_part(kind), rig) for kind in ('head_man', 'head_woman', 'head_older')]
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
    options = dict(filepath=OUT, export_format='GLB', use_selection=True, export_skins=True,
                   export_animations=False, export_materials='EXPORT', export_yup=True,
                   export_apply=False, export_normals=True, export_texcoords=False)
    # 頂点の色（頭だけが持つ）を書き出す。版によって引数の名前が違う。
    for extra in (dict(export_vertex_color='ACTIVE'), dict(export_colors=True), {}):
        try:
            bpy.ops.export_scene.gltf(**options, **extra)
            break
        except TypeError:
            continue
    print('wrote', OUT)
    if PREVIEW:
        objs.append(to_object(face_preview(), rig))
        preview(rig, objs)


def face_preview():
    """見本だけに出す目・眉・口（ゲームでは three.js の顔がこの位置に乗る。face.ts と同じ値）。"""
    part = Part('face')
    hx, hy, hz = HEAD
    w = {'head': 1}
    for s in (-1, 1):
        blob(part, (s * .031, hy - .001, hz + .0675), (.0135, .0058, .005), w, 'eyewhite', n=16, m=8)
        blob(part, (s * .0305, hy - .001, hz + .0718), (.0054, .0054, .0012), w, 'eye', n=12, m=6)
        blob(part, (s * .031, hy + .0045, hz + .0715), (.0145, .0012, .0016), w, 'eye', n=12, m=4,
             rot=Matrix.Rotation(-.06 * s, 3, 'Z'))
        # まつげ（face.ts の上まぶたの帯）
        blob(part, (s * .032, hy + .0053, hz + .0722), (.0135, .0011, .0018), w, 'eye', n=12, m=4,
             rot=Matrix.Rotation(-.06 * s, 3, 'Z'))
        blob(part, (s * .033, hy + .0215, hz + .0815), (.019, .0026, .002), w, 'brow', n=12, m=6,
             rot=Matrix.Rotation(-.1 * s, 3, 'Z'))
    blob(part, (0, hy - .0635, hz + .0975), (.0175, .0011, .0012), w, 'mouth', n=12, m=4)
    return part


PREVIEW_LOOKS = [
    # 名前, x, 部品, 色の差し替え
    ('man', -1.05, ('body', 'collar', 'buttons', 'head_man', 'hair_short', 'face'),
     {'shirt': '#5e827a', 'forearm': '#5e827a', 'hair': '#393638', 'pants': '#384e64'}),
    ('woman', -.35, ('body', 'collar', 'cardigan', 'head_woman', 'hair_pony', 'face'),
     {'shirt': '#f1efeb', 'forearm': '#f1efeb', 'knit': '#b57a71', 'hair': '#5e4841', 'pants': '#384e64'}),
    ('older', .35, ('body', 'head_older', 'hair_perm', 'glasses', 'face'),
     {'hair': '#9a9996'}),
    ('doctor', 1.05, ('body', 'coat', 'tag_coat', 'head_man', 'hair_short', 'face'),
     {'shirt': '#ffffff', 'forearm': '#ffffff', 'hair': '#413532', 'pants': '#314558'}),
]


def tinted(name, color):
    key = name + color
    mat = bpy.data.materials.get(key)
    if mat:
        return mat
    mat = material(name).copy()
    mat.name = key
    h = color.lstrip('#')
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb]
    next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (*lin, 1)
    return mat


def skin_with_colors():
    """頭の肌：頂点の色を肌の色に掛ける（ゲームの vertexColors と同じ）。"""
    mat = material('skin').copy()
    mat.name = 'skin_head'
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    attr = nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    mul = nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs[0].default_value = 1
    mul.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
    links.new(attr.outputs['Color'], mul.inputs[7])
    links.new(mul.outputs[2], bsdf.inputs['Base Color'])
    return mat


def preview(rig, objs):
    """見本：骨は基準の姿勢のまま、4人を並べて全身・顔の正面・斜め・後ろから撮る。"""
    scene = bpy.context.scene
    by_name = {o.name: o for o in objs}
    head_skin = skin_with_colors()
    for o in objs:
        o.hide_render = True
    for _, x, names, paint in PREVIEW_LOOKS:
        for name in names:
            o = by_name[name]
            c = o.copy()
            c.data = o.data.copy()
            scene.collection.objects.link(c)
            c.hide_render = False
            c.location.x = x
            for i, m in enumerate(c.data.materials):
                base = m.name
                if name.startswith('head') and base == 'skin':
                    c.data.materials[i] = head_skin
                elif base in paint:
                    c.data.materials[i] = tinted(base, paint[base])
    cam_data = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(25))
    scene.collection.objects.link(sun)
    fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))
    fill.data.energy = 260
    fill.data.size = 3
    fill.location = (-2.5, -2.5, 2.2)
    fill.rotation_euler = Vector((2.5, 2.5, -.6)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(fill)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.82, .82, .8, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .6
    scene.world = world
    bpy.ops.mesh.primitive_plane_add(size=10)
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.view_settings.view_transform = 'Standard'

    def shoot(suffix, location, target, lens):
        cam.location = location
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        scene.render.filepath = PREVIEW.replace('.png', suffix + '.png')
        bpy.ops.render.render(write_still=True)
    hy = HEAD[1]
    shoot('', (.4, -4.6, 1.1), (0, 0, .9), 40)
    for name, x, _, _ in PREVIEW_LOOKS:
        shoot('-' + name, (x + .28, -.62, hy + .02), (x, 0, hy - .03), 70)
    shoot('-profile', (-1.05 - .55, -.02, hy), (-1.05, -.02, hy - .02), 85)
    shoot('-back', (-.6, 3.6, 1.4), (0, 0, 1.0), 45)
    print('preview', PREVIEW)


META_K = 1.0
main()
