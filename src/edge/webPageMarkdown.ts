import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'

export function convertWebPageToMarkdown(html: string): string {
  const converter = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
  })
  converter.use(gfm)
  converter.addRule('figureCaption', {
    filter: 'figcaption',
    replacement: content => content.trim() ? '\n\n_' + content.trim().replace(/\s*\n\s*/g, ' ') + '_\n\n' : '',
  })
  converter.addRule('tableCell', {
    filter: ['td', 'th'],
    replacement: (value, cell) =>
      (cell.previousElementSibling ? ' ' : '| ') +
      value.trim().replace(/\n+/g, '<br>').replace(/(?<!\\)\|/g, '\\|') + ' |',
  })

  const body = new DOMParser().parseFromString(html, 'text/html').body
  for (const table of body.querySelectorAll('table')) {
    const first = table.rows[0]
    if (!first?.cells.length) {
      table.remove()
    } else if (!table.querySelector('[colspan],[rowspan]') && first.parentElement?.tagName !== 'THEAD' &&
        !Array.from(first.cells).every(cell => cell.tagName === 'TH')) {
      const header = table.createTHead().insertRow()
      for (let i = 0; i < first.cells.length; i++) {
        header.append(body.ownerDocument.createElement('th'))
      }
    }
  }
  converter.addRule('mergedTable', {
    filter: node => node.nodeName === 'TABLE' && Boolean(node.querySelector('[colspan],[rowspan]')),
    replacement: (_, node) => '\n\n' + (node as HTMLElement).outerHTML.replace(/[\r\n]+/g, ' ') + '\n\n',
  })
  return converter.turndown(body)
}
