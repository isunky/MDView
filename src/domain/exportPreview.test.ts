import { describe, expect, it, vi } from 'vitest'

const renderMermaidDiagram = vi.hoisted(() => vi.fn())

vi.mock('./mermaidRenderer', () => ({
  renderMermaidDiagram,
  sanitizeMermaidSvg: (svg: string) => svg,
}))

describe('createLightExportContent', () => {
  it('exports the code without its interactive wrap setting', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<figure class="code-block" data-mdview-code-wrap><button class="code-wrap-toggle"></button><pre tabindex="0"><code>line 1\n  line 2</code></pre></figure>'
    const { html } = await createLightExportContent(preview, { sourcePath: null, readLocalImageFile: vi.fn() })
    expect(html).toBe('<figure class="code-block"><pre><code>line 1\n  line 2</code></pre></figure>')
  })

  it('exports folded text while removing its reading controls and markers', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<h2 id="chapter" aria-labelledby="title" data-mdview-chapter="id:chapter"><button class="chapter-fold-button"></button><span id="title" data-mdview-chapter-title>Chapter</span></h2><p data-mdview-fold-hidden>Details</p>'
    const { html } = await createLightExportContent(preview, { sourcePath: null, readLocalImageFile: vi.fn() })
    expect(html).toBe('<h2 id="chapter">Chapter</h2><p>Details</p>')
  })

  it('keeps footnote anchors usable in static exports without dialog attributes', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<a id="ref" href="#note" data-footnote-ref aria-haspopup="dialog" aria-expanded="true" aria-controls="popup">1</a>' +
      '<section class="footnotes"><ol><li id="note">Details <a href="#ref" data-footnote-backref>Return</a></li></ol></section>'
    const { html } = await createLightExportContent(preview, {
      sourcePath: null,
      readLocalImageFile: vi.fn(),
    })
    const exported = new DOMParser().parseFromString(html, 'text/html')
    expect(exported.querySelector('[data-footnote-ref]')?.getAttribute('href')).toBe('#note')
    expect(exported.getElementById('note')?.textContent).toContain('Details')
    expect(exported.querySelector('[data-footnote-backref]')?.getAttribute('href')).toBe('#ref')
    expect(html).not.toMatch(/aria-haspopup|aria-expanded|aria-controls/)
  })

  it('keeps image export usable when a diagram and an image cannot be rendered', async () => {
    renderMermaidDiagram.mockRejectedValueOnce(new Error('Invalid diagram'))
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<div data-mdview-mermaid-chart="invalid diagram"></div><img alt="Supporting photo" src="missing.png">'

    await expect(createLightExportContent(preview, {
      sourcePath: '/tmp/report.md',
      readLocalImageFile: async () => { throw new Error('Missing image') },
      useResourceFallbacks: true,
    })).resolves.toEqual({
      html: '<pre>invalid diagram</pre>Supporting photo',
      unresolvedResources: ['mermaid:0', 'missing.png'],
    })
  })

  it('re-renders Mermaid diagrams in light mode and removes search wrappers', async () => {
    renderMermaidDiagram.mockResolvedValue({ svg: '<svg data-theme="light" />' })
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<div class="mermaid-diagram" title="Double-click to preview diagram" tabindex="0" data-mdview-mermaid-chart="graph TD"></div><p><mark class="search-match">match</mark></p>'

    await expect(createLightExportContent(preview, {
      sourcePath: '/tmp/report.md',
      readLocalImageFile: async () => ({ dataUrl: 'data:image/png;base64,local' }),
    })).resolves.toEqual({
      html: '<div class="mermaid-diagram"><svg data-theme="light"></svg></div><p>match</p>',
      unresolvedResources: [],
    })
    expect(renderMermaidDiagram).toHaveBeenCalledWith('mdview-export-mermaid-0', 'graph TD', 'light')
  })

  it('embeds local and remote images while reporting resources that cannot be read', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<img src="images/local.png"><img src="https://example.com/remote.png"><img src="https://example.com/remote.png"><img src="missing.png">'
    const readLocalImageFile = vi.fn(async (path: string) => {
      if (path.endsWith('local.png')) return { dataUrl: 'data:image/png;base64,local' }
      throw new Error('missing')
    })
    const readRemoteImageFile = vi.fn(async () => ({ dataUrl: 'data:image/png;base64,remote' }))

    await expect(createLightExportContent(preview, {
      sourcePath: '/tmp/report.md',
      readLocalImageFile,
      readRemoteImageFile,
    })).resolves.toEqual({
      html: '<img src="data:image/png;base64,local"><img src="data:image/png;base64,remote"><img src="data:image/png;base64,remote"><img src="missing.png">',
      unresolvedResources: ['missing.png'],
    })
    expect(readLocalImageFile).toHaveBeenCalledWith('/tmp/images/local.png')
    expect(readRemoteImageFile).toHaveBeenCalledWith('https://example.com/remote.png')
    expect(readRemoteImageFile).toHaveBeenCalledTimes(1)
  })

  it('embeds images with slash-prefixed Windows paths', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<img src="/D:/Docs/images/overview.png">'
    const readLocalImageFile = vi.fn(async () => ({ dataUrl: 'data:image/png;base64,overview' }))

    await expect(createLightExportContent(preview, {
      sourcePath: 'D:\\Docs\\report.md',
      readLocalImageFile,
    })).resolves.toEqual({
      html: '<img src="data:image/png;base64,overview">',
      unresolvedResources: [],
    })
    expect(readLocalImageFile).toHaveBeenCalledWith('D:\\Docs\\images\\overview.png')
  })

  it('removes internal split-scroll source attributes from export output', async () => {
    const { createLightExportContent } = await import('./exportPreview')
    const preview = document.createElement('article')
    preview.innerHTML = '<p data-mdview-source-start="3" data-mdview-source-end="4" data-mdview-source-range="4:11">Content</p>'

    await expect(createLightExportContent(preview, {
      sourcePath: null,
      readLocalImageFile: async () => ({ dataUrl: 'data:image/png;base64,local' }),
    })).resolves.toEqual({
      html: '<p>Content</p>',
      unresolvedResources: [],
    })
  })
})
