import { parts, range } from './chat/store'

const IMPORTED_PAGE_KEY = 'mdviewImportedPage'
const WORKSPACE_PATH = 'index.html'

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'open-in-mdview',
    title: 'Open current page in MDView',
    contexts: ['page'],
  })
})

chrome.action.onClicked.addListener((tab) => {
  if (tab.id && chatPage(tab.url)) {
    void chrome.scripting.executeScript({target: {tabId: tab.id}, files: ['chatPicker.js']})
  } else void openTabInMdView(tab)
})

function chatPage(url?: string) {
  return /^https:\/\/chatgpt\.com\/(?:g\/[^/?#]+\/)?(?:c|share)\/[^/?#]+/.test(url ?? '')
}

chrome.runtime.onStartup.addListener(() => { void parts(store => store.clear()) })
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  const tab = sender.tab
  if (!tab || sender.frameId !== 0 || !chatPage(sender.url) || msg?.scope !== 'mdview-chat') return
  const handle = async () => {
    if (msg.type === 'open') return openTabInMdView({...tab, url: sender.url})
    if (msg.type === 'crop' && msg.rect) {
      const active = async () => (await chrome.tabs.query({active:true, windowId:tab.windowId}))[0]?.id === tab.id
      if (!await active()) throw Error('inactive')
      const shot = await chrome.tabs.captureVisibleTab(tab.windowId, {format:'png'})
      if (!await active()) throw Error('inactive')
      const bitmap = await createImageBitmap(await (await fetch(shot)).blob())
      try {
        const {x,y,w,h,vw,vh} = msg.rect
        if (![x,y,w,h,vw,vh].every(Number.isFinite) || x<0 || y<0 || w<=0 || h<=0 || x+w>vw || y+h>vh) throw Error('bounds')
        const sx = bitmap.width/vw, sy = bitmap.height/vh
        const canvas = new OffscreenCanvas(Math.max(1,Math.round(w*sx)),Math.max(1,Math.round(h*sy)))
        canvas.getContext('2d')!.drawImage(bitmap,x*sx,y*sy,w*sx,h*sy,0,0,canvas.width,canvas.height)
        const blob = await canvas.convertToBlob()
        const reader = new FileReader()
        return await new Promise((ok,fail) => {reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob)})
      } finally { bitmap.close() }
    }
    if (!/^[a-f0-9-]{36}$/.test(msg.job)) throw Error('job')
    const key = tab.id + '-' + msg.job
    if (msg.type === 'discard') return parts(store => store.delete(range(key)))
    if (msg.type === 'part' && msg.value && /^\d{9}:\d{9}$/.test(msg.index ?? ''))
      return parts(store => store.put(msg.value, key + ':' + msg.index))
    if (msg.type === 'preview') {
      await parts(store => store.put({warnings:msg.warnings,url:sender.url}, key + ':warnings'))
      await chrome.tabs.create({url: chrome.runtime.getURL('conversation.html#'+key)})
    }
  }
  void handle().then(value=>respond({ok:true,value}),()=>respond({ok:false}))
  return true
})

chrome.contextMenus.onClicked.addListener((_info, tab) => {
  if (tab) void openTabInMdView(tab)
})

async function openTabInMdView(tab: { id?: number; url?: string }) {
  if (!tab.id) {
    await openWorkspace()
    return
  }

  try {
    if (tab.url?.startsWith('file:')) {
      await chrome.permissions.request({ origins: ['file:///*'] })
    }
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageMarkdown,
    })
    const imported = result?.result
    if (!isImportedPage(imported)) {
      await openWorkspace()
      return
    }

    await chrome.storage.session.set({
      [IMPORTED_PAGE_KEY]: {
        id: crypto.randomUUID(),
        title: imported.title,
        content: imported.content,
      },
    })
  } catch {
    // Browser-protected pages and pages without activeTab access open the workspace instead.
  }

  await openWorkspace()
}

async function openWorkspace() {
  await chrome.tabs.create({ url: chrome.runtime.getURL(WORKSPACE_PATH) })
}

function extractPageMarkdown() {
  const title = document.title || 'webpage.md'
  const pre = document.body.children.length === 1 && document.body.firstElementChild?.tagName === 'PRE'
  const content = pre ? document.body.textContent ?? '' : document.body.innerText
  return { title: title.endsWith('.md') ? title : `${title}.md`, content }
}

function isImportedPage(value: unknown): value is { title: string; content: string } {
  return Boolean(value) && typeof value === 'object' &&
    typeof (value as Record<string, unknown>).title === 'string' &&
    typeof (value as Record<string, unknown>).content === 'string'
}
