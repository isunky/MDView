import { foldedChapterContent } from './previewChapterFolds'

export function getPreviewSelection(preview: HTMLElement | null): Range | null {
  const selection = preview?.ownerDocument.getSelection()
  if (!preview || !selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  return preview.contains(range.commonAncestorContainer) ? range : null
}

export function clonePreviewSelection(preview: HTMLElement, selection: Range): Node {
  const selected = selection.cloneContents()
  selected.querySelectorAll(foldedChapterContent).forEach(node => node.remove())
  let content: Node = selected
  const common = selection.commonAncestorContainer
  // Restore the formatting and table/list structure around a partial selection.
  for (let node = common instanceof Element ? common : common.parentElement;
    node && node !== preview; node = node.parentElement) {
    const wrapper = node.cloneNode(false)
    wrapper.appendChild(content)
    content = wrapper
  }
  return content
}
