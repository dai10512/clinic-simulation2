import { expect, it } from 'vitest'
import { shuffle } from './shuffle'

it('中身を変えずに並べ替え、どの項目も先頭になりうる', () => {
  const items = ['a', 'b', 'c']
  const firsts = new Set<string>()
  for (let i = 0; i < 6; i++) {
    const out = shuffle(items, () => (i % 3) / 3)
    expect([...out].sort()).toEqual(items)
    firsts.add(out[0]!)
  }
  for (let i = 0; i < 200; i++) firsts.add(shuffle(items)[0]!)
  expect(firsts).toEqual(new Set(items))
  expect(items).toEqual(['a', 'b', 'c'])
})
