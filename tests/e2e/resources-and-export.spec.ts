import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const state = {
      html: 0, docx: 0, docxBytes: [] as number[], pdf: 0, printableHtml: '', imageReads: 0,
      imageExport: null as { filename: string; bytes: number[] } | null,
    }
    const win = window as typeof window & { __MDVIEW_E2E_FILE_ACCESS__?: unknown; __MDVIEW_RESOURCE_STATE__?: typeof state }
    win.__MDVIEW_RESOURCE_STATE__ = state
    win.__MDVIEW_E2E_FILE_ACCESS__ = {
      supportsNativeFiles: true,
      supportsImageImport: true,
      openMarkdownFile: async () => null,
      openMarkdownFileAtPath: async (path: string) => ({ path, content: '# Opened' }),
      revealFileInFolder: async () => undefined,
      saveMarkdownFile: async (path: string) => path,
      saveMarkdownFileAs: async () => 'C:\\Docs\\Saved.md',
      exportHtmlFile: async () => { state.html += 1; return 'C:\\Docs\\Export.html' },
      exportDocxFile: async (bytes: Uint8Array) => {
        state.docx += 1
        state.docxBytes = Array.from(bytes)
        return 'C:\\Docs\\Export.docx'
      },
      exportSectionImageFile: async ({ blob, filename }: { blob: Blob; filename: string }) => {
        state.imageExport = { filename, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) }
        return filename
      },
      printExportHtml: async (html: string) => { state.pdf += 1; state.printableHtml = html },
      readLocalImageFile: async (path: string) => {
        state.imageReads += 1
        return { path, dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' }
      },
      writeImageAsset: async () => ({ path: 'C:\\Docs\\assets\\image.png', relativePath: 'assets/image.png', filename: 'image.png' }),
      readStartupMarkdownFile: async () => null,
      listenForOpenedFiles: async () => null,
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create new markdown file' }).click()
})

test('renders local images and Mermaid diagrams', async ({ page }) => {
  const editor = page.getByRole('textbox', { name: 'Markdown source' })
  await editor.fill('# Resources\n\nFormula: $x^2$\n\n![Pixel](assets/pixel.png)\n\n```mermaid\ngraph TD\nA[Start] --> B[Done]\n```')
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Preview markdown' }).click()

  await expect(page.getByRole('img', { name: 'Pixel' })).toHaveAttribute('src', /^data:image\/png/)
  await expect(page.getByRole('img', { name: 'Mermaid diagram' })).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.katex').first()).toBeVisible()
  await expect(page.getByRole('img', { name: 'Mermaid diagram' }).locator('svg')).toContainText('Start')
})

test('renders CJK labels in Mermaid sequence diagrams', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('```mermaid\nsequenceDiagram\nparticipant A as \u8bfb\u8005\nparticipant B as MDView\nA->>B: \u6253\u5f00\u6587\u6863\n```')
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  const diagram = page.getByRole('img', { name: 'Mermaid diagram' })
  await expect(diagram).toBeVisible({ timeout: 15_000 })
  await expect(diagram.locator('svg')).toContainText('\u6253\u5f00\u6587\u6863')
})

test('runs HTML, PDF, and DOCX exports', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('# Export document')
  await page.getByRole('button', { name: 'Preview markdown' }).click()

  for (const name of ['Export as HTML', 'Export as PDF', 'Export as Word (.docx)']) {
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page.getByRole('menuitem', { name }).click()
  }

  await expect.poll(() => page.evaluate(() => (window as typeof window & { __MDVIEW_RESOURCE_STATE__?: { html: number } }).__MDVIEW_RESOURCE_STATE__?.html)).toBe(1)
  await expect.poll(() => page.evaluate(() => (window as typeof window & { __MDVIEW_RESOURCE_STATE__?: { pdf: number } }).__MDVIEW_RESOURCE_STATE__?.pdf)).toBe(1)
  await expect.poll(() => page.evaluate(() => (window as typeof window & { __MDVIEW_RESOURCE_STATE__?: { docx: number } }).__MDVIEW_RESOURCE_STATE__?.docx)).toBe(1)
})

test('embeds Mermaid PNGs in Word from edit mode and falls back per diagram', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Markdown source' }).fill([
    '```mermaid\nflowchart LR\nA[开始] --> B[结束]\n```',
    '```mermaid\ninvalid chart\n```',
    '> ```mermaid\n> sequenceDiagram\n> A->>B: 打开文档\n> ```',
  ].join('\n\n'))
  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Export as Word (.docx)' }).click()
  await expect(page.getByText(/Could not render 1 Mermaid/)).toBeVisible({ timeout: 20_000 })

  const bytes = await page.evaluate(() =>
    (window as typeof window & { __MDVIEW_RESOURCE_STATE__: { docxBytes: number[] } }).__MDVIEW_RESOURCE_STATE__.docxBytes)
  const zip = await JSZip.loadAsync(Uint8Array.from(bytes))
  const images = zip.file(/^word\/media\/.*\.png$/)
  const xml = await zip.file('word/document.xml')!.async('string')
  expect(images).toHaveLength(2)
  expect(xml.match(/<w:drawing>/g)).toHaveLength(2)
  expect(xml).toContain('invalid chart')
  expect(xml).not.toContain('flowchart LR')
  expect(xml).not.toContain('sequenceDiagram')

  for (const image of images) {
    const png = await image.async('base64')
    const coloredPixels = await page.evaluate(async (base64) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, canvas.width, canvas.height).data
        .filter((value, index) => index % 4 === 0 && value < 180).length
    }, png)
    expect(coloredPixels).toBeGreaterThan(100)
  }
})

test('copies both clipboard formats for a preview selection and the whole document from the context menu', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('# Summary\n\n**Key finding** and details.\n\n| A | B |\n| --- | --- |\n| One | Two |')
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  const selectedText = page.getByText('Key finding', { exact: true })
  await selectedText.evaluate((element) => {
    window.getSelection()!.selectAllChildren(element)
  })

  const readClipboard = () => page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return {
      html: item.types.includes('text/html') ? await (await item.getType('text/html')).text() : '',
      text: await (await item.getType('text/plain')).text(),
    }
  })
  await selectedText.click({ button: 'right' })
  const menu = page.getByRole('menu', { name: 'Preview actions' })
  await expect(menu.getByRole('menuitem', { name: 'Export long image' }).locator('kbd')).toHaveText(/^(Ctrl\+Alt|Command\+Option)\+E$/)
  await expect(menu.getByRole('menuitem', { name: 'Copy (plain text)' }).locator('kbd')).toHaveText(/^(Ctrl\+Alt|Command\+Option)\+C$/)
  const formattedAction = menu.getByRole('menuitem', { name: 'Copy (formatted)', exact: true })
  await expect(formattedAction.locator('kbd')).toHaveText(/^(Ctrl|Command)\+C$/)
  await formattedAction.click()
  await expect(page.getByText('Formatted content copied')).toBeVisible()
  const selected = await readClipboard()
  expect(selected.text).toBe('Key finding')
  expect(selected.html).toContain('<strong>Key finding</strong>')
  expect(selected.html).not.toContain('Summary')

  const preview = page.getByRole('article', { name: 'Markdown preview' })
  await preview.focus()
  await selectedText.evaluate((element) => { window.getSelection()!.selectAllChildren(element) })
  await page.keyboard.press('ControlOrMeta+Alt+C')
  await expect(page.getByText('Plain text copied')).toBeVisible()
  const plain = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return { types: item.types, text: await (await item.getType('text/plain')).text() }
  })
  expect(plain).toEqual({ types: ['text/plain'], text: 'Key finding' })

  await page.keyboard.press('ControlOrMeta+C')
  await expect(page.getByText('Formatted content copied')).toBeVisible()
  // The previous copy can leave a success toast visible before the new clipboard write finishes.
  await expect.poll(async () => (await readClipboard()).html).toContain('<strong>Key finding</strong>')

  await page.evaluate(() => {
    window.getSelection()!.removeAllRanges()
    Object.defineProperty(window, 'ClipboardItem', { configurable: true, value: undefined })
  })
  await selectedText.click({ button: 'right' })
  await menu.getByRole('menuitem', { name: 'Copy (formatted)', exact: true }).click()
  await expect.poll(async () => (await readClipboard()).html).toContain('<table')
  const full = await readClipboard()
  expect(full.html).toContain('<h1>Summary</h1>')
  expect(full.text).toContain('One\tTwo')
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: /copy.*format/i })).toHaveCount(0)
})

test('previews footnotes next to the reference without scrolling, then jumps and returns', async ({ page }) => {
  const paragraphs = Array.from({ length: 35 }, (_, index) => `Body paragraph ${index + 1}.`)
  await page.getByRole('textbox', { name: 'Markdown source' }).fill([
    '## Reference section', 'Before the footnote[^note].', ...paragraphs, '[^note]: A **formatted** footnote.',
  ].join('\n\n'))
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  const preview = page.getByLabel('Preview panel')
  const reference = preview.getByRole('link', { name: 'Footnote 1', exact: true })
  await reference.focus()
  const before = await preview.evaluate((element) => element.scrollTop)
  await reference.press('Enter')
  const popup = page.getByRole('dialog', { name: 'Footnote 1' })
  await expect(popup).toBeFocused()
  await expect(popup.locator('strong', { hasText: 'formatted' })).toBeVisible()
  expect(await preview.evaluate((element) => element.scrollTop)).toBe(before)
  const anchorRect = (await reference.boundingBox())!
  const popupRect = (await popup.boundingBox())!
  expect(Math.min(Math.abs(popupRect.y - anchorRect.y - anchorRect.height),
    Math.abs(anchorRect.y - popupRect.y - popupRect.height))).toBeLessThan(12)

  await page.keyboard.press('Escape')
  await expect(popup).toBeHidden()
  await expect(reference).toBeFocused()
  await reference.click()
  await popup.getByRole('button', { name: 'Jump to footnote' }).click()
  await expect(popup).toBeHidden()
  await expect.poll(() => preview.evaluate((element) => element.scrollTop)).toBeGreaterThan(before + 250)
  await preview.getByRole('link', { name: 'Back to reference 1' }).click()
  await expect(reference).toBeFocused()
  await expect.poll(() => preview.evaluate((element) => element.scrollTop)).toBeLessThan(before + 200)

  await page.setViewportSize({ width: 580, height: 420 })
  await reference.click()
  await expect(popup).toBeVisible()
  const compactRect = (await popup.boundingBox())!
  expect(compactRect.x).toBeGreaterThanOrEqual(0)
  expect(compactRect.y).toBeGreaterThanOrEqual(0)
  expect(compactRect.x + compactRect.width).toBeLessThanOrEqual(580)
  expect(compactRect.y + compactRect.height).toBeLessThanOrEqual(420)
})

test('renders GitHub alerts in split view, both themes, and the print document', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('> [!WARNING]\n> **Keep a backup.**\n\n> Ordinary quote.')
  await page.getByRole('button', { name: 'Split preview and source' }).click()
  const alert = page.locator('blockquote.github-alert-warning')
  await expect(alert.getByText('Warning', { exact: true })).toBeVisible()
  await expect(alert.locator('svg')).toBeVisible()
  await expect(alert).toHaveCSS('border-left-color', 'rgb(138, 91, 0)')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(alert).toHaveCSS('border-left-color', 'rgb(236, 198, 108)')
  await expect(alert.getByText('Keep a backup.')).toBeVisible()
  await expect(page.locator('blockquote').filter({ hasText: 'Ordinary quote.' })).not.toHaveClass(/github-alert/)

  await page.getByRole('button', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Export as PDF' }).click()
  const getPrintableHtml = () => page.evaluate(() =>
    (window as typeof window & { __MDVIEW_RESOURCE_STATE__: { printableHtml: string } }).__MDVIEW_RESOURCE_STATE__.printableHtml)
  await expect.poll(getPrintableHtml).toContain('github-alert-warning')
  const printPage = await context.newPage()
  await printPage.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await printPage.setContent(await getPrintableHtml())
  const printedAlert = printPage.locator('blockquote.github-alert-warning')
  await expect(printedAlert.getByText('Warning', { exact: true })).toBeVisible()
  await expect(printedAlert.locator('svg')).toBeVisible()
  await expect(printedAlert).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('exports a selection or right-clicked section as a single long PNG', async ({ page }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ colorScheme: 'dark' })
  const paragraphs = Array.from({ length: 125 }, (_, index) => `Paragraph ${index + 1}. Keep this line in the chapter.`)
  await page.getByRole('textbox', { name: 'Markdown source' }).fill([
    '# Earlier chapter', 'An unrelated introduction.', '# Image chapter', 'Share **this result** with others.',
    '> [!NOTE]\n> A formatted note.', 'Formula: $E=mc^2$',
    '```mermaid\nflowchart LR\nA[Start] --> B[Finish]\n```',
    ...paragraphs, '# Next chapter', 'Not part of the export.',
  ].join('\n\n'))
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: /long image/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  const article = page.getByRole('article', { name: 'Markdown preview' })
  const selectedWords = article.getByText('this result', { exact: true })
  await selectedWords.evaluate((element) => {
    window.getSelection()!.selectAllChildren(element)
  })
  const getExport = () => page.evaluate(() =>
    (window as typeof window & { __MDVIEW_RESOURCE_STATE__: { imageExport: { filename: string; bytes: number[] } | null } }).__MDVIEW_RESOURCE_STATE__.imageExport)
  const checkPng = async (bytes: Uint8Array) => {
    expect(Array.from(bytes.slice(0, 4))).toEqual([137, 80, 78, 71])
    const image = await page.evaluate(async (dataUrl) => {
      const image = new Image()
      image.src = dataUrl
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const white = context.getImageData(0, 0, 1, 1).data[0]
      const darkPixels = (y: number, height: number) =>
        context.getImageData(20, y, canvas.width - 40, height).data.filter((value, index) => index % 4 === 0 && value < 170).length
      return {
        width: canvas.width, height: canvas.height, white,
        top: darkPixels(10, Math.min(200, canvas.height - 10)),
        bottom: darkPixels(Math.max(0, canvas.height - 250), Math.min(240, canvas.height)),
      }
    }, `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`)
    expect(image.white).toBe(255)
    expect(image.top).toBeGreaterThan(100)
    expect(image.bottom).toBeGreaterThan(100)
    return image
  }

  await selectedWords.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Export long image' }).click()
  await expect.poll(async () => (await getExport())?.filename).toMatch(/\.png$/)
  const selectionImage = await checkPng(Uint8Array.from((await getExport())!.bytes))
  expect(selectionImage.width).toBe(1800)
  expect(selectionImage.height).toBeLessThan(280)

  await page.evaluate(() => window.getSelection()!.removeAllRanges())
  await selectedWords.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Export long image' }).click()
  await expect.poll(async () => (await getExport())?.filename, { timeout: 25_000 }).toMatch(/Image chapter\.png$/)
  const longImage = await checkPng(Uint8Array.from((await getExport())!.bytes))
  expect(longImage.height).toBeGreaterThan(7000)
  expect(longImage.height).toBeLessThanOrEqual(16_000)
  expect(longImage.width).toBeLessThan(1800)

  await page.getByRole('button', { name: 'Edit markdown source', exact: true }).click()
  const longCode = Array.from({ length: 1000 }, (_, index) => `line ${index + 1}`).join('\n')
  await page.getByRole('textbox', { name: 'Markdown source' }).fill(`# Too long\n\n\`\`\`text\n${longCode}\n\`\`\``)
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  await article.getByRole('heading', { name: 'Too long' }).waitFor()
  await article.press('ControlOrMeta+Alt+E')
  await expect(page.getByText('This section is too large. Select a smaller part and try again.')).toBeVisible()
  expect((await getExport())?.filename).toMatch(/Image chapter\.png$/)
})

test('keeps a long preview scrollable', async ({ page }) => {
  const content = Array.from({ length: 300 }, (_, index) => `## Section ${index + 1}\n\nParagraph ${index + 1}.`).join('\n\n')
  await page.getByRole('textbox', { name: 'Markdown source' }).fill(content)
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  const preview = page.getByLabel('Preview panel')
  await expect(preview.getByRole('heading', { name: 'Section 300' })).toBeAttached()
  await preview.evaluate((element) => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event('scroll')) })
  await expect.poll(() => preview.evaluate((element) => element.scrollTop)).toBeGreaterThan(100)
})
