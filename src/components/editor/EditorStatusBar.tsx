import { useCallback, useMemo, useSyncExternalStore, type RefObject } from 'react'
import { estimateReadingMinutes, getCursorPosition, getDocumentStatistics, type DocumentStatistics } from '../../domain/documentStatistics'
import type { EditorSelectionStore } from '../../domain/editorSelectionStore'
import { useDocumentStatistics } from '../../hooks/useDocumentStatistics'
import { usePreviewStatus } from '../../hooks/usePreviewStatus'
import type { MarkdownEditorHandle } from './MarkdownEditor'

export type EditorStatusBarLabels = {
  characterCount: (count: number) => string
  cursorPosition: (line: number, column: number) => string
  readingTime: (minutes: number) => string
  readingProgress?: (percent: number) => string
  remainingReadingTime?: (minutes: number) => string
  selection?: string
  documentStatus?: string
  saved: string
  notSavedToFile?: string
  saving: string
  unsaved: string
  wordCount: (count: number) => string
}

type EditorStatusBarProps = {
  content: string
  hasFile?: boolean
  isDirty: boolean
  isSaving: boolean
  labels: EditorStatusBarLabels
  lineStartOffsets: number[]
  selectionStore: EditorSelectionStore
  mode?: 'preview' | 'edit' | 'split'
  session?: string
  editorRef?: RefObject<MarkdownEditorHandle | null>
  previewPanelRef?: RefObject<HTMLElement | null>
  previewRef?: RefObject<HTMLElement | null>
}

const selectionWorkerThreshold = 4096

function Counts({ statistics, labels }: { statistics: DocumentStatistics; labels: EditorStatusBarLabels }) {
  return <>
    <span className="editor-status-words">{labels.wordCount(statistics.wordCount)}</span>
    <span className="editor-status-characters">{labels.characterCount(statistics.characterCount)}</span>
  </>
}

function LargeSelectionCounts({ text, labels }: { text: string; labels: EditorStatusBarLabels }) {
  const statistics = useDocumentStatistics(text)
  return statistics.characterCount ? <Counts statistics={statistics} labels={labels} /> : null
}

export function EditorStatusBar({
  content,
  isDirty,
  hasFile = true,
  isSaving,
  labels,
  lineStartOffsets,
  selectionStore,
  mode = 'edit',
  session = '',
  editorRef,
  previewPanelRef,
  previewRef,
}: EditorStatusBarProps) {
  const statistics = useDocumentStatistics(content)
  const reading = mode !== 'edit'
  const editing = mode !== 'preview'
  const { progress, selectedText } = usePreviewStatus(reading ? previewPanelRef : undefined, previewRef, session)
  const selection = useSyncExternalStore(
    selectionStore.subscribe,
    selectionStore.getSnapshot,
    selectionStore.getSnapshot,
  )
  const subscribeEditorFocus = useCallback((notify: () => void) => {
    const editor = editorRef?.current?.getScrollElement()
    editor?.addEventListener('focus', notify)
    editor?.addEventListener('blur', notify)
    return () => {
      editor?.removeEventListener('focus', notify)
      editor?.removeEventListener('blur', notify)
    }
  }, [editorRef])
  const editorFocused = useSyncExternalStore(subscribeEditorFocus, () => {
    const editor = editorRef?.current?.getScrollElement()
    return !editorRef || Boolean(editor && editor.ownerDocument.activeElement === editor)
  })
  const selectionText = useMemo(() => editing && editorFocused && selection.start !== selection.end
    ? content.slice(selection.start, selection.end)
    : selectedText, [content, editing, editorFocused, selectedText, selection.end, selection.start])
  const smallSelection = useMemo(() => selectionText && selectionText.length <= selectionWorkerThreshold
    ? getDocumentStatistics(selectionText) : null, [selectionText])
  const cursorPosition = useMemo(
    () => editing ? getCursorPosition(content, selection.end, lineStartOffsets) : null,
    [content, editing, lineStartOffsets, selection.end],
  )
  const saveState = isSaving ? labels.saving : isDirty ? labels.unsaved : !hasFile ? labels.notSavedToFile ?? labels.unsaved : labels.saved
  const remaining = estimateReadingMinutes(statistics.wordCount * (100 - progress) / 100)

  return (
    <footer className="document-status" aria-label={labels.documentStatus ?? 'Document status'}>
      <div className={`editor-status-bar${selectionText ? ' has-selection' : ''}`}>
        {editing && <span className={`editor-save-state ${isSaving ? 'saving' : isDirty || !hasFile ? 'dirty' : 'saved'}`}>{saveState}</span>}
        {selectionText ? <>
          {labels.selection && <span className="editor-status-selection">{labels.selection}</span>}
          {smallSelection ? <Counts statistics={smallSelection} labels={labels} /> : <LargeSelectionCounts text={selectionText} labels={labels} />}
        </> : <>
          <Counts statistics={statistics} labels={labels} />
          {!reading && <span className="editor-status-reading">{labels.readingTime(statistics.readingMinutes)}</span>}
          {reading && <>
            {labels.readingProgress && <span className="editor-status-progress">{labels.readingProgress(content.length ? progress : 0)}</span>}
            {remaining > 0 && labels.remainingReadingTime && <span className="editor-status-remaining">{labels.remainingReadingTime(remaining)}</span>}
          </>}
        </>}
        {cursorPosition && <span className="editor-status-position">
          {labels.cursorPosition(cursorPosition.line, cursorPosition.column)}
        </span>}
      </div>
    </footer>
  )
}
