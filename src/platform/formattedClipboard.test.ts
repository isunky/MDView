import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeFormattedClipboard, writePlainClipboard } from './formattedClipboard'

const payload = { html: '<strong>Text</strong>', text: 'Text' }

const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand')
afterEach(() => {
  vi.unstubAllGlobals()
  if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand)
  else Reflect.deleteProperty(document, 'execCommand')
})

describe('formatted clipboard writer', () => {
  it('writes one ClipboardItem containing both formats', async () => {
    class TestClipboardItem {
      readonly data: Record<string, Blob>
      constructor(data: Record<string, Blob>) { this.data = data }
    }
    const write = vi.fn<(_items: TestClipboardItem[]) => Promise<void>>(async () => undefined)
    vi.stubGlobal('ClipboardItem', TestClipboardItem)
    vi.stubGlobal('navigator', { clipboard: { write } })

    await writeFormattedClipboard(payload)
    const [item] = write.mock.calls[0][0]
    expect(await item.data['text/html'].text()).toBe(payload.html)
    expect(await item.data['text/plain'].text()).toBe(payload.text)
  })

  it('uses the copy event to supply both formats when rich clipboard APIs are unavailable', async () => {
    const setData = vi.fn()
    const event = Object.assign(new Event('copy', { cancelable: true }), { clipboardData: { clearData: vi.fn(), setData } })
    const execCommand = vi.fn(() => { document.dispatchEvent(event); return true })
    vi.stubGlobal('ClipboardItem', undefined)
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand })

    await writeFormattedClipboard(payload)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(event.defaultPrevented).toBe(true)
    expect(setData.mock.calls).toEqual([['text/html', payload.html], ['text/plain', payload.text]])
    document.dispatchEvent(event)
    expect(setData).toHaveBeenCalledTimes(2)
  })

  it('uses the plain-text clipboard without writing HTML', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await writePlainClipboard(payload.text)
    expect(writeText).toHaveBeenCalledWith('Text')
  })

  it('clears other MIME types in the plain-text fallback', async () => {
    const clearData = vi.fn()
    const setData = vi.fn()
    const event = Object.assign(new Event('copy', { cancelable: true }), { clipboardData: { clearData, setData } })
    vi.stubGlobal('navigator', {})
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => { document.dispatchEvent(event); return true } })
    await writePlainClipboard(payload.text)
    expect(clearData).toHaveBeenCalledOnce()
    expect(setData.mock.calls).toEqual([['text/plain', 'Text']])
  })

  it('reports failure when neither path can write the clipboard', async () => {
    vi.stubGlobal('ClipboardItem', undefined)
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false })

    await expect(writeFormattedClipboard(payload)).rejects.toThrow('Unable to write formatted content')
  })
})
