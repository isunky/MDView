// Run after edge:build. The temporary test extension gets a host grant solely
// to simulate a toolbar gesture; the distributed manifest is never changed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { cp,mkdtemp,mkdir,readFile,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'

const temp=await mkdtemp(join(tmpdir(),'mdview-chat-test-'))
const ext=join(temp,'extension'), out=resolve('test-results/chat-pdf')
let browser
try {
  await cp('dist-edge',ext,{recursive:true});await mkdir(out,{recursive:true})
  const manifest=JSON.parse(await readFile(join(ext,'manifest.json'),'utf8'))
  // Chromium only permits captureVisibleTab with an actual action gesture
  // or this test-profile-only grant. Never capture real pages via that grant.
  manifest.host_permissions=process.env.MDVIEW_PUBLIC_CHAT?['https://chatgpt.com/*']:['<all_urls>']
  await writeFile(join(ext,'manifest.json'),JSON.stringify(manifest))
  browser=await chromium.launchPersistentContext(join(temp,'profile'),{
    channel:'chromium',executablePath:process.env.CHROMIUM_PATH || undefined,
    headless:true,locale:'en-US',args:['--disable-extensions-except='+ext,'--load-extension='+ext],
  })
  const worker=browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker')
  const page=await browser.newPage()
  const real=process.env.MDVIEW_PUBLIC_CHAT
  const url=real || 'https://chatgpt.com/c/test'
  assert.match(url,/^https:\/\/chatgpt\.com\/(share|c)\//)
  if(!real){
    const msg=(i,r,body)=>`<article data-testid="conversation-turn-${i}"><div data-message-author-role="${r}" data-message-id="m${i}"><div class="markdown">${body}</div></div></article>`
    await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<main>'+
      msg(0,'user','<p>PRIVATE OMIT</p>')+msg(1,'assistant','<p>FIRST MARKER</p>')+
      msg(2,'user','<p>OMITTED PROMPT</p>')+msg(3,'assistant','<p>OMITTED ANSWER</p>')+
      msg(4,'user','<p>INCLUDED PROMPT</p>')+msg(5,'assistant',
      '<h1>LONG REPORT</h1><svg width="96" height="54"><rect width="96" height="54" fill="teal"/></svg><p><span class="katex">E = mc²</span></p>'+
      '<p>repeat paragraph</p>'.repeat(65)+'<table><tr><td>TABLE VALUE</td></tr></table><pre>print(123)</pre><p>LAST MARKER</p>')+'</main>'}))
  }
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('[data-message-author-role="assistant"]').first().waitFor({timeout:30000})
  await worker.evaluate(async url=>{
    const [tab]=await chrome.tabs.query({url})
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['chatPicker.js']})
  },url)
  const labels=await worker.evaluate(()=>Object.fromEntries(['Export','Answer','Prompt','Preview','Html','All','Partial'].map(k=>[k,chrome.i18n.getMessage('chat'+k)])))
  await page.getByRole('button',{name:labels.Export,exact:true}).click()
  const answers=page.getByRole('checkbox',{name:labels.Answer,exact:true})
  if(real){
    const turn=page.locator('[data-testid^="conversation-turn-"]').filter({has:page.locator('[data-message-author-role="assistant"] .markdown p')}).first()
    await turn.getByRole('checkbox',{name:labels.Answer,exact:true}).check()
  }else{
    await answers.nth(0).check();await answers.nth(2).check()
    await page.getByRole('checkbox',{name:labels.Prompt,exact:true}).nth(2).check()
    // Model a renderer that recycles blocks above the viewport and hydrates
    // a final paragraph only when it is approached during collection.
    await page.evaluate(()=>{
      const root=document.querySelector('[data-message-id=m5] .markdown')
      root.lastElementChild.textContent='…'
      let active=false
      document.addEventListener('click',e=>{
        if(e.composedPath().some(n=>n instanceof HTMLButtonElement && n.parentNode?.querySelector('output')))active=true
      },true)
      addEventListener('scroll',()=>{
        if(!active)return
        while(root.children.length>2 && root.firstElementChild.getBoundingClientRect().bottom < -100){
          const top=root.children[1].getBoundingClientRect().top
          root.firstElementChild.remove()
          root.style.paddingTop=(parseFloat(root.style.paddingTop||'0')+top-root.firstElementChild.getBoundingClientRect().top)+'px'
        }
        if(root.lastElementChild.getBoundingClientRect().top<innerHeight+50)root.lastElementChild.textContent='LAST MARKER'
      })
    })
  }
  const created=browser.waitForEvent('page',{timeout:120000})
  await page.getByRole('button',{name:labels.Preview,exact:true}).click()
  const preview=await created
  const article=preview.locator('.markdown-preview').first()
  await article.locator('p').first().waitFor()
  const content=await article.innerText()
  if(!real){
    assert.match(content,/FIRST MARKER[\s\S]*INCLUDED PROMPT[\s\S]*LAST MARKER/)
    assert.doesNotMatch(content,/OMIT/)
    assert.equal(content.split('repeat paragraph').length-1,65)
    assert.equal(await article.locator('img').count(),2)
    await preview.locator('.view-controls button').nth(1).click()
    const editor=preview.locator('textarea.markdown-editor')
    await editor.fill((await editor.inputValue()).replace('FIRST MARKER','EDITED FIRST MARKER'))
    await preview.locator('.view-controls button').first().click()
    await article.getByText('EDITED FIRST MARKER',{exact:true}).waitFor()
    const pending=preview.waitForEvent('download')
    await preview.locator('.chat-share-actions').getByText('Markdown',{exact:true}).click()
    const md=await pending;assert.match(md.suggestedFilename(),/\.zip$/)
    await md.saveAs(join(out,'fixture.zip'))
  }
  const pendingHtml=preview.waitForEvent('download')
  await preview.getByRole('button',{name:labels.Html}).click()
  const html=await pendingHtml;assert.match(html.suggestedFilename(),/\.html$/)
  const htmlPath=join(out,real?'share.html':'fixture.html');await html.saveAs(htmlPath)
  const standalone=await browser.newPage();await standalone.setContent(await readFile(htmlPath,'utf8'))
  if(!real){
    assert.equal(await standalone.locator('img[src^="data:image/"]').count(),2)
    assert.match(await standalone.locator('body').innerText(),/EDITED FIRST MARKER/)
  }
  await standalone.pdf({path:join(out,real?'share.pdf':'fixture.pdf'),printBackground:true,format:'A4'})
  await standalone.close()
  console.log({source:real?'public share':'fixture',characters:content.length,images:await article.locator('img').count()})
  if(!real){
    await preview.close();await page.bringToFront()
    const reopen=()=>worker.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url})
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['chatPicker.js']})
    },url)
    await reopen()
    await page.getByRole('button',{name:labels.Export,exact:true}).click()
    await answers.nth(2).check()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#mdview-conversation-picker').count(),0)
    await page.evaluate(()=>{
      const img=document.createElement('img');img.src='data:image/png;base64,AAAA';img.hidden=false;img.style.cssText='width:10px;height:300vh'
      document.querySelector('[data-message-id=m1] .markdown').append(img)
    })
    await reopen();await page.getByRole('button',{name:labels.Export,exact:true}).click()
    await page.getByRole('button',{name:labels.All,exact:true}).click()
    await page.waitForFunction(()=>!document.querySelector('#mdview-conversation-picker').shadowRoot.querySelector('button').disabled)
    assert.equal(await answers.nth(1).isChecked(),true)
    const incomplete=browser.waitForEvent('page')
    await page.getByRole('button',{name:labels.Preview,exact:true}).click()
    const partial=await incomplete
    await partial.getByRole('button',{name:labels.Partial}).waitFor()
    assert.equal(await partial.locator('.chat-share-actions').count(),0)
    await partial.getByRole('button',{name:labels.Partial}).click()
    await partial.locator('.chat-share-actions').waitFor()
    console.log('Cancellation, select-all and partial export checks passed.')
  }
} finally {await browser?.close();await rm(temp,{recursive:true,force:true,maxRetries:3})}
