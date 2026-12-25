"""people_mh.py が作った glb の顔を仕上げる（people_mh.py のあとに、1回だけ走らせる）。

  blender -b --factory-startup --python-exit-code 1 --python scripts/blender/face_mh.py -- <入力フォルダ> <出力フォルダ>

- 顔の面を細かくし、輪郭の角をなめらかにする
- 目を少し開き、鼻とあごを細くし、口角を少し上げる
- 唇・頬・鼻先・まぶたの色を、頂点の色（肌の色に掛ける）で付ける
- 女性の前髪を横へ流し、両目が見えるようにする
終わったら node scripts/fit-face.mjs で、眉・まつげ・口を面に合わせ直す。
"""
import bpy, bmesh, sys, os, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hair_mh import cap, lift

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
JOINTS = json.load(open(os.path.join(SRC, 'joints.json')))
# 唇の合わせ目の高さ（faceFit.ts の mouthY）と、色の濃さ。
LOOKS = {
    'man': (-.0755, .55), 'woman': (-.0645, 1), 'older_man': (-.0755, .45),
    'older_woman': (-.0635, .75), 'doctor': (-.0755, .55),
}
EYE_X = .031
MOUTH_X = .0245


def step(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(x, y, cx, cy, rx, ry):
    return math.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)


def refine(obj, head):
    """顔の前の面を2等分し、曲がりに沿ってふくらませる。唇のまわりは、色の境目のためにもう一度分ける。"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for area in ('face', 'lips'):
        def inside(v):
            x, y, z = v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y)
            if area == 'face':
                return y > -.125 and z > -.03
            return abs(x) < .034 and abs(y - mouth) < .02 and z > .03
        edges = [e for e in bm.edges if all(inside(v) for v in e.verts)]
        bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, smooth=.9 if area == 'face' else .5, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(obj.data)
    bm.free()


def sculpt(obj, head, woman):
    for v in obj.data.vertices:
        x, y, z = v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y)
        if y < -.14 or z < -.02:
            continue
        s = 1 if x > 0 else -1
        a = abs(x)
        front = step(-.02, .03, z)
        # 目：上まぶたを主に上げて、少し開く。
        eye = bump(a, y, EYE_X, 0, .016, .009) * step(.03, .045, z)
        dy = eye * y * (.5 if y > 0 else .12)
        # 口角を少し上げる。
        dy += .003 * bump(a, y, MOUTH_X, mouth, .01, .009) * step(.02, .04, z)
        # 小鼻とあごを細くする。
        nose = bump(0, y, 0, -.038, 1, .016) * (1 - step(.018, .03, a)) * step(.06, .075, z)
        jaw = step(-.03, -.075, y) * (1 - step(-.115, -.138, y) if y < -.115 else 1) * front
        a *= 1 - .12 * nose - (.05 if woman else .065) * jaw
        v.co.x = head.x + s * a
        v.co.z += dy


def tint(obj, head, woman, older, strength):
    """肌の色に掛ける頂点の色。1 が肌の色のまま。"""
    layer = obj.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    lip = (.84, .47, .56) if woman else (.84, .60, .64)
    for v in obj.data.vertices:
        x, y, z = v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y)
        c = [1, 1, 1]

        def mix(color, k):
            for i in range(3):
                c[i] *= 1 + (color[i] - 1) * k
        if y > -.14 and z > -.01:
            a = abs(x)
            # 頬・鼻先・耳の血色、目のまわりの影。
            mix((1, .74, .70), (.55 if woman else .35) * bump(a, y, .043, -.032, .019, .015) * step(0, .03, z))
            mix((1, .80, .76), .4 * bump(a, y, 0, -.036, .013, .010) * step(.06, .08, z))
            mix((.86, .70, .64), (.5 if older else .38) * bump(a, y, EYE_X, .007, .018, .006) * step(.03, .05, z))
            mix((.86, .74, .70), (.3 if older else .08) * bump(a, y, EYE_X, -.012, .015, .005) * step(.03, .05, z))
            # 唇：合わせ目から上下へ。口角で細くなり、上唇の真ん中は少しくぼむ。
            t = min(1, a / MOUTH_X)
            d = y - mouth - .0018 * step(.4, 1, t)
            taper = math.sqrt(max(0, 1 - t ** 2.4))
            top = (.0078 - .0012 * bump(a, 0, 0, 0, .004, 1)) * taper
            low = .0092 * taper
            edge = top if d > 0 else low
            k = (1 - step(edge - .0011, edge + .0011, abs(d))) * (1 - step(.94, 1.02, a / MOUTH_X)) * step(.03, .045, z)
            mix(lip, k * (.55 + .45 * strength))
        layer.data[v.index].color = (*c, 1)
    obj.data.color_attributes.active_color = layer
    obj.data.color_attributes.render_color_index = 0


def sweep(hair, head, loose):
    """顔にかかる前髪を、頭の縦の軸のまわりに回して、本人の右のこめかみへ流す。"""
    me = hair.data
    tree = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    far = math.radians(-105)
    rows = range(-45, 21)

    def scan(row):
        """この高さで、右からつながる髪の内側の端の角度。毛束の細いすき間（6mm まで）は、つながっているとみなす。"""
        last, gap = None, 0
        for i in range(-65, 50):
            hit = tree.ray_cast(Vector((head.x + i / 1000, head.y - .4, head.z + row * .004)), Vector((0, 1, 0)))[0]
            if hit is None or -(hit.y - head.y) < 0:
                gap += 1
                if last is not None and gap > 6:
                    break
                continue
            last, gap = math.atan2(i / 1000, -(hit.y - head.y)), 0
        return last
    found = {row: scan(row) for row in rows}
    known = [row for row in rows if found[row] is not None]
    filled = {row: found[min(known, key=lambda k: abs(k - row))] for row in rows}
    # 毛束が細かい髪（loose）は、高さごとの端がばらつくと裂けるので、近くの最大を取ってからならす。
    # まとまった髪でならすと、反対側の髪まで巻き込むので、そのまま使う。
    wide, soft = (5, 3) if loose else (0, 0)
    near = lambda values, row, n: [values[k] for k in range(row - n, row + n + 1) if k in values]
    widest = {row: max(near(filled, row, wide)) for row in rows}
    edges = {row: sum(near(widest, row, soft)) / len(near(widest, row, soft)) for row in rows}
    count = 0
    for v in me.vertices:
        x, y, z = v.co.x - head.x, v.co.z - head.z, -(v.co.y - head.y)
        k = 1 - step(-.005, .068, y)
        if k <= 0:
            continue
        row = math.floor(y / .004)
        if row not in edges or row + 1 not in edges:
            continue
        f = y / .004 - row
        end = edges[row] * (1 - f) + edges[row + 1] * f
        angle = math.atan2(x, z)
        goal = min(end, end * (1 - k) + math.radians(-58) * k)
        if not far < angle < end + .06:
            continue
        angle = far + (min(angle, end) - far) * (goal - far) / (end - far)
        r = math.hypot(x, z)
        v.co.x = head.x + r * math.sin(angle)
        v.co.y = head.y - r * math.cos(angle)
        count += 1
    print('SWEEP', count, 'of', len(me.vertices))


def finish(name):
    global mouth
    mouth, strength = LOOKS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, f'{name}.glb'), merge_vertices=True)
    hx, hy, hz = JOINTS[name]['head']
    head = Vector((hx, -hz, hy))
    objects = {o.name: o for o in bpy.data.objects if o.type == 'MESH' and o.parent}
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body, hair = objects['body'], objects['hair']
    if 'Color' in body.data.color_attributes:
        raise SystemExit(f'{name} は仕上げ済み。people_mh.py の出力から始める')
    woman, older = 'woman' in name, 'older' in name
    for obj in (body, hair):
        for attr in ('custom_normal',):
            if attr in obj.data.attributes:
                obj.data.attributes.remove(obj.data.attributes[attr])
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    refine(body, head)
    sculpt(body, head, woman)
    if woman:
        sweep(hair, head, older)
    lift(body, hair)
    # 髪が動いたので、頭皮の塗りをやり直す。
    skin = next(m for m in body.data.materials if m.name == 'skin')
    scalp = next(m for m in body.data.materials if m.name == 'hair')
    body.data.materials.clear()
    body.data.materials.append(skin)
    body.data.polygons.foreach_set('material_index', [0] * len(body.data.polygons))
    cap(body, hair, scalp)
    # 塗った頭皮を少し沈め、髪を突き抜けないようにする。
    under = {i for p in body.data.polygons if p.material_index for i in p.vertices}
    normals = {i: body.data.vertices[i].normal.copy() for i in under}
    for i, n in normals.items():
        body.data.vertices[i].co -= n * .0025
    tint(body, head, woman, older, strength)
    for o in bpy.context.scene.objects:
        o.select_set(o is rig or o in objects.values())
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), use_selection=True, export_format='GLB',
                              export_skins=True, export_animations=False, export_morph=False,
                              export_materials='EXPORT', export_yup=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False)
    print('DONE', name, len(body.data.vertices), len(body.data.polygons))


os.makedirs(OUT, exist_ok=True)
for look in LOOKS:
    finish(look)
