// Bundled as a standalone classic script, injected only after a toolbar click.
void (async () => {
  const hostId = 'mdview-conversation-picker'
  if (document.getElementById(hostId)) return
  const t = (key: string) => chrome.i18n.getMessage('chat' + key)
  const host = document.createElement('aside')
  host.id = hostId
  const shadow = host.attachShadow({mode:'open'})
  const style = document.createElement('style')
  style.textContent = ':host{all:initial;position:fixed;inset:12px 12px auto auto;z-index:2147483647;font:14px/1.5 system-ui;color:#172523}section{background:white;border:1px solid #aec5c1;border-radius:8px;padding:12px;box-shadow:0 4px 20px #0002;max-width:min(430px,85vw)}button,label{font:inherit;margin:3px;padding:4px 8px}button{cursor:pointer}strong,output{display:block}label{display:inline-flex;align-items:center;gap:4px}'
  const panel = document.createElement('section')
  shadow.append(style,panel)
  document.body.append(host)
  const job = crypto.randomUUID()
  const url = location.href
  const call = async (type: string, extra = {}) => {
    const r = await chrome.runtime.sendMessage({scope:'mdview-chat',job,type,...extra})
    if (!r?.ok) throw Error(t('Failed'))
    return r.value
  }
  const button = (key: string, act: () => void) => {
    const b = document.createElement('button'); b.textContent=t(key); b.onclick=act; panel.append(b); return b
  }
  const nodes = () => [...document.querySelectorAll<HTMLElement>('main [data-message-id][data-message-author-role]')]
    .filter(n=>n.getClientRects().length && !n.closest('[hidden],[inert],[aria-hidden="true"]'))
  const first = nodes()[0]
  let scroller: HTMLElement = document.scrollingElement as HTMLElement
  for(let p=first?.parentElement;p;p=p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight>p.clientHeight) {scroller=p;break}
  }
  const initial = scroller.scrollTop
  const boxes = new Map<HTMLElement,HTMLElement>()
  const selected = new Map<string,boolean>()
  const known = new Map<string,{order:number;offset:number;role:string}>()
  const warnings = new Set<string>()
  let closed=false, busy=false, selecting=false, timer=0, defaultPrompt=false
  const status = document.createElement('output')
  status.setAttribute('aria-live','polite')
  const order = (n: HTMLElement) => {
    const turn=n.closest('[data-testid^="conversation-turn-"]')
    const m=turn?.getAttribute('data-testid')?.match(/^conversation-turn-(\d+)$/)
    return m ? Number(m[1]) : -1
  }
  const move = (top:number) => scroller.scrollTo({top,behavior:'instant'})
  const dispose = (keep=false) => {
    if(closed)return
    closed=true; clearInterval(timer); document.removeEventListener('keydown',escape,true)
    boxes.forEach(b=>b.remove());host.remove(); if(location.href===url)move(initial)
    if(!keep)void call('discard').catch(()=>{})
  }
  const escape = (e:KeyboardEvent) => {if(e.key==='Escape'){e.stopPropagation();dispose()}}
  document.addEventListener('keydown',escape,true)
  window.addEventListener('pagehide',()=>dispose(),{once:true})
  const pause = (ms:number) => new Promise(resolve=>setTimeout(resolve,ms))
  const check = async () => {
    while(document.hidden && !closed && location.href===url)await pause(200)
    if(closed || location.href!==url)throw Error(t('Failed'))
  }
  const bounds = () => scroller===document.scrollingElement ? 0 : scroller.getBoundingClientRect().top
  const box = (parent:HTMLElement|ShadowRoot,label:string,checked:boolean,change:(v:boolean)=>void) => {
    const l=document.createElement('label'), i=document.createElement('input')
    i.type='checkbox';i.checked=checked;i.onchange=()=>change(i.checked)
    l.append(i,document.createTextNode(label));parent.append(l);return i
  }
  const refresh = () => {
    if(location.href!==url){dispose();return}
    for(const [n,b] of boxes)if(!n.isConnected||!b.isConnected||b.dataset.forId!==n.dataset.messageId){b.remove();boxes.delete(n)}
    for(const n of nodes()){
      const id=n.dataset.messageId!, role=n.dataset.messageAuthorRole!, pos=order(n)
      known.set(id,{order:pos,offset:scroller.scrollTop+n.getBoundingClientRect().top-bounds(),role})
      if(!selecting||busy||role!=='assistant'||boxes.has(n))continue
      const b=document.createElement('div')
      b.dataset.forId=id
      n.before(b);boxes.set(n,b)
      const s=b.attachShadow({mode:'open'}), st=document.createElement('style')
      st.textContent=':host{display:block}label{font:13px system-ui;display:inline-flex;align-items:center;margin:4px 12px;color:inherit;gap:4px}';s.append(st)
      const answer=box(s,t('Answer'),selected.has(id),v=>{
        if(v)selected.set(id,defaultPrompt);else selected.delete(id)
        prompt.disabled=!v;prompt.checked=v&&defaultPrompt;counts()
      })
      const prompt=box(s,t('Prompt'),selected.get(id)??false,v=>{selected.set(id,v);counts()})
      prompt.disabled=!answer.checked
    }
  }
  const resetBoxes=()=>{boxes.forEach(b=>b.remove());boxes.clear();refresh()}
  const counts=()=>{status.textContent=t('Answer')+': '+selected.size+' · '+t('Prompt')+': '+[...selected.values()].filter(Boolean).length}
  const settle=async()=>{await pause(180);await check();refresh()}
  const scanAll=async()=>{
    move(0);await settle()
    let last=-1,stable=0
    for(let step=0;step<2000;step++){
      await check();refresh()
      const next=Math.min(scroller.scrollTop+Math.max(100,scroller.clientHeight*.72),scroller.scrollHeight-scroller.clientHeight)
      if(next===last){if(++stable>=4)break}else stable=0
      last=next;move(next);await settle()
      if(step===1999)warnings.add(t('Incomplete'))
    }
    const seq=[...document.querySelectorAll('[data-testid^="conversation-turn-"]')]
    if(!seq.length || ![...known.values()].some(v=>v.order===0||v.order===1))warnings.add(t('Incomplete'))
    const orders=[...new Set([...known.values()].map(v=>v.order))].sort((a,b)=>a-b)
    if(orders.some((n,i)=>n<0 || (i>0 && n>orders[i-1]+1)))warnings.add(t('Incomplete'))
    for(const [id,k] of known)if(k.role==='assistant')selected.set(id,selected.get(id)??defaultPrompt)
    move(initial)
  }
  const locate=(id:string)=>nodes().find(n=>n.dataset.messageId===id)
  const index=(n:number)=>String(n).padStart(9,'0')
  const capture = async(id:string,seq:number)=>{
    const label=(known.get(id)?.role==='user'?t('Prompt'):t('Answer'))+' #'+(seq+1)
    const warn=()=>warnings.add(label+': '+t('Incomplete'))
    let n=locate(id)
    if(!n){move(known.get(id)!.offset);await settle();n=locate(id)}
    if(!n){warn();return}
    n.scrollIntoView({block:'start',behavior:'instant'});await settle()
    const seen=new Map<number,{node:Element;text:string}>()
    let base=0, previous:Element[]=[]
    let bg='white'
    for(let p:HTMLElement|null=n;p;p=p.parentElement){
      const c=getComputedStyle(p).backgroundColor
      if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent'){bg=c;break}
    }
    const color=getComputedStyle(n).color
    let written=0,finished=false
    const emit=async(html:string)=>{
      await check()
      await call('part',{index:index(seq)+':'+index(written++),value:{label,seq,html,color,bg}})
    }
    const crop=async(el:Element)=>{
      await check()
      const prev=scroller.scrollTop
      try{
        el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});await settle()
        host.style.visibility='hidden'
        const r=el.getBoundingClientRect()
        if(r.width<1||r.height<1||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)throw Error()
        for(const x of [r.left+1,r.left+r.width/2,r.right-1])for(const y of [r.top+1,r.top+r.height/2,r.bottom-1])
          if(!el.contains(document.elementFromPoint(x,y)))throw Error()
        await pause(520);await check()
        const data=await call('crop',{rect:{x:r.left,y:r.top,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}})
        const after=el.getBoundingClientRect()
        if(after.x!==r.x||after.y!==r.y||after.width!==r.width||after.height!==r.height)throw Error()
        return data as string
      }finally{host.style.visibility='';move(prev)}
    }
    // Rebuild ordinary SVG charts without copying scripts, external references,
    // embedded HTML, or site stylesheets. Complex SVG falls back to a crop.
    const vector=(src:Element)=>{
      const safe=(n:Element):Element=>{
        if(!/^(svg|g|defs|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|marker|clipPath|title|desc)$/.test(n.localName))throw Error()
        const e=document.createElementNS('http://www.w3.org/2000/svg',n.localName)
        for(const a of n.attributes)if(/^(id|d|points|viewBox|preserveAspectRatio|width|height|x|y|dx|dy|x1|y1|x2|y2|cx|cy|r|rx|ry|transform|refX|refY|orient|markerWidth|markerHeight)$/.test(a.name))e.setAttribute(a.name,a.value)
        const cs=getComputedStyle(n)
        for(const k of ['fill','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','fill-opacity','stroke-opacity','opacity','font-size','font-family','font-weight','text-anchor','dominant-baseline','marker-end','marker-start','clip-path']){
          const v=cs.getPropertyValue(k)
          if(v.includes('url(')){const m=v.match(/#([\w.-]+)["']?\)$/);if(!m)throw Error();e.setAttribute(k,'url(#'+m[1]+')')}
          else if(v)e.setAttribute(k,v)
        }
        for(const c of n.childNodes)if(c instanceof Element)e.append(safe(c));else if(c.nodeType===3)e.append(c.textContent??'')
        return e
      }
      const svg=safe(src),r=src.getBoundingClientRect()
      svg.setAttribute('width',String(r.width));svg.setAttribute('height',String(r.height))
      return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
    }
    const clean=async(src:Node):Promise<Node>=>{
      const empty=()=>document.createDocumentFragment()
      if(src.nodeType===Node.TEXT_NODE)return document.createTextNode(src.textContent??'')
      if(!(src instanceof Element)||src.matches('script,style,button,textarea,input,select,nav,[role="button"],[hidden],[aria-hidden="true"],[inert]')||getComputedStyle(src).display==='none')return empty()
      if(src.matches('img,svg,canvas,iframe,video,.katex,math,[data-math]')){
        const tex=src.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim()
        if(tex){
          const math=document.createElement('span')
          math.dataset.tex=src.closest('.katex-display,math[display="block"]')?'block':'inline'
          math.textContent=tex
          return math
        }
        const img=document.createElement('img')
        try{
          if(src instanceof HTMLImageElement || src instanceof HTMLCanvasElement){
            try{
              if(src instanceof HTMLImageElement){
                if(!src.complete){
                  await Promise.race([src.decode().catch(()=>{}),pause(1500)])
                }
                if(!src.naturalWidth)throw Error()
                const c=document.createElement('canvas');c.width=src.naturalWidth;c.height=src.naturalHeight
                c.getContext('2d')!.drawImage(src,0,0);img.src=c.toDataURL()
              }else img.src=src.toDataURL()
            }catch{
              if(src instanceof HTMLImageElement && src.complete && !src.naturalWidth)throw Error()
              img.src=await crop(src)
            }
          }else if(src.localName==='svg'){try{img.src=vector(src)}catch{img.src=await crop(src)}}
          else img.src=await crop(src)
          img.width=Math.max(1,Math.round(src.getBoundingClientRect().width))
          img.alt=src.getAttribute('alt')??'';return img
        }catch{warn();return document.createTextNode('['+t('Missing')+']')}
      }
      const name=src.localName
      const el=document.createElement(/^(p|div|span|h[1-6]|a|strong|em|i|b|s|u|blockquote|ul|ol|li|pre|code|table|thead|tbody|tfoot|tr|th|td|br|hr|sub|sup|figure|figcaption|dl|dt|dd|small|mark)$/.test(name)?name:'div')
      if(src instanceof HTMLAnchorElement && /^https?:$/.test(src.protocol))el.setAttribute('href',src.href)
      if(name==='code'){
        const lang=[...src.classList].find(c=>/^language-[\w+-]+$/.test(c))
        if(lang)el.className=lang
      }
      for(const attr of ['start','rowspan','colspan'])if(/^\d{1,5}$/.test(src.getAttribute(attr)??''))el.setAttribute(attr,src.getAttribute(attr)!)
      if(src.matches('pre,code,code span,a,mark')){
        const cs=getComputedStyle(src);el.style.color=cs.color;el.style.backgroundColor=cs.backgroundColor
      }
      for(const child of src.childNodes)el.append(await clean(child))
      return el
    }
    for(let step=0;step<2000;step++){
      await check();n=locate(id)
      if(!n){warn();break}
      const roots=[...n.querySelectorAll<HTMLElement>('.markdown')].filter(r=>!r.parentElement?.closest('.markdown'))
      const blocks=roots.length?roots.flatMap(r=>Array.from(r.children)):Array.from(n.children)
      // When a virtual list drops its leading blocks, DOM positions start at
      // zero again. Only join windows anchored by surviving DOM identities.
      if(previous.length&&previous[0]!==blocks[0]){
        const oldIndex=new Map(previous.map((el,i)=>[el,i]))
        const shifts=new Set(blocks.flatMap((el,i)=>oldIndex.has(el)?[oldIndex.get(el)!-i]:[]))
        if(shifts.size!==1){warn();break}
        base+=[...shifts][0]
        if(base<0||base>seen.size){warn();break}
      }
      previous=blocks
      const bottom=bounds()+scroller.clientHeight
      for(let i=0;i<blocks.length;i++){
        const b=blocks[i]
        const earlier=seen.get(base+i)
        if(earlier){if(earlier.node!==b||earlier.text!==b.textContent)warn();continue}
        if(b.getBoundingClientRect().top>bottom)break
        const safe=document.createElement('div')
        safe.append(await clean(b));await emit(safe.innerHTML);seen.set(base+i,{node:b,text:b.textContent??''})
      }
      if(n.getBoundingClientRect().bottom<=bottom+2){
        await settle()
        const live=roots.length?roots.flatMap(r=>Array.from(r.children)):Array.from(n.children)
        if(n.isConnected&&n.getBoundingClientRect().bottom<=bottom+2 && base+live.length===seen.size &&
          live.every((b,i)=>seen.get(base+i)?.node===b && seen.get(base+i)?.text===b.textContent)){finished=true;break}
      }
      const prev=scroller.scrollTop
      move(prev+Math.max(80,scroller.clientHeight*.65));await settle()
      if(prev===scroller.scrollTop){warn();break}
    }
    if(!finished||!written||!n?.textContent?.trim()&&!n?.querySelector('img,svg,canvas') ||
       n?.closest('article')?.querySelector('[data-is-streaming="true"],.result-streaming') ||
       document.querySelector('[data-testid="stop-button"]'))warn()
  }
  const run=async(action:()=>Promise<void>)=>{
    if(busy)return
    busy=true;panel.querySelectorAll<HTMLInputElement|HTMLButtonElement>('input,button:not([data-cancel])').forEach(b=>b.disabled=true)
    boxes.forEach(b=>b.hidden=true);status.textContent=t('Working')
    try{await action()}catch{if(!closed){warnings.add(t('Incomplete'));status.textContent=t('Failed')}}
    finally{busy=false;if(!closed){panel.querySelectorAll<HTMLInputElement|HTMLButtonElement>('input,button').forEach(b=>b.disabled=false);resetBoxes()}}
  }
  const begin=()=>{
    panel.replaceChildren();selecting=true;refresh()
    box(panel,t('Include'),false,v=>{defaultPrompt=v;for(const id of selected.keys())selected.set(id,v);resetBoxes();counts()})
    button('All',()=>void run(async()=>{await scanAll();counts()}))
    button('Preview',()=>void run(async()=>{
      if(!selected.size){status.textContent=t('Choose');return}
      await call('discard')
      const ordered=[...selected.keys()].sort((a,b)=>known.get(a)!.order-known.get(b)!.order)
      let seq=0
      for(const id of ordered){
        const k=known.get(id)!
        if(k.order<0)warnings.add(t('Incomplete'))
        if(selected.get(id)){
          const pair=[...known].filter(([,p])=>p.role==='user'&&p.order===k.order-1&&p.order>=0)
          if(pair.length===1)await capture(pair[0][0],seq++);else warnings.add(t('Prompt')+': '+t('Incomplete'))
        }
        await capture(id,seq++)
      }
      await check();await call('preview',{warnings:[...warnings]});dispose(true)
    }))
    button('Cancel',()=>dispose()).dataset.cancel='1';panel.append(status)
    counts();if(!nodes().length)status.textContent=t('Failed')
  }
  button('Export',begin);button('Open',()=>{dispose();void call('open')})
  button('Cancel',()=>dispose());timer=window.setInterval(refresh,450)
})()
