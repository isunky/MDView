import { expect, it } from 'vitest'
import { readTableRows, tableToExcelHtml, tableToTsv } from './tableClipboard'

it('preserves column positions and extracts visible cell content', () => {
  const table = document.createElement('table')
  table.innerHTML = '<tr><th rowspan="2">A</th><th colspan="2">B</th></tr><tr><td><b>x</b><br>y</td><td><img alt="z"></td></tr>'
  expect(readTableRows(table)).toEqual([['A', 'B', ''], ['', 'x\ny', 'z']])
})

it('quotes TSV fields and keeps formulas inert without changing negative numbers', () => {
  expect(tableToTsv([['a\tb', 'x\n"y"'], ['-1.5', '=1+1']]))
    .toBe('"a\tb"\t"x\n""y"""\r\n-1.5\t\'=1+1')
})

it('copies basic Excel styling without carrying over source attributes or controls', () => {
  const table = document.createElement('table')
  table.innerHTML = '<tr><th colspan="2" style="text-align:right;background:red">Title</th></tr>'
    + '<tr><td><strong data-test="x">Bold</strong> <em>Italic</em><button>Copy</button></td>'
    + '<td><a href="https://example.com">=1+1</a></td></tr>'

  const output = document.createElement('div')
  output.innerHTML = tableToExcelHtml(table)
  const header = output.querySelector('th')!
  expect(header.colSpan).toBe(2)
  expect(header.style.textAlign).toBe('right')
  expect(header.style.backgroundColor).toBe('rgb(232, 237, 242)')
  expect(output.querySelector('table')?.getAttribute('border')).toBe('1')
  expect(output.querySelector('colgroup, [width]')).toBeNull()
  for (const cell of output.querySelectorAll<HTMLTableCellElement>('th, td')) {
    expect(cell.style.width).toBe('')
    for (const side of ['top', 'right', 'bottom', 'left']) {
      expect(cell.getAttribute('style')).toContain(`border-${side}: 0.75pt solid`)
    }
  }
  expect(output.querySelector('strong')?.outerHTML).toBe('<strong>Bold</strong>')
  expect(output.querySelector('em')?.textContent).toBe('Italic')
  expect(output.querySelector('button, a')).toBeNull()
  expect(output.querySelector('td:last-child')?.textContent).toBe("'=1+1")
})
