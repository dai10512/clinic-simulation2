# 机・棚・流し・受付カウンター・ワゴン・観葉植物などの設備。furniture.py から呼ぶ。
# 寸法と原点は desk.ts・furniture.ts・rooms.ts・equipment.ts・building.ts の組み立てに合わせる。
import math

import bmesh
import bpy
from mathutils import Vector

from parts import B, PARTS, apply_mods, bent, cyl, finish, keep, material, rbox, tube

# 収納の幅と扉の数。furniture.ts の cabinet() が、幅（cm）を名前にして選ぶ。
CABINETS = [(.88, 2), (1.2, 3), (2.1, 4), (2.2, 4), (3.47, 7)]
SCREENS = [1.11, 1.53]
DOOR = 1.24


def box(x, y, z, w, h, d, mat, bevel=.004, segments=2, **more):
    return rbox((x, y, z), (w, h, d), min(bevel, w * .45, h * .45, d * .45), mat, segments=segments, **more)


def cone(center, bottom, top, height, mat, bevel=0.0, vertices=32):
    """上下で太さの違う円柱。"""
    bpy.ops.mesh.primitive_cone_add(radius1=bottom, radius2=top, depth=height, vertices=vertices)
    obj = bpy.context.object
    obj.location = B(center)
    bpy.ops.object.transform_apply(location=True)
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        apply_mods(obj)
    return keep(obj, mat)


def bowl(center, size, inset, depth, bevel, mat):
    """上の面をくぼませた箱（流し・受け皿）。"""
    w, h, d = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    bm.faces.ensure_lookup_table()
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    bmesh.ops.inset_region(bm, faces=[top], thickness=inset)
    floor = bmesh.ops.extrude_discrete_faces(bm, faces=[top])['faces'][0]
    bmesh.ops.translate(bm, vec=(0, 0, -depth), verts=floor.verts)
    middle = floor.calc_center_median()
    for v in floor.verts:
        v.co.x = middle.x + (v.co.x - middle.x) * .86
        v.co.y = middle.y + (v.co.y - middle.y) * .86
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new('bowl')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('bowl', mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new('bevel', 'BEVEL')
    mod.width = bevel
    mod.segments = 4
    mod.limit_method = 'ANGLE'
    apply_mods(obj)
    obj.location = B(center)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True)
    return keep(obj, mat)


def blade(base, angle, lean, length, width, mat):
    """根元から外へしなる葉。lean が大きいほど外へ倒れる。"""
    rows, verts, faces = 9, [], []
    out = Vector((math.cos(angle), 0, -math.sin(angle)))
    side = Vector((math.sin(angle), 0, math.cos(angle)))
    p = Vector(base)
    for j in range(rows + 1):
        t = j / rows
        tilt = lean * (.35 + 1.15 * t)
        half = width / 2 * (math.sin(math.pi * min(1, t * .93 + .07)) ** .75) if j < rows else .001
        up = out * math.sin(tilt) + Vector((0, 1, 0)) * math.cos(tilt)
        normal = Vector((0, 1, 0)) * math.sin(tilt) - out * math.cos(tilt)
        # 中央の葉脈を少しくぼませる。
        for s in (-1, 0, 1):
            verts.append(B(p + side * half * s + normal * (0 if s == 0 else half * .22)))
        p = p + up * (length / rows)
    for j in range(rows):
        for i in range(2):
            a = j * 3 + i
            faces.append((a, a + 1, a + 4, a + 3))
    mesh = bpy.data.meshes.new('blade')
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new('blade', mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new('thick', 'SOLIDIFY')
    mod.thickness = .004
    apply_mods(obj)
    return keep(obj, mat)


def plant():
    cone((0, .2, 0), .15, .198, .4, 'pot', .012)
    cyl((0, .39, 0), .2025, .036, 'pot', bevel=.01, vertices=32)
    cyl((0, .403, 0), .18, .014, 'soil', vertices=32)
    for i in range(17):
        a = i * 2.4
        inner = i / 16
        r = .07 - .05 * inner
        base = (r * math.cos(a), .4, -r * math.sin(a))
        blade(base, a, .78 - .62 * inner, .56 + .24 * inner, .125 - .02 * inner, f'leaf{i % 3}')
    return finish('plant')


def monitor():
    box(0, .012, 0, .241, .02, .17, 'metal', .009, 3)
    box(0, .15, -.012, .063, .27, .026, 'metal', .01, 3)
    box(0, .343, .03, .647, .394, .05, 'plastic', .012, 3)
    box(0, .33, -.006, .36, .23, .036, 'plastic', .016, 3)
    return finish('monitor')


def keyboard():
    box(0, .013, .283, .413, .02, .141, 'plastic', .008, 3)
    for i in range(14):
        for j in range(5):
            if j == 4 and 4 <= i <= 9:
                continue
            box((i - 6.5) * .028, .027, .233 + j * .025, .0245, .012, .0215, 'mint' if i == 13 else 'white', .003, 1)
    box(0, .027, .333, .164, .012, .0215, 'white', .003, 1)
    rbox((.268, .02, .219), (.064, .036, .108), .016, 'plastic', segments=3, subdiv=1)
    cyl((.268, .038, .19), .008, .008, 'metal', axis='X', vertices=12)
    return finish('keyboard')


def desk(side):
    box(0, .741, 0, 1.94, .065, .78, 'oak', .014, 3)
    box(0, .405, -.313, 1.77, .592, .03, 'white', .006)
    for dx in (-.91, .91):
        box(dx, .354, 0, .05, .708, .68, 'white', .012, 3)
    box(-.61 * side, .36, 0, .51, .7, .643, 'pale', .008)
    for i in range(3):
        y = .17 + i * .211
        box(-.61 * side, y, .327, .492, .203, .028, 'white', .007, 3)
        handle(-.61 * side, y + .05, .341, .14)
    return finish('desk_right' if side > 0 else 'desk_left')


def handle(x, y, z, w):
    """両端が面に入る、細い棒の取っ手。"""
    bent([(x - w / 2, y, z), (x - w / 2, y, z + .026), (x + w / 2, y, z + .026), (x + w / 2, y, z)], .006, 'metal', .015)


def tray():
    """二段の書類受け。"""
    for y in (0, .085):
        box(0, y, 0, .319, .01, .38, 'plastic', .003, 1)
        for s in (-1, 1):
            box(s * .155, y + .04, .005, .009, .08, .39, 'teal', .004)
        box(0, y + .037, -.186, .305, .074, .01, 'teal', .004)
        box(0, y + .022, .02, .274, .032, .342, 'white', .003, 1)
        box(0, y + .0395, -.109, .21, .003, .021, 'mint', 0)
    return finish('tray')


def dispenser():
    box(0, .095, 0, .108, .19, .096, 'white', .026, 4)
    box(0, .088, .0, .1095, .074, .0975, 'mint', .0265, 4)
    cyl((0, .199, 0), .023, .024, 'teal', bevel=.004)
    cyl((0, .226, 0), .008, .039, 'metal', vertices=12)
    bent([(0, .243, -.014), (0, .25, .03), (0, .246, .074), (0, .232, .08)], .008, 'white', .012)
    return finish('dispenser')


def cabinet(w, count):
    box(0, .06, 0, w - .08, .12, .44, 'metal', .004, 1)
    box(0, .46, 0, w, .74, .5, 'body', .006)
    box(0, .847, 0, w + .024, .055, .56, 'oak', .014, 3)
    for i in range(count):
        cx = w * ((i + .5) / count - .5)
        box(cx, .462, .254, w / count - .007, .719, .026, 'white', .008, 3)
        handle(cx, .765, .267, .135)
    return finish(f'cabinet_{round(w * 100)}')


def sink():
    """収納の上に置く洗面台と鏡。"""
    bowl((0, .915, 0), (.72, .108, .43), .035, .085, .022, 'white')
    cyl((0, .889, .02), .026, .006, 'metal')
    cyl((0, .978, -.185), .03, .02, 'metal', bevel=.004)
    bent([(0, .97, -.185), (0, 1.17, -.185), (0, 1.17, -.03), (0, 1.12, -.03)], .014, 'metal', .06)
    box(.06, 1.0, -.185, .07, .014, .018, 'metal', .006)
    cyl((-.293, 1.041, -.123), .0395, .145, 'mint', bevel=.012)
    cyl((-.293, 1.135, -.123), .012, .05, 'white', vertices=12)
    bent([(-.293, 1.158, -.13), (-.293, 1.165, -.105), (-.293, 1.155, -.07)], .007, 'white', .01)
    box(0, 1.56, -.269, .76, .684, .044, 'metal', .02, 4)
    box(0, 1.56, -.243, .72, .644, .012, 'mirror', .005)
    return finish('sink')


def shelf():
    """収納の上の棚。ファイルと箱を入れる。"""
    box(0, 1.438, -.24, 1.2, 1.13, .03, 'oak', .003, 1)
    for dx in (-.58, .58):
        box(dx, 1.438, 0, .04, 1.13, .51, 'oak', .01, 2)
    tints = ('mint', 'white', 'teal', 'tan')
    for row in range(3):
        y = .875 + row * .38
        box(0, y + .36, 0, 1.2, .04, .51, 'oak', .01, 2)
        way = -1 if row == 1 else 1
        for i in range(6):
            dx = way * (.51 - .078 * i)
            box(dx, y + .152, .048, .072, .304, .27, tints[i % 4], .008, 2)
            box(dx, y + .2, .1835, .043, .11, .004, 'linen', .002, 1)
            cyl((dx, y + .058, .183), .012, .006, 'plastic', axis='Z', vertices=14)
        cx = .263 if row == 1 else -.263
        box(cx, y + .102, 0, .45, .204, .382, 'pale', .014, 3)
        box(cx, y + .213, 0, .47, .026, .401, 'white', .01, 3)
        box(cx, y + .131, .193, .11, .026, .01, 'metal', .004)
    return finish('shelf')


def counter():
    """受付カウンター。腰は縦の格子、天板は角を丸める。"""
    box(0, .08, 0, 3.41, .16, .694, 'plastic', .004, 1)
    box(0, .587, 0, 3.57, .954, .814, 'counter', .1, 6)
    box(0, .555, .4, 3.29, .763, .025, 'oak', .003, 1)
    for i in range(-23, 24):
        box(i * .069, .555, .428, .046, .763, .036, 'oak', .012, 2)
    box(0, 1.062, 0, 3.67, .079, .895, 'white', .034, 5)
    return finish('counter')


def cart():
    for s in (-1, 1):
        for z in (-.17, .17):
            bent([(s * .276, .1, z), (s * .276, .93, z)], .0125, 'metal')
            cyl((s * .276, .05, z), .05, .032, 'wheel', axis='Z', bevel=.008)
            cyl((s * .276, .05, z), .022, .038, 'white', axis='Z')
    for y in (.192, .517, .862):
        box(0, y, 0, .606, .032, .39, 'white', .013, 3)
        for s in (-1, 1):
            tube([(-.276, y + .04, .182 * s), (.276, y + .04, .182 * s)], .006, 'metal')
        for s in (-1, 1):
            tube([(s * .276, y + .04, -.17), (s * .276, y + .04, .17)], .006, 'metal')
    bent([(.276, .91, -.17), (.35, .96, -.17), (.35, .96, .17), (.276, .91, .17)], .013, 'metal', .04)
    box(-.11, .623, 0, .318, .17, .32, 'mint', .02, 3)
    box(-.11, .72, 0, .332, .026, .331, 'white', .011, 3)
    for i in range(3):
        box(.092, .896 + i * .035, 0, .27, .033, .23, 'mint' if i == 1 else 'white', .014, 3)
    return finish('cart')


def stool():
    """丸い座面の回転椅子。"""
    cyl((0, .03, 0), .208, .03, 'metal', bevel=.012, vertices=36)
    cyl((0, .26, 0), .025, .44, 'metal')
    cyl((0, .467, 0), .13, .02, 'plastic')
    cyl((0, .515, 0), .195, .085, 'cloth', bevel=.03, vertices=40)
    return finish('stool')


def bin_():
    cone((0, .194, 0), .112, .13, .378, 'pale', .008)
    cyl((0, .375, 0), .1325, .03, 'plastic', bevel=.005, vertices=32)
    cyl((0, .405, 0), .137, .038, 'white', bevel=.015, vertices=32)
    box(0, .026, .125, .09, .016, .09, 'metal', .007, 3)
    return finish('bin')


def basket():
    """患者の荷物を入れる編みかご。"""
    box(0, .068, 0, .355, .045, .439, 'wicker', .015, 3)
    for s in (-1, 1):
        box(0, .183, s * .217, .364, .23, .014, 'wicker', .006)
        box(s * .176, .183, 0, .014, .23, .43, 'wicker', .006)
        for i in range(6):
            y = .095 + i * .038
            tube([(-.178, y, s * .225), (.178, y, s * .225)], .006, 'weave')
            tube([(s * .184, y, -.22), (s * .184, y, .22)], .006, 'weave')
        for z in (-.17, .17):
            cyl((s * .146, .024, z), .019, .044, 'wheel', axis='X', vertices=16, bevel=.004)
    rim = [(-.176, .3, -.217), (.176, .3, -.217), (.176, .3, .217), (-.176, .3, .217)]
    bent([(0, .3, -.217), rim[1], rim[2], rim[3], rim[0], (.001, .3, -.217)], .013, 'plastic', .03)
    return finish('basket')


def fridge():
    box(0, .837, 0, .72, 1.674, .652, 'pale', .025, 4)
    for y, h in ((.368, .62), (1.17, .955)):
        box(0, y, .338, .71, h, .085, 'white', .024, 4)
        bent([(-.27, y - h * .3, .375), (-.27, y - h * .3, .425), (-.27, y + h * .3, .425), (-.27, y + h * .3, .375)],
             .011, 'metal', .03)
    return finish('fridge')


def locker():
    box(0, 1, 0, .543, 2, .54, 'body', .006)
    box(0, 1, .274, .531, 1.977, .024, 'pale', .008, 3)
    bent([(-.16, .985, .284), (-.16, .985, .315), (-.16, 1.15, .315), (-.16, 1.15, .284)], .008, 'metal', .015)
    for j in range(3):
        box(0, 1.727 + j * .039, .287, .245, .012, .006, 'metal', .003, 1)
    return finish('locker')


def table():
    """休憩室の机。"""
    box(0, .72, 0, 2.037, .06, .853, 'oak', .02, 4)
    for s in (-1, 1):
        for dx in (-.86, .86):
            cone((dx, .345, s * .333), .021, .03, .69, 'plastic', vertices=24)
    return finish('table')


def toilet():
    box(0, .525, -.295, .5, .8, .24, 'white', .06, 5)
    box(0, .925, -.295, .52, .045, .262, 'white', .018, 4)
    cyl((0, .952, -.295), .034, .012, 'metal', bevel=.003)
    bowl_ = cone((0, .2, .1), .13, .215, .4, 'white', .03, 40)
    seat = cyl((0, .43, .12), .235, .06, 'white', bevel=.02, vertices=48)
    lid = cyl((0, .478, .12), .232, .035, 'linen', bevel=.015, vertices=48)
    # 前後に長い楕円にする。
    for obj in (bowl_, seat, lid):
        for v in obj.data.vertices:
            v.co.y = -.12 + (v.co.y + .12) * 1.25
    box(0, .22, -.19, .24, .4, .2, 'white', .04, 3)
    return finish('toilet')


def screen(width):
    """腰板付きのついたて。"""
    box(0, .46, 0, width, .92, .07, 'oak', .01, 3)
    box(0, 1.382, 0, width - .02, .924, .036, 'screen', .004, 1)
    for s in (-1, 1):
        box(s * (width / 2 - .035), 1.382, 0, .07, .924, .074, 'oak', .014, 3)
    box(0, 1.863, 0, width, .042, .08, 'oak', .014, 3)
    return finish(f'screen_{round(width * 100)}')


def door(width):
    box(0, 1.1, 0, width, 2.19, .064, 'oak', .012, 3)
    for s in (-1, 1):
        box(0, 1.43, s * .034, .24, 1.22, .009, 'screen', .004, 1)
        bent([(-.49, .87, s * .03), (-.49, .87, s * .05), (-.49, 1.27, s * .05), (-.49, 1.27, s * .03)],
             .006, 'metal', .015)
    return finish('door')


def fixtures():
    return [plant(), monitor(), keyboard(), desk(1), desk(-1), tray(), dispenser(),
            *(cabinet(w, n) for w, n in CABINETS), sink(), shelf(), counter(), cart(), stool(), bin_(), basket(),
            fridge(), locker(), table(), toilet(), *(screen(w) for w in SCREENS), door(DOOR)]
