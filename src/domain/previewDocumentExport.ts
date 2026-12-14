import { getLanguageLocale, type AppLanguage, type Translation } from '../i18n'
import type { FileAccess } from '../platform/fileAccess'
import { buildExportHtml } from './exportHtml'
import { createLightExportContent } from './exportPreview'

export async function exportPreviewDocument(
  format: 'html' | 'pdf',
  preview: HTMLElement,
  document: { path: string | null; title: string },
  fileAccess: FileAccess,
  language: AppLanguage,
  t: Translation,
) {
  const content = await createLightExportContent(preview, {
    sourcePath: document.path,
    readLocalImageFile: fileAccess.readLocalImageFile,
    readRemoteImageFile: fileAccess.readRemoteImageFile,
  })
  const mathStyles = content.html.includes('class="katex')
    ? (await import('./mathExportAssets')).getEmbeddedKatexStyles()
    : ''
  const html = buildExportHtml({
    title: document.title,
    lang: getLanguageLocale(language),
    contentHtml: content.html,
    mathStyles,
  })
  const warnings = content.unresolvedResources.length
  if (format === 'pdf') {
    await fileAccess.printExportHtml(html, document.title)
    return { path: null, warnings, message: warnings ? t.printDialogOpenedWithWarnings(warnings) : t.printDialogOpened }
  }
  const path = await fileAccess.exportHtmlFile(html, document.path, document.title)
  const message = path ? (warnings ? t.exportHtmlSavedWithWarnings(warnings) : t.exportHtmlSaved) : t.exportCanceled
  return { path, warnings, message }
}
