import { ArrowDownToLine, X } from 'lucide-react'
import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'

export type OpenFootnote = { trigger: HTMLAnchorElement; target: HTMLElement; number: string }

export function FootnotePreview({ note, id, title, jumpLabel, closeLabel, onClose, onJump, onLink }: {
  note: OpenFootnote
  id: string
  title: string
  jumpLabel: string
  closeLabel: string
  onClose: (restoreFocus: boolean) => void
  onJump: () => void
  onLink: (event: MouseEvent<HTMLElement>, href: string) => void
}) {
  const panelRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const panel = panelRef.current
    const body = bodyRef.current
    if (!panel || !body) return
    const clone = note.target.cloneNode(true) as HTMLElement
    clone.querySelectorAll('[data-footnote-backref], .code-block-header button').forEach((node) => node.remove())
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
    body.replaceChildren(...Array.from(clone.childNodes))
    const preview = note.trigger.closest('.preview-panel')

    function position() {
      if (!panel || !body) return
      const anchor = note.trigger.getBoundingClientRect()
      const visible = preview?.getBoundingClientRect()
      if (anchor.bottom < Math.max(0, visible?.top ?? 0)
        || anchor.top > Math.min(window.innerHeight, visible?.bottom ?? window.innerHeight)) {
        onClose(false)
        return
      }
      const gap = 8
      const availableBelow = window.innerHeight - anchor.bottom - gap * 2
      const availableAbove = anchor.top - gap * 2
      const naturalHeight = panel.offsetHeight - body.clientHeight + body.scrollHeight
      const below = availableBelow >= Math.min(naturalHeight, 250) || availableBelow >= availableAbove
      const maxHeight = Math.min(320, Math.max(0, below ? availableBelow : availableAbove))
      panel.style.maxHeight = `${maxHeight}px`
      panel.style.left = `${Math.max(gap, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - gap))}px`
      panel.style.top = `${below ? anchor.bottom + gap : Math.max(gap, anchor.top - panel.offsetHeight - gap)}px`
    }
    position()
    panel.focus({ preventScroll: true })

    function dismissOutside(event: Event) {
      const target = event.target
      if (target instanceof Node && !panel?.contains(target) && !note.trigger.contains(target)) {
        onClose(false)
      }
    }
    function handleScroll(event: Event) {
      if (event.target instanceof Node && panel?.contains(event.target)) return
      position()
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', position)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('focusin', dismissOutside)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', position)
    }
  }, [note, onClose])

  return createPortal(
    <section ref={panelRef} id={id} role="dialog" aria-labelledby={`${id}-title`} tabIndex={-1}
      className="footnote-preview" onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        onClose(true)
      }}>
      <header className="footnote-preview-header">
        <strong id={`${id}-title`}>{title}</strong>
        <button type="button" aria-label={closeLabel} title={closeLabel} onClick={() => onClose(true)}><X aria-hidden="true" /></button>
      </header>
      <div ref={bodyRef} className="footnote-preview-body markdown-preview" onClick={(event) => {
        const link = event.target instanceof Element ? event.target.closest('a[href]') : null
        const href = link?.getAttribute('href')
        if (href) onLink(event, href)
      }} />
      <footer className="footnote-preview-actions">
        <button type="button" onClick={onJump}><ArrowDownToLine aria-hidden="true" />{jumpLabel}</button>
      </footer>
    </section>,
    note.trigger.ownerDocument.body,
  )
}
