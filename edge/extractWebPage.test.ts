import { afterEach, expect, it } from 'vitest'
import { convertWebPageToMarkdown } from '../src/edge/webPageMarkdown'
import { extractWebPage } from './extractWebPage'

afterEach(() => {
  document.body.replaceChildren()
  document.head.replaceChildren()
})

it('keeps a news story and its byline without promotions and recommendations', () => {
  document.head.innerHTML = '<meta name="author" content="Reporter"><meta property="article:published_time" content="2026-12-02T09:00:00+08:00">'
  document.body.innerHTML = '<div>Site banner</div><div class="content-article"><h1 id="article-title">News title</h1><div id="article-content"><p>News body</p></div><p>Recommend</p></div>'
  const page = extractWebPage('https://news.qq.com/rain/a/example')!
  expect(page.title).toBe('News title.md')
  expect(convertWebPageToMarkdown(page.content)).toBe('# News title\n\nReporter · 2026-12-02\n\nNews body')
  document.querySelector('#article-content')?.replaceChildren()
  expect(extractWebPage('https://news.qq.com/rain/a/example')).toBeNull()
})

it('keeps encyclopedia sections, references and captions without site furniture', () => {
  document.head.innerHTML = '<base href="https://zh.wikipedia.org/wiki/Example">'
  document.body.innerHTML = '<main><h1 id="firstHeading"><span class="mw-page-title-main">Example</span></h1><div id="mw-content-text"><div class="mw-parser-output"><table class="ambox"><tr><td>Editor notice</td></tr></table><h2>History<span class="mw-editsection">Edit</span></h2><p>One<a href="#cite_note-1">[1]</a></p><figure><img src="/sample.png" alt="Sample"><figcaption>Figure caption</figcaption></figure><div class="navbox">Other pages</div><h2>References</h2><ol><li>A reference</li></ol></div></div><div class="catlinks">Categories</div></main>'
  const content = convertWebPageToMarkdown(extractWebPage('https://zh.wikipedia.org/wiki/Example')!.content)
  expect(content).toContain('# Example\n\n## History')
  expect(content).toContain('https://zh.wikipedia.org/wiki/Example#cite_note-1')
  expect(content).toContain('_Figure caption_')
  expect(content).toContain('A reference')
  expect(content).not.toMatch(/Editor notice|Edit|Other pages|Categories/)
})

it('waits for a loading main landmark instead of importing the surrounding UI', () => {
  document.body.innerHTML = '<header>Site header</header><main><div role="status"></div></main>'
  expect(extractWebPage()).toBeNull()
  document.querySelector('main')!.innerHTML = '<p>Loaded text</p>'
  expect(extractWebPage()?.content).toBe('<p>Loaded text</p>')
})

it.each(['/c/example', '/share/example'])('waits for rendered chat answers at %s and ignores surrounding interface', path => {
  const url = 'https://chatgpt.com' + path
  document.body.innerHTML = '<main><p>Shared conversation notice</p><article><div data-message-author-role="user">Question</div></article><article><div data-message-author-role="assistant"><button>Retry</button></div></article><div hidden data-message-author-role="assistant">Hidden duplicate</div></main>'
  expect(extractWebPage(url)).toBeNull()
  const turn = document.querySelector('article [data-message-author-role="assistant"]')!
  turn.innerHTML = '<div class="markdown"><h2>Report</h2><p>Rendered response</p><table><tr><th>Value</th></tr><tr><td>42</td></tr></table></div>'
  const content = convertWebPageToMarkdown(extractWebPage(url)!.content)
  expect(content).toContain('Question')
  expect(content).toContain('## Report')
  expect(content).toContain('Rendered response')
  expect(content).toContain('| 42 |')
  expect(content).not.toMatch(/Shared conversation notice|Retry|Hidden duplicate/)
})

it('converts the main story to structured Markdown without navigation or active content', () => {
  document.head.innerHTML = '<title>Guide</title><base href="https://example.com/docs/">'
  document.body.innerHTML = [
    '<header>Site menu</header><nav>Navigation</nav>',
    '<main><article><header><h1>Guide</h1></header><aside>Related posts</aside>',
    '<p>Read <a href="setup">Setup</a> and <strong>verify</strong>.</p>',
    '<ol start="3"><li>First<ul><li>Nested</li></ul></li></ol>',
    '<pre><code class="language-js">const value = 1;</code></pre>',
    '<table><tr><th>Key</th><th>Value</th></tr><tr><td>Flags</td><td>a|b</td></tr></table>',
    '<img src="figure.png" alt="Diagram" onerror="bad()">',
    '<a href="javascript:bad()">Unsafe URL</a><div hidden>Hidden text</div>',
    '<form>Sign in</form><button>Copy code</button><script>bad()</script>',
    '</article></main>',
  ].join('')

  const page = extractWebPage()!
  expect(page).toMatchObject({ title: 'Guide.md', format: 'html' })
  expect(page.content).not.toMatch(/onerror|javascript:|<script/)
  const content = convertWebPageToMarkdown(page.content)
  expect(content).toContain('# Guide')
  expect(content).toContain('[Setup](https://example.com/docs/setup)')
  expect(content).toContain('**verify**')
  expect(content).toMatch(/3\. +First\n +[-] +Nested/)
  expect(content).toContain('```js\nconst value = 1;\n```')
  expect(content).toContain('| Flags | a\\|b |')
  expect(content).toContain('![Diagram](https://example.com/docs/figure.png)')
  expect(content).not.toMatch(/Related posts|Navigation|Site menu|Sign in|Copy code|Hidden text/)
})

it('keeps browser-rendered Markdown source unchanged', () => {
  document.title = 'Notes.markdown'
  const pre = document.createElement('pre')
  pre.textContent = '# Title\n\n- item\n'
  document.body.append(pre)
  expect(extractWebPage()).toEqual({ title: 'Notes.markdown', content: pre.textContent, format: 'markdown' })
})

it('imports the sign-in conversation layout without duplicate nested answer containers', () => {
  document.body.innerHTML = '<main><div data-content-search-unit-key="turn:0:user">Question</div><div data-chatgpt-assistant-response data-content-search-unit-key="turn:1:assistant"><div data-response-body="answer-1"><div data-markdown-text-style="assistant-message"><p>Private-layout answer</p><ol><li>One point</li></ol></div></div><p>Answer action furniture</p></div></main>'
  const page = extractWebPage('https://chatgpt.com/c/example')
  expect(page).not.toBeNull()
  const content = convertWebPageToMarkdown(page!.content)
  expect(content).toContain('Question')
  expect(content.match(/Private-layout answer/g)).toHaveLength(1)
  expect(content).toContain('One point')
  expect(content).not.toContain('Answer action furniture')
})

it('keeps paragraphs on pages without a main landmark', () => {
  document.body.innerHTML = '<header>Site</header><h2>Heading</h2><p>First</p><p>Second</p><footer>Footer</footer>'
  expect(convertWebPageToMarkdown(extractWebPage()!.content)).toBe('## Heading\n\nFirst\n\nSecond')
})
