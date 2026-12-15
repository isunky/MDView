import { resolveLocalMarkdownResource } from './localMarkdownResources'
import { renderMermaidDiagram, sanitizeMermaidSvg } from './mermaidRenderer'

const MAX_EMBEDDED_IMAGE_BYTES = 100 * 1024 * 1024

export type EmbeddedExportContent = {
  html: string
  unresolvedResources: string[]
}

type CreateLightExportContentOptions = {
  sourcePath: string | null
  readLocalImageFile: (path: string) => Promise<{ dataUrl: string }>
  readRemoteImageFile?: (url: string) => Promise<{ dataUrl: string }>
  useResourceFallbacks?: boolean
}

export async function createLightExportContent(
  previewElement: HTMLElement,
  { sourcePath, readLocalImageFile, readRemoteImageFile, useResourceFallbacks = false }: CreateLightExportContentOptions,
): Promise<EmbeddedExportContent> {
  const previewClone = previewElement.cloneNode(true) as HTMLElement
  const unresolvedResources = new Set<string>()
  let embeddedBytes = 0
  const imageCache = new Map<string, Promise<string>>()
  const diagrams = Array.from(previewClone.querySelectorAll<HTMLElement>('[data-mdview-mermaid-chart]'))

  for (const [index, diagram] of diagrams.entries()) {
    const chart = diagram.dataset.mdviewMermaidChart
    if (!chart) {
      continue
    }

    try {
      const result = await renderMermaidDiagram(`mdview-export-mermaid-${index}`, chart, 'light')
      diagram.innerHTML = sanitizeMermaidSvg(result.svg)
      if (useResourceFallbacks) diagram.className = 'mermaid-diagram'
    } catch (error) {
      if (!useResourceFallbacks) throw error
      const fallback = diagram.ownerDocument.createElement('pre')
      fallback.textContent = chart
      diagram.replaceWith(fallback)
      unresolvedResources.add(`mermaid:${index}`)
    }
    delete diagram.dataset.mdviewMermaidChart
    diagram.removeAttribute('title')
    diagram.removeAttribute('tabindex')
  }
  if (useResourceFallbacks) {
    previewClone.querySelectorAll('.mermaid-error').forEach((error, index) => {
      const fallback = error.querySelector('pre')
      if (fallback) error.replaceWith(fallback)
      else error.remove()
      unresolvedResources.add(`mermaid:error:${index}`)
    })
  }

  for (const image of Array.from(previewClone.querySelectorAll<HTMLImageElement>('img'))) {
    const source = image.getAttribute('src')?.trim()
    if (!source || source.startsWith('data:')) {
      continue
    }

    try {
      const dataUrl = await readImageDataUrl(source, sourcePath, readLocalImageFile, readRemoteImageFile, imageCache)
      const nextBytes = estimateDataUrlBytes(dataUrl)
      if (embeddedBytes + nextBytes > MAX_EMBEDDED_IMAGE_BYTES) {
        throw new Error('The export image limit was exceeded.')
      }
      embeddedBytes += nextBytes
      image.setAttribute('src', dataUrl)
    } catch {
      unresolvedResources.add(source)
      if (useResourceFallbacks) image.replaceWith(image.alt || '')
    }
  }

  previewClone.querySelectorAll<HTMLElement>('.search-match').forEach((match) => {
    match.replaceWith(...Array.from(match.childNodes))
  })
  previewClone.querySelectorAll('.table-expand').forEach(button => button.remove())
  previewClone.querySelectorAll('.chapter-fold-button').forEach(button => button.remove())
  previewClone.querySelectorAll('.code-wrap-toggle').forEach(button => button.remove())
  previewClone.querySelectorAll('[data-mdview-code-wrap]').forEach(block => block.removeAttribute('data-mdview-code-wrap'))
  previewClone.querySelectorAll('.code-block > pre[tabindex]').forEach(block => block.removeAttribute('tabindex'))
  previewClone.querySelectorAll('[data-mdview-chapter]').forEach((heading) => {
    heading.removeAttribute('data-mdview-chapter')
    heading.removeAttribute('aria-labelledby')
  })
  previewClone.querySelectorAll('[data-mdview-chapter-title]').forEach((title) => title.replaceWith(...title.childNodes))
  previewClone.querySelectorAll('[data-mdview-fold-hidden]').forEach((block) => block.removeAttribute('data-mdview-fold-hidden'))
  previewClone.querySelectorAll('a[data-footnote-ref]').forEach((link) => {
    for (const attribute of ['aria-haspopup', 'aria-expanded', 'aria-controls']) link.removeAttribute(attribute)
  })
  previewClone.querySelectorAll<HTMLElement>('[data-mdview-source-start], [data-mdview-source-range]').forEach((element) => {
    delete element.dataset.mdviewSourceRange
    delete element.dataset.mdviewSourceStart
    delete element.dataset.mdviewSourceEnd
  })

  return {
    html: previewClone.innerHTML,
    unresolvedResources: [...unresolvedResources],
  }
}

async function readImageDataUrl(
  source: string,
  sourcePath: string | null,
  readLocalImageFile: CreateLightExportContentOptions['readLocalImageFile'],
  readRemoteImageFile: CreateLightExportContentOptions['readRemoteImageFile'],
  imageCache: Map<string, Promise<string>>,
): Promise<string> {
  const existing = imageCache.get(source)
  if (existing) {
    return existing
  }

  const task = (async () => {
    const localResource = resolveLocalMarkdownResource(source, sourcePath)
    if (localResource?.kind === 'image') {
      return (await readLocalImageFile(localResource.path)).dataUrl
    }

    if (!isRemoteImageUrl(source) || !readRemoteImageFile) {
      throw new Error('The image cannot be embedded.')
    }

    return (await readRemoteImageFile(source)).dataUrl
  })()
  imageCache.set(source, task)
  return task
}

function isRemoteImageUrl(source: string): boolean {
  try {
    const url = new URL(source)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',')
  if (commaIndex < 0) {
    return dataUrl.length
  }

  const payload = dataUrl.slice(commaIndex + 1)
  return Math.floor((payload.length * 3) / 4)
}
