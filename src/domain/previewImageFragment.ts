import { clonePreviewSelection } from './previewSelection'
import { foldedChapterContent } from './previewChapterFolds'

const heading = /^H([1-6])$/

export type PreviewImageTarget = { selection: Range | null; block: Element | null; clientY?: number }

export function getPreviewImageFragment(preview: HTMLElement, { selection, block, clientY }: PreviewImageTarget) {
  const fragment = preview.ownerDocument.createElement('div')
  if (selection) {
    fragment.append(clonePreviewSelection(preview, selection))
    return { fragment, headingTitle: '' }
  }

  const blocks = Array.from(preview.children)
  const panel = preview.closest('.preview-panel')
  const readingLine = clientY ?? Math.max(0, panel?.getBoundingClientRect().top ?? 0) + 64
  const targetIndex = block ? blocks.indexOf(block) : -1
  let start = -1
  for (const [index, element] of blocks.entries()) {
    if (!heading.test(element.tagName) || element.matches(foldedChapterContent)) continue
    if (targetIndex >= 0 ? index > targetIndex : element.getBoundingClientRect().top > readingLine) break
    start = index
  }
  // At the top of the pane, the first title can sit below the reading line.
  if (start === -1 && targetIndex < 0 && blocks[0] && heading.test(blocks[0].tagName)) start = 0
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
