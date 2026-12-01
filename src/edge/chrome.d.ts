interface ChromeStorageArea {
  get(keys?: string | string[] | Record<string, unknown>): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
  remove(keys: string | string[]): Promise<void>
}

type ChatRequest = {
  scope: string; type: string; job: string; index?: string; value?: {label:string;seq:number;html:string;color?:string;bg?:string}
  rect?: {x:number;y:number;w:number;h:number;vw:number;vh:number}; warnings?: string[]
}
interface ChromeApi {
  i18n: { getMessage(key: string): string }
  action: {
    onClicked: { addListener(listener: (tab: { id?: number; url?: string }) => void): void }
  }
  contextMenus: {
    create(properties: { id: string; title: string; contexts: string[] }): void
    onClicked: {
      addListener(listener: (info: unknown, tab?: { id?: number; url?: string }) => void): void
    }
  }
  runtime: {
    sendMessage(message: unknown): Promise<{ok:boolean;value?:unknown}>
    onMessage: { addListener(listener: (message: ChatRequest, sender: {tab?: {id: number; windowId: number}; url?: string; frameId?: number}, respond: (value: unknown) => void) => boolean | void): void }
    onStartup: { addListener(listener: () => void): void }
    getURL(path: string): string
    onInstalled: { addListener(listener: () => void): void }
  }
  tabs: {
    get(id: number): Promise<{id:number;url?:string;windowId:number}>
    update(id:number,properties:{active:boolean}):Promise<unknown>
    create(properties: { url: string }): Promise<unknown>
    query(properties: {active: boolean; windowId: number}): Promise<Array<{id: number}>>
    captureVisibleTab(windowId: number, options: {format: 'png'}): Promise<string>
  }
  permissions: {
    request(permissions: { origins: string[] }): Promise<boolean>
  }
  scripting: {
    executeScript(details: {
      target: { tabId: number }
      func?: () => unknown
      files?: string[]
    }): Promise<Array<{ result?: unknown }>>
  }
  storage: { session: ChromeStorageArea }
}

declare const chrome: ChromeApi

type FilePickerAcceptType = {
  description?: string
  accept: Record<string, string[]>
}

type FilePickerOptions = {
  multiple?: boolean
  suggestedName?: string
  types?: FilePickerAcceptType[]
}

interface FileSystemFileHandle {
  queryPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
}

declare function showOpenFilePicker(options?: FilePickerOptions): Promise<FileSystemFileHandle[]>
declare function showSaveFilePicker(options?: FilePickerOptions): Promise<FileSystemFileHandle>
