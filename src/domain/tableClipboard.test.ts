import { expect, it } from 'vitest'
import { readTableRows, tableToTsv } from './tableClipboard'

it('preserves column positions and extracts visible cell content', () => {
  const table = document.createElement('table')
  table.innerHTML = '<tr><th rowspan="2">A</th><th colspan="2">B</th></tr><tr><td><b>x</b><br>y</td><td><img alt="z"></td></tr>'
  expect(readTableRows(table)).toEqual([['A', 'B', ''], ['', 'x\ny', 'z']])
})

it('quotes TSV fields and keeps formulas inert without changing negative numbers', () => {
  expect(tableToTsv([['a\tb', 'x\n"y"'], ['-1.5', '=1+1']]))
    .toBe('"a\tb"\t"x\n""y"""\r\n-1.5\t\'=1+1')
})
