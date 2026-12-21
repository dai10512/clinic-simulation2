import { useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = { title: string; close: () => void; children: ReactNode }

export function Modal({ title, close, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector('h2')?.focus()
    return () => {
      dialog.close()
      if (document.activeElement === document.body) document.querySelector('h1')?.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <h2 tabIndex={-1}>{title}</h2>
    {children}
  </dialog>
}
