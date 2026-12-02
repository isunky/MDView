import { ClipboardCopy, Download } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

type PreviewAction = { label: string; run: () => void; disabled?: boolean }

export function PreviewContextMenu({ x, y, label, copy, image, onClose }: {
  x: number
  y: number
  label: string
  copy?: PreviewAction
  image?: PreviewAction
  onClose: (restoreFocus?: boolean) => void
}) {
  const menuRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const gap = 8
    menu.style.left = `${Math.max(gap, Math.min(x, window.innerWidth - menu.offsetWidth - gap))}px`
    menu.style.top = `${Math.max(gap, Math.min(y, window.innerHeight - menu.offsetHeight - gap))}px`
    getActions(menu)[0]?.focus({ preventScroll: true })
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !menu?.contains(event.target)) onClose()
    }
    function dismiss() { onClose() }
    document.addEventListener('pointerdown', dismissOutside, true)
    window.addEventListener('wheel', dismiss, { capture: true, passive: true })
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      window.removeEventListener('wheel', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [x, y, onClose])

  return createPortal(
    <div className="outline-context-menu preview-context-menu" ref={menuRef} role="menu" aria-label={label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose(true)
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault()
          const actions = getActions(event.currentTarget)
          if (!actions.length) return
          const current = actions.indexOf(document.activeElement as HTMLButtonElement)
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? actions.length - 1
            : (current + (event.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length
          actions[next]?.focus({ preventScroll: true })
        }
      }}>
      {copy ? <button type="button" role="menuitem" tabIndex={-1} onClick={copy.run}><ClipboardCopy aria-hidden="true" />{copy.label}</button> : null}
      {image ? <button type="button" role="menuitem" tabIndex={-1} onClick={image.run} disabled={image.disabled}><Download aria-hidden="true" />{image.label}</button> : null}
    </div>,
    document.body,
  )
}

function getActions(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'))
}
