import { Color, InstancedMesh, Mesh, type BufferGeometry, type Group, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { interior } from './palette.ts'
import { ink, mint, steel, teal, white, type Model } from './model.ts'

// Blender で作った家具（scripts/blender/furniture.py）を読み込み、組み立てた代わりの形と入れ替える。
const url = new URL('./furniture.glb', import.meta.url).href

// glb の材質の名前（役割）ごとに、場面の仕上げと、置き場所で色を決めないときの色を決める。
export const roles: Record<string, { surface: string; tint: string }> = {
  cloth: { surface: 'cloth', tint: ink },
  metal: { surface: 'metal', tint: steel },
  frame: { surface: 'plastic', tint: ink },
  plastic: { surface: 'plastic', tint: ink },
  wheel: { surface: 'plastic', tint: '#26292c' },
  pad: { surface: 'plastic', tint: interior.pad },
  linen: { surface: 'cloth', tint: '#fffdfa' },
  base: { surface: 'plastic', tint: white },
  side: { surface: 'matte', tint: white },
  oak: { surface: 'oak', tint: white },
  curtain: { surface: 'cloth', tint: interior.linen },
  hem: { surface: 'cloth', tint: interior.hem },
  white: { surface: 'plastic', tint: white },
  mint: { surface: 'plastic', tint: mint },
  teal: { surface: 'plastic', tint: teal },
  tan: { surface: 'matte', tint: '#bb936a' },
  body: { surface: 'matte', tint: '#afb2b1' },
  pale: { surface: 'plastic', tint: '#d4d7d6' },
  counter: { surface: 'matte', tint: interior.ceiling },
  mirror: { surface: 'metal', tint: '#b8c2c6' },
  screen: { surface: 'matte', tint: interior.screen },
  wicker: { surface: 'matte', tint: '#c4a589' },
  weave: { surface: 'matte', tint: '#a37f62' },
  pot: { surface: 'matte', tint: '#fcf6ed' },
  soil: { surface: 'matte', tint: '#675341' },
  paint: { surface: 'paint', tint: white },
  window: { surface: 'window', tint: '#20282b' },
  trim: { surface: 'plastic', tint: '#1f2123' },
  tire: { surface: 'matte', tint: '#2a2b2c' },
  rim: { surface: 'metal', tint: steel },
  lamp: { surface: 'window', tint: '#e8eef0' },
  tail: { surface: 'window', tint: '#9c1f1a' },
  plate: { surface: 'plastic', tint: '#f4f4ef' },
  leaf0: { surface: 'matte', tint: interior.plant[0]! },
  leaf1: { surface: 'matte', tint: interior.plant[1]! },
  leaf2: { surface: 'matte', tint: interior.plant[2]! },
}

type Piece = { geometry: BufferGeometry; role: string }
let pending: Promise<Map<string, Piece[]>> | undefined

function load() {
  pending ??= new GLTFLoader().loadAsync(url).then(gltf => {
    const shapes = new Map<string, Piece[]>()
    for (const asset of gltf.scene.children) {
      const pieces: Piece[] = []
      asset.traverse(obj => {
        if (obj instanceof Mesh && !Array.isArray(obj.material)) {
          pieces.push({ geometry: obj.geometry, role: obj.material.name })
        }
      })
      shapes.set(asset.name, pieces)
    }
    return shapes
  })
  return pending
}

// 置き場所を、親の Group と家具の名前ごとにまとめて、部品ごとに1つの InstancedMesh で描く。
const done = new WeakSet<Model>()

export function furnish(model: Model, shapes: Map<string, Piece[]>) {
  // 同じ場面を描き直すときに、二重に置かない。
  if (done.has(model)) return 0
  done.add(model)
  const groups = new Map<string, { parent: Group; name: string; items: Model['placements'] }>()
  for (const placement of model.placements) {
    if (!shapes.has(placement.name)) continue
    const key = placement.parent.uuid + '/' + placement.name
    let group = groups.get(key)
    if (!group) groups.set(key, group = { parent: placement.parent, name: placement.name, items: [] })
    group.items.push(placement)
  }
  const color = new Color()
  const replaced = new Set<string>()
  for (const { parent, name, items } of groups.values()) {
    for (const { geometry, role } of shapes.get(name) ?? []) {
      const look = roles[role] ?? { surface: 'matte', tint: white }
      const material = model.surface(look.surface)
      const mesh = new InstancedMesh(geometry, material, items.length)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.name = '家具:' + name
      items.forEach(({ matrix, tints }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color.set(tints[role] ?? look.tint))
      })
      parent.add(mesh)
    }
    replaced.add(name)
  }
  const hide: Object3D[] = []
  model.main.traverse(obj => {
    if (obj.name.startsWith('代わり:') && replaced.has(obj.name.slice(4))) hide.push(obj)
  })
  for (const obj of hide) obj.visible = false
  return replaced.size
}

// 読み込みに失敗したときは、代わりの形のまま続ける。
export async function furnishLater(model: Model, alive: () => boolean) {
  try {
    const shapes = await load()
    return alive() ? furnish(model, shapes) > 0 : false
  } catch (error) {
    console.warn('家具の glb を読み込めませんでした', error)
    return false
  }
}
