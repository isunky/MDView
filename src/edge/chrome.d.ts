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
    sendNativeMessage(host: string, message: { content: string }): Promise<unknown>
    sendMessage(message: { type: 'read-web-import'; id: string }): Promise<unknown>
    onMessage: {
      addListener(listener: (
        message: { type?: string; id?: string } | null,
        sender: { url?: string },
        respond: (value: unknown) => void,
      ) => boolean | void): void
    }
    getURL(path: string): string
    onInstalled: { addListener(listener: () => void): void }
  }
  tabs: { create(properties: { url: string }): Promise<unknown> }
  permissions: {
    request(permissions: { origins?: string[]; permissions?: string[] }): Promise<boolean>
  }
  scripting: {
    executeScript(details: {
      target: { tabId: number }
      func: () => unknown
    }): Promise<Array<{ result?: unknown }>>
  }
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
