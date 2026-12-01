import { afterEach, expect, it, vi } from 'vitest'

afterEach(()=>{vi.unstubAllGlobals();vi.resetModules()})

it('injects the picker only on ChatGPT conversation routes and preserves normal imports',async()=>{
  const action=vi.fn(), menu=vi.fn(), set=vi.fn(), create=vi.fn()
  const executeScript=vi.fn().mockResolvedValue([{result:{title:'Example.md',content:'Hello'}}])
  vi.stubGlobal('chrome',{
    runtime:{onInstalled:{addListener:vi.fn()},onMessage:{addListener:vi.fn()},onStartup:{addListener:vi.fn()},getURL:(p:string)=>p},
    action:{onClicked:{addListener:action}},contextMenus:{onClicked:{addListener:menu}},
    tabs:{create},scripting:{executeScript},storage:{session:{set}},
  })
  await import('./background')
  const click=action.mock.calls[0][0]
  for(const url of ['https://chatgpt.com/share/abc','https://chatgpt.com/c/abc','https://chatgpt.com/g/custom/c/abc']){
    click({id:3,url})
    expect(executeScript).toHaveBeenLastCalledWith({target:{tabId:3},files:['chatPicker.js']})
  }
  click({id:4,url:'https://example.org/file.md'})
  await vi.waitFor(()=>expect(create).toHaveBeenCalledWith({url:'index.html'}))
  expect(set).toHaveBeenCalledWith({mdviewImportedPage:{id:expect.any(String),title:'Example.md',content:'Hello'}})
  menu.mock.calls[0][0]({}, {id:5,url:'https://chatgpt.com/c/abc'})
  expect(executeScript).toHaveBeenLastCalledWith({target:{tabId:5},func:expect.any(Function)})
})
