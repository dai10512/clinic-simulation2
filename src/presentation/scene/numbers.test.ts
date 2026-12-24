import { describe, expect, it } from 'vitest'
import { spread } from './numbers.ts'

const tags = (...xs: number[]) => xs.map(x => ({ x, y: 200, shown: true }))

describe('番号の札', () => {
  // 受付で見回したあとの、画面ごとの札の位置。
  it.each([[157, 194, 221], [392, 421, 442], [398, 459, 503]])('重なる札を、順番を変えずに離す（%i・%i・%i）', (...xs) => {
    const list = tags(...xs)
    spread(list)
    expect(list[1].x - list[0].x).toBeGreaterThan(48)
    expect(list[2].x - list[1].x).toBeGreaterThan(48)
  })

  it('重なっていない札と、隠れた札は動かさない', () => {
    const list = tags(100, 200, 210)
    list[2].shown = false
    spread(list)
    expect(list.map(t => t.x)).toEqual([100, 200, 210])
  })
})
