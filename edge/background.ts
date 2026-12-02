import { extractWebPage } from './extractWebPage'

const WORKSPACE_PATH = 'index.html'
type ImportedPage = NonNullable<ReturnType<typeof extractWebPage>>
const imports = new Map<string, Promise<ImportedPage | null>>()
const IMPORT_TIMEOUT_MS = 8_000

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const workspace = chrome.runtime.getURL(WORKSPACE_PATH)
  if (message?.type !== 'read-web-import' || !sender.url?.startsWith(workspace + '?')) return
  const id = new URL(sender.url).searchParams.get('import')
  if (!id || id !== message.id) return
  const task = imports.get(id)
  if (!task) { respond(null); return }
  void task.then(page => {
    imports.delete(id)
    respond(page)
  })
  return true
})

chrome.runtime.onInstalled.addListener(() => {
  // Remove any locally staged exports left by the retired conversation importer.
  indexedDB.deleteDatabase('mdview.chat-print.v1')
  chrome.contextMenus.create({
    id: 'open-in-mdview',
    title: 'Open current page in MDView',
    contexts: ['page'],
  })
})

chrome.action.onClicked.addListener((tab) => {
  void openTabInMdView(tab)
})

chrome.contextMenus.onClicked.addListener((_info, tab) => {
  if (tab) void openTabInMdView(tab)
})

async function openTabInMdView(tab: { id?: number; url?: string }) {
  if (!tab.id) {
    await chrome.tabs.create({ url: chrome.runtime.getURL(WORKSPACE_PATH) })
    return
  }

  const id = crypto.randomUUID()
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), IMPORT_TIMEOUT_MS)
  const expired = new Promise<null>(resolve => abort.signal.addEventListener('abort', () => resolve(null), { once: true }))
  imports.set(id, Promise.race([extractFromTab(tab.id, tab.url, abort.signal), expired]).finally(() => clearTimeout(timeout)))
  setTimeout(() => imports.delete(id), IMPORT_TIMEOUT_MS + 5_000)
  await chrome.tabs.create({ url: chrome.runtime.getURL(`${WORKSPACE_PATH}?import=${id}`) })
}

async function extractFromTab(tabId: number, url: string | undefined, signal: AbortSignal) {
  try {
    if (url?.startsWith('file:')) {
      if (!await chrome.permissions.request({ origins: ['file:///*'] })) return null
    }
    while (!signal.aborted) {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        func: extractWebPage,
      })
      if (result?.result !== null) return isImportedPage(result?.result) ? result.result : null
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  } catch {
    // Browser-protected pages and pages without activeTab access open the workspace instead.
  }
  return null
}

function isImportedPage(value: unknown): value is ImportedPage {
  return Boolean(value) && typeof value === 'object' &&
    typeof (value as Record<string, unknown>).title === 'string' &&
    typeof (value as Record<string, unknown>).content === 'string' &&
    ['html', 'markdown'].includes((value as ImportedPage).format)
}
