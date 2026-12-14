import { ClipboardCopy, ClipboardList, Download, Image, Pencil } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { detectShortcutPlatform, formatShortcut } from '../../platform/keyboardShortcuts'
import { previewShortcuts, runPreviewShortcut, type PreviewAction } from './previewActions'

const actionIcons = { formatted: ClipboardCopy, plain: ClipboardList, copyImage: Image, image: Download, edit: Pencil }

export function PreviewContextMenu({ x, y, label, actions, onClose }: {
  x: number
  y: number
  label: string
  actions: PreviewAction[]
  onClose: (restoreFocus?: boolean) => void
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  const platform = detectShortcutPlatform()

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
        if (runPreviewShortcut(event, actions)) return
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
      {actions.map(({ id, label, run, disabled }) => {
        const Icon = actionIcons[id]
        const shortcut = previewShortcuts[id]
        return <button key={id} type="button" role="menuitem" tabIndex={-1} onClick={run} disabled={disabled}
          aria-keyshortcuts={shortcut ? `${platform === 'macos' ? 'Meta' : 'Control'}+${shortcut.altKey ? 'Alt+' : ''}${shortcut.key.toUpperCase()}` : undefined}>
          <Icon aria-hidden="true" /><span>{label}</span>
          {shortcut && <kbd aria-hidden="true">{formatShortcut(shortcut, platform)}</kbd>}
        </button>
      })}
    </div>,
    document.body,
  )
}

function getActions(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'))
}
