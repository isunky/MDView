import type { Notify } from './useTransientToast'
import { useCallback, useRef, useState, type RefObject } from 'react'
import type { Translation, AppLanguage } from '../i18n'
import type { FileAccess } from '../platform/fileAccess'
import type { PreviewImageTarget } from '../domain/previewImageFragment'

type ExportDocument = { content: string; path: string | null; title: string }

export function useDocumentExport({
  closeMenu,
  preparePreview,
  document,
  fileAccess,
  language,
  previewRef,
  notify,
  t,
}: {
  closeMenu: () => void
  preparePreview?: () => void
  document: ExportDocument
  fileAccess: FileAccess
  language: AppLanguage
  previewRef: RefObject<HTMLElement | null>
  notify: Notify
  t: Translation
}) {
  const busyRef = useRef(false)
  const [exportProgress, setExportProgress] = useState<string | null>(null)
  const runExport = useCallback(async (format: 'html' | 'pdf' | 'docx' | 'image' | 'copyImage', imageTarget?: PreviewImageTarget) => {
    if (busyRef.current) return
    busyRef.current = true
    closeMenu()
    setExportProgress({
      html: t.exportHtmlPreparing, pdf: t.exportPdfPreparing, docx: t.exportDocxPreparing, image: t.exportBusy,
      copyImage: t.copyImageBusy,
    }[format])
    try {
      if (format === 'docx') {
        const { buildExportDocx } = await import('../domain/exportDocx')
        const result = await buildExportDocx({
          title: document.title,
          content: document.content,
          githubAlertTitles: t.previewLabels.githubAlertTitles,
          sourcePath: document.path,
          readLocalImageFile: fileAccess.readLocalImageFile,
        })
        const savedPath = await fileAccess.exportDocxFile(result.bytes, document.path, document.title)
        const formulaWarning = result.formulaImageFallbacks + result.formulaTextFallbacks > 0
          ? t.exportDocxSavedWithFormulaFallbacks(result.formulaImageFallbacks, result.formulaTextFallbacks)
          : ''
        const diagramWarning = result.mermaidFallbacks > 0 ? t.exportDocxMermaidFallbacks(result.mermaidFallbacks) : ''
        if (savedPath) {
          notify([formulaWarning || t.exportDocxSaved, diagramWarning].filter(Boolean).join(' '),
            formulaWarning || diagramWarning ? 'warning' : 'success', savedPath)
        } else notify(t.exportCanceled)
        return
      }

      const isImage = format === 'image' || format === 'copyImage'
      if (!isImage) preparePreview?.()
      const preview = previewRef.current
      if (!preview) throw new Error(t.exportPreviewUnavailable)
      if (isImage) {
        const { exportPreviewImage } = await import('../domain/exportSectionImages')
        if (!imageTarget) throw new Error(t.exportPreviewUnavailable)
        const result = await exportPreviewImage(preview, imageTarget, document, fileAccess, language, format)
        if (result) notify(result.message, result.kind, result.path)
        else notify(t.exportCanceled)
        return
      }
      const { exportPreviewDocument } = await import('../domain/previewDocumentExport')
      const result = await exportPreviewDocument(format, preview, document, fileAccess, language, t)
      if (format === 'html' && !result.path) notify(t.exportCanceled)
      else notify(result.message, result.warnings ? 'warning' : 'success', result.path)
    } catch (error) {
      notify(getErrorMessage(error, t.fileOperationFailed), 'error')
    } finally {
      busyRef.current = false
      setExportProgress(null)
    }
  }, [closeMenu, document, fileAccess, language, preparePreview, previewRef, notify, t])

  return {
    exportDocx: () => runExport('docx'),
    exportHtml: () => runExport('html'),
    exportPdf: () => runExport('pdf'),
    copySectionImage: (target: PreviewImageTarget) => runExport('copyImage', target),
    exportSectionImage: (target: PreviewImageTarget) => runExport('image', target),
    isExporting: exportProgress !== null,
    exportProgress,
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}
