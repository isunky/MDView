function caretAtPoint(doc: Document, x: number, y: number) {
  const caret = doc.caretPositionFromPoint?.(x, y)
  if (caret) return { node: caret.offsetNode, offset: caret.offset }
  const range = doc.caretRangeFromPoint?.(x, y)
  if (range) return { node: range.startContainer, offset: range.startOffset }
}

export function previewSourceOffset(target: EventTarget, source: string, x: number, y: number) {
  const offset = findOffset(target, source, x, y)
  // Textarea selection offsets count CRLF as a single character.
  if (offset === undefined || !source.includes('\r\n')) return offset
  return source.slice(0, offset).replace(/\r\n/g, '\n').length
}

function findOffset(target: EventTarget, source: string, x: number, y: number) {
  if (!(target instanceof Element) || target.closest(
    'a,button,input,select,textarea,summary,img,svg,.mermaid-diagram,.markdown-image,.github-alert-title,[role="button"]',
  )) return
  const block = target.closest<HTMLElement>('[data-mdview-source-range]')
  if (!block) return
  const [start, end] = block.dataset.mdviewSourceRange!.split(':').map(Number)
  if (!(start >= 0 && end > start && end <= source.length)) return
  const doc = block.ownerDocument
  const caret = caretAtPoint(doc, x, y)
  if (!caret || !block.contains(caret.node) || caret.node.nodeType !== Node.TEXT_NODE
    || target.closest('.katex,pre')) return start

  // Walk only this source span, consuming earlier text runs to disambiguate repeated words.
  const fragment = source.slice(start, end)
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let cursor = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? ''
    if (!text || node.parentElement?.closest('.katex,[aria-hidden="true"]')) continue
    const index = fragment.indexOf(text, cursor)
    if (node === caret.node) return index < 0 ? start : start + index + caret.offset
    if (index >= 0) cursor = index + text.length
  }
  return start
}
