export function getPreviewSelection(preview: HTMLElement | null): Range | null {
  const selection = preview?.ownerDocument.getSelection()
  if (!preview || !selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  return preview.contains(range.commonAncestorContainer) ? range : null
}

const inlineStyles: Record<string, string> = {
  table: 'border-collapse:collapse',
  th: 'border:1px solid #b6c2cf;padding:5px 8px;background-color:#edf2f5;text-align:left',
  td: 'border:1px solid #b6c2cf;padding:5px 8px',
  blockquote: 'margin-left:0;padding-left:12px;border-left:3px solid #b6c2cf',
  pre: 'white-space:pre-wrap;background-color:#f2f5f7;padding:8px',
  code: 'font-family:Consolas,monospace',
  img: 'max-width:100%;height:auto',
}

export function buildFormattedClipboardContent(preview: HTMLElement, selection: Range | null) {
  const root = preview.ownerDocument.createElement('div')
  if (selection) {
    let content: Node = selection.cloneContents()
    const common = selection.commonAncestorContainer
    // Restore the styling and table/list structure around a partial selection.
    for (let node = common instanceof Element ? common : common.parentElement;
      node && node !== preview; node = node.parentElement) {
      const wrapper = node.cloneNode(false)
      wrapper.appendChild(content)
      content = wrapper
    }
    root.append(content)
  } else {
    for (const node of preview.childNodes) root.append(node.cloneNode(true))
  }

  root.querySelectorAll('button, .code-block-header, .color-preview-swatch, script, style, .mermaid-error > :not(pre)')
    .forEach((node) => node.remove())
  root.querySelectorAll('.search-match').forEach((node) => node.replaceWith(...Array.from(node.childNodes)))
  root.querySelectorAll('.katex').forEach((node) => {
    const latex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent
      ?? node.querySelector('.katex-html')?.textContent
    node.replaceWith(latex ?? node.textContent ?? '')
  })
  root.querySelectorAll<HTMLElement>('[data-mdview-mermaid-chart]').forEach((node) => {
    const chart = node.dataset.mdviewMermaidChart ?? ''
    const svg = node.querySelector('svg')
    if (!svg) {
      const code = root.ownerDocument.createElement('pre')
      code.textContent = chart
      node.replaceWith(code)
      return
    }
    const image = root.ownerDocument.createElement('img')
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    image.alt = node.getAttribute('aria-label') || 'Mermaid'
    node.replaceWith(image)
  })
  root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((node) => {
    node.replaceWith(node.checked ? '[x] ' : '[ ] ')
  })
  root.querySelectorAll('a, img').forEach((node) => {
    if (node.tagName === 'A') {
      if (!/^(https?:|mailto:|tel:|#)/i.test(node.getAttribute('href') ?? '')) node.removeAttribute('href')
    } else if (!/^(https?:|data:image\/(?:png|jpe?g|gif|bmp|webp|avif|svg\+xml);)/i.test(node.getAttribute('src') ?? '')) {
      node.replaceWith(node.getAttribute('alt') || '')
    }
  })
  for (const node of root.querySelectorAll('*')) {
    for (const attribute of Array.from(node.attributes)) {
      if (!/^(href|src|alt|title|start|colspan|rowspan|align)$/i.test(attribute.name)) node.removeAttribute(attribute.name)
    }
    const style = inlineStyles[node.tagName.toLowerCase()]
    if (style) node.setAttribute('style', style)
  }
  return { html: root.innerHTML, text: getPlainText(root).trim() }
}

const paragraphTags = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DETAILS|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|P|SECTION|SUMMARY|TABLE)$/

function getPlainText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (!(node instanceof Element)) return ''
  if (node.tagName === 'IMG') return node.getAttribute('alt') ?? ''
  if (node.tagName === 'BR') return '\n'
  if (node.tagName === 'PRE') return `\n${node.textContent ?? ''}\n`
  if (node.tagName === 'TR') return Array.from(node.children, (cell) => getPlainText(cell).trim()).join('\t') + '\n'
  if (node.tagName === 'OL' || node.tagName === 'UL') {
    const start = Number(node.getAttribute('start') ?? 1)
    return '\n' + Array.from(node.children, (item, index) => {
      const marker = node.tagName === 'OL' ? `${start + index}.` : '-'
      return `${marker} ${getPlainText(item).trim().replace(/\n/g, '\n  ')}`
    }).join('\n') + '\n'
  }
  const text = Array.from(node.childNodes, getPlainText).join('')
  return paragraphTags.test(node.tagName) ? `\n${text}\n` : text
}
