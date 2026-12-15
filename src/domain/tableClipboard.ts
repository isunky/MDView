export function readTableRows(table: HTMLTableElement) {
  const rows: string[][] = []
  for (const [index, row] of Array.from(table.rows).entries()) {
    const values = rows[index] ??= []
    let column = 0
    for (const cell of row.cells) {
      while (values[column] !== undefined) column++
      const copy = cell.cloneNode(true) as HTMLElement
      copy.querySelectorAll('button, .katex-mathml').forEach(node => node.remove())
      copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'))
      copy.querySelectorAll('img').forEach(img => img.replaceWith(img.alt))
      for (let i = index; i < Math.min(table.rows.length, index + cell.rowSpan); i++) {
        const line = rows[i] ??= []
        for (let j = 0; j < cell.colSpan; j++) line[column + j] = ''
      }
      values[column] = copy.textContent.trim()
      column += cell.colSpan
    }
  }
  return rows
}

function excelText(value: string) {
  // Keep signed numbers numeric, but never paste untrusted Markdown as a formula.
  return /^\s*[=+@-]/.test(value) && !/^[+-]\d+(?:\.\d+)?$/.test(value) ? "'" + value : value
}

function excelCell(value: string) {
  value = excelText(value)
  return /["\t\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
}

export function tableToTsv(rows: string[][]) {
  return rows.map(row => row.map(excelCell).join('\t')).join('\r\n')
}

const inlineTags = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'del', 'code', 'sub', 'sup', 'br'])
const cellBorders = ['top', 'right', 'bottom', 'left']
  .map(side => `border-${side}: 0.75pt solid #89939d`).join('; ')

function copyCellContent(source: Node, target: HTMLElement) {
  for (const child of source.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      target.append(child.textContent ?? '')
    } else if (child instanceof HTMLElement) {
      if (child.matches('button, .katex-mathml, script, style')) continue
      if (child instanceof HTMLImageElement) {
        target.append(child.alt)
        continue
      }
      const tag = child.localName
      if (inlineTags.has(tag)) {
        const formatted = document.createElement(tag)
        copyCellContent(child, formatted)
        target.append(formatted)
      } else {
        copyCellContent(child, target)
      }
    }
  }
}

export function tableToExcelHtml(source: HTMLTableElement) {
  const table = document.createElement('table')
  table.setAttribute('border', '1')
  table.setAttribute('cellspacing', '0')
  table.style.borderCollapse = 'collapse'
  for (const row of source.rows) {
    const targetRow = table.insertRow()
    for (const cell of row.cells) {
      const header = cell.localName === 'th'
      const target = document.createElement(header ? 'th' : 'td')
      target.style.cssText = 'padding: 4px 8px; color: #202830'
      if (header) {
        target.style.backgroundColor = '#e8edf2'
        target.style.fontWeight = 'bold'
      }
      const align = cell.style.textAlign || cell.getAttribute('align')
      if (align === 'left' || align === 'center' || align === 'right') target.style.textAlign = align
      // Keep the four edges explicit in the clipboard HTML instead of a CSS shorthand.
      target.setAttribute('style', `${target.style.cssText} ${cellBorders}`)
      if (cell.colSpan > 1) target.colSpan = cell.colSpan
      if (cell.rowSpan > 1) target.rowSpan = cell.rowSpan
      copyCellContent(cell, target)
      const value = target.textContent.trim()
      if (excelText(value) !== value) target.prepend("'")
      targetRow.append(target)
    }
  }
  return table.outerHTML
}
