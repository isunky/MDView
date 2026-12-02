import { clonePreviewSelection } from './previewSelection'

const heading = /^H([1-6])$/

export function getPreviewImageFragment(preview: HTMLElement, selection: Range | null) {
  const fragment = preview.ownerDocument.createElement('div')
  if (selection) {
    fragment.append(clonePreviewSelection(preview, selection))
    return { fragment, headingTitle: '' }
  }

  const blocks = Array.from(preview.children)
  const panel = preview.closest('.preview-panel')
  const readingLine = Math.max(0, panel?.getBoundingClientRect().top ?? 0) + 64
  let start = -1
  for (const [index, element] of blocks.entries()) {
    if (!heading.test(element.tagName)) continue
    if (element.getBoundingClientRect().top > readingLine) break
    start = index
  }
  // At the top of the pane, the first title can sit below the reading line.
  if (start === -1 && blocks[0] && heading.test(blocks[0].tagName)) start = 0
  const sectionHeading = blocks[start]
  const level = sectionHeading ? Number(heading.exec(sectionHeading.tagName)?.[1]) : 6
  const from = Math.max(0, start)
  let end = from + (sectionHeading ? 1 : 0)
  while (end < blocks.length) {
    const next = heading.exec(blocks[end].tagName)
    if (next && Number(next[1]) <= level) break
    end += 1
  }
  for (const element of blocks.slice(from, end)) fragment.append(element.cloneNode(true))
  return { fragment, headingTitle: sectionHeading?.textContent?.trim() ?? '' }
}

export type ImageSlice = { start: number; end: number }

export function paginatePreviewImage(height: number, blockStarts: number[], pageHeight: number, overlap = 36): ImageSlice[] {
  const pages: ImageSlice[] = []
  let start = 0
  for (;;) {
    const limit = start + pageHeight
    if (height <= limit) return [...pages, { start, end: height }]
    const boundary = blockStarts.findLast((top) => top >= start + pageHeight * 0.55 && top <= limit)
    const end = boundary ?? limit
    pages.push({ start, end })
    start = boundary ?? end - overlap
  }
}
