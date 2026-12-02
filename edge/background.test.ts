import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each(['toolbar', 'context menu'])('imports the current page via the %s', async (entry) => {
  vi.useFakeTimers()
  const action = vi.fn()
  const menu = vi.fn()
  const onMessage = vi.fn()
  const create = vi.fn()
  let finish!: (results: unknown) => void
  const executeScript = vi.fn(() => new Promise(resolve => { finish = resolve }))
  vi.stubGlobal('chrome', {
    runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: onMessage },
      getURL: (path: string) => 'chrome-extension://test/' + path },
    action: { onClicked: { addListener: action } },
    contextMenus: { onClicked: { addListener: menu } },
    tabs: { create },
    scripting: { executeScript },
  })
  await import('./background')

  const tab = { id: 4, url: 'https://example.org/file.md' }
  if (entry === 'toolbar') action.mock.calls[0][0](tab)
  else menu.mock.calls[0][0]({}, tab)

  expect(executeScript).toHaveBeenCalledWith({ target: { tabId: 4 }, func: expect.any(Function) })
  expect(create).toHaveBeenCalledOnce()
  const url = create.mock.calls[0][0].url as string
  const id = new URL(url).searchParams.get('import')
  expect(id).toBeTruthy()
  const respond = vi.fn()
  const handleMessage = onMessage.mock.calls[0][0]
  expect(handleMessage({ type: 'read-web-import', id: 'different' }, { url }, respond)).toBeUndefined()
  expect(handleMessage({ type: 'read-web-import', id }, { url }, respond)).toBe(true)
  expect(respond).not.toHaveBeenCalled()
  const result = { title: 'Example.md', content: '<h1>Hello</h1>', format: 'html' }
  finish([{ result }])
  await vi.advanceTimersByTimeAsync(0)
  expect(respond).toHaveBeenCalledWith(result)
})
