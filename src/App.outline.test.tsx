import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { preloadMarkdownPreview } from './components/preview/lazyMarkdownPreview'
import * as markdownOutline from './domain/markdownOutline'
import { DOCUMENT_DRAFT_STORAGE_KEY } from './domain/documentDraft'
import { RECENT_FILES_STORAGE_KEY, type RecentFile } from './domain/recentFiles'
import { OUTLINE_PREFERENCES_STORAGE_KEY } from './domain/outlinePreferences'
import type { FileAccess, OpenedMarkdownFile } from './platform/fileAccess'


describe('App', () => {
  beforeEach(async () => {
    await preloadMarkdownPreview()
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-mdview-color-theme')
    document.documentElement.removeAttribute('data-mdview-font-family')
    document.documentElement.style.removeProperty('--reader-font-size')
    document.documentElement.style.removeProperty('--reader-line-height')
    document.documentElement.style.removeProperty('--reader-content-width')
    setNavigatorPlatform('Win32')
  })

  it('edits the clicked occurrence in a CRLF document without changing the text', async () => {
    const content = '重复 **重点**\r\n\r\n重复 **重点**'
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/edit.md', content) }) })
    const target = (await screen.findAllByText('重点'))[1]
    const position = Object.getOwnPropertyDescriptor(document, 'caretPositionFromPoint')
    Object.defineProperty(document, 'caretPositionFromPoint', {
      configurable: true, value: () => ({ offsetNode: target.firstChild, offset: 1 }),
    })
    try {
      fireEvent.doubleClick(target)
    } finally {
      if (position) Object.defineProperty(document, 'caretPositionFromPoint', position)
      else Reflect.deleteProperty(document, 'caretPositionFromPoint')
    }
    const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Markdown source' })
    expect(editor).toHaveFocus()
    expect(editor.value).toBe(content.replaceAll('\r\n', '\n'))
    expect(editor.selectionStart).toBe(editor.value.lastIndexOf('重点') + 1)
    expect(editor.selectionEnd).toBe(editor.selectionStart)
  })

  it('keeps split mode when editing from the preview menu and ignores links', async () => {
    const content = '[Link](https://example.com)\n\nSecond paragraph'
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/edit.md', content) }) })
    fireEvent.doubleClick(await screen.findByText('Link'))
    expect(screen.getByRole('button', { name: 'Preview markdown' })).toHaveClass('active')
    fireEvent.click(screen.getByRole('button', { name: 'Split preview and source' }))
    fireEvent.contextMenu(await screen.findByText('Second paragraph'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit here' }))
    expect(screen.getByRole('button', { name: 'Split preview and source' })).toHaveClass('active')
    const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Markdown source' })
    expect(editor).toHaveFocus()
    expect(editor.selectionStart).toBe(content.indexOf('Second'))
  })

  it('keeps the outline visible during and after focus reading', async () => {
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/read.md', '# Intro\n\nText') }) })
    await screen.findByText('Text')
    fireEvent.keyDown(window, { key: 'F11' })
    expect(screen.getByRole('main')).toHaveAttribute('data-focus-reading', 'true')
    expect(screen.getByRole('navigation', { name: 'Document outline' })).toBeVisible()
    const panel = screen.getByLabelText('Preview panel')
    Object.defineProperties(panel, { scrollHeight: { value: 1000 }, clientHeight: { value: 400 } })
    fireEvent.scroll(panel, { target: { scrollTop: 300 } })
    expect(document.querySelector('.reading-progress')).toHaveStyle({ transform: 'scaleX(0.5)' })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByRole('main')).not.toHaveAttribute('data-focus-reading')
    expect(screen.getByRole('navigation', { name: 'Document outline' })).toBeVisible()
  })

  it('shows reading progress and temporarily replaces whole-document counts with preview selection counts', async () => {
    const content = 'Selected words\n\n' + 'word '.repeat(600)
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/status.md', content) }) })
    const paragraph = await screen.findByText('Selected words')
    const panel = screen.getByLabelText('Preview panel')
    const status = within(screen.getByLabelText('Document status'))
    Object.defineProperties(panel, { scrollHeight: { value: 1000 }, clientHeight: { value: 400 } })
    fireEvent.scroll(panel, { target: { scrollTop: 300 } })
    expect(await status.findByText('50% read')).toBeInTheDocument()
    expect(await status.findByText('~2 min left')).toBeInTheDocument()

    const selection = document.getSelection()!
    try {
      const range = document.createRange()
      range.selectNodeContents(paragraph)
      selection.removeAllRanges()
      selection.addRange(range)
      fireEvent(document, new Event('selectionchange'))
      expect(await status.findByText('Selection')).toBeInTheDocument()
      expect(status.getByText('2 words')).toBeInTheDocument()
      expect(status.getByText('14 characters')).toBeInTheDocument()
      expect(status.queryByText('50% read')).not.toBeInTheDocument()
    } finally {
      selection.removeAllRanges()
      fireEvent(document, new Event('selectionchange'))
    }
    expect(await status.findByText('602 words')).toBeInTheDocument()
    fireEvent.scroll(panel, { target: { scrollTop: 600 } })
    expect(await status.findByText('100% read')).toBeInTheDocument()
    expect(status.queryByText(/min left/)).not.toBeInTheDocument()
  })

  it('leaves browser F11 alone and offers focus reading in the menu', async () => {
    renderApp({ reserveBrowserF11: true, fileAccess: createFileAccess({ startupFile: file('/tmp/read.md', '# Intro\n\nText') }) })
    await screen.findByText('Text')
    expect(fireEvent.keyDown(window, { key: 'F11' })).toBe(true)
    expect(screen.getByRole('main')).not.toHaveAttribute('data-focus-reading')
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Focus reading' }))
    expect(screen.getByRole('main')).toHaveAttribute('data-focus-reading', 'true')
  })

  it('shows a clickable outline in preview mode only', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file(
          '/tmp/outline.md',
          ['# Project Plan', '', '## Scope', '', '### Details'].join('\n'),
        ),
      }),
    })

    expect(await screen.findByRole('navigation', { name: 'Document outline' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jump to Project Plan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jump to Scope' })).toBeInTheDocument()
    const previewPanel = screen.getByLabelText('Preview panel')
    const scrollTo = vi.fn()
    previewPanel.scrollTop = 200
    previewPanel.scrollTo = scrollTo
    mockElementTop(previewPanel, 100)
    mockElementTop(await screen.findByRole('heading', { name: 'Project Plan' }), 100)
    mockElementTop(screen.getByRole('heading', { name: 'Scope' }), 320)
    mockElementTop(screen.getByRole('heading', { name: 'Details' }), 520)
    fireEvent(window, new Event('resize'))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Jump to Project Plan' })).toHaveAttribute(
        'aria-current',
        'location',
      )
    })

    await user.click(screen.getByRole('button', { name: 'Jump to Scope' }))

    await waitFor(() => {
      expect(scrollTo).toHaveBeenCalledWith({ top: 404, behavior: 'smooth' })
    })
    expect(scrollIntoView).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Jump to Scope' })).toHaveAttribute(
        'aria-current',
        'location',
      )
    })

    await user.click(screen.getByRole('button', { name: 'Edit markdown source' }))

    expect(screen.queryByRole('navigation', { name: 'Document outline' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Split preview and source' }))

    expect(screen.queryByRole('navigation', { name: 'Document outline' })).not.toBeInTheDocument()
  })

  it('tracks outline and anchor jumps but not regular scrolling', async () => {
    const scrollIntoView = vi.fn()
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/read.md', '# Title\n\n[Appendix link](#appendix)\n\n## Section\n\n## Appendix') }) })
    const panel = (await screen.findByLabelText('Preview panel'))
    const key = (key: string) => fireEvent.keyDown(window, { key, altKey: true })
    panel.scrollTop = 120
    fireEvent.scroll(panel)
    expect(key('ArrowLeft')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Jump to Section' }))
    panel.scrollTop = 360
    fireEvent.click(screen.getByRole('link', { name: 'Appendix link' }))
    panel.scrollTop = 640
    expect(key('ArrowLeft')).toBe(false)
    expect(panel.scrollTop).toBe(360)
    key('ArrowLeft')
    expect(panel.scrollTop).toBe(120)
    key('ArrowRight')
    expect(panel.scrollTop).toBe(360)
    key('ArrowRight')
    expect(panel.scrollTop).toBe(640)
    key('ArrowLeft')
    fireEvent.click(screen.getByRole('button', { name: 'Jump to Title' }))
    expect(key('ArrowRight')).toBe(true)
  })

  it('reveals a folded subsection before measuring the outline jump', async () => {
    const content = '# Intro\n\n## Chapter\n\n### Subsection\n\nBody'
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/fold.md', content) }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Collapse chapter: Chapter' }))
    expect(screen.getByText('Body')).toHaveAttribute('data-mdview-fold-hidden')
    const panel = screen.getByLabelText('Preview panel')
    panel.scrollTo = vi.fn(() => expect(screen.getByText('Body')).not.toHaveAttribute('data-mdview-fold-hidden'))
    fireEvent.click(screen.getByRole('button', { name: 'Jump to Subsection' }))
    expect(panel.scrollTo).toHaveBeenCalled()
  })

  it('restores positions across files and keeps history intact when a dirty-file prompt is canceled', async () => {
    const first = file('/tmp/first.md', '# First\n\n[Open reference](other.md)')
    const second = file('/tmp/other.md', '# Reference')
    const openAtPath = vi.fn(async (path: string) => path === first.path ? first : second)
    renderApp({ fileAccess: createFileAccess({ startupFile: first, openMarkdownFileAtPath: openAtPath }) })
    const link = await screen.findByRole('link', { name: 'Open reference' })
    const panel = screen.getByLabelText('Preview panel')
    panel.scrollTop = 180
    fireEvent.click(link)
    await screen.findByRole('heading', { name: 'Reference' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit markdown source' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Markdown source' }), { target: { value: '# Unsaved reference' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preview markdown' }))
    await screen.findByRole('heading', { name: 'Unsaved reference' })
    await act(async () => { await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve())) })
    panel.scrollTop = 320
    const back = () => fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true })
    back()
    const cancel = await screen.findByRole('button', { name: 'Cancel' })
    await act(async () => fireEvent.click(cancel))
    expect(openAtPath).toHaveBeenCalledTimes(1)
    back()
    fireEvent.click(await screen.findByRole('button', { name: "Don't save" }))
    await screen.findByRole('heading', { name: 'First' })
    await waitFor(() => expect(panel.scrollTop).toBe(180))
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reading history: Forward' }))
    await screen.findByRole('heading', { name: 'Reference' })
    await waitFor(() => expect(panel.scrollTop).toBe(320))
  })

  it('zooms the preview with Ctrl + mouse wheel', () => {
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/zoom.md', '# Zoom') }) })

    const previewPanel = screen.getByLabelText('Preview panel')
    expect(previewPanel).toHaveStyle('--preview-zoom: 1')

    const zoomInEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: -100,
    })

    act(() => {
      previewPanel.dispatchEvent(zoomInEvent)
    })

    expect(zoomInEvent.defaultPrevented).toBe(true)
    expect(previewPanel).toHaveStyle('--preview-zoom: 1.1')
    const zoomToast = screen.getByRole('status', { name: 'Notification' })
    expect(zoomToast).toHaveTextContent('110%')
    expect(zoomToast).toHaveClass('toast')
    expect(zoomToast.parentElement).toHaveClass('toast-layer')

    const zoomOutEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: 100,
    })

    act(() => {
      previewPanel.dispatchEvent(zoomOutEvent)
    })

    expect(zoomOutEvent.defaultPrevented).toBe(true)
    expect(previewPanel).toHaveStyle('--preview-zoom: 1')
    expect(
      screen.getByRole('status', { name: 'Notification' }),
    ).toHaveTextContent('100%')
  })

  it('keeps normal preview wheel scrolling unchanged', () => {
    renderApp({ fileAccess: createFileAccess() })

    const previewPanel = screen.getByLabelText('Preview panel')
    const scrollEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: false,
      deltaY: 100,
    })

    act(() => {
      previewPanel.dispatchEvent(scrollEvent)
    })

    expect(scrollEvent.defaultPrevented).toBe(false)
    expect(previewPanel).toHaveStyle('--preview-zoom: 1')
  })

  it('debounces preview updates while editing in split mode', async () => {
    try {
      renderApp({ fileAccess: createFileAccess() })
      expect(await screen.findByRole('heading', { name: 'Untitled' })).toBeInTheDocument()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      fireEvent.click(screen.getByRole('button', { name: 'Split preview and source' }))

      const editor = screen.getByRole('textbox', { name: 'Markdown source' })
      fireEvent.change(editor, { target: { value: '# Debounced preview' } })

      expect(editor).toHaveValue('# Debounced preview')
      expect(screen.getByRole('heading', { name: 'Untitled' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Debounced preview' })).not.toBeInTheDocument()

      act(() => {
        vi.advanceTimersByTime(119)
      })
      expect(screen.queryByRole('heading', { name: 'Debounced preview' })).not.toBeInTheDocument()

      act(() => {
        vi.advanceTimersByTime(1)
      })
      expect(screen.getByRole('heading', { name: 'Debounced preview' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not update hidden preview or parse the outline while editing', async () => {
    const user = userEvent.setup()
    const extractOutline = vi.spyOn(markdownOutline, 'extractMarkdownOutline')
    renderApp({ fileAccess: createFileAccess() })

    expect(await screen.findByRole('heading', { name: 'Untitled' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit markdown source' }))
    extractOutline.mockClear()

    fireEvent.change(screen.getByRole('textbox', { name: 'Markdown source' }), {
      target: { value: '# Edit only' },
    })

    expect(screen.getByRole('heading', { name: 'Untitled' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Edit only' })).not.toBeInTheDocument()
    expect(extractOutline).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Preview markdown' }))

    expect(screen.getByRole('heading', { name: 'Edit only' })).toBeInTheDocument()
    expect(extractOutline).toHaveBeenCalledTimes(1)
    extractOutline.mockRestore()
  })

  it('shows editor formatting tools in edit and split modes only', async () => {
    const user = userEvent.setup()
    renderApp({ fileAccess: createFileAccess() })

    expect(screen.queryByRole('toolbar', { name: 'Markdown formatting' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit markdown source' }))

    expect(screen.getByRole('toolbar', { name: 'Markdown formatting' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Markdown syntax reference' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Split preview and source' }))

    expect(screen.getByRole('toolbar', { name: 'Markdown formatting' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Preview markdown' }))

    expect(screen.queryByRole('toolbar', { name: 'Markdown formatting' })).not.toBeInTheDocument()
  })

  it('shows and persists the split scroll synchronization toggle', async () => {
    const user = userEvent.setup()
    renderApp({ fileAccess: createFileAccess() })

    await user.click(screen.getByRole('button', { name: 'Split preview and source' }))
    const toggle = screen.getByRole('button', { name: 'Disable synchronized scrolling' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('toolbar', { name: 'Markdown formatting' })).toContainElement(toggle)
    expect(screen.getByRole('group', { name: 'View mode' })).not.toContainElement(toggle)

    await user.click(toggle)

    expect(screen.getByRole('button', { name: 'Enable synchronized scrolling' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByRole('status', { name: 'Notification' })).toHaveTextContent(
      'Synchronized scrolling disabled',
    )
    expect(window.localStorage.getItem('mdview.splitScrollPreferences.v1')).toContain('false')
  })

  it('collapses and reopens the outline in preview mode', async () => {
    const user = userEvent.setup()
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file('/tmp/outline.md', '# Project Plan\n\n## Scope'),
      }),
    })

    expect(await screen.findByRole('navigation', { name: 'Document outline' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Collapse document outline' }))

    expect(screen.queryByRole('navigation', { name: 'Document outline' })).not.toBeInTheDocument()
    expect(getStoredOutlinePreferences()).toMatchObject({ isOpen: false })

    await user.click(screen.getByRole('button', { name: 'Expand document outline' }))

    expect(screen.getByRole('navigation', { name: 'Document outline' })).toBeInTheDocument()
    expect(getStoredOutlinePreferences()).toMatchObject({ isOpen: true })
  })

  it('resizes the outline with the preview separator', async () => {
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file('/tmp/outline.md', '# Project Plan\n\n## Scope'),
      }),
    })

    const separator = await screen.findByRole('separator', { name: 'Resize document outline' })
    expect(separator).toHaveAttribute('aria-valuenow', '260')

    fireEvent.pointerDown(separator, { clientX: 260 })
    fireEvent.pointerMove(window, { clientX: 340 })
    fireEvent.pointerUp(window)

    await waitFor(() => {
      expect(separator).toHaveAttribute('aria-valuenow', '340')
      expect(screen.getByLabelText('Outline panel')).toHaveStyle({ width: '340px' })
    })
    expect(getStoredOutlinePreferences()).toMatchObject({ width: 340 })
  })

  it('restores saved outline preferences on startup', async () => {
    window.localStorage.setItem(
      OUTLINE_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ width: 360, isOpen: false }),
    )

    renderApp({
      fileAccess: createFileAccess({
        startupFile: file('/tmp/outline.md', '# Project Plan\n\n## Scope'),
      }),
    })

    expect(await screen.findByRole('button', { name: 'Expand document outline' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Document outline' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Expand document outline' }))

    expect(screen.getByLabelText('Outline panel')).toHaveStyle({ width: '360px' })
  })

  it('changes and remembers the maximum outline heading depth', async () => {
    const user = userEvent.setup()
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file(
          '/tmp/outline.md',
          '# Level 1\n\n## Level 2\n\n### Level 3\n\n#### Level 4\n\n##### Level 5',
        ),
      }),
    })

    expect(await screen.findByRole('button', { name: 'Jump to Level 3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Jump to Level 4' })).not.toBeInTheDocument()

    await user.click(screen.getByLabelText('Set outline depth'))
    await user.click(screen.getByRole('button', { name: 'Show through heading level 4' }))

    expect(screen.getByRole('button', { name: 'Jump to Level 4' })).toBeInTheDocument()
    expect(getStoredOutlinePreferences()).toMatchObject({ maxDepth: 4 })

    await user.click(screen.getByLabelText('Set outline depth'))
    await user.click(screen.getByRole('button', { name: 'Show through heading level 5' }))

    expect(screen.getByRole('button', { name: 'Jump to Level 5' })).toBeInTheDocument()
    expect(getStoredOutlinePreferences()).toMatchObject({ maxDepth: 5 })
  })

  it('syncs the active outline item with preview scrolling', async () => {
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file('/tmp/outline.md', '# Intro\n\n## First\n\n## Second'),
      }),
    })

    const previewPanel = await screen.findByLabelText('Preview panel')
    const firstHeading = screen.getByRole('heading', { name: 'First' })
    const secondHeading = screen.getByRole('heading', { name: 'Second' })
    mockElementTop(previewPanel, 100)
    mockElementTop(firstHeading, 80)
    mockElementTop(secondHeading, 130)

    fireEvent(window, new Event('resize'))
    fireEvent.scroll(previewPanel)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Jump to First' })).toHaveAttribute(
        'aria-current',
        'location',
      )
    })
  })

  it('keeps the clicked outline item active while smooth preview scrolling is in progress', async () => {
    const user = userEvent.setup()
    renderApp({
      fileAccess: createFileAccess({
        startupFile: file('/tmp/outline.md', '# Intro\n\n## First\n\n## Second'),
      }),
    })

    const previewPanel = await screen.findByLabelText('Preview panel')
    const scrollTo = vi.fn()
    previewPanel.scrollTo = scrollTo
    mockElementTop(previewPanel, 100)
    mockElementTop(screen.getByRole('heading', { name: 'First' }), 80)
    mockElementTop(screen.getByRole('heading', { name: 'Second' }), 360)
    fireEvent(window, new Event('resize'))
    fireEvent.scroll(previewPanel)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Jump to First' })).toHaveAttribute(
        'aria-current',
        'location',
      )
    })

    await user.click(screen.getByRole('button', { name: 'Jump to Second' }))
    expect(screen.getByRole('button', { name: 'Jump to Second' })).toHaveAttribute(
      'aria-current',
      'location',
    )

    mockElementTop(screen.getByRole('heading', { name: 'First' }), 80)
    mockElementTop(screen.getByRole('heading', { name: 'Second' }), 180)
    fireEvent.scroll(previewPanel)

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 50))
    })

    expect(screen.getByRole('button', { name: 'Jump to Second' })).toHaveAttribute(
      'aria-current',
      'location',
    )
    expect(screen.getByRole('button', { name: 'Jump to First' })).not.toHaveAttribute(
      'aria-current',
    )

    mockElementTop(screen.getByRole('heading', { name: 'First' }), 80)
    mockElementTop(screen.getByRole('heading', { name: 'Second' }), 117)
    previewPanel.scrollTop = 243
    fireEvent.scroll(previewPanel)

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 160))
    })

    expect(screen.getByRole('button', { name: 'Jump to Second' })).toHaveAttribute(
      'aria-current',
      'location',
    )
    expect(screen.getByRole('button', { name: 'Jump to First' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('keeps a clicked heading selected when it cannot reach the top, until the reader scrolls', async () => {
    const user = userEvent.setup()
    renderApp({ fileAccess: createFileAccess({ startupFile: file('/tmp/short.md', '# Intro\n\n## First\n\n## Second') }) })
    const panel = await screen.findByLabelText('Preview panel')
    const first = await screen.findByRole('heading', { name: 'First' })
    const second = await screen.findByRole('heading', { name: 'Second' })
    Object.defineProperty(panel, 'clientHeight', { configurable: true, value: 500 })
    Object.defineProperty(panel, 'scrollHeight', { configurable: true, value: 600 })
    panel.scrollTop = 100
    panel.scrollTo = vi.fn()
    mockElementTop(panel, 100)
    mockElementTop(first, 70)
    mockElementTop(second, 350)
    fireEvent(window, new Event('resize'))
    await user.click(screen.getByRole('button', { name: 'Jump to Second' }))
    await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, 200)) })
    expect(screen.getByRole('button', { name: 'Jump to Second' })).toHaveAttribute('aria-current', 'location')
    fireEvent(window, new Event('resize'))
    await act(async () => { await new Promise((resolve) => window.setTimeout(resolve, 30)) })
    expect(screen.getByRole('button', { name: 'Jump to Second' })).toHaveAttribute('aria-current', 'location')
    fireEvent.wheel(panel, { deltaY: -100 })
    panel.scrollTop = 70
    fireEvent.scroll(panel)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Jump to First' })).toHaveAttribute('aria-current', 'location'))
  })

})

function renderApp(props: ComponentProps<typeof App>) {
  const result = renderWelcomeApp(props)
  fireEvent.click(screen.getByRole('button', { name: /Create new markdown file|新建 Markdown 文件/ }))
  fireEvent.click(screen.getByRole('button', { name: /Preview markdown|预览 Markdown/ }))
  return result
}

function renderWelcomeApp(props: ComponentProps<typeof App>) {
  return render(<App {...props} initialLanguage={props.initialLanguage ?? 'en'} />)
}

async function openFileMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'File' }))
}

async function openExportMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Export' }))
}

async function openAppMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'App' }))
}

function file(path: string, content: string): OpenedMarkdownFile {
  return { path, content }
}

function createFileAccess(
  overrides: {
    startupFile?: OpenedMarkdownFile | null
    openFile?: OpenedMarkdownFile | null
    supportsNativeFiles?: boolean
    supportsImageImport?: boolean
    saveMarkdownFile?: FileAccess['saveMarkdownFile']
    saveMarkdownFileAs?: FileAccess['saveMarkdownFileAs']
    exportHtmlFile?: FileAccess['exportHtmlFile']
    exportDocxFile?: FileAccess['exportDocxFile']
    printExportHtml?: FileAccess['printExportHtml']
    openMarkdownFileAtPath?: FileAccess['openMarkdownFileAtPath']
    revealFileInFolder?: FileAccess['revealFileInFolder']
    readLocalImageFile?: FileAccess['readLocalImageFile']
    writeImageAsset?: FileAccess['writeImageAsset']
    listenForOpenedFiles?: FileAccess['listenForOpenedFiles']
  } = {},
): FileAccess {
  return {
    supportsNativeFiles: overrides.supportsNativeFiles ?? true,
    supportsImageImport: overrides.supportsImageImport ?? true,
    openMarkdownFile: vi.fn(async () => overrides.openFile ?? null),
    openMarkdownFileAtPath:
      overrides.openMarkdownFileAtPath ?? vi.fn(async (path) => file(path, '# Recent')),
    revealFileInFolder: overrides.revealFileInFolder ?? vi.fn(async () => undefined),
    saveMarkdownFile: overrides.saveMarkdownFile ?? vi.fn(async (path) => path),
    saveMarkdownFileAs: overrides.saveMarkdownFileAs ?? vi.fn(async () => '/tmp/saved-as.md'),
    exportHtmlFile: overrides.exportHtmlFile ?? vi.fn(async () => '/tmp/export.html'),
    exportDocxFile: overrides.exportDocxFile ?? vi.fn(async () => '/tmp/export.docx'),
    printExportHtml: overrides.printExportHtml ?? vi.fn(async () => undefined),
    readLocalImageFile:
      overrides.readLocalImageFile ??
      vi.fn(async (path) => ({ path, dataUrl: 'data:image/png;base64,test' })),
    writeImageAsset: overrides.writeImageAsset ?? vi.fn(async () => ({
      path: '/tmp/assets/image.png',
      relativePath: 'assets/image.png',
      filename: 'image.png',
    })),
    readStartupMarkdownFile: vi.fn(async () => overrides.startupFile ?? file('/tmp/Untitled.md', '# Untitled')),
    listenForOpenedFiles: overrides.listenForOpenedFiles ?? vi.fn(async () => null),
  }
}

function recent(path: string, lastOpenedAt: string): RecentFile {
  return {
    path,
    title: path.split('/').at(-1) ?? path,
    lastOpenedAt,
  }
}

function seedRecentFiles(recentFiles: RecentFile[]) {
  window.localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(recentFiles))
}

function seedDocumentDraft(draft: Record<string, unknown>) {
  window.localStorage.setItem(DOCUMENT_DRAFT_STORAGE_KEY, JSON.stringify(draft))
}

function getStoredRecentFiles(): RecentFile[] {
  return JSON.parse(window.localStorage.getItem(RECENT_FILES_STORAGE_KEY) ?? '[]') as RecentFile[]
}

function getStoredOutlinePreferences(): Record<string, unknown> {
  return JSON.parse(window.localStorage.getItem(OUTLINE_PREFERENCES_STORAGE_KEY) ?? '{}') as Record<
    string,
    unknown
  >
}

function mockElementTop(element: Element, top: number) {
  element.getBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: top,
    top,
    left: 0,
    right: 0,
    bottom: top,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  }))
}

function setNavigatorPlatform(platform: string) {
  Object.defineProperty(window.navigator, 'platform', {
    configurable: true,
    value: platform,
  })
}

void openFileMenu
void openExportMenu
void openAppMenu
void recent
void seedRecentFiles
void seedDocumentDraft
void getStoredRecentFiles
