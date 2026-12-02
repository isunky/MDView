// Chrome serializes this function before running it in the active tab.
export function extractWebPage(pageUrl = location.href) {
  const { hostname, pathname } = new URL(pageUrl)
  const name = document.title.trim() || pathname.split('/').pop() || 'webpage'
  const filename = (value: string) => /\.(?:md|markdown)$/i.test(value) ? value : `${value}.md`
  const title = filename(name)
  const body = document.body
  if (!body) return { title, content: '', format: 'markdown' as const }
  if (body.children.length === 1 && body.firstElementChild?.tagName === 'PRE') {
    return { title, content: body.firstElementChild.textContent ?? '', format: 'markdown' as const }
  }

  const visible = (element: Element) =>
    !element.closest('[hidden],[inert],[aria-hidden="true"]') &&
    getComputedStyle(element).display !== 'none' &&
    getComputedStyle(element).visibility !== 'hidden'
  const find = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
    .find(element => visible(element) && ((element.innerText ?? element.textContent)?.trim() || element.querySelector('img')))
  const wiki = /(?:^|\.)wikipedia\.org$/i.test(hostname)
  const news = hostname === 'news.qq.com' && pathname.startsWith('/rain/a/')
  const chat = hostname === 'chatgpt.com' || hostname === 'chat.openai.com'
  const articleBody = wiki ? find('#mw-content-text .mw-parser-output') : news
    ? find('.content-article #article-content,.content-article .article-content') : undefined
  const main = Array.from(document.querySelectorAll<HTMLElement>('main,[role="main"]')).find(visible)
  if (!articleBody && (news || (main && !find('main,[role="main"]')))) return null
  const source = articleBody ?? find('[itemprop="articleBody"]') ?? find('main,[role="main"]') ?? find('article') ?? body
  const isStructuredArticle = source === articleBody
  const meta = (key: string) => document.querySelector<HTMLMetaElement>(`meta[property="${key}"],meta[name="${key}"]`)?.content.trim() ?? ''
  const articleHeading = isStructuredArticle && wiki ? document.querySelector('#firstHeading .mw-page-title-main')?.textContent?.trim()
    : isStructuredArticle && news ? articleBody.closest('.content-article')?.querySelector('h1')?.textContent?.trim() : undefined
  const output = document.implementation.createHTMLDocument()
  const result = output.createElement('div')
  const exclude = 'script,style,template,noscript,iframe,object,embed,svg,canvas,nav,aside,footer,form,button,input,select,textarea,dialog,[role="navigation"],[role="complementary"],[role="banner"],[role="contentinfo"],[role="button"],[role="dialog"],[role="toolbar"],[role="status"],.sr-only,.visually-hidden'
    + (wiki ? ',.mw-editsection,.ambox,.navbox,.metadata,.catlinks,.mw-empty-elt,#toc,.mw-jump-link' : '')
  const semantic = /^(h[1-6]|p|div|span|a|strong|b|em|i|del|s|strike|code|pre|ul|ol|li|br|hr|blockquote|table|thead|tbody|tfoot|tr|th|td|caption|img|figure|figcaption|dl|dt|dd|sup|sub|section|article|header)$/
  function safeUrl(value: string, link: boolean) {
    if (!value) return ''
    try {
      const url = new URL(value, document.baseURI)
      return /^(https?:)$/.test(url.protocol) || (link && url.protocol === 'mailto:') ? url.href : ''
    } catch { return '' }
  }
  function append(node: Node, target: HTMLElement) {
    if (node.nodeType === Node.TEXT_NODE) {
      target.append(output.createTextNode(node.textContent ?? ''))
      return
    }
    if (!(node instanceof HTMLElement) || node.matches(exclude) || !visible(node) ||
        (source === body && node.parentElement === body && node.tagName === 'HEADER')) return
    const tag = node.localName
    const clean = output.createElement(semantic.test(tag) ? tag : 'div')
    if (node instanceof HTMLAnchorElement) {
      const href = safeUrl(node.getAttribute('href') ?? '', true)
      if (href) clean.setAttribute('href', href)
    }
    if (node instanceof HTMLImageElement) {
      const src = [node.currentSrc, node.getAttribute('src'), node.getAttribute('data-src'), node.getAttribute('data-original')]
        .map(value => safeUrl(value ?? '', false)).find(Boolean)
      if (!src) {
        if (node.alt) target.append(output.createTextNode(node.alt))
        return
      }
      clean.setAttribute('src', src)
      clean.setAttribute('alt', node.alt)
    }
    for (const attr of ['start', 'colspan', 'rowspan']) {
      const value = node.getAttribute(attr) ?? ''
      if (/^\d{1,5}$/.test(value)) clean.setAttribute(attr, value)
    }
    if (tag === 'code') {
      const language = Array.from(node.classList).find(value => /^language-[\w+-]+$/.test(value))
      if (language) clean.className = language
    }
    for (const child of node.childNodes) append(child, clean)
    target.append(clean)
  }
  if (articleHeading && !source.querySelector('h1')) {
    const heading = output.createElement('h1')
    heading.textContent = articleHeading
    result.append(heading)
  }
  if (isStructuredArticle && news) {
    const author = meta('article:author') || meta('author')
    const date = meta('article:published_time').match(/^\d{4}-\d{2}-\d{2}/)?.[0]
    if (author || date) {
      const p = output.createElement('p')
      p.textContent = [author, date].filter(Boolean).join(' · ')
      result.append(p)
    }
  }
  if (chat) {
    // Read only rendered messages. A conversation notice or empty turn is
    // often mounted before the answer, especially on share pages.
    const user = '[data-message-author-role="user"],[data-content-search-unit-key$=":user"]'
    const answer = '[data-message-author-role="assistant"],[data-chatgpt-assistant-response],[data-content-search-unit-key$=":assistant"],[data-response-body],[data-markdown-text-style="assistant-message"]'
    const selector = `${user},${answer}`
    const turns = document.querySelectorAll<HTMLElement>(`main :is(${selector}),[role="main"] :is(${selector})`)
    let hasAnswer = false
    for (const turn of turns) {
      if (!visible(turn) || turn.parentElement?.closest(selector)) continue
      const assistant = turn.matches(answer)
      const section = output.createElement('div')
      // The login view wraps rendered Markdown in a response body alongside citation/action UI.
      const responseBody = assistant ? turn.querySelector('[data-response-body]') ?? turn : turn
      append(responseBody, section)
      if (!section.textContent?.trim() && !section.querySelector('img')) continue
      if (assistant) hasAnswer = true
      result.append(section)
    }
    if (!hasAnswer) return null
  } else {
    for (const child of source.childNodes) append(child, result)
  }
  if (!result.textContent?.trim() && !result.querySelector('img')) return null
  return { title: filename(articleHeading || name), content: result.innerHTML, format: 'html' as const }
}
