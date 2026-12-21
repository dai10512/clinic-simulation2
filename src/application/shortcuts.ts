type ShortcutKey = Pick<KeyboardEvent, 'code' | 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'isComposing' | 'defaultPrevented'>

export function canUseShortcut(event: ShortcutKey): boolean {
  return !event.defaultPrevented && !event.isComposing && !event.repeat &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
}

export function numberedOptionIndex(event: ShortcutKey): number | null {
  if (!canUseShortcut(event)) return null
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1]
  if (digit) return Number(digit) - 1
  // Num Lock がオフのときは、テンキーをナビゲーションに使えるようにする。
  if (/^Numpad[1-9]$/.test(event.code) && /^[1-9]$/.test(event.key)) return Number(event.key) - 1
  return null
}
