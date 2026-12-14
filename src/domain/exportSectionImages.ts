import { toBlob } from 'html-to-image'
import { createLightExportContent } from './exportPreview'
import { getExportContentStyles } from './exportHtml'
import { getPreviewImageFragment, type PreviewImageTarget } from './previewImageFragment'
import { createExportDisplayTitle } from './exportDisplayTitle'
import { sectionImageMessages } from './sectionImageMessages'
import { createSectionImageFile, saveSectionImageFile } from '../platform/sectionImageSave'
import type { FileAccess } from '../platform/fileAccess'
import type { AppLanguage } from '../i18n'

const sheetWidth = 900
const padding = 32
const maxHeight = 16_000
const maxPixels = 16_000_000
const maxBytes = 20 * 1024 * 1024

class SectionImageLimitError extends Error {}

export function getLongImagePixelRatio(height: number): number | null {
  if (!Number.isFinite(height) || height <= 0 || height > maxHeight) return null
  return Math.min(2, maxHeight / height, Math.sqrt(maxPixels / (sheetWidth * height)))
}

export async function exportPreviewImage(
  preview: HTMLElement,
  target: PreviewImageTarget,
  document: { path: string | null; title: string },
  fileAccess: FileAccess,
  language: AppLanguage,
  action: 'image' | 'copyImage' = 'image',
) {
  const messages = sectionImageMessages[language]
  const { selection, block } = target
  if (!preview.isConnected || (selection && (selection.collapsed || !preview.contains(selection.commonAncestorContainer)))) {
    return { message: messages.empty, kind: 'warning', path: null } as const
  }
  if (!selection && block && !preview.contains(block)) return { message: messages.empty, kind: 'warning', path: null } as const
  const { fragment, headingTitle } = getPreviewImageFragment(preview, target)
  if (!fragment.textContent?.trim() && !fragment.querySelector('img, svg, hr')) return { message: messages.empty, kind: 'warning', path: null } as const
  try {
    const { blob, warnings } = await buildExportSectionImage(fragment, {
      sourcePath: document.path,
      readLocalImageFile: fileAccess.readLocalImageFile,
      readRemoteImageFile: fileAccess.readRemoteImageFile,
    })
    if (action === 'copyImage') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        return {
          message: messages.copied(warnings), kind: warnings ? 'warning' : 'success', path: null,
        } as const
      } catch {
        if (!window.confirm(messages.saveInstead)) return null
      }
    }
    const base = createExportDisplayTitle(document.title)
    const file = createSectionImageFile(blob, headingTitle && headingTitle !== base ? `${base} - ${headingTitle}` : base)
    const savedPath = await (fileAccess.exportSectionImageFile ?? saveSectionImageFile)(file)
    return savedPath ? {
      message: messages.saved(warnings), kind: warnings ? 'warning' : 'success', path: savedPath,
    } as const : null
  } catch (error) {
    return error instanceof SectionImageLimitError
      ? { message: messages.tooLarge, kind: 'warning', path: null } as const
      : { message: messages.failed, kind: 'error', path: null } as const
  }
}

async function buildExportSectionImage(
  fragment: HTMLElement,
  options: Parameters<typeof createLightExportContent>[1],
): Promise<{ blob: Blob; warnings: number }> {
  const { html, unresolvedResources } = await createLightExportContent(fragment, { ...options, useResourceFallbacks: true })
  const mathStyles = html.includes('class="katex')
    ? (await import('./mathExportAssets')).getEmbeddedKatexStyles()
    : ''
  const document = fragment.ownerDocument
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0 auto auto -10000px;pointer-events:none;'
  host.setAttribute('aria-hidden', 'true')
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = getExportContentStyles() + mathStyles + `
.sheet {
  box-sizing:border-box;width:${sheetWidth}px;padding:${padding}px;background:white;color:#26323f;
  font:16px/1.65 system-ui,sans-serif;color-scheme:light;direction:ltr;
}
.sheet .markdown-preview {
  width:100%;max-width:none;padding:0;border:0;box-shadow:none;border-radius:0;
  margin:0;display:flow-root;overflow-wrap:anywhere;
}
.sheet .table-scroll { overflow:visible; }
.sheet table { table-layout:fixed; }
.sheet pre { white-space:pre-wrap;overflow-wrap:anywhere; }
.sheet .katex-display { white-space:normal; }
`
  const sheet = document.createElement('div')
  sheet.className = 'sheet'
  const article = document.createElement('article')
  article.className = 'markdown-preview'
  article.innerHTML = html
  article.querySelectorAll('button, .code-block-header, [data-footnote-backref]').forEach((node) => node.remove())
  article.querySelectorAll('details').forEach((node) => { node.open = true })
  const failedImages = await decodeExportImages(article)
  sheet.append(article)
  shadow.append(style, sheet)
  document.body.append(host)
  try {
    await document.fonts.ready
    const height = Math.ceil(sheet.getBoundingClientRect().height)
    const pixelRatio = getLongImagePixelRatio(height)
    if (!pixelRatio) throw new SectionImageLimitError()
    const blob = await toBlob(sheet, {
      width: sheetWidth,
      height,
      backgroundColor: '#ffffff',
      pixelRatio,
      skipFonts: !mathStyles,
      fontEmbedCSS: mathStyles,
    })
    if (!blob?.size) throw new Error('PNG rendering returned no data.')
    if (blob.size > maxBytes) throw new SectionImageLimitError()
    return { blob, warnings: unresolvedResources.length + failedImages }
  } finally {
    host.remove()
  }
}

async function decodeExportImages(article: HTMLElement): Promise<number> {
  let failures = 0
  await Promise.all(Array.from(article.querySelectorAll('img'), async (image) => {
    image.removeAttribute('loading')
    image.removeAttribute('srcset')
    if (!image.src.startsWith('data:')) {
      image.replaceWith(image.alt)
      return
    }
    try {
      await image.decode()
    } catch {
      image.replaceWith(image.alt)
      failures += 1
    }
  }))
  return failures
}
