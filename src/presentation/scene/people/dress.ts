import { BackSide, Bone, BoxGeometry, DoubleSide, FrontSide, Group, InstancedMesh, Mesh, MeshStandardMaterial, type Object3D, Skeleton, SkinnedMesh, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { detail, type Detail } from '../detail.ts'
import { ink, teal, white } from '../model.ts'
import { people } from '../palette.ts'
import { type Appearance, fitFace } from './face.ts'
import { frameOf, looks, skeletonOf } from './figure.ts'
import type { Skeleton as Body } from './mh/skeletons.ts'

// Blender で作った体（scripts/blender/people.py）を、組み立て済みの人の関節に骨として結びつける。
// 読み込めなかったときや Node のスクリプトでは、球と棒の体がそのまま残る。
const url = new URL('./figures.glb', import.meta.url).href
// 患者は MakeHuman の体（scripts/blender/people_mh.py）。見た目ごとに骨の位置が違うので、glb を分ける。
const bodies: Record<Body, string> = {
  man: new URL('./mh/man.glb', import.meta.url).href,
  woman: new URL('./mh/woman.glb', import.meta.url).href,
  older_man: new URL('./mh/older_man.glb', import.meta.url).href,
  older_woman: new URL('./mh/older_woman.glb', import.meta.url).href,
  doctor: new URL('./mh/doctor.glb', import.meta.url).href,
}

// glb の骨の名前と、figure の関節の名前。L は本人の左（+x）。
const joints: Record<string, string> = { hips: '腰', chest: '上体', head: '頭' }
for (const [side, name] of [['L', '左'], ['R', '右']]) {
  for (const [bone, part] of [['shoulder', '肩'], ['elbow', '肘'], ['wrist', '手首'], ['hip', '股関節'], ['knee', '膝'], ['ankle', '足首']]) {
    joints[bone + side] = name + 'の' + part
  }
  for (const [bone, part] of [['finger', '指'], ['tip', '指先'], ['thumb', '親指']]) joints[bone + side] = name + 'の' + part
}
// 結びつけるときの腕の開き。Blender で作った腕の形と同じ。
const armOpen = .12

type Template = { part: string; mesh: SkinnedMesh }
const loading = new Map<string, Promise<Template[]>>()

// 材質ごとに分かれた部品は、親の Group の名前を部品の名前にする。
export function templatesOf(scene: Object3D) {
  const templates: Template[] = []
  scene.traverse(obj => {
    if (!(obj instanceof SkinnedMesh)) return
    const part = obj.parent instanceof Group && obj.parent.name !== 'Scene' && obj.parent.name !== 'rig'
      ? obj.parent.name : obj.name
    templates.push({ part, mesh: obj })
  })
  return templates
}

function load(file: string) {
  let found = loading.get(file)
  if (!found) loading.set(file, found = new GLTFLoader().loadAsync(file).then(gltf => templatesOf(gltf.scene)))
  return found
}

function parts(look: Appearance) {
  const { woman, older, staff, outfit = 0, hairStyle = 0 } = look
  // MakeHuman の体は、体・目・髪・服・靴が1つの glb にそろっている。
  if (skeletonOf(look)) return new Set(['body', 'eyes', 'lash', 'hair', 'suit', 'shoes'])
  const list = ['body']
  if (staff || outfit !== 1) list.push('collar')
  if (staff === '医師') list.push('coat', 'tag_coat')
  else if (staff) list.push('tag')
  else if (outfit === 2) list.push('cardigan')
  else if (outfit === 0) list.push('buttons')
  // 頭：高齢は目のくぼみ・しわのある頭、女性はあごの細い頭。名前は骨の head と重ならないようにする。
  list.push(older ? 'head_older' : woman ? 'head_woman' : 'head_man')
  if (older) list.push('glasses')
  const other = hairStyle === 1
  if (woman) list.push(staff ? 'hair_bun' : older && other ? 'hair_perm' : other ? 'hair_pony' : 'hair_long')
  else list.push(older ? 'hair_older' : other ? 'hair_crop' : 'hair_short')
  return new Set(list)
}

function colors(look: Appearance): Record<string, string> {
  const { staff, older, hair } = look
  const short = staff === '看護師'
  // カーディガンの下は明るいシャツにし、患者の服の色はカーディガンに使う。
  const cardigan = !staff && look.outfit === 2
  const shirt = cardigan ? '#eeeae2' : look.shirt
  return {
    skin: people.skin, shirt, knit: look.shirt, forearm: short ? people.skin : shirt, cuff: short ? people.skin : '#f3f1ed',
    pants: staff ? '#314558' : older ? '#5c5149' : '#384e64', belt: staff ? ink : '#3a3330',
    shoe: staff ? '#eff4ee' : '#493d3c', sole: staff ? '#829397' : '#d8bc99',
    hair, hairlight: '#cfcecb', collar: staff === '医師' ? teal : staff ? ink : '#f1efeb',
    eye: '#2e2420', brow: hair, lash: '#15100e',
    coat: white, lapel: '#e7edf0', pocket: '#eef2f3', tag: white, tagband: teal, button: '#eadac8', frame: ink,
  }
}

// MakeHuman の体の職員には、左胸に名札を付ける（白い札と緑の帯）。上体の関節の子にして、体と一緒に動かす。
const tagCard = new BoxGeometry(.074, .03, .005)
const tagBand = new BoxGeometry(.074, .008, .006)
function nameTag(look: Appearance) {
  const at = frameOf(look)
  const [x, y, z] = at('shoulder.L')
  const tag = new Group()
  tag.name = '名札'
  // 胸の厚み：女性は胸、医師は背広の上着のぶん前に出す。
  tag.position.set(x * .55, y - .12, z + (look.woman ? .14 : look.staff === '医師' ? .135 : .115))
  tag.rotation.x = look.woman ? -.25 : -.08
  tag.add(new Mesh(tagCard, material(white)))
  const band = new Mesh(tagBand, material(teal))
  band.position.y = .011
  tag.add(band)
  return tag
}

const dressed = new WeakSet<Object3D>()
const materials = new Map<string, MeshStandardMaterial>()
// 服の襟の内側と、髪の毛先のすき間から見える奥の髪も描くため、服と髪は両面にする。ほかは外側だけ。
// 頭は頂点の色（唇・頬・しわの濃さ）を肌の色に掛ける。
function material(color: string, open = false, tinted = false, kind?: Detail, crown?: readonly number[], scalp?: string, map: Texture | null = null) {
  const key = [color, open, tinted, kind, crown, scalp, map?.uuid].join()
  let found = materials.get(key)
  if (!found) {
    found = new MeshStandardMaterial({
      color, roughness: kind === 'hair' || kind === 'strands' ? .5 : kind === 'skin' ? .56 : kind === 'cloth' ? .92 : .6,
      side: open || kind === 'strands' ? DoubleSide : FrontSide, shadowSide: BackSide, vertexColors: tinted, alphaToCoverage: kind === 'strands', map,
    })
    // 斜めから見る頬や首でも、毛穴がぼけないようにする。
    if (map) map.anisotropy = 8
    if (kind) detail(found, kind, { crown, scalp })
    materials.set(key, found)
  }
  return found
}

// 髪の流れの起点（つむじの少し下）を、髪の形の外寸から取る。
function crownOf({ geometry }: SkinnedMesh) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  return [0, max.y - .07, (min.z + max.z) / 2 - .01]
}

const cloths = new Set(['shirt', 'knit', 'pants', 'coat', 'lapel', 'pocket', 'collar', 'cuff'])
function kindOf(name: string, color: string): Detail | undefined {
  if (color === people.skin) return 'skin'
  if (name.startsWith('hair')) return 'hair'
  return cloths.has(name) ? 'cloth' : undefined
}

export function wear(root: Object3D, look: Appearance, templates: Template[]) {
  if (dressed.has(root)) return
  dressed.add(root)
  const bones = new Map<string, Bone>()
  const holders: Object3D[] = []
  for (const [bone, name] of Object.entries(joints)) {
    const holder = root.getObjectByName(name)
    if (!holder) return
    const b = new Bone()
    holder.add(b)
    bones.set(bone, b)
    holders.push(holder)
  }
  // 基準の姿勢（立って腕を少し開いた形）で骨の逆行列を取り、元の姿勢に戻す。
  const saved = holders.map(h => [h.position.clone(), h.rotation.clone(), h.scale.clone()] as const)
  for (const h of holders) {
    h.rotation.set(0, 0, 0)
    h.scale.setScalar(1)
  }
  const hips = root.getObjectByName('腰')!
  hips.position.set(...frameOf(look)('hips'))
  root.getObjectByName('上体')!.position.y = 0
  root.getObjectByName('左の肩')!.rotation.z = armOpen
  root.getObjectByName('右の肩')!.rotation.z = -armOpen
  root.updateWorldMatrix(true, true)
  const lids: number[][] = []
  const wanted = parts(look)
  const paint = colors(look)
  for (const { part, mesh } of templates) {
    if (!wanted.has(part)) continue
    const skeleton = new Skeleton(mesh.skeleton.bones.map(b => bones.get(b.name)!))
    // 肌と髪の写真（scripts/blender/skin_mh.py）は、glb に入っている人だけにある。
    const { name, map } = mesh.material as MeshStandardMaterial
    const tinted = mesh.geometry.hasAttribute('color')
    const color = paint[name] ?? white
    const plain = kindOf(name, color)
    const kind = plain === 'hair' && tinted ? 'strands' : plain
    const clothed = new SkinnedMesh(mesh.geometry,
      material(color, kind === 'cloth' || name === 'lash', tinted, kind, plain === 'hair' ? crownOf(mesh) : undefined,
        kind === 'skin' && tinted ? look.hair : undefined, kind === 'skin' || kind === 'strands' ? map : null))
    clothed.castShadow = true
    clothed.receiveShadow = true
    clothed.frustumCulled = false
    root.add(clothed)
    clothed.updateMatrixWorld(true)
    clothed.bind(skeleton, clothed.matrixWorld)
    if (clothed.morphTargetInfluences) lids.push(clothed.morphTargetInfluences)
  }
  holders.forEach((h, i) => {
    const [p, r, s] = saved[i]
    h.position.copy(p)
    h.rotation.copy(r)
    h.scale.copy(s)
    // 関節の直下にある球と棒の体を隠す。目・眉・口の部品（子の Group）は残す。
    for (const child of h.children) if (child instanceof InstancedMesh) child.visible = false
  })
  fitFace(root, lids)
  if (look.staff && skeletonOf(look)) root.getObjectByName('上体')!.add(nameTag(look))
  root.updateWorldMatrix(false, true)
}

export async function dress(scene: Object3D, alive: () => boolean) {
  const roots: [Object3D, Appearance][] = []
  scene.traverse(obj => {
    const look = looks.get(obj)
    if (look) roots.push([obj, look])
  })
  const files = roots.map(([, look]) => {
    const key = skeletonOf(look)
    return key ? bodies[key] : url
  })
  const templates = await Promise.all(files.map(load))
  if (!alive()) return false
  roots.forEach(([root, look], i) => wear(root, look, templates[i]))
  return roots.length > 0
}
