import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ClipboardCopy, Table2, X } from 'lucide-react'
import { tableToExcelHtml, tableToTsv } from '../../domain/tableClipboard'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { writeFormattedClipboard, writePlainClipboard } from '../../platform/formattedClipboard'
import type { MarkdownPreviewLabels } from './previewTypes'

export function TableViewer({ rows, headers, sourceTable, labels, onClose }: {
  rows: string[][]
  headers: number
  sourceTable: HTMLTableElement
  labels: MarkdownPreviewLabels
  onClose: () => void
}) {
  const ref = useDialogFocus(true, onClose)
  const [result, setResult] = useState<'success' | 'error' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copy() {
    try {
      const text = tableToTsv(rows)
      try {
        await writeFormattedClipboard({ html: tableToExcelHtml(sourceTable), text })
      } catch {
        await writePlainClipboard(text)
      }
      setResult('success')
    } catch {
      setResult('error')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setResult(null), 2500)
  }
  const renderRow = (cells: string[], index: number) => {
    const Cell = index < headers ? 'th' : 'td'
    return <tr key={index}>{cells.map((value, column) => <Cell key={column}>{value}</Cell>)}</tr>
  }
  return createPortal(
    <div className="table-view-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={labels.viewTable} className="table-view">
        <header>
          <Table2 size={18} aria-hidden="true" />
          <strong>{labels.viewTable}</strong>
          <button type="button" onClick={copy} aria-live="polite">
            {result === 'success' ? <Check size={16} /> : <ClipboardCopy size={16} />}
            {result === 'success' ? labels.copiedCode : result === 'error' ? labels.tableCopyFailed : labels.copyExcel}
          </button>
          <button type="button" aria-label={labels.closeTable} title={labels.closeTable} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="table-view-scroll" tabIndex={0}>
          <table>
            <thead>{rows.slice(0, headers).map(renderRow)}</thead>
            <tbody>{rows.slice(headers).map((row, index) => renderRow(row, index + headers))}</tbody>
          </table>
        </div>
      </div>
    </div>, document.body,
  )
}
