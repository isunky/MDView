import { useEffect, useState, type RefObject } from 'react'
import { getPreviewSelection } from '../domain/previewSelection'

export function getReadingProgress(panel: Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>) {
  const last = panel.scrollHeight - panel.clientHeight
  if (last <= 1 || panel.scrollTop >= last - 1) return 1
  return Math.max(0, Math.min(1, panel.scrollTop / last))
}

export function usePreviewStatus(
  panelRef: RefObject<HTMLElement | null> | undefined,
  articleRef: RefObject<HTMLElement | null> | undefined,
  session: string,
) {
  const [progress, setProgress] = useState<{ session: string; value: number } | null>(null)
  const [selection, setSelection] = useState<{ session: string; text: string } | null>(null)

  useEffect(() => {
    const panel = panelRef?.current
    if (!panel) return
    const document = panel.ownerDocument
    let progressFrame: number | undefined
    let selectionFrame: number | undefined
    const updateProgress = () => {
      progressFrame = undefined
      const value = articleRef?.current ? Math.floor(100 * getReadingProgress(panel)) : 0
      setProgress(previous => previous?.session === session && previous.value === value ? previous : { session, value })
    }
    const queueProgress = () => { progressFrame ??= requestAnimationFrame(updateProgress) }
    const queueSelection = () => {
      selectionFrame ??= requestAnimationFrame(() => {
        selectionFrame = undefined
        const text = getPreviewSelection(articleRef?.current ?? null) ? document.getSelection()?.toString() ?? '' : ''
        setSelection(previous => previous?.session === session && previous.text === text ? previous : { session, text })
      })
    }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queueProgress)
    let article: HTMLElement | null = null
    const observeArticle = () => {
      if (article) resize?.unobserve(article)
      article = articleRef?.current ?? null
      if (article) resize?.observe(article)
      queueProgress()
      queueSelection()
    }
    const children = new MutationObserver(observeArticle)
    children.observe(panel, { childList: true })
    observeArticle()
    resize?.observe(panel)
    panel.addEventListener('scroll', queueProgress, { passive: true })
    document.addEventListener('selectionchange', queueSelection)
    return () => {
      if (progressFrame !== undefined) cancelAnimationFrame(progressFrame)
      if (selectionFrame !== undefined) cancelAnimationFrame(selectionFrame)
      children.disconnect()
      resize?.disconnect()
      panel.removeEventListener('scroll', queueProgress)
      document.removeEventListener('selectionchange', queueSelection)
    }
  }, [articleRef, panelRef, session])

  return {
    progress: panelRef && progress?.session === session ? progress.value : 0,
    selectedText: panelRef && selection?.session === session ? selection.text : '',
  }
}
