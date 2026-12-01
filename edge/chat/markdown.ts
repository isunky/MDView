import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import type { RootContent } from 'mdast'
import { createMarkdownSuggestedFilename } from '../../src/domain/markdownFilename'

export type CapturedPart = {seq:number;label:string;html:string}
const imageType = /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i

export function toChatDocument(parts: CapturedPart[]) {
  const converter = new TurndownService({headingStyle:'atx',codeBlockStyle:'fenced',bulletListMarker:'-'})
  converter.use(gfm)
  converter.addRule('tableCell',{
    filter:['td','th'],replacement:(text,node)=>
      (node.previousElementSibling?' ':'| ')+text.trim().replace(/\n+/g,'<br>').replace(/(?<!\\)\|/g,'\\|')+' |',
  })
  const assets = new Map<string,string>()
  converter.addRule('capturedImage',{
    filter:'img', replacement:(_,node)=>{
      const src=node.getAttribute('src')??''
      const alt=(node.getAttribute('alt')??'').replace(/[[\]\\]/g,'\\$&')
      if(!imageType.test(src))return alt
      let id=assets.get(src)
      if(!id){id='mdview-image-'+(assets.size+1);assets.set(src,id)}
      return `![${alt}][${id}]`
    },
  })
  converter.addRule('formula',{
    filter:n=>n.hasAttribute('data-tex'), replacement:(_,n)=>n.getAttribute('data-tex')==='block'
      ? '\n\n$$\n'+n.textContent+'\n$$\n\n' : '$'+n.textContent+'$',
  })
  const groups=new Map<number,{label:string;body:HTMLElement}>()
  for(const part of parts){
    let group=groups.get(part.seq)
    if(!group){group={label:part.label,body:document.createElement('div')};groups.set(part.seq,group)}
    const template=document.createElement('template');template.innerHTML=part.html
    group.body.append(template.content)
  }
  const sections=[...groups.values()]
  let heading=''
  const chunks=sections.map(({label,body})=>{
    heading ||= body.querySelector('h1,h2,h3')?.textContent?.trim()??''
    // GFM needs a header row. Preserve headerless data rows instead of keeping raw HTML.
    for(const table of body.querySelectorAll('table')){
      const first=table.rows[0]
      if(!first){table.remove();continue}
      if(!first.querySelector('th')){
        const row=table.createTHead().insertRow()
        for(let i=0;i<first.cells.length;i++)row.append(document.createElement('th'))
      }
    }
    const md=converter.turndown(body)
    return sections.length>1?'## '+label+'\n\n'+md:md
  })
  const body=chunks.join('\n\n---\n\n')
  const definitions=[...assets].map(([url,id])=>`[${id}]: <${url}>`)
  return {title:createMarkdownSuggestedFilename(heading||body),content:[body,...definitions].join('\n\n')+'\n'}
}

export async function markdownDownload(content:string,title:string) {
  const tree=unified().use(remarkParse).parse(content)
  const used=new Set<string>()
  function visit(n:RootContent) {
    if(n.type==='imageReference'||n.type==='linkReference')used.add(n.identifier)
    if('children' in n)n.children.forEach(visit)
  }
  tree.children.forEach(visit)
  const assets:{path:string;url:string}[]=[]
  let markdown=content
  for(const n of [...tree.children].reverse()){
    if(n.type!=='definition'||!/^mdview-image-\d+$/.test(n.identifier)||!n.position)continue
    const type=imageType.exec(n.url)?.[1]
    if(!type)continue
    const path='assets/'+n.identifier+'.'+(type==='svg+xml'?'svg':type)
    const keep=used.has(n.identifier)
    if(keep)assets.push({path,url:n.url})
    markdown=markdown.slice(0,n.position.start.offset)+(keep?`[${n.identifier}]: ${path}`:'')+markdown.slice(n.position.end.offset)
  }
  if(!assets.length)return {name:title,blob:new Blob([markdown],{type:'text/markdown;charset=utf-8'})}
  const {default:Zip}=await import('jszip')
  const zip=new Zip();zip.file(title,markdown)
  for(const {path,url} of assets){
    const comma=url.indexOf(',')
    if(url.slice(0,comma).endsWith(';base64'))zip.file(path,url.slice(comma+1),{base64:true})
    else zip.file(path,decodeURIComponent(url.slice(comma+1)))
  }
  return {name:title.replace(/\.md$/i,'')+'.zip',blob:await zip.generateAsync({type:'blob',compression:'DEFLATE'})}
}
