import { Download } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export function PreviewImageMenu({ x, y, label, onExport, onClose }: {
  x: number
  y: number
  label: string
  onExport: () => void
  onClose: (restoreFocus?: boolean) => void
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const gap = 8
    menu.style.left = `${Math.max(gap, Math.min(x, window.innerWidth - menu.offsetWidth - gap))}px`
    menu.style.top = `${Math.max(gap, Math.min(y, window.innerHeight - menu.offsetHeight - gap))}px`
    actionRef.current?.focus({ preventScroll: true })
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
    <div className="outline-context-menu preview-image-menu" ref={menuRef} role="menu" aria-label={label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        onClose(true)
      }}>
      <button ref={actionRef} type="button" role="menuitem" onClick={onExport}><Download aria-hidden="true" />{label}</button>
    </div>,
    document.body,
  )
}
