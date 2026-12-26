"""短い髪の、耳のまわりの生え際。耳の輪郭に沿って、もみあげ・耳の上・耳の後ろを1本の線でつなぐ。ひげの濃さも決める。

座標は頭の骨からの差（x は横、y は上、z は前。m）。locks_mh.py と face_mh.py が使う。
"""
import math
from mathutils import Vector
from hair_mh import smooth

# 横から見た耳の輪郭（中心の y・z と、縦・横の半径）。生え際は、ここから 2mm ほど離れて耳を囲む。
EAR = (-.0210, -.0268, .0290, .0185)


def place(v, head):
    return v.x - head.x, v.z - head.z, -(v.y - head.y)


def off_ear(y, z):
    """耳の輪郭からの、おおよその距離（m。内側は負）と、外へ向く向き（y, z）。"""
    u, w = (y - EAR[0]) / EAR[2], (z - EAR[1]) / EAR[3]
    r = math.hypot(u, w) or 1e-6
    gy, gz = u / EAR[2] / r, w / EAR[3] / r
    size = math.hypot(gy, gz)
    return (r - 1) / size, gy / size, gz / size


def grows(x, y, z):
    """耳のまわりの、毛の生える濃さ（0〜1）。"""
    far = off_ear(y, z)[0]
    # 前の端：こめかみから、もみあげへ向けて後ろへ下がる。
    front = .012 + .0270 * smooth(-.040, .038, y)
    # 下の端：もみあげは耳の中ほどまで。耳の後ろは、襟足へ続く。
    low = smooth(-.043, -.018, y) if z > EAR[1] else smooth(-.056, -.040, y)
    return smooth(.0005, .0035, far) * smooth(front + .003, front - .005, z) * low


def around(x, y, z):
    """髪の板を消し、短い毛で作り直す範囲。"""
    return smooth(.044, .052, abs(x)) * smooth(.050, .036, y) * smooth(-.074, -.058, z)


def trim(amount, body, head):
    """頭皮の濃さのうち、耳のまわりを生え際の線に置き換える。"""
    out = []
    for v, s in zip(body.data.vertices, amount):
        x, y, z = place(v.co, head)
        k = around(x, y, z) if y > -.07 else 0
        out.append(s * (1 - k) + min(1, 1.15 * grows(x, y, z)) * k)
    return out


def burn(body, head, rng, ribbon, flow, n=4200):
    """耳のまわりの短い毛。肌に寝かせて下と後ろへ流し、耳のそばでは輪郭に、上では板の毛の流れに沿わせる。"""
    me = body.data
    spots = []
    for f in me.polygons:
        x, y, z = place(f.center, head)
        k = grows(x, y, z) * around(x, y, z) if abs(x) > .044 and -.07 < y < .055 else 0
        if k > .08:
            spots.append((f, k * f.area))
    total = sum(k for _, k in spots)
    made = 0
    for i in rng.choice(len(spots), n * 3, p=[k / total for _, k in spots]):
        if made >= n:
            break
        f = spots[i][0]
        corners = [me.vertices[v].co for v in f.vertices[:3]]
        mix = rng.dirichlet((1, 1, 1))
        p = sum((c * float(m) for c, m in zip(corners, mix)), Vector())
        n1 = f.normal
        x, y, z = place(p, head)
        # 根元は、頭皮が髪の色に塗られた所だけ。塗りは頂点ごとで粗いので、塗りの濃さも見る。
        painted = sum(grows(*place(c, head)) * float(m) for c, m in zip(corners, mix))
        thick = min(painted, grows(x, y, z))
        # もみあげの下の端は、まばらに終わらせ、切りそろえた線に見せない。
        if thick < (rng.uniform(.3, 1) if y < -.018 and z > EAR[1] else .6):
            continue
        length = rng.uniform(.005, .008) + .013 * smooth(-.012, .04, y)
        # 端の毛ほど短くして、離れた毛に見せない。
        length *= .5 + .5 * smooth(.6, 1, thick)
        lean = rng.normal(0, .14)
        y0 = y
        line = []
        for _ in range(4):
            line.append((p + n1 * .0003, n1.copy(), None))
            _, y, z = place(p, head)
            far, gy, gz = off_ear(y, z)
            dy, dz = -1, -.28 - .55 * smooth(.015, .045, y) + lean
            # 耳へ向かう分を消し、輪郭に沿わせる。
            into = min(0, dy * gy + dz * gz) * smooth(.012, .002, far)
            way = Vector((0, -(dz - gz * into), dy - gy * into))
            along, _ = flow.at(p)
            way = way.normalized().lerp(along if along.dot(way) > 0 else -along, .85 * smooth(.012, .042, y))
            # 額のほうへは、はみ出させない。
            if y > .02:
                way.y = max(way.y, .1)
            way = (way - n1 * way.dot(n1)).normalized()
            line[-1] = (line[-1][0], line[-1][1], way)
            p = p + way * length / 3
        # 耳にかかる毛は植えない。
        if any(off_ear(*place(at, head)[1:])[0] < .0003 for at, _, _ in line):
            continue
        ribbon(line, rng.uniform(.0006, .0012), .0005 + .0036 * smooth(-.034, .016, y0) * rng.uniform(.2, 1), int(rng.integers(64)), 3, .1)
        made += 1
    return made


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
