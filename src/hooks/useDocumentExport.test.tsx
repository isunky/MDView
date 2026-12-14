import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDocumentExport } from './useDocumentExport'
import { loadTranslation, translations } from '../i18n'
import type { FileAccess } from '../platform/fileAccess'
import { buildExportHtml } from '../domain/exportHtml'
import { buildExportDocx } from '../domain/exportDocx'

vi.mock('../domain/exportHtml', () => ({ buildExportHtml: vi.fn(() => '<html>export</html>') }))
vi.mock('../domain/exportPreview', () => ({ createLightExportContent: async () => ({ html: '<p>content</p>', unresolvedResources: [] }) }))
vi.mock('../domain/exportDocx', () => ({ buildExportDocx: vi.fn() }))

describe('export workflow', () => {
  it.each(['ja', 'ko', 'es'] as const)('exports HTML with the %s language tag', async (language) => {
    const t = await loadTranslation(language)
    const { result } = renderHook(() => useDocumentExport({
      closeMenu: vi.fn(), document: { content: '# Content', path: null, title: 'test.md' },
      fileAccess: { exportHtmlFile: vi.fn(async () => null) } as unknown as FileAccess,
      language, previewRef: { current: document.createElement('article') }, notify: vi.fn(), t,
    }))
    await act(async () => { await result.current.exportHtml() })
    expect(buildExportHtml).toHaveBeenLastCalledWith(expect.objectContaining({ lang: language }))
  })

  it('blocks overlapping exports and releases the lock after a canceled save', async () => {
    let complete!: (path: string | null) => void
    const exportHtmlFile = vi.fn(() => new Promise<string | null>((resolve) => { complete = resolve }))
    const printExportHtml = vi.fn()
    const preparePreview = vi.fn()
    const { result } = renderHook(() => useDocumentExport({
      closeMenu: vi.fn(), preparePreview, document: { content: '# Content', path: null, title: 'test.md' },
      fileAccess: { exportHtmlFile, printExportHtml } as unknown as FileAccess,
      language: 'en', previewRef: { current: document.createElement('article') }, notify: vi.fn(), t: translations.en,
    }))
    let operation!: Promise<void>
    await act(async () => {
      operation = result.current.exportHtml()
      await result.current.exportPdf()
    })
    expect(exportHtmlFile).toHaveBeenCalledOnce()
    expect(printExportHtml).not.toHaveBeenCalled()
    expect(preparePreview).toHaveBeenCalledOnce()
    expect(result.current.isExporting).toBe(true)
    await act(async () => { complete(null); await operation })
    expect(result.current.isExporting).toBe(false)
    await act(async () => { await result.current.exportPdf() })
    expect(printExportHtml).toHaveBeenCalledOnce()
  })

  it.each([true, false])('saves Word directly and only reports fallback after saving (%s)', async (saved) => {
    const bytes = new Uint8Array([1, 2])
    vi.mocked(buildExportDocx).mockResolvedValueOnce({
      bytes, formulaImageFallbacks: 1, formulaTextFallbacks: 0, mermaidFallbacks: 2,
    })
    const path = saved ? '/tmp/diagram.docx' : null
    const exportDocxFile = vi.fn(async () => path)
    const notify = vi.fn()
    const t = translations.en
    const { result } = renderHook(() => useDocumentExport({
      closeMenu: vi.fn(), document: { content: '```mermaid\nflowchart LR\nA-->B\n```', path: null, title: 'diagram.md' },
      fileAccess: { exportDocxFile } as unknown as FileAccess,
      language: 'en', previewRef: { current: null }, notify, t,
    }))
    await act(async () => { await result.current.exportDocx() })
    expect(exportDocxFile).toHaveBeenCalledWith(bytes, null, 'diagram.md')
    expect(result.current.exportProgress).toBeNull()
    if (saved) {
      expect(notify).toHaveBeenLastCalledWith(
        `${t.exportDocxSavedWithFormulaFallbacks(1, 0)} ${t.exportDocxMermaidFallbacks(2)}`, 'warning', path)
    } else expect(notify).toHaveBeenLastCalledWith(t.exportCanceled)
  })
})
