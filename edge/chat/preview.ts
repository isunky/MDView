import { parts, range } from './store'
import { toChatDocument, type CapturedPart } from './markdown'
import './preview.css'

const t=(key:string)=>chrome.i18n.getMessage('chat'+key)
const root=document.querySelector<HTMLElement>('#root')!
const job=location.hash.slice(1)

async function load(){
  if(!/^\d+-[a-f0-9-]{36}$/.test(job))throw Error()
  const rows=await parts(store=>store.getAll(range(job)))
  if(rows.length<2)throw Error()
  const {warnings,url}=rows.pop() as {warnings:string[];url:string}
  const initial=toChatDocument(rows as CapturedPart[])
  await parts(store=>store.delete(range(job)))
  const open=async()=>{
    const [{default:Workspace},{createElement},{createRoot}]=await Promise.all([
      import('./workspace'),import('react'),import('react-dom/client')
    ])
    root.replaceChildren()
    createRoot(root).render(createElement(Workspace,{initial}))
  }
  if(!warnings.length){await open();return}
  const gate=document.createElement('section');gate.className='chat-import-warning'
  const p=document.createElement('p');p.textContent=[...new Set(warnings)].join(' · ')
  const retry=document.createElement('button');retry.textContent=t('Retry')
  retry.onclick=async()=>{
    try{
      const tab=await chrome.tabs.get(Number(job.split('-')[0]))
      if(tab.url!==url)throw Error()
      await chrome.tabs.update(tab.id,{active:true})
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['chatPicker.js']})
    }catch{p.textContent=t('Failed')}
  }
  const accept=document.createElement('button');accept.textContent=t('Partial')
  accept.onclick=()=>{accept.disabled=true;void open().catch(()=>root.textContent=t('Failed'))}
  gate.append(p,retry,accept);root.replaceChildren(gate)
}
void load().catch(()=>root.textContent=t('Failed'))
