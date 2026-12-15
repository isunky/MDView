import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { MarkdownEditorHandle } from '../components/editor/MarkdownEditor'
import { measureEditorLinePositions } from '../domain/editorLinePositions'
import { foldedChapterContent } from '../domain/previewChapterFolds'
import {
  getScrollMaximum,
  mapEditorScrollToPreview,
  mapPreviewScrollToEditor,
  mapPreviewTopToSourceLine,
  mapSourceLineToPreview,
  normalizeSplitScrollAnchors,
  EMPTY_NORMALIZED_SPLIT_SCROLL_ANCHORS,
  type NormalizedSplitScrollAnchors,
} from '../domain/splitScroll'
import {
  loadSplitScrollPreferences,
  saveSplitScrollPreferences,
} from '../domain/splitScrollPreferences'

type ScrollSource = 'editor' | 'preview'

type UseSplitScrollSyncOptions = {
  editorRef: RefObject<MarkdownEditorHandle | null>
  isSplit: boolean
  previewContent: string
  readingFontKey: string
  previewPanelRef: RefObject<HTMLElement | null>
  previewRef: RefObject<HTMLElement | null>
  previewZoom: number
  viewMode?: 'preview' | 'edit' | 'split'
  documentSessionId?: string
}

type PendingProgrammaticScroll = {
  source: ScrollSource
  top: number
} | null

export function useSplitScrollSync({
  editorRef,
  isSplit,
  previewContent,
  readingFontKey,
  previewPanelRef,
  previewRef,
  previewZoom,
  viewMode = isSplit ? 'split' : 'preview',
  documentSessionId,
}: UseSplitScrollSyncOptions) {
  const [isEnabled, setIsEnabled] = useState(() => loadSplitScrollPreferences().enabled)
  const anchorsRef = useRef<NormalizedSplitScrollAnchors>(EMPTY_NORMALIZED_SPLIT_SCROLL_ANCHORS)
  const editorLineTopsRef = useRef<number[]>([])
  const lastSourceRef = useRef<ScrollSource>('editor')
  const pendingProgrammaticScrollRef = useRef<PendingProgrammaticScroll>(null)
  const pendingSyncSourceRef = useRef<ScrollSource | null>(null)
  const syncFrameRef = useRef<number | null>(null)
  const lineCount = useMemo(() => Math.max(1, previewContent.split(/\r?\n/).length), [previewContent])
  const pendingViewLineRef = useRef<{ line: number; select: boolean } | null>(null)
  const viewContextRef = useRef(documentSessionId)

  useEffect(() => {
    saveSplitScrollPreferences({ enabled: isEnabled })
  }, [isEnabled])

  const measureAnchors = useCallback(() => {
    const editor = editorRef.current?.getScrollElement()
    editorLineTopsRef.current = editor ? measureEditorLinePositions(editor) : []
    const previewPanel = previewPanelRef.current
    const preview = previewRef.current
    if (!previewPanel || !preview) {
      anchorsRef.current = EMPTY_NORMALIZED_SPLIT_SCROLL_ANCHORS
      return
    }

    const panelTop = previewPanel.getBoundingClientRect().top
    const previewMaximum = getScrollMaximum(previewPanel)
    const elements = Array.from(
      preview.querySelectorAll<HTMLElement>('[data-mdview-source-start]'),
    ).filter(element => !element.closest(foldedChapterContent))
    const startLines = new Set(elements.map(element => Number(element.dataset.mdviewSourceStart)))
    const rawAnchors = elements.flatMap((element) => {
      const sourceLine = Number(element.dataset.mdviewSourceStart)
      if (!Number.isFinite(sourceLine) || sourceLine < 1) {
        return []
      }

      const rect = element.getBoundingClientRect()
      const anchors = [{
        sourceLine,
        previewTop: previewPanel.scrollTop + rect.top - panelTop,
      }]
      const endLine = Number(element.dataset.mdviewSourceEnd)
      // Keep wrapped block height separate from the following blank source lines.
      if (Number.isFinite(endLine) && endLine >= sourceLine
        && !startLines.has(endLine + 1)
        && !element.querySelector('[data-mdview-source-start]')) {
        anchors.push({
          sourceLine: endLine + 1,
          previewTop: previewPanel.scrollTop + rect.bottom - panelTop,
        })
      }
      return anchors
    })

    anchorsRef.current = normalizeSplitScrollAnchors(rawAnchors, lineCount, previewMaximum)
  }, [editorRef, lineCount, previewPanelRef, previewRef])

  const prepareViewChange = useCallback((from: 'preview' | 'edit' | 'split', to: 'preview' | 'edit' | 'split') => {
    if (from === to) return
    const editor = editorRef.current?.getScrollElement()
    const panel = previewPanelRef.current
    let line = 1
    if (from === 'preview' && panel) {
      measureAnchors()
      line = anchorsRef.current.length ? mapPreviewTopToSourceLine(panel.scrollTop, anchorsRef.current) : 1
      lastSourceRef.current = 'preview'
    } else if (editor) {
      line = editor.value.slice(0, editor.selectionEnd).split('\n').length
      lastSourceRef.current = 'editor'
    }
    pendingViewLineRef.current = { line, select: from === 'preview' }
  }, [editorRef, measureAnchors, previewPanelRef])

  useLayoutEffect(() => {
    if (viewContextRef.current !== documentSessionId) {
      viewContextRef.current = documentSessionId
      pendingViewLineRef.current = null
    }
    const pending = pendingViewLineRef.current
    if (!pending) return
    const frame = requestAnimationFrame(() => {
      pendingViewLineRef.current = null
      measureAnchors()
      const editor = editorRef.current?.getScrollElement()
      const panel = previewPanelRef.current
      if (editor && viewMode !== 'preview') {
        if (pending.select) {
          const lines = editor.value.split('\n')
          const offset = lines.slice(0, Math.max(0, Math.floor(pending.line) - 1)).reduce((sum, line) => sum + line.length + 1, 0)
          editorRef.current?.setSelection({ start: offset, end: offset })
        }
        const tops = editorLineTopsRef.current
        const index = Math.min(tops.length - 1, Math.max(0, Math.floor(pending.line) - 1))
        const top = tops[index] ?? 0
        editor.scrollTop = top + (pending.line - Math.floor(pending.line)) * ((tops[index + 1] ?? top) - top)
      }
      if (panel && viewMode !== 'edit' && anchorsRef.current.length) panel.scrollTop = mapSourceLineToPreview(pending.line, anchorsRef.current)
    })
    return () => cancelAnimationFrame(frame)
  }, [documentSessionId, editorRef, measureAnchors, previewPanelRef, viewMode])

  const scheduleSync = useCallback((source: ScrollSource) => {
    if (!isSplit || !isEnabled) {
      return
    }

    pendingSyncSourceRef.current = source
    if (syncFrameRef.current !== null) {
      return
    }

    syncFrameRef.current = window.requestAnimationFrame(() => {
      syncFrameRef.current = null
      const activeSource = pendingSyncSourceRef.current
      pendingSyncSourceRef.current = null
      const editor = editorRef.current?.getScrollElement()
      const previewPanel = previewPanelRef.current
      if (!activeSource || !editor || !previewPanel) {
        return
      }

      if (anchorsRef.current.length === 0) {
        measureAnchors()
      }
      const editorStyle = window.getComputedStyle(editor)
      const lineHeight = Number.parseFloat(editorStyle.lineHeight) || 23
      const paddingTop = Number.parseFloat(editorStyle.paddingTop) || 0
      const nextTop = activeSource === 'editor'
        ? mapEditorScrollToPreview(editor, previewPanel, lineCount, lineHeight, paddingTop, anchorsRef.current, editorLineTopsRef.current)
        : mapPreviewScrollToEditor(previewPanel, editor, lineCount, lineHeight, paddingTop, anchorsRef.current, editorLineTopsRef.current)
      const target = activeSource === 'editor' ? previewPanel : editor
      const targetSource: ScrollSource = activeSource === 'editor' ? 'preview' : 'editor'

      if (Math.abs(target.scrollTop - nextTop) < 1) {
        return
      }

      pendingProgrammaticScrollRef.current = { source: targetSource, top: nextTop }
      target.scrollTop = nextTop
      pendingProgrammaticScrollRef.current = { source: targetSource, top: target.scrollTop }
    })
  }, [editorRef, isEnabled, isSplit, lineCount, measureAnchors, previewPanelRef])

  useEffect(() => {
    if (!isSplit || !isEnabled) {
      return
    }

    const editor = editorRef.current?.getScrollElement()
    const previewPanel = previewPanelRef.current
    if (!editor || !previewPanel) {
      return
    }

    function handleScroll(source: ScrollSource, element: HTMLElement) {
      const pending = pendingProgrammaticScrollRef.current
      if (pending?.source === source && Math.abs(element.scrollTop - pending.top) < 2) {
        return
      }

      lastSourceRef.current = source
      scheduleSync(source)
    }

    const onEditorScroll = () => handleScroll('editor', editor)
    const onPreviewScroll = () => handleScroll('preview', previewPanel)
    editor.addEventListener('scroll', onEditorScroll, { passive: true })
    previewPanel.addEventListener('scroll', onPreviewScroll, { passive: true })

    return () => {
      editor.removeEventListener('scroll', onEditorScroll)
      previewPanel.removeEventListener('scroll', onPreviewScroll)
    }
  }, [editorRef, isEnabled, isSplit, previewPanelRef, scheduleSync])

  useEffect(() => {
    if (!isSplit || !isEnabled) {
      return
    }

    const previewPanel = previewPanelRef.current
    const preview = previewRef.current
    if (!previewPanel) {
      return
    }

    let frameId: number | null = null
    function scheduleMeasurement() {
      anchorsRef.current = EMPTY_NORMALIZED_SPLIT_SCROLL_ANCHORS
      if (frameId !== null) {
        return
      }

      frameId = window.requestAnimationFrame(() => {
        frameId = null
        measureAnchors()
        scheduleSync(lastSourceRef.current)
      })
    }

    scheduleMeasurement()
    window.addEventListener('resize', scheduleMeasurement)
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleMeasurement)
    resizeObserver?.observe(previewPanel)
    const editor = editorRef.current?.getScrollElement()
    if (editor) resizeObserver?.observe(editor)
    document.fonts?.addEventListener('loadingdone', scheduleMeasurement)
    if (preview) {
      resizeObserver?.observe(preview)
    }

    return () => {
      window.removeEventListener('resize', scheduleMeasurement)
      resizeObserver?.disconnect()
      document.fonts?.removeEventListener('loadingdone', scheduleMeasurement)
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId)
      }
    }
  }, [editorRef, isEnabled, isSplit, measureAnchors, previewContent, previewPanelRef, previewRef, previewZoom, readingFontKey, scheduleSync])

  useEffect(() => {
    if (isSplit && isEnabled) {
      scheduleSync(lastSourceRef.current)
    }
  }, [isEnabled, isSplit, scheduleSync])

  useEffect(() => {
    return () => {
      if (syncFrameRef.current !== null) {
        window.cancelAnimationFrame(syncFrameRef.current)
      }
    }
  }, [])

  return {
    prepareViewChange,
    isSplitScrollSyncEnabled: isEnabled,
    toggleSplitScrollSync: () => setIsEnabled((current) => !current),
  }
}
