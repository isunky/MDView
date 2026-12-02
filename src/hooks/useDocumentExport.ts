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
  setStatusMessage,
  t,
}: {
  closeMenu: () => void
  preparePreview?: () => void
  document: ExportDocument
  fileAccess: FileAccess
  language: AppLanguage
  previewRef: RefObject<HTMLElement | null>
  setStatusMessage: (message: string) => void
  t: Translation
}) {
  const busyRef = useRef(false)
  const [isExporting, setIsExporting] = useState(false)
  const [lastExportPath, setLastExportPath] = useState<string | null>(null)
  const begin = useCallback(() => {
    if (busyRef.current) return false
    busyRef.current = true
    setIsExporting(true)
    setLastExportPath(null)
    return true
  }, [])
  const finish = useCallback(() => { busyRef.current = false; setIsExporting(false) }, [])
  const runExport = useCallback(async (format: 'html' | 'pdf' | 'docx' | 'image', imageTarget?: PreviewImageTarget) => {
    if (!begin()) return
    closeMenu()
    setStatusMessage({
      html: t.exportHtmlPreparing, pdf: t.exportPdfPreparing, docx: t.exportDocxPreparing, image: t.exportBusy,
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
        setLastExportPath(savedPath)
        const formulaWarning = result.formulaImageFallbacks + result.formulaTextFallbacks > 0
          ? t.exportDocxSavedWithFormulaFallbacks(result.formulaImageFallbacks, result.formulaTextFallbacks)
          : ''
        const diagramWarning = result.mermaidFallbacks > 0 ? t.exportDocxMermaidFallbacks(result.mermaidFallbacks) : ''
        setStatusMessage(savedPath
          ? [formulaWarning || t.exportDocxSaved, diagramWarning].filter(Boolean).join(' ')
          : t.exportCanceled)
        return
      }

      if (format !== 'image') preparePreview?.()
      const preview = previewRef.current
      if (!preview) throw new Error(t.exportPreviewUnavailable)
      if (format === 'image') {
        const { exportPreviewImage } = await import('../domain/exportSectionImages')
        if (!imageTarget) throw new Error(t.exportPreviewUnavailable)
        const result = await exportPreviewImage(preview, imageTarget, document, fileAccess, language)
        setStatusMessage(result ?? t.exportCanceled)
        return
      }
      const { exportPreviewDocument } = await import('../domain/previewDocumentExport')
      const result = await exportPreviewDocument(format, preview, document, fileAccess, language, t)
      setLastExportPath(result.path)
      setStatusMessage(result.message)
    } catch (error) { setStatusMessage(getErrorMessage(error, t.fileOperationFailed)) } finally { finish() }
  }, [begin, finish, closeMenu, document, fileAccess, language, preparePreview, previewRef, setStatusMessage, t])

  return {
    exportDocx: () => runExport('docx'),
    exportHtml: () => runExport('html'),
    exportPdf: () => runExport('pdf'),
    exportSectionImage: (target: PreviewImageTarget) => runExport('image', target),
    isExporting,
    lastExportPath,
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}
