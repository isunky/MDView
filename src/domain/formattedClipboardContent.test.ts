import { afterEach, describe, expect, it } from 'vitest'
import { buildFormattedClipboardContent } from './formattedClipboardContent'
import { getPreviewSelection } from './previewSelection'

function createPreview(html: string) {
  const preview = document.createElement('article')
  preview.innerHTML = html
  document.body.append(preview)
  return preview
}

afterEach(() => {
  document.getSelection()?.removeAllRanges()
  document.body.replaceChildren()
})

describe('formatted clipboard content', () => {
  it('keeps rich structure, styles tables, and omits preview controls and local URLs', () => {
    const preview = createPreview(
      '<h2 id="title"><span data-mdview-chapter-title>Summary</span><button>Fold</button></h2>' +
      '<p><strong>Bold</strong> <mark class="search-match">match</mark></p>' +
      '<ol start="3"><li>Task</li></ol><table><tr><th>Key</th><td>Value</td></tr></table>' +
      '<figure><figcaption class="code-block-header">JS<button>Copy</button></figcaption><pre><code>  let x = 0;</code></pre></figure>' +
      '<a href="file:///C:/private/file.md">Local doc</a><a href="https://example.com">Web</a>',
    )
    const { html, text } = buildFormattedClipboardContent(preview, null)
    expect(html).toContain('<h2>Summary</h2>')
    expect(html).toContain('<strong>Bold</strong> match')
    expect(html).toContain('<td style="border:')
    expect(html).toContain('<a href="https://example.com">Web</a>')
    expect(html).not.toMatch(/private|search-match|code-block-header|<button/)
    expect(text).toContain('3. Task')
    expect(text).toContain('Key\tValue')
    expect(text).toContain('  let x = 0;')
    expect(text).not.toContain('Copy')
    expect(preview.querySelector('button')).not.toBeNull()
  })

  it('preserves formatting when only part of a bold table cell is selected', () => {
    const preview = createPreview('<table><tr><td><strong>Selected words</strong></td><td>Excluded</td></tr></table>')
    const node = preview.querySelector('strong')!.firstChild!
    document.getSelection()!.setBaseAndExtent(node, 0, node, 8)
    const { html, text } = buildFormattedClipboardContent(preview, getPreviewSelection(preview))
    expect(html).toMatch(/<table[^>]*><tbody><tr><td[^>]*><strong>Selected<\/strong>/)
    expect(html).not.toContain('Excluded')
    expect(text).toBe('Selected')
  })

  it('ignores a selection outside the preview or crossing its boundary', () => {
    const preview = createPreview('<p>Preview</p>')
    const outside = document.createElement('p')
    outside.textContent = 'Outside'
    document.body.append(outside)
    document.getSelection()!.selectAllChildren(outside)
    expect(getPreviewSelection(preview)).toBeNull()
    document.getSelection()!.setBaseAndExtent(preview.firstChild!, 0, outside, 1)
    expect(getPreviewSelection(preview)).toBeNull()
  })

  it('retains loaded images and renders unsupported clipboard media as readable text', () => {
    const preview = createPreview('<p><img src="data:image/png;base64,AA==" alt="Photo"></p>' +
      '<p><img src="blob:https://example.com/image" alt="Local photo"></p>' +
      '<span class="katex"><annotation encoding="application/x-tex">x^2</annotation><span class="katex-html">x2</span></span>' +
      '<div data-mdview-mermaid-chart="flowchart LR">Loading</div>')
    const { html, text } = buildFormattedClipboardContent(preview, null)
    expect(html).toContain('data:image/png;base64,AA==')
    expect(html).not.toMatch(/blob:|x2|Loading/)
    expect(text).toMatch(/Photo[\s\S]+Local photo[\s\S]+x\^2[\s\S]+flowchart LR/)
  })
})
