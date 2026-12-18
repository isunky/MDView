import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { createExportDocxDefaultPath } from '../domain/exportDocxPath'
import { createExportHtmlDefaultPath } from '../domain/exportHtmlPath'
import { printHtmlInBrowser } from './printHtml'
import type { SectionImageFile } from './sectionImageSave'

export type OpenedMarkdownFile = {
  path: string
  content: string
  revision?: string
}

export type MarkdownFileCheck =
  | { status: 'unchanged' }
  | { status: 'changed'; file: OpenedMarkdownFile }
  | { status: 'missing'; path: string }

export type MarkdownFileSaveResult =
  | { status: 'saved'; path: string; revision: string }
  | { status: 'conflict'; file: OpenedMarkdownFile }
  | { status: 'missing'; path: string }

export type SavedMarkdownFile = { path: string; revision: string }

export type MarkdownFileWatchEvent = {
  kind: 'changed' | 'error'
  path: string
}

export type LocalImageFile = {
  path: string
  dataUrl: string
}

export type WrittenImageAsset = {
  path: string
  relativePath: string
  filename: string
}

export type DocxImportStatus = {
  state: 'ready' | 'pythonMissing' | 'pythonUnsupported' | 'componentsMissing' | 'componentsBroken'
  pythonPath?: string
  pythonVersion?: string
  message?: string
  canInstallPython: boolean
}

export type ImportedDocxFile = {
  sourcePath: string
  suggestedFilename: string
  content: string
}

export type DocxImportAccess = {
  getStatus: () => Promise<DocxImportStatus>
  selectPython: () => Promise<DocxImportStatus>
  install: () => Promise<DocxImportStatus>
  importFile: () => Promise<ImportedDocxFile | null>
  cancel: () => Promise<void>
}

export type ImageAssetWriteRequest = {
  bytes: Uint8Array
  fileName: string
  mimeType: string
}

export type FileAccess = {
  supportsNativeFiles: boolean
  supportsImageImport: boolean
  canRevealFile?: boolean
  openExportResult?: (path: string, reveal: boolean) => Promise<void>
  openMarkdownFile: () => Promise<OpenedMarkdownFile | null>
  openMarkdownFileAtPath: (path: string) => Promise<OpenedMarkdownFile>
  revealFileInFolder: (path: string) => Promise<void>
  saveMarkdownFile: (path: string, content: string, expectedRevision?: string) => Promise<MarkdownFileSaveResult | string>
  saveMarkdownFileAs: (content: string, defaultPath: string) => Promise<SavedMarkdownFile | string | null>
  checkMarkdownFile?: (path: string, knownRevision: string) => Promise<MarkdownFileCheck>
  watchMarkdownFile?: (
    path: string,
    callback: (event: MarkdownFileWatchEvent) => void,
  ) => Promise<UnlistenFn>
  exportHtmlFile: (html: string, currentPath: string | null, title: string) => Promise<string | null>
  exportDocxFile: (bytes: Uint8Array, currentPath: string | null, title: string) => Promise<string | null>
  exportSectionImageFile?: (file: SectionImageFile) => Promise<string | null>
  printExportHtml: (html: string, title: string) => Promise<void>
  readLocalImageFile: (path: string) => Promise<LocalImageFile>
  readRemoteImageFile?: (url: string) => Promise<LocalImageFile>
  writeImageAsset: (documentPath: string, image: ImageAssetWriteRequest) => Promise<WrittenImageAsset>
  readStartupMarkdownFile: () => Promise<OpenedMarkdownFile | { path: null; content: string } | null>
  listenForOpenedFiles: (callback: (file: OpenedMarkdownFile) => void) => Promise<UnlistenFn | null>
  docxImport?: DocxImportAccess
}

export const tauriFileAccess: FileAccess = {
  supportsNativeFiles: isTauriRuntime(),
  supportsImageImport: isTauriRuntime(),
  canRevealFile: isTauriRuntime(),
  openExportResult: (path, reveal) => invoke('open_export_result', { path, reveal }),
  docxImport: isTauriRuntime() ? {
    getStatus: () => invoke<DocxImportStatus>('get_docx_import_status'),
    selectPython: () => invoke<DocxImportStatus>('select_docx_import_python'),
    install: () => invoke<DocxImportStatus>('install_docx_import_dependencies'),
    importFile: () => invoke<ImportedDocxFile | null>('import_docx_file'),
    cancel: () => invoke('cancel_docx_import'),
  } : undefined,

  async openMarkdownFile() {
    if (!isTauriRuntime()) {
      return null
    }

    return invoke<OpenedMarkdownFile | null>('open_markdown_file_dialog')
  },

  async openMarkdownFileAtPath(path) {
    if (!isTauriRuntime()) {
      throw new Error('Native file opening is only available in the desktop app.')
    }

    return invoke<OpenedMarkdownFile>('open_markdown_file_at_path', { path })
  },

  async revealFileInFolder(path) {
    if (!isTauriRuntime()) {
      throw new Error('Revealing files is only available in the desktop app.')
    }

    await invoke('reveal_file_in_folder', { path })
  },

  async saveMarkdownFile(path, content, expectedRevision) {
    if (!isTauriRuntime()) {
      throw new Error('Native file saving is only available in the desktop app.')
    }

    return invoke<MarkdownFileSaveResult>('save_markdown_file', { path, content, expectedRevision })
  },

  async exportHtmlFile(html, currentPath, title) {
    if (!isTauriRuntime()) {
      return null
    }

    return invoke<string | null>('export_html_file_dialog', {
      content: html,
      defaultPath: createExportHtmlDefaultPath(currentPath, title),
    })
  },

  async exportDocxFile(bytes, currentPath, title) {
    if (!isTauriRuntime()) {
      return null
    }

    return invoke<string | null>('export_docx_file_dialog', {
      bytes: Array.from(bytes),
      defaultPath: createExportDocxDefaultPath(currentPath, title),
    })
  },

  async printExportHtml(html, title) {
    await printHtmlInBrowser(html, title)
  },

  async readLocalImageFile(path) {
    if (!isTauriRuntime()) {
      throw new Error('Local images are only available in the desktop app.')
    }

    return invoke<LocalImageFile>('read_image_file', { path })
  },

  async readRemoteImageFile(url) {
    if (!isTauriRuntime()) {
      throw new Error('Remote images are only available in the desktop app.')
    }

    return invoke<LocalImageFile>('read_remote_image_file', { url })
  },

  async writeImageAsset(documentPath, image) {
    if (!isTauriRuntime()) {
      throw new Error('Image import is only available in the desktop app.')
    }

    return invoke<WrittenImageAsset>('write_image_asset', {
      documentPath,
      fileName: image.fileName,
      mimeType: image.mimeType,
      bytes: Array.from(image.bytes),
    })
  },

  async saveMarkdownFileAs(content, defaultPath) {
    if (!isTauriRuntime()) {
      return null
    }

    return invoke<SavedMarkdownFile | null>('save_markdown_file_dialog', {
      content,
      defaultPath,
    })
  },

  async checkMarkdownFile(path, knownRevision) {
    if (!isTauriRuntime()) {
      return { status: 'unchanged' }
    }

    return invoke<MarkdownFileCheck>('check_markdown_file', { path, knownRevision })
  },

  async watchMarkdownFile(path, callback) {
    if (!isTauriRuntime()) {
      throw new Error('Native file watching is only available in the desktop app.')
    }

    let watchId: string | null = null
    const unlisten = await listen<MarkdownFileWatchEvent & { watchId: string }>(
      'markdown-file-watch',
      (event) => {
        if (watchId && event.payload.watchId === watchId) callback(event.payload)
      },
    )

    try {
      watchId = await invoke<string>('start_markdown_file_watch', { path })
    } catch (error) {
      unlisten()
      throw error
    }

    return () => {
      unlisten()
      if (watchId) void invoke('stop_markdown_file_watch', { watchId })
    }
  },

  async readStartupMarkdownFile() {
    if (!isTauriRuntime()) {
      return null
    }

    const paths = await invoke<string[]>('take_opened_files')
    const path = paths.at(0)
    if (path) return invoke<OpenedMarkdownFile>('open_markdown_file_at_path', { path })
    const draft = await invoke<string | null>('take_edge_draft')
    return draft === null ? null : { path: null, content: draft }
  },

  async listenForOpenedFiles(callback) {
    if (!isTauriRuntime()) {
      return null
    }

    return listen<string[]>('opened-files', async (event) => {
      const path = event.payload.at(0)
      if (!path) {
        return
      }

      await invoke<string[]>('take_opened_files')
      callback(await invoke<OpenedMarkdownFile>('open_markdown_file_at_path', { path }))
    })
  },
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}
