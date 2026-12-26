"""前髪の下の端に、長さのそろわない細い毛を植え、板の切り口を隠す。locks_mh.py が使う。"""
import math
import numpy as np
from mathutils import Vector
from hair_mh import smooth
from side_mh import place

STEP = .0015
# 向きがそろっているとみなす、写真の確かさの目安。
SURE = .5
# 細い毛の本数と、板の端から先へ出る長さの上限（m）。後ろへなでつけた髪には、前髪がない。
FRINGE = {'man': (1100, .009), 'doctor': (1100, .008)}


def front(x, y, z):
    """額にかかる前髪の範囲か。"""
    return z > .036 and .02 < y < .11 and abs(x) < .068


def brow(x, y, z):
    """額の真ん中ほど 1、こめかみへ向けて 0。頭皮の色を引っこめる割合。"""
    return smooth(.066, .054, abs(x)) * smooth(.030, .044, z) * smooth(.015, .025, y)


def bunch(x, turn):
    """横の位置ごとの、房の長さの割合（0〜1）。周期の違う波を重ねて、そろわない房にする。"""
    wave = math.sin(x * 420 + turn) * .5 + math.sin(x * 910 + turn * 2.3) * .3 + math.sin(x * 170 + turn * .7) * .4
    return min(1, max(0, .5 + wave * .45))


def fringe(body, head, name, rng, ribbon, flow, skin):
    if name not in FRINGE:
        return 0
    count, reach = FRINGE[name]
    turn = rng.uniform(0, 6)
    down = Vector((0, 0, -1))

    # となりの毛どうしで向きがそろうよう、写真の毛の向きを、まわり 1cm ほどでならしておく。
    spots, ways = [], []
    for p in flow.points:
        x, y, z = place(p, head)
        if z > .02 and .01 < y < .12:
            way, sure = flow.at(p)
            spots.append(p)
            ways.append(way * sure)
    spots, ways = np.array(spots), np.array(ways)

    def fall(p, n, share):
        """まわりの髪の流れる向きを、下へ share だけ寄せる。"""
        near = np.exp(-((spots - np.array(p)) ** 2).sum(axis=1) / (2 * .006 ** 2))
        way = Vector(near @ ways)
        # 流れがぶつかって向きの定まらない所には植えない。
        if way.length < .55 * near.sum() * SURE:
            return None
        d = way.normalized() * (1 - share) + down * share
        return (d - n * d.dot(n)).normalized()

    # 毛の流れに沿って 24mm 進むと板から外れる所だけを、生え始めにする。
    roots = []
    for p, n in zip(flow.points, flow.outs):
        if not front(*place(p, head)) or flow.at(p)[1] < .05:
            continue
        if flow.tree.ray_cast(p + n * .0015, n, .03)[0] is not None:
            continue
        d = fall(p, n, .15)
        if d and flow.tree.find_nearest(p + d * .024)[3] > .0025:
            roots.append((p, n))
    if not roots:
        return 0
    made = 0
    for _ in range(count * 4):
        if made >= count:
            break
        p, n = roots[int(rng.integers(len(roots)))]
        p = p + Vector((rng.uniform(-.003, .003), 0, rng.uniform(-.001, .003)))
        at, _, _, far = flow.tree.find_nearest(p)
        if far > .003:
            continue
        p, n = at.copy(), n.copy()
        x = place(p, head)[0]
        d = fall(p, n, .05)
        if d is None:
            continue
        lean = Vector((rng.normal(0, .12) + .14 * math.sin(x * 300 + turn), 0, 0))
        over = reach * (.3 + .7 * bunch(x, turn)) * rng.uniform(.6, 1)
        # こめかみの角では短くして、横の髪との間に段を作らない。
        over *= .15 + .85 * smooth(.066, .040, abs(x))
        line, free = [(p.copy(), n.copy(), d.copy())], 0
        while free < over and len(line) < 34:
            d = (d + (fall(p, n, .15) or d) * .4 + lean * .06).normalized()
            q = p + d * STEP
            base, normal, _, _ = skin.find_nearest(q, .03)
            if flow.tree.find_nearest(q)[3] > .0022 or free:
                free += STEP
                # 端から先は、額へゆっくり近づける。
                if base is not None:
                    q -= normal * min(.0003, max(0, (q - base).dot(normal) - .0012))
            if base is not None:
                if (q - base).dot(normal) < .0011:
                    q = base + normal * .0011
                n = (n + normal * .3).normalized()
            d = (q - p).normalized()
            p = q
            line.append((p.copy(), n.copy(), d.copy()))
        if not free or len(line) < 12:
            continue
        ribbon(line, rng.uniform(.0010, .0024), rng.uniform(.0001, .0007), int(rng.integers(64)))
        made += 1
    return made
