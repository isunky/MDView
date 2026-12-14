import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export function useFocusReading(
  panelRef: RefObject<HTMLElement | null>,
  session: string | null,
  enableF11: boolean,
  closeMenu: () => void,
) {
  const [focusedSession, setFocusedSession] = useState<string | null>(null)
  const active = session !== null && focusedSession === session
  if (focusedSession !== null && !active) setFocusedSession(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const restore = useRef<(() => void) | null>(null)

  const toggle = useCallback(() => {
    const panel = panelRef.current
    if (!panel || !session) return
    const article = panel.querySelector<HTMLElement>('.markdown-preview')
    // Reflow changes both line wrapping and viewport height. Anchor to the visible block.
    const top = panel.getBoundingClientRect().top
    const block = article && Array.from(article.children).find(child => child.getBoundingClientRect().bottom > top)
    const bounds = block?.getBoundingClientRect()
    const fraction = bounds?.height ? (top - bounds.top) / bounds.height : 0
    const atStart = panel.scrollTop <= 0
    const atEnd = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1
    restore.current = () => {
      const rect = block?.getBoundingClientRect()
      if (atStart) panel.scrollTop = 0
      else if (atEnd) panel.scrollTop = panel.scrollHeight
      else if (rect) panel.scrollTop += rect.top + fraction * rect.height - panel.getBoundingClientRect().top
      article?.focus({ preventScroll: true })
    }
    closeMenu()
    setFocusedSession(active ? null : session)
  }, [active, closeMenu, panelRef, session])

  useLayoutEffect(() => {
    restore.current?.()
    restore.current = null
    const panel = panelRef.current
    const bar = progressRef.current
    if (!active || !panel || !bar) return
    const update = () => {
      const max = panel.scrollHeight - panel.clientHeight
      bar.style.transform = `scaleX(${max > 0 ? Math.max(0, Math.min(1, panel.scrollTop / max)) : 1})`
    }
    update()
    panel.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(panel)
    if (panel.firstElementChild) observer?.observe(panel.firstElementChild)
    return () => {
      panel.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [active, panelRef])

  useEffect(() => {
    if (!session) return
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key === 'Escape' && document.getElementById('document-search-panel')) return
      if (!(enableF11 && event.key === 'F11') && !(active && event.key === 'Escape')) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      event.preventDefault()
      if (!event.repeat) toggle()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [active, enableF11, session, toggle])

  return { active, toggle, progressRef }
}
