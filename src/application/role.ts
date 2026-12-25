import { create } from 'zustand'
import type { Role } from './shift'

/** 起動時に選ぶ役割。前回の役割を覚えておき、選ぶ画面で先に選んでおく。 */
export const roles: Role[] = ['医師', '看護師', '医療事務']

const ROLE_KEY = 'clinic-sim:role'

const readLast = (): Role | null => {
  try {
    const v = globalThis.localStorage?.getItem(ROLE_KEY)
    return roles.find(r => r === v) ?? null
  } catch {
    return null
  }
}

type RoleState = {
  /** 遊んでいる役割。null は役割を選ぶ画面 */
  role: Role | null
  last: Role | null
  choose: (role: Role) => void
  leave: () => void
}

export const useRole = create<RoleState>(set => ({
  role: null,
  last: readLast(),
  choose: (role) => {
    try {
      globalThis.localStorage?.setItem(ROLE_KEY, role)
    } catch {
      // 保存できなくても遊びは続ける
    }
    set({ role, last: role })
  },
  leave: () => set({ role: null }),
}))
