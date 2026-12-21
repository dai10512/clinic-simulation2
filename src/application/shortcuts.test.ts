import { expect, it } from 'vitest'
import { numberedOptionIndex } from './shortcuts'

const digit = {
  code: 'Digit2', key: '2', altKey: false, ctrlKey: false, metaKey: false,
  shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false,
}

it('通常の数字キーと、Num Lock がオンのテンキーを使える', () => {
  expect(numberedOptionIndex(digit)).toBe(1)
  expect(numberedOptionIndex({ ...digit, code: 'Numpad9', key: '9' })).toBe(8)
  expect(numberedOptionIndex({ ...digit, code: 'Numpad2', key: 'ArrowDown' })).toBeNull()
})

it('IME変換中や別のキーボード操作を奪わない', () => {
  for (const flag of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey', 'isComposing', 'defaultPrevented', 'repeat'] as const) {
    expect(numberedOptionIndex({ ...digit, [flag]: true })).toBeNull()
  }
})
