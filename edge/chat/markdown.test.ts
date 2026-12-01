import { expect,it } from 'vitest'
import JSZip from 'jszip'
import { markdownDownload,toChatDocument } from './markdown'

it('preserves headings, fenced code, formulas and literal table pipes',()=>{
  const {content,title}=toChatDocument([{seq:1,label:'Answer',html:
    '<h1>Report</h1><pre><code class="language-js">const x = 1</code></pre><p><span data-tex="inline">x^2</span></p><table><tr><th>A</th></tr><tr><td>a|b</td></tr></table>'}])
  expect(title).toBe('Report.md')
  for(const text of ['# Report','```js','const x = 1','$x^2$','a\\|b'])expect(content).toContain(text)
})
it('downloads plain Markdown without unused image definitions',async()=>{
  const f=await markdownDownload('# New title\n\n[mdview-image-1]: <data:image/png;base64,AAAA>','Report.md')
  expect(f.name).toBe('Report.md')
  expect(await f.blob.text()).not.toContain('data:image')
})
it('packages the edited text and only referenced image assets',async()=>{
  const doc=toChatDocument([{seq:1,label:'Answer',html:'<h1>Report</h1><img alt="diagram" src="data:image/png;base64,AQID"><img alt="removed" src="data:image/png;base64,BAUG">'}])
  const file=await markdownDownload(doc.content.replace('![removed][mdview-image-2]','').replace('# Report','# Edited'),doc.title)
  const zip=await JSZip.loadAsync(await file.blob.arrayBuffer())
  expect(file.name).toBe('Report.zip')
  expect(await zip.file(doc.title)!.async('string')).toContain('# Edited')
  expect(await zip.file(doc.title)!.async('string')).not.toContain('data:image')
  expect(await zip.file('assets/mdview-image-1.png')!.async('uint8array')).toEqual(new Uint8Array([1,2,3]))
  expect(zip.file('assets/mdview-image-2.png')).toBeNull()
})
