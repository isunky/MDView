import { toBlob } from 'html-to-image'
import { createLightExportContent } from './exportPreview'
import { getExportContentStyles } from './exportHtml'
import { getPreviewImageFragment, paginatePreviewImage } from './previewImageFragment'
import { createExportDisplayTitle } from './exportDisplayTitle'
import { sectionImageMessages } from './sectionImageMessages'
import { packageSectionImages, saveSectionImageFile } from '../platform/sectionImageSave'
import type { FileAccess } from '../platform/fileAccess'
import type { AppLanguage } from '../i18n'

const sheetWidth = 900
const padding = 32
const maxPageContentHeight = 1200
const maxPages = 10
const maxBytes = 20 * 1024 * 1024

class SectionImageLimitError extends Error {}

export async function exportPreviewImage(
  preview: HTMLElement,
  selection: Range | null,
  document: { path: string | null; title: string },
  fileAccess: FileAccess,
  language: AppLanguage,
) {
  const messages = sectionImageMessages[language]
  if (!preview.isConnected || (selection && (selection.collapsed || !preview.contains(selection.commonAncestorContainer)))) {
    return messages.empty
  }
  const { fragment, headingTitle } = getPreviewImageFragment(preview, selection)
  if (!fragment.textContent?.trim() && !fragment.querySelector('img, svg, hr')) return messages.empty
  try {
    const { pages, warnings } = await buildExportSectionImages(fragment, {
      sourcePath: document.path,
      readLocalImageFile: fileAccess.readLocalImageFile,
      readRemoteImageFile: fileAccess.readRemoteImageFile,
    })
    const base = createExportDisplayTitle(document.title)
    const file = await packageSectionImages(pages, headingTitle && headingTitle !== base ? `${base} - ${headingTitle}` : base)
    if (file.blob.size > maxBytes) return messages.tooLarge
    const savedPath = await (fileAccess.exportSectionImageFile ?? saveSectionImageFile)(file)
    return savedPath ? messages.saved(pages.length, warnings) : null
  } catch (error) {
    return error instanceof SectionImageLimitError ? messages.tooLarge : messages.failed
  }
}

async function buildExportSectionImages(
  fragment: HTMLElement,
  options: Parameters<typeof createLightExportContent>[1],
): Promise<{ pages: Blob[]; warnings: number }> {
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
.sheet-window { overflow:hidden;display:flow-root; }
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
  const viewport = document.createElement('div')
  viewport.className = 'sheet-window'
  const article = document.createElement('article')
  article.className = 'markdown-preview'
  article.innerHTML = html
  article.querySelectorAll('button, .code-block-header, [data-footnote-backref]').forEach((node) => node.remove())
  article.querySelectorAll('details').forEach((node) => { node.open = true })
  const failedImages = await decodeExportImages(article)
  viewport.append(article)
  sheet.append(viewport)
  shadow.append(style, sheet)
  document.body.append(host)
  try {
    await document.fonts.ready
    const height = Math.ceil(article.getBoundingClientRect().height)
    if (height > maxPages * maxPageContentHeight) throw new SectionImageLimitError()
    const articleTop = article.getBoundingClientRect().top
    const starts = Array.from(article.children, (block) => Math.floor(block.getBoundingClientRect().top - articleTop))
    const slices = paginatePreviewImage(Math.max(1, height), starts, maxPageContentHeight)
    if (slices.length > maxPages) throw new SectionImageLimitError()
    const pages: Blob[] = []
    let totalBytes = 0
    for (const { start, end } of slices) {
      viewport.style.height = `${end - start}px`
      article.style.marginTop = `${-start}px`
      const blob = await toBlob(sheet, {
        width: sheetWidth,
        height: end - start + padding * 2,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        skipFonts: !mathStyles,
        fontEmbedCSS: mathStyles,
      })
      if (!blob?.size) throw new Error('PNG rendering returned no data.')
      totalBytes += blob.size
      if (totalBytes > maxBytes) throw new SectionImageLimitError()
      pages.push(blob)
    }
    return { pages, warnings: unresolvedResources.length + failedImages }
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
