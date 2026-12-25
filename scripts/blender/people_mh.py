"""MakeHuman（MPFB2）の人体から、このゲームの骨の名前に合わせた人物の glb を作る。

使い方（Blender 5.2・MPFB2 2.0.18 の拡張機能・CC0 の system assets が要る）:
  blender -b --factory-startup --python scripts/blender/people_mh.py -- <assets> <出力フォルダ> [見本.png]

- 体・服・髪の形は MakeHuman の CC0 アセット。色はテクスチャを使わず、dress.ts の colors() が
  塗る名前つきの単色の材質（skin・shirt・pants・shoe・hair・brow・eye）にする。
- 体格は日本人の平均に寄せる（race asian 1.0、男性 約1.71m・女性 約1.58m、手足は短め）。
- 腕は figure.ts の基準の姿勢（まっすぐ下ろして ARM_OPEN だけ外へ開く）、脚はまっすぐ下へ向けてから、
  その形を骨の基準にする。MakeHuman の骨の重みは、figure.ts の関節（hips・chest・head・shoulder.L など）へまとめる。
- 見た目ごとに <名前>.glb と、関節の位置（three.js の座標）を joints.json に書く。
"""
import bpy, sys, math, json, os
from mathutils import Vector, Quaternion
import addon_utils
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

ARGS = sys.argv[sys.argv.index('--') + 1:]
A, OUT = ARGS[0], ARGS[1]
PREVIEW = ARGS[2] if len(ARGS) > 2 else None
ARM_OPEN = .12
# face.ts の depth.man.eye：頭の原点から目の前の面まで。
EYE_DEPTH = .068
# 頭皮を髪の色で塗る範囲：髪までの近さ、面の外へ髪を探す長さ、斜めに探す向きの傾き。
# 肌にもぐった髪を外へ出す：肌からの高さと、肌を探す範囲。
LIFT = .002
LIFT_REACH = .02
CAP_NEAR = .003
CAP_REACH = .03
CAP_TILT = .7

COLORS = {'skin': '#f2c9a6', 'shirt': '#8fa7c4', 'pants': '#3d4450', 'shoe': '#2a2626',
          'hair': '#26201c', 'eye': '#2b2420', 'brow': '#2a221d'}

# 名前, 性別, 年齢, 身長, 体重, 筋肉, 比率, 髪, 服, 靴
LOOKS = [
    ('man', 1, .5, .58, .55, .45, .35, 'short02', 'male_casualsuit06', 'shoes06'),
    ('woman', 0, .5, .555, .5, .4, .35, 'bob02', 'female_casualsuit01', 'shoes02'),
    ('older_man', 1, .86, .56, .6, .35, .3, 'short04', 'male_casualsuit01', 'shoes01'),
    ('older_woman', 0, .86, .53, .6, .35, .3, 'bob01', 'female_elegantsuit01', 'shoes02'),
    # 医師は背広の上着を白く塗り、白衣の代わりにする（MakeHuman の服に白衣はない）。
    ('doctor', 1, .6, .575, .55, .45, .35, 'short02', 'male_elegantsuit01', 'shoes06'),
]

# MakeHuman の骨 → figure.ts の関節。値が辞書なら、重みを分けて配る。
MERGE = {'Root': 'hips', 'pelvis': 'hips', 'spine_01': 'chest', 'spine_02': 'chest', 'spine_03': 'chest',
         'neck_01': {'chest': .5, 'head': .5}, 'head': 'head'}
for _m, _o in (('l', 'L'), ('r', 'R')):
    MERGE.update({f'clavicle_{_m}': 'chest', f'upperarm_{_m}': f'shoulder.{_o}', f'lowerarm_{_m}': f'elbow.{_o}',
                  f'hand_{_m}': f'wrist.{_o}', f'thigh_{_m}': f'hip.{_o}', f'calf_{_m}': f'knee.{_o}',
                  f'foot_{_m}': f'ankle.{_o}', f'ball_{_m}': f'ankle.{_o}'})
    for _f in ('index', 'middle', 'ring', 'pinky'):
        MERGE[f'{_f}_01_{_m}'] = f'finger.{_o}'
        MERGE[f'{_f}_02_{_m}'] = f'tip.{_o}'
        MERGE[f'{_f}_03_{_m}'] = f'tip.{_o}'
    for _k in ('01', '02', '03'):
        MERGE[f'thumb_{_k}_{_m}'] = f'thumb.{_o}'


def hex_rgb(h):
    rgb = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb) + (1,)


def flat(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = hex_rgb(COLORS[name])
    bsdf.inputs['Roughness'].default_value = .75
    mat.diffuse_color = hex_rgb(COLORS[name])
    return mat


def paint(obj, name):
    obj.data.materials.clear()
    obj.data.materials.append(flat(name))


def split_top(obj, waist):
    """上下つなぎの服を、腰の高さで上着（shirt）と下（pants）に塗り分ける。"""
    me = obj.data
    me.materials.clear()
    me.materials.append(flat('shirt'))
    me.materials.append(flat('pants'))
    world = [(obj.matrix_world @ v.co).z for v in me.vertices]
    spans = [(min(world[i] for i in poly.vertices), max(world[i] for i in poly.vertices)) for poly in me.polygons]
    # 境目が面をまたぐと裾がぎざぎざになるので、前後 4 cm で、またぐ面がいちばん少ない高さを選ぶ。
    parts = loose_parts(me)
    if len(set(parts)) == 2:
        # 上着とズボンが別の塊の服は、塊で塗り分ける（上着の裾がズボンに重なっても崩れない）。
        top = parts[max(range(len(me.vertices)), key=lambda i: world[i])]
        for poly in me.polygons:
            poly.material_index = 0 if parts[poly.vertices[0]] == top else 1
        return
    candidates = [waist + d / 1000 for d in range(-40, 41, 2)]
    waist = min(candidates, key=lambda z: (sum(lo < z < hi for lo, hi in spans), abs(z - waist)))
    for poly, (lo, hi) in zip(me.polygons, spans):
        poly.material_index = 0 if (lo + hi) / 2 > waist else 1


def loose_parts(me):
    """頂点ごとに、つながった塊の番号を返す。"""
    parent = list(range(len(me.vertices)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for poly in me.polygons:
        first = find(poly.vertices[0])
        for v in poly.vertices[1:]:
            parent[find(v)] = first
    return [find(i) for i in range(len(me.vertices))]


def evaluated_z(obj):
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    zs = [(ev.matrix_world @ v.co).z for v in ev.data.vertices]
    return min(zs), max(zs)


def build(name, gender, age, height, weight, muscle, proportions, hair, suit, shoes):
    macro = TargetService.get_default_macro_info_dict()
    macro.update(gender=gender, age=age, height=height, muscle=muscle, weight=weight, proportions=proportions)
    macro['race'] = {'asian': 1.0, 'caucasian': 0.0, 'african': 0.0}
    body = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    lo, hi = evaluated_z(body)
    print('HEIGHT', name, round(hi - lo, 3))
    paint(body, 'skin')
    meshes = {'body': body}
    for part, path, kind in [('eyes', f'eyes/low-poly/low-poly', 'Eyes'), ('brows', 'eyebrows/eyebrow001/eyebrow001', 'Eyebrows'),
                             ('hair', f'hair/{hair}/{hair}', 'Hair'), ('suit', f'clothes/{suit}/{suit}', 'Clothes'),
                             ('shoes', f'clothes/{shoes}/{shoes}', 'Clothes')]:
        before = set(bpy.data.objects)
        HumanService.add_mhclo_asset(f'{A}/{path}.mhclo', body, asset_type=kind, subdiv_levels=0)
        obj = next(o for o in set(bpy.data.objects) - before if o.type == 'MESH')
        meshes[part] = obj
        if part == 'suit':
            split_top(obj, lo + (hi - lo) * .53)
        else:
            paint(obj, {'eyes': 'eye', 'brows': 'brow', 'hair': 'hair', 'shoes': 'shoe'}[part])
    hide_under(meshes['shoes'], meshes['suit'])
    return rig, meshes


def hide_under(shoes, suit):
    """靴下つきの靴は、長いズボンの裾より上が布を突き抜けて見えるので、裾より上の面を消す。"""
    bottom = evaluated_z(suit)[0] + .012
    ev = shoes.evaluated_get(bpy.context.evaluated_depsgraph_get())
    zs = [(ev.matrix_world @ v.co).z for v in ev.data.vertices]
    if len(zs) != len(shoes.data.vertices):
        return
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(shoes.data)
    gone = [f for f in bm.faces if min(zs[v.index] for v in f.verts) > bottom]
    print('HIDE', shoes.name, len(gone), 'of', len(bm.faces), round(bottom, 3))
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(shoes.data)
    bm.free()


def aim(rig, bone, direction):
    """姿勢の骨を回して、骨の向きを direction（Blender の座標）にそろえる。"""
    bpy.context.view_layer.update()
    pb = rig.pose.bones[bone]
    now = (pb.tail - pb.head).normalized()
    turn = now.rotation_difference(direction.normalized())
    m = pb.matrix.copy()
    head = m.translation.copy()
    rot = turn.to_matrix().to_4x4()
    m.translation = (0, 0, 0)
    m = rot @ m
    m.translation = head
    pb.matrix = m


def stand(rig, meshes):
    """腕を下ろし、脚をまっすぐにして、その形を基準にする。"""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for m, s in (('l', 1), ('r', -1)):
        down = Vector((s * math.sin(ARM_OPEN), 0, -math.cos(ARM_OPEN)))
        for b in (f'upperarm_{m}', f'lowerarm_{m}', f'hand_{m}'):
            aim(rig, b, down)
        for b in (f'thigh_{m}', f'calf_{m}'):
            aim(rig, b, Vector((0, 0, -1)))
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()
    for obj in meshes.values():
        bpy.context.view_layer.objects.active = obj
        if obj.data.shape_keys:
            obj.shape_key_add(name='mix', from_mix=True)
            keys = obj.data.shape_keys.key_blocks
            mix = keys['mix']
            for v, k in zip(obj.data.vertices, mix.data):
                v.co = k.co
            obj.shape_key_clear()
        # 補助の形（服の下・関節の目印）を隠すマスクも含め、修飾を上から順に当てて形を固める。
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)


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


def cap(body, hair):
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
    body.data.materials.append(flat('hair'))
    count = 0
    for poly in body.data.polygons:
        if all(covered[i] for i in poly.vertices):
            poly.material_index = 1
            count += 1
    print('CAP', hair.name, count, 'of', len(body.data.polygons))


def eye_point(obj):
    """face.ts の頭の原点：目の高さで、目の前の面から EYE_DEPTH だけ奥。"""
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices if (obj.matrix_world @ v.co).x > 0]
    y = sum(p.z for p in pts) / len(pts)
    front = max(-p.y for p in pts)
    return Vector((0, y, front - EYE_DEPTH))


def joints_of(rig, eyes):
    """figure.ts の関節の位置（three.js の座標：x 左、y 上、z 前）。"""
    bpy.context.view_layer.update()
    pose = rig.pose.bones
    w = rig.matrix_world

    def at(b, end='head'):
        p = w @ getattr(pose[b], end)
        return Vector((p.x, p.z, -p.y))

    def mean(names):
        return sum((at(n) for n in names), Vector()) / len(names)

    out = {'hips': at('pelvis'), 'chest': at('pelvis'), 'head': eyes}
    for m, o in (('l', 'L'), ('r', 'R')):
        out[f'shoulder.{o}'] = at(f'upperarm_{m}')
        out[f'elbow.{o}'] = at(f'lowerarm_{m}')
        out[f'wrist.{o}'] = at(f'hand_{m}')
        out[f'finger.{o}'] = mean([f'{f}_01_{m}' for f in ('index', 'middle', 'ring', 'pinky')])
        out[f'tip.{o}'] = mean([f'{f}_02_{m}' for f in ('index', 'middle', 'ring', 'pinky')])
        out[f'thumb.{o}'] = at(f'thumb_01_{m}')
        out[f'hip.{o}'] = at(f'thigh_{m}')
        out[f'knee.{o}'] = at(f'calf_{m}')
        out[f'ankle.{o}'] = at(f'foot_{m}')
    return out


PARENT = {'hips': None, 'chest': 'hips', 'head': 'chest'}
for _o in ('L', 'R'):
    PARENT.update({f'shoulder.{_o}': 'chest', f'elbow.{_o}': f'shoulder.{_o}', f'wrist.{_o}': f'elbow.{_o}',
                   f'finger.{_o}': f'wrist.{_o}', f'tip.{_o}': f'finger.{_o}', f'thumb.{_o}': f'wrist.{_o}',
                   f'hip.{_o}': 'hips', f'knee.{_o}': f'hip.{_o}', f'ankle.{_o}': f'knee.{_o}'})


def our_rig(joints):
    data = bpy.data.armatures.new('rig')
    rig = bpy.data.objects.new('rig', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent in PARENT.items():
        x, y, z = joints[name]
        b = data.edit_bones.new(name)
        b.head = (x, -z, y)
        b.tail = (x, -z, y + .08)
        if parent:
            b.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def rebind(obj, rig):
    """MakeHuman の骨の重みを、figure.ts の関節の名前へまとめ直す。"""
    old = {g.index: g.name for g in obj.vertex_groups}
    sums = []
    for v in obj.data.vertices:
        acc = {}
        for g in v.groups:
            target = MERGE.get(old.get(g.group))
            if not target or g.weight <= 0:
                continue
            for bone, share in (target.items() if isinstance(target, dict) else [(target, 1)]):
                acc[bone] = acc.get(bone, 0) + g.weight * share
        sums.append(acc or {'hips': 1})
    obj.vertex_groups.clear()
    groups = {}
    for i, acc in enumerate(sums):
        total = sum(acc.values())
        for bone, value in acc.items():
            if value / total < 1e-3:
                continue
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i], value / total, 'REPLACE')
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = rig


def export(name, rig, meshes):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    rig.select_set(True)
    for part, obj in meshes.items():
        obj.name = obj.data.name = part
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), use_selection=True, export_format='GLB',
                              export_skins=True, export_animations=False, export_morph=False,
                              export_materials='EXPORT', export_yup=True)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


os.makedirs(OUT, exist_ok=True)
everything = {}
shown = []
for i, look in enumerate(LOOKS):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mh, meshes = build(*look)
    stand(mh, meshes)
    lift(meshes['body'], meshes['hair'])
    cap(meshes['body'], meshes['hair'])
    joints = joints_of(mh, eye_point(meshes['eyes']))
    # 眉は表情で動かす face.ts の眉を使う。
    bpy.data.objects.remove(meshes.pop('brows'), do_unlink=True)
    rig = our_rig(joints)
    for obj in meshes.values():
        rebind(obj, rig)
    bpy.data.objects.remove(mh, do_unlink=True)
    export(look[0], rig, meshes)
    everything[look[0]] = {k: [round(c, 4) for c in v] for k, v in joints.items()}

with open(os.path.join(OUT, 'joints.json'), 'w') as f:
    json.dump(everything, f, indent=1, ensure_ascii=False)


def local(name, joints, look):
    """親の関節から見た位置。基準の姿勢では肩だけが ARM_OPEN 回っているので、腕の先はその分を戻す。"""
    p = Vector(joints[name])
    parent = PARENT[name]
    if parent is None:
        return p
    d = p - Vector(joints[parent])
    arm = name.split('.')[0] in ('elbow', 'wrist', 'finger', 'tip', 'thumb')
    if arm:
        a = -ARM_OPEN if name.endswith('.L') else ARM_OPEN
        d = Vector((d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), d.z))
    return d


lines = ['// scripts/blender/people_mh.py が書き出す。手で直さない。',
         '// MakeHuman の体の関節の位置（親の関節から見た位置。hips だけは床から）。',
         'export const skeletons = {']
for name, joints in everything.items():
    lines.append(f'  {name}: {{')
    for j in PARENT:
        v = local(j, joints, name)
        lines.append(f"    '{j}': [{v.x:.4f}, {v.y:.4f}, {v.z:.4f}],")
    lines.append('  },')
lines.append('} as const')
lines.append('export type Skeleton = keyof typeof skeletons')
with open(os.path.join(OUT, 'skeletons.ts'), 'w') as f:
    f.write('\n'.join(lines) + '\n')

if PREVIEW:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for i, look in enumerate(LOOKS):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f'{look[0]}.glb'))
        for o in set(bpy.data.objects) - before:
            if o.parent is None:
                o.location.x += (i - (len(LOOKS) - 1) / 2) * .8
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0, -5.4, 1.0)
    cam.rotation_euler = (Vector((0, 0, .85)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 40
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(25))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Strength'].default_value = 1
    scene.world = world
    scene.render.resolution_x, scene.render.resolution_y = 1400, 900
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
