import type { Root } from 'hast'

const headingPattern = /^h([1-6])$/i
export const foldedChapterContent = '[data-mdview-fold-hidden]'
export const revealChapterEvent = 'mdview-reveal-chapter'

export function rehypeChapterHeadings() {
  return (root: Root) => {
    const blocks = root.children.filter(node => node.type === 'element' || (node.type === 'text' && node.value.trim()))
    blocks.forEach((node, index) => {
      if (node.type !== 'element') return
      const level = headingPattern.exec(node.tagName)?.[1]
      const next = blocks[index + 1]
      if (!level || !next || (next.type === 'element' && next.properties.dataFootnotes != null)) return
      const nextLevel = next.type === 'element' && headingPattern.exec(next.tagName)?.[1]
      if (nextLevel && Number(nextLevel) <= Number(level)) return
      node.properties.dataMdviewChapter = node.properties.id ? `id:${node.properties.id}` : `block:${index}`
    })
  }
}

export function visitChapterBlocks(article: HTMLElement, visit: (block: Element, parents: readonly { level: number; key?: string }[]) => void) {
  const parents: { level: number; key?: string }[] = []
  for (const block of article.children) {
    const level = Number(headingPattern.exec(block.tagName)?.[1] ?? 0)
    if (block.matches('.footnotes, [data-footnotes]')) parents.length = 0
    if (level) {
      while (parents.length && parents[parents.length - 1].level >= level) parents.pop()
    }
    visit(block, parents)
    if (level) parents.push({ level, key: block.getAttribute('data-mdview-chapter') ?? undefined })
  }
}

export function revealPreviewChapter(target: Element | null | undefined) {
  if (target?.closest(foldedChapterContent)) {
    target.dispatchEvent(new Event(revealChapterEvent, { bubbles: true }))
  }
}
