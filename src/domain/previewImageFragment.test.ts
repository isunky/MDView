import { describe, expect, it } from 'vitest'
import { getPreviewImageFragment, paginatePreviewImage } from './previewImageFragment'

describe('image export scope', () => {
  it('takes the current heading and its subsections up to the next peer', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<h1>Document</h1><p>Intro</p><h2>Current</h2><p>Body</p><h3>Details</h3><p>More</p><h2>Next</h2><p>Excluded</p>'
    const headings = Array.from(preview.querySelectorAll('h1,h2,h3'))
    const tops = [-300, 25, 300, 600]
    headings.forEach((heading, index) => {
      heading.getBoundingClientRect = () => DOMRect.fromRect({ y: tops[index] })
    })
    const { fragment, headingTitle } = getPreviewImageFragment(preview, null)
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
    expect(getPreviewImageFragment(preview, selection).fragment.innerHTML).toBe('<p><strong>Selected</strong></p>')
  })

  it('exports the introduction before the first heading or all content without headings', () => {
    const preview = document.createElement('article')
    preview.innerHTML = '<p>Introduction</p><h2>Later</h2><p>Body</p>'
    preview.querySelector('h2')!.getBoundingClientRect = () => DOMRect.fromRect({ y: 200 })
    expect(getPreviewImageFragment(preview, null).fragment.textContent).toBe('Introduction')
    preview.querySelector('h2')!.remove()
    expect(getPreviewImageFragment(preview, null).fragment.textContent).toBe('IntroductionBody')
  })
})

describe('image page slicing', () => {
  it('aligns to available block boundaries', () => {
    expect(paginatePreviewImage(2220, [0, 470, 940, 1750], 1200)).toEqual([
      { start: 0, end: 940 }, { start: 940, end: 1750 }, { start: 1750, end: 2220 },
    ])
  })

  it('overlaps split oversized blocks without dropping content or adding a trailing blank page', () => {
    expect(paginatePreviewImage(2364, [0], 1200)).toEqual([
      { start: 0, end: 1200 }, { start: 1164, end: 2364 },
    ])
  })
})
