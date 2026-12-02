import type { Root } from 'mdast'
import type { Plugin } from 'unified'

export const githubAlerts = {
  note: { title: 'Note', light: '#0969da', dark: '#79b8ff' },
  tip: { title: 'Tip', light: '#1a7f37', dark: '#63d889' },
  important: { title: 'Important', light: '#8250df', dark: '#c4a6ff' },
  warning: { title: 'Warning', light: '#8a5b00', dark: '#ecc66c' },
  caution: { title: 'Caution', light: '#b42332', dark: '#ff929b' },
}

export type GithubAlertKind = keyof typeof githubAlerts
export type GithubAlertTitles = Record<GithubAlertKind, string>

export const defaultGithubAlertTitles = Object.fromEntries(
  Object.entries(githubAlerts).map(([kind, alert]) => [kind, alert.title]),
) as GithubAlertTitles

export const githubAlertClass = /^github-alert-(note|tip|important|warning|caution)$/

export function getGithubAlertKind(classes: unknown): GithubAlertKind | undefined {
  const tokens = typeof classes === 'string' ? classes.split(/\s+/) : Array.isArray(classes) ? classes : []
  for (const token of tokens) {
    const match = typeof token === 'string' ? githubAlertClass.exec(token) : null
    if (match) return match[1] as GithubAlertKind
  }
}

export const remarkGithubAlerts: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file)
  const marker = /\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\r\n?|\n|$)/iy
  // GitHub only recognizes alerts at the document level, not inside lists or quotes.
  for (const node of tree.children) {
    if (node.type !== 'blockquote') continue
    const paragraph = node.children[0]
    if (paragraph?.type !== 'paragraph') continue
    const [first, ...rest] = paragraph.children
    if (first?.type !== 'text' || first.position?.start.offset === undefined) continue
    marker.lastIndex = first.position.start.offset
    const match = marker.exec(source)
    if (!match) continue

    const kind = match[1].toLowerCase() as GithubAlertKind
    const value = first.value.slice(match[1].length + 3).replace(/^[ \t]*(?:\r\n?|\n|$)/, '')
    if (value) {
      const end = first.position.end.offset
      const start = end === undefined ? undefined : end - value.length
      const position = start !== undefined && source.slice(start, end) === value
        ? { start: { line: first.position.start.line + 1, column: start - marker.lastIndex + 1, offset: start }, end: first.position.end }
        : undefined
      paragraph.children = [{ ...first, value, position }, ...rest]
    } else {
      paragraph.children = rest[0]?.type === 'break' ? rest.slice(1) : rest
    }
    if (paragraph.children.length === 0) node.children.shift()
    node.data = { ...node.data, hProperties: { className: ['github-alert', `github-alert-${kind}`] } }
  }
}
