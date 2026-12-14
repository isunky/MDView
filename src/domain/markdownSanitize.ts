import type { Element, Nodes, Root } from 'hast'
import type { Schema } from 'hast-util-sanitize'
import { createHeadingIdCounts, createUniqueHeadingId } from './markdownOutline'
import { githubAlertClass } from './githubAlerts'

const safeTagNames = [
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'dd',
  'del',
  'details',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'input',
  'ins',
  'kbd',
  'li',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'samp',
  'section',
  'span',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
  'var',
]

const footnoteIdPattern = /^mdview-note-[\w-]+-fn(?:ref)?-.+$/
const footnoteIdPrefix = 'user-content-'

export const markdownSanitizeSchema: Schema = {
  allowComments: false,
  allowDoctypes: false,
  tagNames: safeTagNames,
  clobberPrefix: footnoteIdPrefix,
  attributes: {
    '*': ['align', 'dir', 'lang', 'title'],
    a: ['href', 'title', 'ariaLabel', ['id', footnoteIdPattern], 'dataFootnoteRef', 'dataFootnoteBackref'],
    blockquote: ['cite', ['className', 'github-alert', githubAlertClass]],
    code: [['className', /^language-[A-Za-z0-9_-]+$/, 'math-inline', 'math-display']],
    details: ['open'],
    img: ['src', 'alt', 'title', 'width', 'height', 'align'],
    input: [
      ['type', 'checkbox'],
      ['disabled', true],
      'checked',
    ],
    li: [['className', 'task-list-item'], ['id', footnoteIdPattern]],
    ol: ['start', ['className', 'contains-task-list']],
    section: ['dataFootnotes', ['className', 'footnotes']],
    td: ['align', 'colSpan', 'rowSpan', 'headers'],
    th: ['align', 'colSpan', 'rowSpan', 'headers', 'scope'],
    ul: [['className', 'contains-task-list']],
  },
  protocols: {
    cite: ['http', 'https'],
    href: ['http', 'https', 'file'],
    src: ['https', 'file', 'data'],
  },
  required: {
    input: {
      disabled: true,
      type: 'checkbox',
    },
  },
  strip: [
    'base',
    'embed',
    'form',
    'iframe',
    'link',
    'math',
    'meta',
    'object',
    'script',
    'style',
    'svg',
    'template',
  ],
}

export function rehypeFootnoteLinks() {
  return function transform(tree: Root) {
    visitHastNode(tree, (element) => {
      if (element.tagName !== 'a') return
      const { href, dataFootnoteRef, dataFootnoteBackref } = element.properties
      if (dataFootnoteRef == null && dataFootnoteBackref == null) return
      if (typeof href !== 'string' || !href.startsWith('#') || !footnoteIdPattern.test(href.slice(1))) return
      // The sanitizer adds a clobber prefix to IDs, but leaves fragment links unchanged.
      element.properties.href = `#${encodeURIComponent(footnoteIdPrefix + href.slice(1))}`
    })
  }
}

export function rehypeWindowsFileUrls() {
  return function transform(tree: Root) {
    visitHastNode(tree, (element) => {
      const property = element.tagName === 'img' ? 'src' : element.tagName === 'a' ? 'href' : null
      if (!property) return

      const value = element.properties[property]
      if (typeof value !== 'string' || !/^[a-zA-Z]:[\\/]/.test(value)) return

      // Convert drive paths before sanitization treats the drive letter as a URL scheme.
      element.properties[property] = `file:///${value.replace(/\\/g, '/')}`
    })
  }
}

export function rehypeSafeHeadingIds() {
  return function transform(tree: Root) {
    const idCounts = createHeadingIdCounts()

    visitHastNode(tree, (element) => {
      const match = /^h([1-5])$/.exec(element.tagName)
      if (!match) {
        return
      }

      element.properties.id = createUniqueHeadingId(getHastText(element), idCounts)
    })
  }
}

const sourcePositionTags = new Set([
  'blockquote',
  'details',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'li',
  'ol',
  'p',
  'pre',
  'table',
  'ul',
])

export function rehypeSourcePositions() {
  return function transform(tree: Root) {
    visitHastNode(tree, (element) => {
      const { position, tagName } = element
      if (position?.start.offset != null && position.end.offset != null
        && /^(p|h[1-6]|li|td|th|blockquote|pre|strong|em|del|code)$/.test(tagName)) {
        element.properties.dataMdviewSourceRange = `${position.start.offset}:${position.end.offset}`
      }
      if (!sourcePositionTags.has(element.tagName)) {
        return
      }

      const startLine = element.position?.start.line
      const endLine = element.position?.end.line
      if (!startLine || !endLine) {
        return
      }

      element.properties.dataMdviewSourceStart = startLine
      element.properties.dataMdviewSourceEnd = endLine
    })
  }
}

function visitHastNode(node: Nodes, visitor: (element: Element) => void) {
  if (node.type === 'element') {
    visitor(node)
  }

  if ('children' in node) {
    node.children.forEach((child) => visitHastNode(child, visitor))
  }
}

function getHastText(node: Nodes): string {
  if (node.type === 'text') {
    return node.value
  }

  if ('children' in node) {
    return node.children.map(getHastText).join('')
  }

  return ''
}
