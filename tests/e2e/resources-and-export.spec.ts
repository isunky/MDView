import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const state = { html: 0, docx: 0, docxBytes: [] as number[], pdf: 0, imageReads: 0 }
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
      printExportHtml: async () => { state.pdf += 1 },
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

test('copies both clipboard formats for a preview selection and the whole document', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('textbox', { name: 'Markdown source' }).fill('# Summary\n\n**Key finding** and details.\n\n| A | B |\n| --- | --- |\n| One | Two |')
  await page.getByRole('button', { name: 'Preview markdown' }).click()
  await page.locator('.markdown-preview strong').evaluate((element) => {
    window.getSelection()!.selectAllChildren(element)
  })

  const readClipboard = () => page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return {
      html: await (await item.getType('text/html')).text(),
      text: await (await item.getType('text/plain')).text(),
    }
  })
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Copy formatted selection', exact: true }).click()
  await expect(page.getByText('Formatted content copied')).toBeVisible()
  const selected = await readClipboard()
  expect(selected.text).toBe('Key finding')
  expect(selected.html).toContain('<strong>Key finding</strong>')
  expect(selected.html).not.toContain('Summary')

  await page.evaluate(() => {
    window.getSelection()!.removeAllRanges()
    Object.defineProperty(window, 'ClipboardItem', { configurable: true, value: undefined })
  })
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Copy full document with formatting', exact: true }).click()
  await expect.poll(async () => (await readClipboard()).text).toContain('One\tTwo')
  const full = await readClipboard()
  expect(full.html).toContain('<h1>Summary</h1>')
  expect(full.html).toContain('<table')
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
