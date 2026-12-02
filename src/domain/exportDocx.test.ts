import { describe, expect, it, vi } from 'vitest'
import { buildExportDocx } from './exportDocx'
import { createExportDocxDefaultPath } from './exportDocxPath'
import { renderMermaidToPng } from './docxMermaidImage'
import JSZip from 'jszip'
import { translations } from '../i18n'

vi.mock('./docxMermaidImage', () => ({ renderMermaidToPng: vi.fn() }))

describe('exportDocx', () => {
  it('keeps GitHub alert titles and body formatting in Word', async () => {
    const result = await buildExportDocx({
      title: 'Guide',
      content: '> [!WARNING]\n> **Save a copy** before continuing.\n>\n> - Keep the original\n\n> [!NOTE] An ordinary quote.',
      sourcePath: null,
      readLocalImageFile: vi.fn(),
      githubAlertTitles: translations.zh.previewLabels.githubAlertTitles,
    })
    const zip = await JSZip.loadAsync(result.bytes)
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).toContain('>警告<')
    expect(xml).toContain('<w:left w:val="single" w:color="8A5B00"')
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const bold = Array.from(doc.getElementsByTagName('w:r')).find((run) => run.textContent === 'Save a copy')
    expect(bold?.getElementsByTagName('w:b')).toHaveLength(1)
    expect(xml).toContain('Keep the original')
    expect(xml).not.toContain('[!WARNING]')
    expect(xml).toContain('[!NOTE] An ordinary quote.')
  })
  it.each([
    { width: 2000, height: 1000, displayWidth: 687, displayHeight: 343 },
    { width: 1000, height: 2000, displayWidth: 461, displayHeight: 922 },
  ])('fits a $width x $height Mermaid image inside the page', async ({ width, height, displayWidth, displayHeight }) => {
    vi.mocked(renderMermaidToPng).mockResolvedValueOnce({ bytes: new Uint8Array([1]), width, height })
    const result = await buildExportDocx({
      title: 'Diagram',
      content: '```mermaid\nflowchart LR\nA --> B\n```',
      sourcePath: null,
      readLocalImageFile: vi.fn(),
    })
    const zip = await JSZip.loadAsync(result.bytes)
    const xml = await zip.file('word/document.xml')!.async('string')

    expect(result.mermaidFallbacks).toBe(0)
    expect(xml).toContain(`<wp:extent cx="${displayWidth * 9525}" cy="${displayHeight * 9525}"/>`)
  })

  it('exports Chinese punctuation-adjacent bold as Word formatting while preserving literal markers', async () => {
    const result = await buildExportDocx({
      title: 'Review',
      content: '1. **数据库资源保障方式仍存在明显前后矛盾。**预算表已明确。\n2. **服务器来源口径。**当前正文。\n\n`**代码。**正文`\n\n\\*\\*转义。\\*\\*正文\n\n```md\n**代码块。**正文\n```',
      sourcePath: null,
      readLocalImageFile: vi.fn(),
    })
    const zip = await JSZip.loadAsync(result.bytes)
    const xml = await zip.file('word/document.xml')!.async('string')
    const document = new DOMParser().parseFromString(xml, 'application/xml')
    const runs = Array.from(document.getElementsByTagName('w:r'))
    for (const text of ['数据库资源保障方式仍存在明显前后矛盾。', '服务器来源口径。']) {
      const run = runs.find(node => node.textContent === text)
      expect(run).toBeDefined()
      expect(run!.getElementsByTagName('w:b')).toHaveLength(1)
      expect(xml).not.toContain(`**${text}**`)
    }
    expect(xml).toContain('**代码。**正文')
    expect(xml).toContain('**转义。**正文')
    expect(xml).toContain('**代码块。**正文')
    const normal = runs.find(node => node.textContent === '预算表已明确。')!
    expect(normal.getElementsByTagName('w:b')).toHaveLength(0)
  })

  it('creates a docx default path from the current markdown file path', () => {
    expect(createExportDocxDefaultPath('C:\\Docs\\Guide\\readme.md', 'Readme')).toBe(
      'C:\\Docs\\Guide\\readme.docx',
    )
    expect(createExportDocxDefaultPath('/tmp/report.markdown', 'Report')).toBe(
      '/tmp/report.docx',
    )
  })

  it('creates a safe docx filename for unsaved documents', () => {
    expect(createExportDocxDefaultPath(null, 'Project: Plan*')).toBe('Project- Plan.docx')
    expect(createExportDocxDefaultPath(null, '   ')).toBe('Untitled.docx')
  })

  it('builds a docx zip from common markdown content', async () => {
    const result = await buildExportDocx({
      title: 'Guide',
      content: [
        '# Guide',
        '',
        'A paragraph with **bold** text and [link](https://www.sunky.net).',
        '',
        '- item one',
        '- item two',
        '',
        '| Key | Value |',
        '| --- | --- |',
        '| OS | Windows |',
        '',
        '```ts',
        'const ready = true',
        '```',
      ].join('\n'),
      sourcePath: null,
      readLocalImageFile: vi.fn(),
    })

    expect(result.bytes).toBeInstanceOf(Uint8Array)
    expect(result.bytes[0]).toBe(0x50)
    expect(result.bytes[1]).toBe(0x4b)
  })

  it('embeds images with slash-prefixed Windows paths into Word', async () => {
    const readLocalImageFile = vi.fn(async (path: string) => ({
      path,
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l8sAAAAASUVORK5CYII=',
    }))
    const result = await buildExportDocx({
      title: 'Overview',
      content: '![Overview](/D:/Docs/images/overview.png)',
      sourcePath: 'D:\\Docs\\report.md',
      readLocalImageFile,
    })
    const zip = await JSZip.loadAsync(result.bytes)
    const xml = await zip.file('word/document.xml')!.async('string')

    expect(readLocalImageFile).toHaveBeenCalledWith('D:\\Docs\\images\\overview.png')
    expect(zip.file(/^word\/media\/.*\.png$/)).toHaveLength(1)
    expect(xml).toContain('<w:drawing>')
    expect(xml).not.toContain('Image: Overview')
  })

  it('exports common formulas as editable Office Math', async () => {
    const result = await buildExportDocx({
      title: 'Math',
      content: 'Inline $x^2 + \\frac{a}{b}$.\n\n$$\n\\int_0^1 x\\,dx\n$$',
      sourcePath: null,
      readLocalImageFile: vi.fn(),
    })
    const zip = await JSZip.loadAsync(result.bytes)
    const xml = await zip.file('word/document.xml')?.async('string')

    expect(xml).toContain('<m:oMath>')
    expect(xml).toContain('<m:f>')
    expect(xml).toContain('<m:nary>')
    expect(result.formulaImageFallbacks).toBe(0)
  })
})
