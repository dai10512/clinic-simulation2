"""MakeHuman の肌の写真（CC0）を、肌の色に掛ける比の画像に作り直し、体の材質に付ける。face_mh.py が使う。

写真に焼き込まれた影・髪・目・歯をならし、毛穴・しみ・血色のむらだけを残す。
画像の値は、肌の色を 1 とした比を RANGE で割ったもの（sRGB）。detail.ts の skin で掛け戻す。
"""
import os
import numpy as np
from hair_mh import blurred

RANGE = 1.25
# 写真の大きな明暗（焼き込みの影）と、大きな色むらを残す割合。
SHADE = .35
HUE = .6


def linear(px):
    return np.where(px <= .04045, px / 12.92, ((px + .055) / 1.055) ** 2.4)


def encoded(px):
    return np.where(px <= .0031308, px * 12.92, 1.055 * np.maximum(px, 0) ** (1 / 2.4) - .055)


def spread(body, values, w, h):
    """頂点ごとの値を、画像の上の三角形へ塗り広げる。面のない所は nan。"""
    me = body.data
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * (w, h) - .5
    out = np.full((h, w, values.shape[1]), np.nan)
    for tri in me.loop_triangles:
        a, b, c = (uv[i] for i in tri.loops)
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), (w - 1, h - 1))
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        t = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        inside = (v >= -.01) & (t >= -.01) & (v + t <= 1.01)
        p, q, r = (values[i] for i in tri.vertices)
        out[y[inside], x[inside]] = p + v[inside][:, None] * (q - p) + t[inside][:, None] * (r - p)
    return out


def wide(px, weight, r):
    """weight のある所だけで平均した、大きなぼかし。"""
    total = blurred(blurred(weight, r), r)
    return np.stack([blurred(blurred(px[:, :, i] * weight, r), r) for i in range(3)], axis=2) / np.maximum(total, 1e-6)[:, :, None]


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, y, cx, cy, rx, ry):
    return np.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)


def wrap(body, material, path, head, scalp, mouth, out):
    """写真を比の画像にして out へ書き、material の色につなぐ。"""
    import bpy
    source = bpy.data.images.load(path)
    w, h = source.size
    px = np.empty(w * h * source.channels, np.float32)
    source.pixels.foreach_get(px)
    px = linear(px.reshape(h, w, source.channels)[:, :, :3].astype(np.float64))
    at = np.array([(v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y), scalp[v.index]) for v in body.data.vertices])
    place = spread(body, at, w, h)
    covered = ~np.isnan(place[:, :, 0])
    x, y, z, hair = (np.where(covered, place[:, :, i], 9 if i < 3 else 0) for i in range(4))
    a = abs(x)
    front = covered & (z > 0) & (y > -.14)
    # 目の穴・歯・鼻の穴・髪の生え際は、写真を使わず、まわりの肌の色で埋める。
    eye = front * np.maximum(step(1.0, .8, np.hypot((a - .031) / .0175, y / .0085)), 0)
    lips = front * step(1.15, .95, np.hypot(a / .027, (y - mouth) / .0125))
    nostril = front * step(1.0, .7, np.hypot((a - .008) / .008, (y + .047) / .006))
    grown = np.clip(hair * 2.2, 0, 1)
    # 写真の生え際は、かつらの生え際より低い。額の上とこめかみは、毛の色を薄める。
    grown = np.maximum(grown, front * np.maximum(step(.045, .066, y), step(.058, .072, a) * step(-.02, .012, y)))
    bad = np.clip(np.maximum.reduce([eye, lips, nostril, grown]), 0, 1)
    good = covered * (1 - bad) + 1e-5 * covered
    broad = wide(px, good, 26)
    # 髪の下など、近くに使える肌がない所は、だんだん広いぼかしで埋める。
    for r in (70, 200):
        sure = np.clip(blurred(blurred(covered * (1 - bad), 26), 26) * 6, 0, 1)[:, :, None]
        broad = broad * sure + wide(px, good, r) * (1 - sure)
    fine = px / np.maximum(broad, 1e-4)
    # 口の中や目の奥の面を含めないよう、頬だけで色の基準を取る。
    face = front & (bad < .05) & (a > .03) & (a < .06) & (y > -.055) & (y < -.012) & (z > .03)
    middle = np.median(px[face], axis=0)
    # 体ごとに色が違う（手の甲・首）ので、顔から離れるほど、大きな色むらを肌の色へ寄せる。
    ratio = broad / middle
    # 鼻すじの脇の赤みと、鼻の下の白さは、しみに見えるので弱める。
    calm = 1 - .75 * front * np.maximum(bump(a, y, .013, -.022, .014, .026), bump(a, y, 0, mouth + .013, .03, .013))
    light = (ratio @ np.array([.3, .5, .2]))[:, :, None]
    near = (covered * step(-.16, -.1, y) * step(.2, .12, a))[:, :, None]
    near = near * calm[:, :, None]
    ratio = (1 + (light - 1) * SHADE * near) * (1 + (ratio / np.maximum(light, 1e-4) - 1) * (HUE * near + .15 * (1 - near)))
    # 鼻の下は、つやが乗るぶんだけ落ち着かせる。
    ratio *= 1 - np.array([.07, .11, .12]) * (front * bump(a, y, 0, mouth + .017, .017, .011))[:, :, None]
    # 細かい明暗は、目・歯・毛の所では使わない。
    ratio *= 1 + (np.clip(fine, .55, 1.4) - 1) * (1 - bad)[:, :, None]
    # 唇は写真の縦じわだけを残す（色は頂点の色で付ける）。
    crease = px.mean(axis=2) / np.maximum(blurred(px.mean(axis=2), 7), 1e-4)
    ratio *= (1 + (np.clip(crease, .8, 1.2) - 1) * .5 * lips)[:, :, None]
    # 面の外へ少し広げ、継ぎ目に地の色がにじまないようにする。
    around = wide(ratio, covered.astype(float), 4)
    near_by = blurred(blurred(covered.astype(float), 4), 4) > .001
    ratio = np.where(covered[:, :, None], ratio, np.where(near_by[:, :, None], around, 1))
    print('SKIN', os.path.basename(path), 'middle', middle.round(3), 'range', np.percentile(ratio[face], (1, 50, 99), axis=0).round(2).tolist())
    image = bpy.data.images.new('skin', w, h, alpha=False)
    done = np.ones((h, w, 4), np.float32)
    done[:, :, :3] = encoded(np.clip(ratio / RANGE, 0, 1))
    image.pixels.foreach_set(done.ravel())
    image.filepath_raw = out
    image.file_format = 'PNG'
    image.save()
    attach(material, out)


def comb(material, path, out):
    """髪の写真（CC0）を、赤＝毛の詰まり具合、緑＝明るさの比（1/3）の画像に直して、髪の材質に付ける。色は使わない。"""
    import bpy
    source = bpy.data.images.load(path)
    w, h = source.size
    px = np.empty(w * h * 4, np.float32)
    source.pixels.foreach_get(px)
    px = px.reshape(h, w, 4).astype(np.float64)
    alpha = px[:, :, 3]
    light = linear(px[:, :, :3]).mean(axis=2)
    # 大きな明暗（頭頂の変色・縁の赤み）はならし、毛束と毛筋の明暗を残す。
    broad = np.maximum(blurred(blurred(light * alpha, 40), 40) / np.maximum(blurred(blurred(alpha, 40), 40), 1e-3), 1e-4)
    ratio = np.clip(light / broad, 0, 3) * alpha + (1 - alpha)
    done = np.ones((h, w, 4), np.float32)
    done[:, :, 0] = encoded(alpha)
    done[:, :, 1] = done[:, :, 2] = encoded(ratio / 3)
    image = bpy.data.images.new('strands', w, h, alpha=False)
    image.pixels.foreach_set(done.ravel())
    image.filepath_raw = out
    image.file_format = 'PNG'
    image.save()
    attach(material, out)


def attach(material, path):
    """画像を材質の色につなぐ。"""
    import bpy
    material.use_nodes = True
    tree = material.node_tree
    shade = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    picture = tree.nodes.new('ShaderNodeTexImage')
    picture.image = bpy.data.images.load(path)
    tree.links.new(picture.outputs['Color'], shade.inputs['Base Color'])
