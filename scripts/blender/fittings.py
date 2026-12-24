# 冷蔵庫・ロッカー・休憩室の机・便器・ついたて・ドア。fixtures.py の fixtures() から呼ぶ。
# 寸法と原点は furniture.ts・rooms.ts・building.ts の組み立てに合わせる。
from fixtures import box, cone, handle  # noqa: F401
from parts import bent, cyl, finish

SCREENS = [1.11, 1.53]
DOOR = 1.24


def fridge():
    box(0, .837, 0, .72, 1.674, .652, 'pale', .025, 4)
    for y, h in ((.368, .62), (1.17, .955)):
        box(0, y, .338, .71, h, .085, 'white', .024, 4)
        bent([(-.27, y - h * .3, .375), (-.27, y - h * .3, .425), (-.27, y + h * .3, .425), (-.27, y + h * .3, .375)],
             .011, 'metal', .03)
    # 扉の間の黒いすき間と、上の扉の操作パネル・下の脚。
    box(0, .69, .3, .7, .022, .02, 'plastic', .004, 1)
    box(.2, 1.5, .382, .14, .05, .004, 'plastic', .006, 2)
    for i in range(3):
        cyl((.155 + i * .03, 1.5, .385), .004, .003, 'mint', axis='Z', vertices=10)
    for s in (-1, 1):
        cyl((s * .3, .006, .25), .02, .012, 'plastic', vertices=12)
    return finish('fridge')


def locker():
    box(0, 1, 0, .543, 2, .54, 'body', .006)
    box(0, 1, .274, .531, 1.977, .024, 'pale', .008, 3)
    bent([(-.16, .985, .284), (-.16, .985, .315), (-.16, 1.15, .315), (-.16, 1.15, .284)], .008, 'metal', .015)
    for j in range(3):
        box(0, 1.727 + j * .039, .287, .245, .012, .006, 'metal', .003, 1)
    # 名札入れと鍵穴、下の通気口、台輪。
    box(0, 1.5, .2875, .12, .04, .004, 'metal', .003, 1)
    box(0, 1.5, .29, .1, .026, .002, 'linen', .001, 1)
    cyl((-.16, 1.2, .29), .011, .008, 'metal', axis='Z', vertices=14, bevel=.002)
    for j in range(3):
        box(0, .2 + j * .039, .287, .245, .012, .006, 'metal', .003, 1)
    box(0, .04, .262, .53, .08, .006, 'plastic', .002, 1)
    return finish('locker')


def table():
    """休憩室の机。"""
    box(0, .72, 0, 2.037, .06, .853, 'oak', .02, 4)
    for s in (-1, 1):
        for dx in (-.86, .86):
            cone((dx, .345, s * .333), .021, .03, .69, 'plastic', vertices=24)
            cyl((dx, .006, s * .333), .026, .012, 'wheel', vertices=16, bevel=.003)
    # 天板の下の幕板。
    for s in (-1, 1):
        box(0, .655, s * .333, 1.66, .07, .02, 'plastic', .004, 1)
        box(s * .86, .655, 0, .02, .07, .6, 'plastic', .004, 1)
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
    # 腰板の境の見切りと、床に当たるアジャスター。
    box(0, .925, 0, width - .1, .016, .078, 'oak', .006, 2)
    for s in (-1, 1):
        cyl((s * (width / 2 - .06), .005, 0), .024, .01, 'plastic', vertices=14)
    return finish(f'screen_{round(width * 100)}')


def door(width):
    box(0, 1.1, 0, width, 2.19, .064, 'oak', .012, 3)
    for s in (-1, 1):
        box(0, 1.43, s * .034, .24, 1.22, .009, 'screen', .004, 1)
        bent([(-.49, .87, s * .03), (-.49, .87, s * .05), (-.49, 1.27, s * .05), (-.49, 1.27, s * .03)],
             .006, 'metal', .015)
        # 足もとの金属のけり板（引き戸なので丁番はない）。
        box(0, .12, s * .0335, width - .08, .2, .004, 'metal', .002, 1)
    return finish('door')
