import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent, type Ref } from 'react'
import { CircleAlert, Info, Lightbulb, OctagonAlert, TriangleAlert } from 'lucide-react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { remarkCjkStrong } from '../../domain/remarkCjkStrong'
import { defaultGithubAlertTitles, getGithubAlertKind, githubAlerts, remarkGithubAlerts } from '../../domain/githubAlerts'
import './highlightThemes.css'
import { resolveLocalMarkdownResource, resolveSameDocumentHeading } from '../../domain/localMarkdownResources'
import { markdownSanitizeSchema, rehypeFootnoteLinks, rehypeSafeHeadingIds, rehypeSourcePositions, rehypeWindowsFileUrls } from '../../domain/markdownSanitize'
import { createSearchHighlightPlugin } from '../../domain/previewSearchHighlight'
import { findPreviewSearchRanges, supportsSearchHighlights } from '../../domain/previewSearchRanges'
import type { EffectiveReadingTheme } from '../../domain/readingPreferences'
import { isExternalWebUrl, openExternalLink, type OpenExternalLink } from '../../platform/externalLinks'
import type { FileAccess } from '../../platform/fileAccess'
import { CodeBlock } from './CodeBlock'
import { LocalMarkdownImage } from './LocalMarkdownImage'
import { MermaidDiagram } from './MermaidDiagram'
import { MediaPreviewDialog } from './MediaPreviewDialog'
import { FootnotePreview, type OpenFootnote } from './FootnotePreview'
import { PreviewContextMenu } from './PreviewContextMenu'
import { runPreviewShortcut, type PreviewAction, type PreviewClipboardFormat } from './previewActions'
import { getPreviewSelection } from '../../domain/previewSelection'
import type { PreviewImageTarget } from '../../domain/previewImageFragment'
import { readPreviewMedia, type PreviewMedia } from './previewMedia'
import {
  ColorValuePreview,
  getCodeBlockMetadata,
  getMermaidChart,
  getReactNodeText,
  isHexColorValue,
  renderColorPreviews,
} from './previewRenderers'
import { Maximize2 } from 'lucide-react'
import { readTableRows } from '../../domain/tableClipboard'
import { TableViewer } from './TableViewer'
import { previewSourceOffset } from './previewSourceOffset'
import type { MarkdownPreviewLabels } from './previewTypes'
import { containsMarkdownMath } from '../../domain/markdownMath'
import type { PluggableList } from 'unified'
import type { Element as HastElement } from 'hast'
import { foldedChapterContent, rehypeChapterHeadings, revealChapterEvent, revealPreviewChapter, visitChapterBlocks } from '../../domain/previewChapterFolds'
import { ChapterFoldButton } from './ChapterFoldButton'
import { ChapterFoldContext } from './chapterFoldContext'

type MathPlugins = {
  remarkMath: typeof import('remark-math').default
  rehypeKatex: typeof import('rehype-katex').default
}

type MarkdownRendererComponents = NonNullable<ComponentProps<typeof ReactMarkdown>['components']>
const alertIcons = { note: Info, tip: Lightbulb, important: CircleAlert, warning: TriangleAlert, caution: OctagonAlert }
const noFolds: ReadonlySet<string> = new Set()

function chapterHeading(Tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', labels: MarkdownPreviewLabels) {
  return function ChapterHeading({ node, children, ...props }: ComponentProps<'h1'> & { node?: HastElement }) {
    const key = node?.properties.dataMdviewChapter
    const titleId = useId()
    if (typeof key !== 'string') return <Tag {...props}>{children}</Tag>
    return <Tag {...props} aria-labelledby={titleId}>
      <span id={titleId} data-mdview-chapter-title>{children}</span>
      <ChapterFoldButton chapter={key} title={getReactNodeText(children).trim()}
        collapse={labels.collapseChapter} expand={labels.expandChapter} />
    </Tag>
  }
}

function applyChapterFolds(article: HTMLElement, folded: ReadonlySet<string>) {
  if (!folded.size) {
    article.querySelectorAll(foldedChapterContent).forEach(block => block.removeAttribute('data-mdview-fold-hidden'))
    return
  }
  visitChapterBlocks(article, (block, parents) => {
    block.toggleAttribute('data-mdview-fold-hidden', parents.some(({ key }) => key !== undefined && folded.has(key)))
  })
}

type MarkdownBodyProps = {
  components: MarkdownRendererComponents
  content: string
  rehypePlugins: PluggableList
  remarkPlugins: PluggableList
  remarkRehypeOptions: ComponentProps<typeof ReactMarkdown>['remarkRehypeOptions']
}

let mathPluginsPromise: Promise<MathPlugins> | null = null

const MarkdownBody = memo(function MarkdownBody({
  components,
  content,
  rehypePlugins,
  remarkPlugins,
  remarkRehypeOptions,
}: MarkdownBodyProps) {
  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      remarkRehypeOptions={remarkRehypeOptions}
      rehypePlugins={rehypePlugins}
      urlTransform={transformMarkdownUrl}
      components={components}
    >
      {content}
    </ReactMarkdown>
  )
})

function loadMathPlugins() {
  if (!mathPluginsPromise) {
    mathPluginsPromise = Promise.all([
      import('remark-math'),
      import('rehype-katex'),
    ]).then(([remarkModule, rehypeModule]) => {
      void import('katex/dist/katex.min.css').catch(() => undefined)
      return { remarkMath: remarkModule.default, rehypeKatex: rehypeModule.default }
    })
  }
  return mathPluginsPromise
}

type MarkdownPreviewProps = {
  content: string
  previewRef?: Ref<HTMLElement>
  sourcePath?: string | null
  documentKey?: string
  readLocalImageFile?: FileAccess['readLocalImageFile']
  onOpenMarkdownLink?: (path: string, headingId?: string) => void
  onFragmentJump?: () => void
  onOpenExternalLink?: OpenExternalLink
  onCopyImage?: (target: PreviewImageTarget) => void
  onExportSectionImage?: (target: PreviewImageTarget) => void
  onEditSource?: (offset: number) => void
  onCopyContent?: (selection: Range | null, format: PreviewClipboardFormat) => void
  isExportingImage?: boolean
  labels?: MarkdownPreviewLabels
  searchQuery?: string
  activeSearchIndex?: number
  onSearchMatchCountChange?: (count: number) => void
  theme?: EffectiveReadingTheme
}

export type { MarkdownPreviewLabels } from './previewTypes'

export const MarkdownPreview = memo(function MarkdownPreview({
  content,
  previewRef,
  sourcePath,
  documentKey,
  readLocalImageFile,
  onOpenMarkdownLink,
  onFragmentJump,
  onOpenExternalLink = openExternalLink,
  onCopyImage,
  onExportSectionImage,
  onEditSource,
  onCopyContent,
  isExportingImage,
  labels = defaultPreviewLabels,
  searchQuery = '',
  activeSearchIndex = 0,
  onSearchMatchCountChange,
  theme = 'light',
}: MarkdownPreviewProps) {
  const articleRef = useRef<HTMLElement | null>(null)
  const foldDocument = documentKey ?? sourcePath
  const [foldState, setFoldState] = useState<{ document: typeof foldDocument; keys: ReadonlySet<string> }>({ document: foldDocument, keys: noFolds })
  const folded = foldState.document === foldDocument ? foldState.keys : noFolds
  const toggleChapter = useCallback((key: string) => {
    setFoldState(previous => {
      const keys = new Set(previous.document === foldDocument ? previous.keys : noFolds)
      if (keys.has(key)) keys.delete(key)
      else keys.add(key)
      return { document: foldDocument, keys }
    })
  }, [foldDocument])
  const foldControls = useMemo(() => ({ folded, toggle: toggleChapter }), [folded, toggleChapter])
  const searchMatchesRef = useRef<HTMLElement[]>([])
  const activeSearchMatchRef = useRef<HTMLElement | null>(null)
  const searchRangesRef = useRef<Range[]>([])
  const nativeSearchHighlights = supportsSearchHighlights()
  const [mathPlugins, setMathPlugins] = useState<MathPlugins | null>(null)
  const context = useMemo(() => ({ content, sourcePath }), [content, sourcePath])
  const [previewMenu, setPreviewMenu] = useState<{
    x: number; y: number; offset?: number; target: PreviewImageTarget; opener: HTMLElement; context: typeof context
  } | null>(null)
  const canOpenPreviewMenu = Boolean(onEditSource || onCopyContent || ((onCopyImage || onExportSectionImage) && !isExportingImage))
  const activePreviewMenu = previewMenu?.context === context && canOpenPreviewMenu ? previewMenu : null
  const closePreviewMenu = useCallback((restoreFocus = false) => {
    setPreviewMenu(null)
    if (restoreFocus) activePreviewMenu?.opener.focus({ preventScroll: true })
  }, [activePreviewMenu])
  function getPreviewTarget(article: HTMLElement, element: EventTarget, y?: number): PreviewImageTarget {
    let block = element instanceof Element ? element : null
    while (block && block !== article && block.parentElement !== article) block = block.parentElement
    return { selection: getPreviewSelection(article)?.cloneRange() ?? null, block: block === article ? null : block, clientY: y }
  }
  function openPreviewMenu(article: HTMLElement, element: EventTarget, x: number, y: number, opener: HTMLElement) {
    const offset = onEditSource && previewSourceOffset(element, content, x, y)
    setPreviewMenu({ x, y, offset, opener, context, target: getPreviewTarget(article, element, y) })
  }
  function getPreviewActions(target: PreviewImageTarget, startAction?: () => void, offset?: number) {
    const actions: PreviewAction[] = []
    if (onCopyContent) {
      actions.push(
        { id: 'formatted', label: labels.copyFormatted, run: () => { startAction?.(); onCopyContent(target.selection, 'formatted') } },
        { id: 'plain', label: labels.copyPlain, run: () => { startAction?.(); onCopyContent(target.selection, 'plain') } },
      )
    }
    if (onCopyImage) actions.push({
      id: 'copyImage', label: labels.copyImage, disabled: isExportingImage,
      run: () => { startAction?.(); onCopyImage(target) },
    })
    if (onExportSectionImage) actions.push({
      id: 'image', label: labels.exportLongImage, disabled: isExportingImage,
      run: () => { startAction?.(); onExportSectionImage(target) },
    })
    if (onEditSource && offset !== undefined) actions.push({
      id: 'edit', label: labels.editHere,
      run: () => { closePreviewMenu(); onEditSource(offset) },
    })
    return actions
  }
  const [tableView, setTableView] = useState<{ rows: string[][]; headers: number; sourceTable: HTMLTableElement; context: typeof context } | null>(null)
  const contextRef = useRef(context)
  useLayoutEffect(() => { contextRef.current = context }, [context])
  const footnoteInstanceId = useId().replace(/[^\w-]/g, '')
  const footnoteDialogId = `mdview-footnote-preview-${footnoteInstanceId}`
  const remarkRehypeOptions = useMemo(() => ({
    clobberPrefix: `mdview-note-${footnoteInstanceId}-`,
    footnoteLabel: labels.footnoteSection,
    footnoteBackLabel: (index: number, occurrence: number) => labels.footnoteReturn(index + 1, occurrence),
  }), [footnoteInstanceId, labels])
  const [openFootnote, setOpenFootnote] = useState<(OpenFootnote & { context: typeof context }) | null>(null)
  const activeFootnote = openFootnote?.context === context ? openFootnote : null
  const closeFootnote = useCallback((restoreFocus: boolean) => {
    setOpenFootnote(null)
    if (restoreFocus) activeFootnote?.trigger.focus({ preventScroll: true })
  }, [activeFootnote])
  const findFragmentTarget = useCallback((href: string | undefined) => {
    const fragment = resolveSameDocumentHeading(href)
    const article = articleRef.current
    const target = fragment && article?.ownerDocument.getElementById(fragment)
    return target && article?.contains(target) ? target : null
  }, [])
  const navigatePreviewLink = useCallback((event: MouseEvent<HTMLElement>, href: string | undefined, focusTarget = false) => {
    if (resolveSameDocumentHeading(href)) {
      event.preventDefault()
      const target = findFragmentTarget(href)
      if (target) onFragmentJump?.()
      revealPreviewChapter(target)
      if (focusTarget) target?.focus({ preventScroll: true })
      target?.scrollIntoView?.({ behavior: focusTarget ? 'instant' : 'smooth', block: 'start' })
      return
    }
    const resource = resolveLocalMarkdownResource(href, sourcePath)
    if (resource?.kind === 'markdown') {
      event.preventDefault()
      onOpenMarkdownLink?.(resource.path, resource.headingId)
      return
    }
    if (isExternalWebUrl(href)) {
      event.preventDefault()
      void Promise.resolve(onOpenExternalLink(href)).catch((error) => console.error('Failed to open external link', error))
    }
  }, [findFragmentTarget, onFragmentJump, onOpenExternalLink, onOpenMarkdownLink, sourcePath])
  const [gallery, setGallery] = useState<{ elements: HTMLElement[]; index: number; media: PreviewMedia; context: typeof context } | null>(null)
  const openMediaPreview = useCallback((element: HTMLElement) => {
    const article = articleRef.current
    if (!article) return
    const elements = Array.from(article.querySelectorAll<HTMLElement>('.markdown-image > img[src], .mermaid-diagram'))
      .filter(element => !element.closest(foldedChapterContent))
      .filter((item) => item.tagName === 'IMG' ? Boolean(item.getAttribute('src')) : Boolean(item.querySelector('svg')))
    const index = elements.indexOf(element)
    const media = readPreviewMedia(element, labels)
    if (index >= 0 && media) setGallery({ elements, index, media, context: contextRef.current })
  }, [labels])
  function navigateMedia(direction: -1 | 1) {
    setGallery((current) => {
      if (!current) return null
      const index = current.index + direction
      if (index < 0 || index >= current.elements.length) return current
      const media = readPreviewMedia(current.elements[index], labels)
      return media ? { ...current, index, media } : current
    })
  }
  const hasMath = useMemo(() => containsMarkdownMath(content), [content])
  const fallbackSearchQuery = nativeSearchHighlights ? '' : searchQuery
  const searchHighlightPlugin = useMemo(() => createSearchHighlightPlugin(fallbackSearchQuery), [fallbackSearchQuery])
  const setPreviewRef = useCallback((element: HTMLElement | null) => {
    articleRef.current = element
    assignRef(previewRef, element)
  }, [previewRef])

  useEffect(() => {
    if (!hasMath || mathPlugins) return
    let active = true
    void loadMathPlugins().then((plugins) => {
      if (active) setMathPlugins(plugins)
    }).catch(() => undefined)
    return () => { active = false }
  }, [hasMath, mathPlugins])

  const remarkPlugins = useMemo<PluggableList>(() => [
    remarkGfm, ...(mathPlugins ? [mathPlugins.remarkMath] : []), remarkGithubAlerts, remarkCjkStrong,
  ], [mathPlugins])
  const rehypePlugins = useMemo<PluggableList>(() => {
    const plugins: PluggableList = [
      rehypeRaw,
      rehypeWindowsFileUrls,
      [rehypeSanitize, markdownSanitizeSchema],
      rehypeFootnoteLinks,
      rehypeSourcePositions,
      rehypeSafeHeadingIds,
      rehypeChapterHeadings,
    ]
    if (mathPlugins) plugins.push([mathPlugins.rehypeKatex, { throwOnError: false, trust: false, output: 'htmlAndMathml' }])
    plugins.push(rehypeHighlight, searchHighlightPlugin)
    return plugins
  }, [mathPlugins, searchHighlightPlugin])

  const components = useMemo<MarkdownRendererComponents>(() => ({
    h1: chapterHeading('h1', labels),
    h2: chapterHeading('h2', labels),
    h3: chapterHeading('h3', labels),
    h4: chapterHeading('h4', labels),
    h5: chapterHeading('h5', labels),
    h6: chapterHeading('h6', labels),
    blockquote({ children, className, node, ...props }) {
      void node
      const kind = getGithubAlertKind(className)
      if (!kind) return <blockquote className={className} {...props}>{children}</blockquote>
      const Icon = alertIcons[kind]
      const { light, dark } = githubAlerts[kind]
      return <blockquote className={className} {...props}
        style={{ '--github-alert-light': light, '--github-alert-dark': dark } as CSSProperties}>
        <p className="github-alert-title"><Icon aria-hidden="true" /><strong>{labels.githubAlertTitles[kind]}</strong></p>
        {children}
      </blockquote>
    },
    pre({ children, node, ...props }) {
      const mermaidChart = getMermaidChart(children)
      if (mermaidChart) {
        return <MermaidDiagram chart={mermaidChart} labels={labels} sourceLine={node?.position?.start.line} theme={theme} onPreview={openMediaPreview} />
      }
      const metadata = getCodeBlockMetadata(children)
      return <CodeBlock code={metadata.code} language={metadata.language} labels={labels} {...props}>{children}</CodeBlock>
    },
    table({ children, node, ...props }) {
      void node
      return <div className="table-container">
        <button type="button" className="table-expand" aria-label={labels.viewTable} title={labels.viewTable}
          onClick={event => {
            const table = event.currentTarget.nextElementSibling?.querySelector('table')
            if (table) setTableView({ rows: readTableRows(table), headers: table.tHead?.rows.length ?? 0, sourceTable: table, context: contextRef.current })
          }}>
          <Maximize2 size={15} aria-hidden="true" />
        </button>
        <div className="table-scroll" role="region" tabIndex={0}><table {...props}>{children}</table></div>
      </div>
    },
    p({ children, node, ...props }) { void node; return <p {...props}>{renderColorPreviews(children)}</p> },
    li({ children, node, ...props }) { void node; return <li {...props}>{renderColorPreviews(children)}</li> },
    td({ children, node, ...props }) { void node; return <td {...props}>{renderColorPreviews(children)}</td> },
    th({ children, node, ...props }) { void node; return <th {...props}>{renderColorPreviews(children)}</th> },
    code({ children, className, node, ...props }) {
      void node
      const codeText = getReactNodeText(children)
      return <code className={className} {...props}>{!className && isHexColorValue(codeText) ? <ColorValuePreview value={codeText} /> : children}</code>
    },
    a({ href, children, node, ...props }) {
      const isFootnote = node?.properties.dataFootnoteRef != null
      function handleClick(event: MouseEvent<HTMLAnchorElement>) {
        if (isFootnote) {
          const target = findFragmentTarget(href)
          if (target?.matches('.footnotes li')) {
            event.preventDefault()
            const trigger = event.currentTarget
            const number = trigger.textContent?.trim() || ''
            setOpenFootnote((current) => current?.trigger === trigger && current.context === contextRef.current
              ? null : { trigger, target, number, context: contextRef.current })
            return
          }
        }
        navigatePreviewLink(event, href, node?.properties.dataFootnoteBackref != null)
      }
      const external = isExternalWebUrl(href)
      return <a href={href} onClick={handleClick} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}
        {...props}
        aria-label={isFootnote ? labels.footnoteTitle(getReactNodeText(children).trim()) : props['aria-label']}
        aria-haspopup={isFootnote ? 'dialog' : undefined}
        aria-expanded={isFootnote ? false : undefined}>{children}</a>
    },
    img({ src, alt, node, ...props }) {
      void node
      return <LocalMarkdownImage src={src} alt={alt} sourcePath={sourcePath} readLocalImageFile={readLocalImageFile} onPreview={openMediaPreview} {...props} />
    },
  }), [findFragmentTarget, labels, navigatePreviewLink, openMediaPreview, readLocalImageFile, sourcePath, theme])

  useLayoutEffect(() => {
    const article = articleRef.current
    if (!article) return
    // Keep the top-level blocks in place so scroll anchors and section export keep their source structure.
    applyChapterFolds(article, folded)
    function reveal(event: Event) {
      const target = event.target
      if (!(target instanceof Element) || !article?.contains(target)) return
      const keys = new Set(folded)
      visitChapterBlocks(article, (block, parents) => {
        if (block.contains(target)) for (const { key } of parents) {
          if (key !== undefined) keys.delete(key)
        }
      })
      if (keys.size === folded.size) return
      // Reveal synchronously before the caller measures or scrolls to the target.
      applyChapterFolds(article, keys)
      setFoldState({ document: foldDocument, keys })
    }
    article.addEventListener(revealChapterEvent, reveal)
    return () => article.removeEventListener(revealChapterEvent, reveal)
  }, [components, content, foldDocument, folded, rehypePlugins, remarkPlugins])

  useLayoutEffect(() => {
    if (!activeFootnote) return
    const { trigger } = activeFootnote
    trigger.setAttribute('aria-expanded', 'true')
    trigger.setAttribute('aria-controls', footnoteDialogId)
    return () => {
      trigger.setAttribute('aria-expanded', 'false')
      trigger.removeAttribute('aria-controls')
    }
  }, [activeFootnote, footnoteDialogId])

  useEffect(() => {
    const article = articleRef.current
    if (nativeSearchHighlights) {
      const ranges = article ? findPreviewSearchRanges(article, searchQuery) : []
      searchRangesRef.current = ranges
      const highlight = new Highlight()
      for (const range of ranges) highlight.add(range)
      CSS.highlights.set('mdview-search', highlight)
      onSearchMatchCountChange?.(ranges.length)
      return () => {
        if (CSS.highlights.get('mdview-search') === highlight) CSS.highlights.delete('mdview-search')
      }
    }
    if (!article) {
      onSearchMatchCountChange?.(0)
      return
    }
    if (!searchQuery) {
      searchMatchesRef.current = []
      onSearchMatchCountChange?.(0)
      return
    }
    const matches = Array.from(article.querySelectorAll<HTMLElement>('[data-mdview-search-match]'))
    searchMatchesRef.current = matches
    onSearchMatchCountChange?.(matches.length)
  }, [components, content, nativeSearchHighlights, onSearchMatchCountChange, rehypePlugins, remarkPlugins, searchQuery])

  useEffect(() => {
    if (nativeSearchHighlights) {
      const current = searchRangesRef.current[activeSearchIndex]
      const highlight = new Highlight()
      highlight.priority = 1
      if (current) {
        highlight.add(current)
        const target = current.startContainer.parentElement
        revealPreviewChapter(target)
        target?.scrollIntoView?.({ block: 'center', behavior: 'auto' })
      }
      CSS.highlights.set('mdview-search-active', highlight)
      return () => {
        if (CSS.highlights.get('mdview-search-active') === highlight) CSS.highlights.delete('mdview-search-active')
      }
    }
    activeSearchMatchRef.current?.classList.remove('search-match-active')
    const current = searchMatchesRef.current[activeSearchIndex]
    activeSearchMatchRef.current = current ?? null
    if (!current) return
    current.classList.add('search-match-active')
    revealPreviewChapter(current)
    current.scrollIntoView?.({ block: 'center', behavior: 'auto' })
  }, [activeSearchIndex, components, content, nativeSearchHighlights, rehypePlugins, remarkPlugins, searchQuery])

  return (
    <><article className="markdown-preview" aria-label="Markdown preview" ref={setPreviewRef} tabIndex={canOpenPreviewMenu ? 0 : undefined}
      onDoubleClick={(event) => {
        if (!onEditSource || event.defaultPrevented || event.button !== 0 || event.shiftKey
          || event.ctrlKey || event.altKey || event.metaKey) return
        const offset = previewSourceOffset(event.target, content, event.clientX, event.clientY)
        if (offset !== undefined) {
          event.preventDefault()
          onEditSource(offset)
        }
      }}
      onContextMenu={(event) => {
        if (!canOpenPreviewMenu || event.shiftKey) return
        event.preventDefault()
        const article = event.currentTarget
        openPreviewMenu(article, event.target, event.clientX, event.clientY, article)
      }}
      onKeyDown={(event) => {
        if (!canOpenPreviewMenu || event.defaultPrevented) return
        if (event.ctrlKey || event.metaKey) {
          const target = getPreviewTarget(event.currentTarget, event.target)
          const actions = getPreviewActions(target)
          if (runPreviewShortcut(event, target.selection ? actions : actions.filter(({ id }) => id !== 'formatted'))) return
        }
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
        event.preventDefault()
        const opener = event.target instanceof HTMLElement ? event.target : event.currentTarget
        const bounds = opener.getBoundingClientRect()
        openPreviewMenu(event.currentTarget, opener, bounds.left, Math.max(8, bounds.top + 24), opener)
      }}>
      <ChapterFoldContext.Provider value={foldControls}>
        <MarkdownBody
          components={components}
          content={content}
          rehypePlugins={rehypePlugins}
          remarkPlugins={remarkPlugins}
          remarkRehypeOptions={remarkRehypeOptions}
        />
      </ChapterFoldContext.Provider>
    </article>
      {tableView?.context === context && <TableViewer rows={tableView.rows} headers={tableView.headers} sourceTable={tableView.sourceTable}
        labels={labels} onClose={() => setTableView(null)} />}
      {activePreviewMenu ? <PreviewContextMenu x={activePreviewMenu.x} y={activePreviewMenu.y}
        label={labels.previewContextMenu} onClose={closePreviewMenu}
        actions={getPreviewActions(activePreviewMenu.target, () => closePreviewMenu(true), activePreviewMenu.offset)} /> : null}
      {activeFootnote ? <FootnotePreview note={activeFootnote} id={footnoteDialogId}
        title={labels.footnoteTitle(activeFootnote.number)} jumpLabel={labels.footnoteJump} closeLabel={labels.footnoteClose}
        onClose={closeFootnote} onLink={(event, href) => {
          closeFootnote(true)
          navigatePreviewLink(event, href)
        }} onJump={() => {
          onFragmentJump?.()
          closeFootnote(false)
          activeFootnote.target.tabIndex = -1
          activeFootnote.target.focus({ preventScroll: true })
          activeFootnote.target.scrollIntoView?.({ block: 'start' })
        }} /> : null}
      {gallery?.context === context ? <MediaPreviewDialog {...gallery.media} labels={labels} onClose={() => setGallery(null)}
        navigation={{ index: gallery.index, total: gallery.elements.length, onNavigate: navigateMedia }} /> : null}
    </>
  )
})

function assignRef(ref: Ref<HTMLElement> | undefined, element: HTMLElement | null) {
  if (typeof ref === 'function') ref(element)
  else if (ref) ref.current = element
}

function transformMarkdownUrl(url: string, key: string): string {
  if (/^file:\/\//i.test(url)) return url
  if (key === 'src' && /^data:image\/(?:avif|bmp|gif|jpe?g|png|svg\+xml|webp);/i.test(url)) return url
  return defaultUrlTransform(url)
}

const defaultPreviewLabels: MarkdownPreviewLabels = {
  previewContextMenu: 'Preview actions',
  copyFormatted: 'Copy (formatted)',
  copyPlain: 'Copy (plain text)',
  copyImage: 'Copy as image',
  exportLongImage: 'Export long image',
  editHere: 'Edit here',
  githubAlertTitles: defaultGithubAlertTitles,
  footnoteSection: 'Footnotes',
  footnoteTitle: (number) => `Footnote ${number}`,
  footnoteJump: 'Jump to footnote',
  footnoteClose: 'Close footnote preview',
  footnoteReturn: (number, occurrence) => `Back to reference ${number}${occurrence > 1 ? `-${occurrence}` : ''}`,
  copyCode: 'Copy',
  wrapCode: 'Wrap code lines',
  copiedCode: 'Copied',
  collapseChapter: (title) => `Collapse chapter: ${title}`,
  expandChapter: (title) => `Expand chapter: ${title}`,
  viewTable: 'View table', copyExcel: 'Copy to Excel', closeTable: 'Close table', tableCopyFailed: 'Copy failed',
  plainCodeBlock: 'Code block',
  codeBlock: (language) => `${language} code block`,
  mermaidDiagram: 'Mermaid diagram',
  mermaidLoading: 'Rendering Mermaid diagram...',
  mermaidError: 'Mermaid render failed',
  openMermaidPreview: 'Double-click to preview diagram',
  closeMermaidPreview: 'Close diagram preview',
  previewZoomIn: 'Zoom in',
  previewZoomOut: 'Zoom out',
  previewReset: 'Fit to window',
  previewInteractionHint: 'Scroll to zoom · Drag to move · Esc to close',
  previewPrevious: 'Previous image or diagram',
  previewNext: 'Next image or diagram',
  previewPosition: (current: number, total: number) => `${current} / ${total}`,
  previewSave: 'Save image',
  previewSaving: 'Saving image…',
  previewSaved: 'Image saved',
  previewSaveCanceled: 'Save canceled',
  previewSaveFailed: 'Unable to save image. Please try again.',
  previewReadFailed: 'Unable to read the image. Reopen the preview and try again.',
  previewRenderFailed: 'Unable to convert the diagram to PNG. Please try again.',
  previewWriteFailed: 'Unable to save the file. Check the save location and permissions.',
  imagePreview: 'Image preview',
  closeImagePreview: 'Close image preview',
  imagePreviewAlt: (alt) => `${alt} preview`,
}
