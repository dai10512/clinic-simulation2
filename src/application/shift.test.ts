import { describe, expect, it } from 'vitest'
import { bundledCaseRepository } from '../infrastructure/caseRepository'
import { clerkShift } from './clerkShift'
import { nurseShift } from './nurseShift'
import { reviewShift, taskMax, useShift, type ShiftTask } from './shift'

const cases = bundledCaseRepository.list()
// 決まった並びで試すための乱数
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

const allTexts = new Set(cases.flatMap(c => [
  ...c.history.flatMap(h => [h.label, h.answer, h.memo]),
  ...c.exams.map(e => e.label),
]))

function wellFormed(tasks: ShiftTask[]) {
  for (const task of tasks) {
    expect(task.options.length).toBeGreaterThanOrEqual(2)
    expect(new Set(task.options.map(o => o.id)).size).toBe(task.options.length)
    expect(taskMax(task)).toBeGreaterThan(0)
  }
}

describe('医療事務の勤務', () => {
  it('3人分の受付・会計と、2回の呼び出し、1回の予約と電話がある', () => {
    for (let seed = 1; seed < 30; seed++) {
      const tasks = clerkShift(cases, seeded(seed))
      wellFormed(tasks)
      expect(tasks.map(t => t.scene).sort()).toEqual(['予約', '会計', '会計', '会計', '受付', '受付', '受付', '呼び出し', '呼び出し', '電話'])
      // 受付3件のうち、そのまま受け付けるのは1件だけ
      expect(tasks.filter(t => t.scene === '受付' && t.options.find(o => o.id === 'accept')!.correct)).toHaveLength(1)
    }
  })

  it('予約の正解は、都合に合い空いている枠がちょうど1つ', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const book = clerkShift(cases, seeded(seed)).find(t => t.scene === '予約')!
      const right = book.options.filter(o => o.correct)
      expect(right).toHaveLength(1)
      const [day, time] = right[0]!.label.replace('来週', '').split('・')
      const row = book.cards[0]!.rows.find(([d]) => d === day)!
      expect(row[1]).toContain(`${time} 空き`)
      expect(book.prompt).toContain(day!)
    }
  })

  it('呼び出しの正解は、待っている人のうち受付番号のいちばん小さい人', () => {
    const tasks = clerkShift(cases, seeded(7))
    const calls = tasks.filter(t => t.scene === '呼び出し')
    expect(calls[0]!.options.find(o => o.correct)!.label).toContain('受付番号 1')
    expect(calls[1]!.options.find(o => o.correct)!.label).toContain('受付番号 2')
  })

  it('おつりの正解は、預かった額から支払いを引いた額', () => {
    for (let seed = 1; seed < 30; seed++) {
      for (const task of clerkShift(cases, seeded(seed)).filter(t => t.scene === '会計')) {
        const value = (label: string) => Number(label.replace(/[^\d]/g, ''))
        const [, amount, paid] = task.cards[0]!.rows.map(([, v]) => v)
        expect(value(task.options.find(o => o.correct)!.label)).toBe(value(paid!) - value(amount!))
      }
    }
  })
})

describe('看護師の勤務', () => {
  it('人ごとに予診・申し送り・誘導があり、介助は1回', () => {
    for (let seed = 1; seed < 30; seed++) {
      const tasks = nurseShift(cases, seeded(seed))
      wellFormed(tasks)
      const count = (scene: string) => tasks.filter(t => t.scene === scene).length
      expect([count('予診'), count('申し送り'), count('誘導'), count('介助')]).toEqual([3, 3, 3, 1])
    }
  })

  it('予診と申し送りに出す文は、症例データにあるものだけ', () => {
    for (let seed = 1; seed < 10; seed++) {
      for (const task of nurseShift(cases, seeded(seed)).filter(t => t.scene === '予診' || t.scene === '申し送り')) {
        for (const option of task.options) {
          expect(allTexts.has(option.label)).toBe(true)
          if (option.reply) expect(allTexts.has(option.reply)).toBe(true)
        }
      }
    }
  })
})

describe('勤務の進み方と採点', () => {
  it('正解を選べば満点、外せば答え合わせに出る', () => {
    const tasks = clerkShift(cases, seeded(3))
    const shift = useShift.getState()
    shift.start('医療事務', tasks)
    tasks.forEach((task, i) => {
      // 1問目だけ外す
      const option = i === 0 ? task.options.find(o => !o.correct)! : task.options.find(o => o.correct)!
      useShift.getState().pick(option.id)
      useShift.getState().pick(option.id)
      useShift.getState().next()
    })
    const state = useShift.getState()
    expect(state.index).toBe(tasks.length)
    const { score, max, misses } = reviewShift(state.tasks, state.picks)
    expect([score, max, misses.length]).toEqual([tasks.length - 1, tasks.length, 1])
    expect(state.best['医療事務']).toEqual({ score, max })
  })

  it('1つ選ぶ場面は、選ぶまで先へ進めない', () => {
    useShift.getState().start('看護師', nurseShift(cases, seeded(5)).filter(t => t.pick === 1))
    useShift.getState().next()
    expect(useShift.getState().index).toBe(0)
  })
})
