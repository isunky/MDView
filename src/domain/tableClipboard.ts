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

function excelCell(value: string) {
  // Keep signed numbers numeric, but never paste untrusted Markdown as a formula.
  if (/^\s*[=+@-]/.test(value) && !/^[+-]\d+(?:\.\d+)?$/.test(value)) value = "'" + value
  return /["\t\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
}

export function tableToTsv(rows: string[][]) {
  return rows.map(row => row.map(excelCell).join('\t')).join('\r\n')
}
