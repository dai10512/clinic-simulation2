# 人の頭（顔の面・鼻・唇・あご・耳）を作る。people.py から呼ぶ。
# 座標は three.js の向き（y が上、+z が正面、+x が本人の左）で、頭の関節（目の高さ）を原点にした値。
# 大人の比率：頭の高さ約 0.23 m、幅約 0.155 m、奥行き約 0.2 m。目は頭の高さのほぼ真ん中。
# 目・眉・口の線は three.js 側（face.ts）で、この面の上に乗せる（表情を動かすため）。
#
# 作り方：楕円体を元に、あご・後頭部・首の付け根を寄せ、鼻や唇などをなめらかなふくらみ・へこみで足す。
# しわや唇の色は頂点の色（肌の色に掛ける倍率）で入れ、材質を増やさない。
import math

# 頭の芯（楕円体の中心）。関節より少し後ろ。
CX, CY, CZ = 0.0, .004, -.012

KINDS = {
    # 男性（大人）
    'head_man': dict(ax=.0775, top=.113, chin=.117, front=.096, back=.106, jaw=.17, brow=.0045, nose=.021,
                 nose_w=.0105, lips=.0042, chin_bump=.006, cheek=.004, older=0),
    # 女性：あごを細く、眉の骨を弱く、鼻を小さく、唇を少しふっくら。
    'head_woman': dict(ax=.0755, top=.112, chin=.112, front=.094, back=.104, jaw=.25, brow=.0018, nose=.017,
                       nose_w=.009, lips=.0056, chin_bump=.0035, cheek=.0055, older=0),
    # 高齢：鼻を少し長く、ほうれい線・額のしわ・目の下のたるみ・頬のたるみ。
    'head_older': dict(ax=.077, top=.112, chin=.117, front=.095, back=.105, jaw=.15, brow=.004, nose=.022,
                       nose_w=.011, lips=.0033, chin_bump=.005, cheek=.002, older=1),
}

SKIN = (1.0, 1.0, 1.0)


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(x, y, z, cx, cy, sx, sy, cz=None, sz=None):
    """横（x）と縦（y）のガウス。cz を渡すと前後も絞る。"""
    v = ((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2
    if cz is not None:
        v += ((z - cz) / sz) ** 2
    return math.exp(-v)


def seg_dist(x, y, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - ax - t * dx, y - ay - t * dy), t


def mix(c, k, amount):
    """色 c を倍率 k へ amount だけ寄せる。"""
    return tuple(a + (b - a) * amount for a, b in zip(c, k))


def warp(t, k):
    """0〜1 を、真ん中（顔の正面）を細かくするように並べ直す。"""
    s = 2 * t - 1
    return .5 + .5 * math.copysign(abs(s) ** k, s)


def surface(theta, phi, o):
    """極角 theta（0 が頭頂）、方位 phi（0 が正面）の点と、その色。"""
    dx = math.sin(theta) * math.sin(phi)
    dy = math.cos(theta)
    dz = math.sin(theta) * math.cos(phi)
    # 下半分は、前（あご）が深く、後ろ（首の付け根）が浅い。
    front_w = smooth(-.3, .6, dz)
    ay = o['top'] if dy > 0 else o['back'] * .78 + (o['chin'] - o['back'] * .78) * front_w
    az = o['front'] if dz > 0 else o['back']
    ax = o['ax']
    # 顔の前面は、横から見ると平らに近い（超楕円）。
    px = math.copysign(abs(dx) ** .92, dx)
    pz = math.copysign(abs(dz) ** (.86 if dz > 0 else 1), dz)
    x, y, z = ax * px, ay * dy, az * pz
    y += CY
    z += CZ
    # 法線（だいたい）：楕円体の勾配
    nx, ny, nz = x / ax ** 2, (y - CY) / ay ** 2, (z - CZ) / az ** 2
    nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
    nx, ny, nz = nx / nl, ny / nl, nz / nl

    # あご：下の前を細く。えらの張り（後ろ）は残す。
    low = smooth(-.015, -.105, y)
    fw = smooth(-.04, .07, z)
    x *= 1 - o['jaw'] * low * (.35 + .65 * fw)
    # こめかみを少しへこませ、頬骨の下を少しこけさせる。
    x *= 1 - .07 * bump(x, y, z, 0, .035, 1, .03) * smooth(.0, .06, z) * smooth(.03, .07, abs(x))
    # 顔の下半分（口・あご）は楕円体より前に出す。横から見て、額からあごまでがほぼ縦に並ぶ。
    z += .028 * smooth(-.01, -.095, y) * smooth(-.01, .05, z)
    # 後頭部の下（うなじ）を首へ寄せる。
    back = smooth(.0, -.09, z - CZ)
    z = z + .03 * back * smooth(-.01, -.09, y)
    # 頭頂の前後を少し伸ばし、上から見て卵形に。
    z -= .006 * smooth(.04, .11, y) * back

    col = SKIN
    if z < .02:
        return (x, y, z), col
    s = 1 if x >= 0 else -1
    ax_ = abs(x)
    d = 0.0
    front = smooth(.02, .07, z)
    # 目のくぼみと、眉の骨
    socket = bump(ax_, y, z, .032, .001, .02, .013)
    d -= .011 * socket * front
    d += o['brow'] * bump(ax_, y, z, .03, .022, .03, .009) * front
    d += .002 * bump(x, y, z, 0, .018, .012, .012) * front
    # 鼻すじから鼻先へ。下で急に切り上げる（鼻の下）。
    if y < .03 and y > -.06:
        tip_y = -.036 - .004 * o['older']
        h = o['nose'] * smooth(.022, tip_y, y) ** 1.6 * smooth(-.052 - .004 * o['older'], tip_y - .002, y)
        w = o['nose_w'] * (.62 + .38 * smooth(.01, tip_y, y))
        d += h * math.exp(-(x / w) ** 2) * front
        # 鼻の付け根は目のくぼみを埋める
        d += .007 * bump(x, y, z, 0, .004, .011, .016) * front
        # 小鼻
        d += .0075 * bump(ax_, y, z, .0145, tip_y - .006, .0075, .0065) * front
        # 鼻の穴の影
        col = mix(col, (.62, .5, .48), .8 * bump(ax_, y, z, .007, tip_y - .011, .005, .0028) * front)
    # 頬骨・頬
    d += o['cheek'] * bump(ax_, y, z, .048, -.018, .02, .02) * front
    # 口のまわりのふくらみ（歯並びに沿う丸み）
    d += .006 * bump(x, y, z, 0, -.064, .03, .022) * front
    # 唇：上・下、口の線、口角、人中
    up = bump(x, y, z, 0, -.0565, .0175, .0055)
    lo = bump(x, y, z, 0, -.071, .0155, .006)
    d += o['lips'] * up * front + (o['lips'] + .0008) * lo * front
    d -= .0028 * bump(x, y, z, 0, -.0635, .021, .0017) * front
    d -= .0018 * bump(ax_, y, z, .022, -.064, .004, .004) * front
    d -= .0012 * bump(x, y, z, 0, -.049, .0035, .006) * front
    lip = max(bump(x, y, z, 0, -.0575, .019, .0062), bump(x, y, z, 0, -.0705, .017, .0068))
    lip = smooth(.25, .75, lip)
    col = mix(col, (.86, .66, .62), lip * front)
    # あご先と、下唇の下のくぼみ
    d += o['chin_bump'] * bump(x, y, z, 0, -.098, .017, .013) * front
    d -= .002 * bump(x, y, z, 0, -.082, .016, .0045) * front
    # 頬の赤み（ごく弱く）
    col = mix(col, (.97, .86, .83), .55 * bump(ax_, y, z, .045, -.03, .02, .018) * front)
    if o['older']:
        # ほうれい線：小鼻の横から口角の外へ。線の外側は少したるむ。
        dist, t = seg_dist(ax_, y, (.019, -.04), (.033, -.078))
        d -= .0026 * math.exp(-(dist / .0032) ** 2) * front
        side = (ax_ - .019) * .9 - (y + .04) * .35
        d += .0022 * math.exp(-(dist / .008) ** 2) * (1 if side > 0 else 0) * front
        col = mix(col, (.84, .7, .66), .7 * math.exp(-(dist / .004) ** 2) * front)
        # 額のしわ（2本）
        for wy in (.047, .061):
            g = math.exp(-((y - wy) / .003) ** 2) * smooth(.045, .02, ax_)
            d -= .0009 * g
            col = mix(col, (.86, .74, .7), .55 * g)
        # 目の下のたるみと影
        d += .0018 * bump(ax_, y, z, .033, -.017, .014, .0045) * front
        col = mix(col, (.88, .76, .74), .55 * bump(ax_, y, z, .032, -.013, .014, .004) * front)
        # 目じりの小じわ（色だけ）
        col = mix(col, (.88, .76, .72), .35 * bump(ax_, y, z, .056, -.002, .005, .01) * front)
        # あごの横のたるみ
        d += .003 * bump(ax_, y, z, .043, -.088, .012, .01) * front
    x += nx * d
    y += ny * d
    z += nz * d
    return (x, y, z), col


def build_head(part, kind, head, weight, material='skin'):
    """part（people.py の Part）に頭の面と耳を足す。head は頭の関節の位置。"""
    o = KINDS[kind]
    hx, hy, hz = head
    n_lat, n_lon = 46, 56
    theta_max = math.pi * .94
    rings = []
    cols = []
    for i in range(1, n_lat + 1):
        t = i / n_lat
        # 顔の高さ（極角 70〜140°）を細かくする。
        theta = theta_max * warp(t, 1.25) * .55 + theta_max * t * .45
        ring, cring = [], []
        for j in range(n_lon):
            # 正面（phi = 0）を細かく。後ろから始めて左回り（people.py の輪と同じ向き）。
            u = j / n_lon
            phi = -math.pi + 2 * math.pi * warp(u, 1.35)
            p, c = surface(theta, phi, o)
            ring.append((hx + p[0], hy + p[1], hz + p[2]))
            cring.append(c)
        rings.append(ring)
        cols.append(cring)
    first = len(part.faces)
    top = part.vert((hx, hy + CY + o['top'], hz + CZ), weight, SKIN)
    ids = [[part.vert(p, weight, c) for p, c in zip(r, cr)] for r, cr in zip(rings, cols)]
    n = n_lon
    for j in range(n):
        part.face((top, ids[0][(j + 1) % n], ids[0][j]), material)
    for i in range(len(ids) - 1):
        for j in range(n):
            a, b = ids[i][j], ids[i][(j + 1) % n]
            c, d = ids[i + 1][(j + 1) % n], ids[i + 1][j]
            part.face((a, b, c, d), material)
    last = rings[-1]
    center = tuple(sum(p[k] for p in last) / n for k in range(3))
    bottom = part.vert(center, weight, SKIN)
    for j in range(n):
        part.face((bottom, ids[-1][j], ids[-1][(j + 1) % n]), material)
    part.outward(first)
    for s in (-1, 1):
        ear(part, s, o, head, weight, material)


def ear(part, s, o, head, weight, material):
    """耳：縁の盛り上がった薄い楕円。少し後ろへ傾け、頭の横に半分埋める。"""
    hx, hy, hz = head
    first = len(part.faces)
    m, n = 9, 18
    h, w, th = .031, .019, .0065
    rings = []
    for i in range(m + 1):
        r = i / m
        ring = []
        for j in range(n):
            a = 2 * math.pi * j / n
            # 上が広く、下（耳たぶ）が細い。
            ca, sa = math.cos(a), math.sin(a)
            ww = w * (1 - .25 * smooth(.2, -.9, sa))
            px, py = ww * r * ca, h * r * sa
            # 縁が厚く、内側（耳の穴のまわり）はへこむ。
            rim = math.exp(-((r - .9) / .14) ** 2)
            thick = th * (.35 + .9 * rim) * (1 - r ** 6 * .6)
            ring.append((px, py, thick))
        rings.append(ring)
    ids_out = [[part.vert(ear_place(p, s, o, head), weight, mix(SKIN, (.86, .7, .68), .5 * (1 - i / m) ** 2))
                for p in ring] for i, ring in enumerate(rings)]
    ids_in = [[part.vert(ear_place((p[0], p[1], -.002), s, o, head), weight, SKIN) for p in ring]
              for ring in rings]
    for grid, flip in ((ids_out, False), (ids_in, True)):
        for i in range(m):
            for j in range(n):
                a, b = grid[i][j], grid[i][(j + 1) % n]
                c, d = grid[i + 1][(j + 1) % n], grid[i + 1][j]
                part.face((a, d, c, b) if flip else (a, b, c, d), material)
    for j in range(n):
        a, b = ids_out[m][j], ids_out[m][(j + 1) % n]
        c, d = ids_in[m][(j + 1) % n], ids_in[m][j]
        part.face((a, d, c, b), material)
    part.outward(first)


def ear_place(p, s, o, head):
    hx, hy, hz = head
    lx, ly, lz = p
    # 耳の面は横（±x）を向く。lx は前後、ly は上下、lz は外への厚み。上を後ろへ少し傾ける。
    tilt = .2
    y = ly * math.cos(tilt) + lx * math.sin(tilt)
    z = -lx * math.cos(tilt) + ly * math.sin(tilt) * -1
    # 後ろの縁ほど頭から離す（耳が少し前を向く）。
    out = lz + .45 * max(0, -z - .004)
    return (hx + s * (o['ax'] - .004 + out), hy - .011 + y, hz + CZ + .002 + z)
