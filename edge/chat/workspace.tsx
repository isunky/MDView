import { useState } from 'react'
import { Download, FileText, Printer } from 'lucide-react'
import App from '../../src/App'
import { edgeFileAccess } from '../../src/edge/edgeFileAccess'
import { unsupportedAppUpdateClient } from '../../src/platform/unsupportedAppUpdates'
import { bootstrapReadingTheme } from '../../src/platform/readingTheme'
import { loadReadingPreferences, resolveEffectiveReadingTheme } from '../../src/domain/readingPreferences'
import { markdownDownload } from './markdown'
import '../../src/index.css'
import printStyles from './document-print.css?inline'

function download(name:string,blob:Blob){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob);link.download=name;link.click()
  window.setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const printLayout=(html:string)=>html.replace('</head>',()=>'<style>'+printStyles+'</style></head>')
const access={...edgeFileAccess,async printExportHtml(html:string,title:string){
  return edgeFileAccess.printExportHtml(printLayout(html),title)
},async exportHtmlFile(html:string,_path:string|null,title:string){
  const name=title.replace(/\.md$/i,'')+'.html'
  download(name,new Blob([printLayout(html)],{type:'text/html;charset=utf-8'}))
  return name
}}
const t=(key:string)=>chrome.i18n.getMessage('chat'+key)
function ShareActions({content,title,exportHtml,exportPdf,busy}:{
  content:string;title:string;exportHtml:()=>void;exportPdf:()=>void;busy:boolean
}){
  const [saving,setSaving]=useState(false),[error,setError]=useState('')
  async function save(){
    setSaving(true);setError('')
    try{const file=await markdownDownload(content,title);download(file.name,file.blob)}
    catch{setError(t('Failed'))}finally{setSaving(false)}
  }
  return <div className="chat-share-actions">
    <button disabled={busy} onClick={exportHtml}><FileText size={16}/>{t('Html')}</button>
    <button disabled={saving} onClick={()=>void save()}><Download size={16}/>Markdown</button>
    <button disabled={busy} onClick={exportPdf} title={t('Print')}><Printer size={16}/>PDF</button>
    {error&&<span role="alert">{error}</span>}
  </div>
}
bootstrapReadingTheme(loadReadingPreferences,(p,theme)=>resolveEffectiveReadingTheme(p.themeMode,theme))
export default function ChatWorkspace({initial}:{initial:{title:string;content:string}}){
  return <App initialDocument={initial} fileAccess={access} appUpdateClient={unsupportedAppUpdateClient}
    supportsAppUpdates={false} showDesktopDownload renderShareActions={props=><ShareActions {...props}/>}/>
}
