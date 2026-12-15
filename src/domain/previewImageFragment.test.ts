import { describe, expect, it } from 'vitest'
import { getPreviewImageFragment } from './previewImageFragment'
import { getLongImagePixelRatio } from './exportSectionImages'

describe('image export scope', () => {
  it('takes the current heading and its subsections up to the next peer', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<h1>Document</h1><p>Intro</p><h2>Current</h2><p>Body</p><h3>Details</h3><p>More</p><h2>Next</h2><p>Excluded</p>'
    const headings = Array.from(preview.querySelectorAll('h1,h2,h3'))
    const tops = [-300, 25, 300, 600]
    headings.forEach((heading, index) => {
      heading.getBoundingClientRect = () => DOMRect.fromRect({ y: tops[index] })
    })
    const { fragment, headingTitle } = getPreviewImageFragment(preview, { selection: null, block: preview.querySelectorAll('p')[1] })
    expect(headingTitle).toBe('Current')
    expect(fragment.innerHTML).toBe('<h2>Current</h2><p>Body</p><h3>Details</h3><p>More</p>')
  })

  it('exports only the selected content and keeps its formatting', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<p>Outside <strong>Selected words</strong></p><p>Outside</p>'
    const text = preview.querySelector('strong')!.firstChild!
    const selection = document.createRange()
    selection.setStart(text, 0)
    selection.setEnd(text, 8)
    expect(getPreviewImageFragment(preview, { selection, block: preview.lastElementChild }).fragment.innerHTML).toBe('<p><strong>Selected</strong></p>')
  })

  it('omits folded blocks from a visible selection, but includes them in a chapter export', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<h2>Chapter</h2><p data-mdview-fold-hidden>Skipped</p><h2>Next</h2><p>Visible</p>'
    const selection = document.createRange()
    selection.selectNodeContents(preview)
    const selected = getPreviewImageFragment(preview, { selection, block: null })
    expect(selected.fragment.textContent).toBe('ChapterNextVisible')

    const chapter = getPreviewImageFragment(preview, { selection: null, block: preview.firstElementChild })
    expect(chapter.fragment.textContent).toBe('ChapterSkipped')
  })

  it('exports the introduction before the first heading or all content without headings', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<p>Introduction</p><h2>Later</h2><p>Body</p>'
    preview.querySelector('h2')!.getBoundingClientRect = () => DOMRect.fromRect({ y: 200 })
    expect(getPreviewImageFragment(preview, { selection: null, block: null }).fragment.textContent).toBe('Introduction')
    preview.querySelector('h2')!.remove()
    expect(getPreviewImageFragment(preview, { selection: null, block: null }).fragment.textContent).toBe('IntroductionBody')
  })
})

describe('long image resolution', () => {
  it('renders short content at 2x and bounds tall content without clipping', () => {
    expect(getLongImagePixelRatio(1000)).toBe(2)
    const ratio = getLongImagePixelRatio(9000)!
    expect(ratio).toBeGreaterThan(1)
    expect(900 * 9000 * ratio ** 2).toBeCloseTo(16_000_000)
    expect(getLongImagePixelRatio(16_000)).toBe(1)
    expect(getLongImagePixelRatio(16_001)).toBeNull()
  })
})
