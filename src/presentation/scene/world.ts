import { building } from './building.ts'
import { rooms } from './rooms.ts'
import { garden } from './garden.ts'
import { Model } from './model.ts'
import { door } from './motion.ts'

export function createClinic() {
  const model = new Model()
  building(model)
  rooms(model)
  garden(model)
  const panel = { ...door }
  model.blocks.push(panel)
  model.cameraBlocks.push(panel)
  model.walls.push(panel)
  return { model, panel }
}
export type Clinic = ReturnType<typeof createClinic>
