import type { Notify } from './useTransientToast'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  clearDocumentDraft,
  createDocumentDraftId,
  loadDocumentDraft,
  saveDocumentDraft,
  type RecoverableDraft,
} from '../domain/documentDraft'
import {
  createInitialDocument,
  createImportedDocument,
  markDocumentSaved,
  replaceDocumentContent,
  updateDocumentDraft,
  type MarkdownDocument,
} from '../domain/documentState'
import {
  addRecentFile,
  clearRecentFiles,
  loadRecentFiles,
  removeRecentFile,
  saveRecentFiles,
} from '../domain/recentFiles'
import type { FileAccess, OpenedMarkdownFile } from '../platform/fileAccess'
import { useExternalFileMonitor } from './useExternalFileMonitor'

type ExternalFileState =
  | { kind: 'conflict'; file: OpenedMarkdownFile }
  | { kind: 'missing'; path: string }

type DocumentViewMode = 'preview' | 'edit'

type UseDocumentControllerOptions = {
  fileAccess: FileAccess
  recentFileOpenFailedMessage: string
  fileOperationFailedMessage: string
  draftBackupFailedMessage: string
  externalFileUpdatedMessage: string
  notify: Notify
  savedMessage: string
  externalFileSaveBlockedMessage: string
  onCloseMenu: () => void
  onViewModeChange: (mode: DocumentViewMode) => void
}

const DRAFT_SAVE_DELAY_MS = 750

export function useDocumentController({
  fileAccess,
  recentFileOpenFailedMessage,
  fileOperationFailedMessage,
  draftBackupFailedMessage,
  externalFileUpdatedMessage,
  notify,
  savedMessage,
  externalFileSaveBlockedMessage,
  onCloseMenu,
  onViewModeChange,
}: UseDocumentControllerOptions) {
  const [markdownDocument, setMarkdownDocument] = useState(createInitialDocument)
  const [recentFiles, setRecentFiles] = useState(loadRecentFiles)
  const [isWelcomeVisible, setIsWelcomeVisible] = useState(true)
  const [welcomeStatus, setWelcomeStatus] = useState<string | null>(null)
  const reportOpenError = useCallback((message: string) => {
    if (isWelcomeVisible) setWelcomeStatus(message)
    else notify(message, 'error')
  }, [isWelcomeVisible, notify])
  const [isSaving, setIsSaving] = useState(false)
  const [pendingDraft, setPendingDraft] = useState<RecoverableDraft | null>(loadDocumentDraft)
  const [isStartupResolved, setIsStartupResolved] = useState(false)
  const [externalFileState, setExternalFileState] = useState<ExternalFileState | null>(null)
  const [failedRecentPaths, setFailedRecentPaths] = useState<string[]>([])
  const [pendingUnsavedTitle, setPendingUnsavedTitle] = useState<string | null>(null)
  const unsavedResolverRef = useRef<((result: boolean) => void) | null>(null)
  const saveOperationRef = useRef<Promise<string | null> | null>(null)
  const documentRef = useRef(markdownDocument)
  const [documentSessionId, setDocumentSessionId] = useState(createDocumentDraftId)
  const sessionIdRef = useRef(documentSessionId)
  const backupFailureNotifiedRef = useRef(false)
  const startupReadRef = useRef<{
    source: FileAccess
    result: ReturnType<FileAccess['readStartupMarkdownFile']>
  } | null>(null)

  useLayoutEffect(() => {
    documentRef.current = markdownDocument
  }, [markdownDocument])

  const canDiscardUnsavedChanges = useCallback(async (): Promise<boolean> => {
    if (!documentRef.current.isDirty) return true
    if (unsavedResolverRef.current) return false
    onCloseMenu()
    setPendingUnsavedTitle(documentRef.current.title)
    return new Promise<boolean>((resolve) => { unsavedResolverRef.current = resolve })
  }, [onCloseMenu])

  useEffect(() => () => { unsavedResolverRef.current?.(false) }, [])

  const rememberRecentFile = useCallback((path: string) => {
    setRecentFiles((currentFiles) => {
      const nextFiles = addRecentFile(currentFiles, path)
      saveRecentFiles(nextFiles)
      return nextFiles
    })
  }, [])

  const forgetRecentFile = useCallback((path: string) => {
    setFailedRecentPaths((paths) => paths.filter((item) => item !== path))
    setRecentFiles((currentFiles) => {
      const nextFiles = removeRecentFile(currentFiles, path)
      saveRecentFiles(nextFiles)
      return nextFiles
    })
  }, [])

  const startDraftSession = useCallback((id = createDocumentDraftId()) => {
    sessionIdRef.current = id
    setDocumentSessionId(id)
    backupFailureNotifiedRef.current = false
  }, [])

  const clearCurrentDraft = useCallback(() => {
    clearDocumentDraft(sessionIdRef.current)
  }, [])

  const loadFile = useCallback((file: OpenedMarkdownFile, discardCurrentDraft = false) => {
    if (discardCurrentDraft) {
      clearCurrentDraft()
    }

    startDraftSession()
    setMarkdownDocument((current) => replaceDocumentContent(current, file.content, file.path, file.revision))
    setExternalFileState(null)
    setIsWelcomeVisible(false)
    onViewModeChange('preview')
    rememberRecentFile(file.path)
    setFailedRecentPaths((paths) => paths.filter((path) => path !== file.path))
  }, [clearCurrentDraft, onViewModeChange, rememberRecentFile, startDraftSession])

  const persistCurrentDraft = useCallback(() => {
    const document = documentRef.current
    if (!isStartupResolved || pendingDraft || !document.isDirty) {
      return
    }

    const saved = saveDocumentDraft({
      id: sessionIdRef.current,
      path: document.path,
      title: document.title,
      content: document.content,
      updatedAt: Date.now(),
    })

    if (!saved && !backupFailureNotifiedRef.current) {
      backupFailureNotifiedRef.current = true
      notify(draftBackupFailedMessage, 'error')
    }
  }, [notify, draftBackupFailedMessage, isStartupResolved, pendingDraft])

  useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | null = null

    async function initialize() {
      let openedViaListenerPath: string | null = null

      try {
        // Register the OS open-file listener before draining startup files so
        // late cold-start events (such as macOS RunEvent::Opened) cannot fall
        // into the gap between take_opened_files and listen("opened-files").
        const dispose = await fileAccess.listenForOpenedFiles(async (file) => {
          openedViaListenerPath = file.path
          if (await canDiscardUnsavedChanges()) loadFile(file, true)
        })
        if (disposed) {
          dispose?.()
          return
        }
        unlisten = dispose

        if (startupReadRef.current?.source !== fileAccess) {
          startupReadRef.current = { source: fileAccess, result: fileAccess.readStartupMarkdownFile() }
        }
        const startupFile = await startupReadRef.current.result
        if (!disposed && startupFile) {
          startupReadRef.current.result = Promise.resolve(null)
          if (startupFile.path !== null && openedViaListenerPath === startupFile.path) {
            return
          }
          // A file explicitly passed by the operating system takes priority over an older draft.
          if (startupFile.path === null) {
            startDraftSession()
            setMarkdownDocument(createImportedDocument(startupFile.content, 'Edge.md'))
            setIsWelcomeVisible(false)
          } else {
            loadFile(startupFile)
          }
          setPendingDraft(null)
        }
      } finally {
        if (!disposed) {
          setIsStartupResolved(true)
        }
      }
    }

    void initialize()

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [canDiscardUnsavedChanges, fileAccess, loadFile, startDraftSession])

  const checkCurrentFile = useCallback(async () => {
    const current = documentRef.current
    if (!fileAccess.supportsNativeFiles || !fileAccess.checkMarkdownFile || !current.path || !current.savedRevision) {
      return
    }

    try {
      const result = await fileAccess.checkMarkdownFile(current.path, current.savedRevision)
      const latest = documentRef.current
      if (latest.path !== current.path || latest.savedRevision !== current.savedRevision) {
        return
      }

      if (result.status === 'missing') {
        setExternalFileState({ kind: 'missing', path: result.path })
      } else if (result.status === 'changed') {
        if (latest.isDirty && latest.content !== result.file.content) {
          setExternalFileState({ kind: 'conflict', file: result.file })
        } else {
          setMarkdownDocument((document) => replaceDocumentContent(document, result.file.content, result.file.path, result.file.revision))
          clearCurrentDraft()
          setExternalFileState(null)
          notify(externalFileUpdatedMessage)
        }
      } else {
        setExternalFileState((state) => {
          if (state?.kind !== 'missing') return state
          return null
        })
      }
    } catch {
      // Temporary filesystem failures should not interrupt reading or editing.
    }
  }, [clearCurrentDraft, notify, externalFileUpdatedMessage, fileAccess])

  useExternalFileMonitor({
    enabled: isStartupResolved && fileAccess.supportsNativeFiles,
    path: markdownDocument.path,
    revision: markdownDocument.savedRevision,
    fileAccess,
    checkFile: checkCurrentFile,
  })

  useEffect(() => {
    window.document.title = `${markdownDocument.isDirty ? '* ' : ''}${markdownDocument.title} - MDView`
  }, [markdownDocument.isDirty, markdownDocument.title])

  useEffect(() => {
    if (!isStartupResolved || pendingDraft || !markdownDocument.isDirty) {
      return
    }

    const timeout = window.setTimeout(persistCurrentDraft, DRAFT_SAVE_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [isStartupResolved, markdownDocument.content, markdownDocument.isDirty, pendingDraft, persistCurrentDraft])

  useEffect(() => {
    function flushDraft() {
      persistCurrentDraft()
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        flushDraft()
      }
    }

    window.addEventListener('pagehide', flushDraft)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', flushDraft)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      flushDraft()
    }
  }, [persistCurrentDraft])

  const handleNewDocument = useCallback(async () => {
    if (documentRef.current.isDirty && !await canDiscardUnsavedChanges()) {
      return
    }

    onCloseMenu()
    clearCurrentDraft()
    startDraftSession()
    setIsWelcomeVisible(false)
    setMarkdownDocument(createInitialDocument())
    onViewModeChange('edit')
  }, [canDiscardUnsavedChanges, clearCurrentDraft, onCloseMenu, onViewModeChange, startDraftSession])

  const handleOpenFile = useCallback(async () => {
    if (documentRef.current.isDirty && !await canDiscardUnsavedChanges()) {
      return
    }

    onCloseMenu()

    try {
      const file = await fileAccess.openMarkdownFile()
      if (file) {
        loadFile(file, true)
      }
    } catch (error) {
      reportOpenError(getErrorMessage(error, fileOperationFailedMessage))
    }
  }, [canDiscardUnsavedChanges, fileAccess, fileOperationFailedMessage, loadFile, onCloseMenu, reportOpenError])

  const handleImportedDocument = useCallback((content: string, suggestedFilename: string) => {
    clearCurrentDraft()
    startDraftSession()
    setMarkdownDocument(createImportedDocument(content, suggestedFilename))
    setExternalFileState(null)
    setIsWelcomeVisible(false)
    onViewModeChange('preview')
  }, [clearCurrentDraft, onViewModeChange, startDraftSession])

  const handleOpenRecentFile = useCallback(async (path: string) => {
    if (documentRef.current.isDirty && !await canDiscardUnsavedChanges()) {
      return
    }

    onCloseMenu()

    try {
      loadFile(await fileAccess.openMarkdownFileAtPath(path), true)
    } catch {
      setFailedRecentPaths((paths) => paths.includes(path) ? paths : [...paths, path])
      reportOpenError(recentFileOpenFailedMessage)
    }
  }, [canDiscardUnsavedChanges, fileAccess, loadFile, onCloseMenu, recentFileOpenFailedMessage, reportOpenError])

  const openMarkdownLinkFile = useCallback(async (path: string, beforeLoad?: (resolvedPath: string) => void): Promise<boolean> => {
    if (documentRef.current.isDirty && !await canDiscardUnsavedChanges()) {
      return false
    }

    try {
      const file = await fileAccess.openMarkdownFileAtPath(path)
      beforeLoad?.(file.path)
      loadFile(file, true)
      return true
    } catch (error) {
      reportOpenError(getErrorMessage(error, fileOperationFailedMessage))
      return false
    }
  }, [canDiscardUnsavedChanges, fileAccess, fileOperationFailedMessage, loadFile, reportOpenError])

  const handleLocateRecentFile = useCallback(async (previousPath: string) => {
    if (documentRef.current.isDirty && !await canDiscardUnsavedChanges()) return
    onCloseMenu()
    try {
      const file = await fileAccess.openMarkdownFile()
      if (!file) return
      loadFile(file, true)
      if (file.path !== previousPath) forgetRecentFile(previousPath)
    } catch { reportOpenError(recentFileOpenFailedMessage) }
  }, [canDiscardUnsavedChanges, fileAccess, forgetRecentFile, loadFile, onCloseMenu, recentFileOpenFailedMessage, reportOpenError])

  const saveDocument = useCallback((forceSaveAs = false): Promise<string | null> => {
    const existingOperation = saveOperationRef.current
    if (existingOperation && !forceSaveAs) {
      return existingOperation
    }

    const runSave = async (): Promise<string | null> => {
      try {
        const currentPath = markdownDocument.path
        const contentToSave = markdownDocument.content
        const isSaveAs = forceSaveAs || !currentPath
        const defaultPath = currentPath ?? (markdownDocument.title !== 'Untitled.md'
          ? markdownDocument.title
          : (await import('../domain/markdownFilename')).createMarkdownSuggestedFilename(contentToSave))
        const savedResult = isSaveAs
          ? await fileAccess.saveMarkdownFileAs(contentToSave, defaultPath)
          : markdownDocument.savedRevision
            ? await fileAccess.saveMarkdownFile(currentPath, contentToSave, markdownDocument.savedRevision)
            : await fileAccess.saveMarkdownFile(currentPath, contentToSave)

        if (typeof savedResult === 'string') {
          clearCurrentDraft()
          setMarkdownDocument((current) => markDocumentSaved(current, savedResult, contentToSave, current.savedRevision))
          setExternalFileState(null)
          notify(savedMessage, 'success')
          if (isSaveAs) rememberRecentFile(savedResult)
          return savedResult
        }

        const structuredResult = savedResult as Exclude<typeof savedResult, string | null>
        if (structuredResult && ((isSaveAs && 'revision' in structuredResult) || (!isSaveAs && 'status' in structuredResult && (structuredResult as import('../platform/fileAccess').MarkdownFileSaveResult).status === 'saved'))) {
          const completed = structuredResult as { path: string; revision: string }
          const savedPath = completed.path
          const savedRevision = completed.revision
          clearCurrentDraft()
          setMarkdownDocument((current) => markDocumentSaved(current, savedPath, contentToSave, savedRevision))
          setExternalFileState(null)
          notify(savedMessage, 'success')
          if (isSaveAs) {
            rememberRecentFile(savedPath)
          }
          return savedPath
        }
        if (savedResult && !isSaveAs && 'status' in savedResult) {
          if (savedResult.status === 'conflict') {
            setExternalFileState({ kind: 'conflict', file: savedResult.file })
          } else if (savedResult.status === 'missing') {
            setExternalFileState({ kind: 'missing', path: savedResult.path })
          }
        }
      } catch (error) {
        notify(getErrorMessage(error, fileOperationFailedMessage), 'error')
      }

      return null
    }

    const operation = existingOperation
      ? existingOperation.then(() => runSave())
      : runSave()
    saveOperationRef.current = operation
    setIsSaving(true)
    void operation.finally(() => {
      if (saveOperationRef.current === operation) {
        saveOperationRef.current = null
        setIsSaving(false)
      }
    })
    return operation
  }, [clearCurrentDraft, notify, savedMessage, fileAccess, fileOperationFailedMessage, markdownDocument.content, markdownDocument.path, markdownDocument.savedRevision, markdownDocument.title, rememberRecentFile])

  const handleSaveFile = useCallback(async (): Promise<boolean> => {
    onCloseMenu()
    if (externalFileState) {
      notify(externalFileSaveBlockedMessage, 'warning')
      return false
    }
    return Boolean(await saveDocument())
  }, [notify, externalFileSaveBlockedMessage, externalFileState, onCloseMenu, saveDocument])

  const resolveUnsavedChanges = useCallback(async (choice: 'save' | 'discard' | 'cancel') => {
    const resolver = unsavedResolverRef.current
    if (!resolver || isSaving) return
    const proceed = choice === 'save' ? await handleSaveFile() : choice === 'discard'
    unsavedResolverRef.current = null
    setPendingUnsavedTitle(null)
    resolver(proceed)
  }, [handleSaveFile, isSaving])

  const handleKeepLocalEdits = useCallback(() => {
    if (externalFileState?.kind !== 'conflict') return
    const external = externalFileState.file
    setMarkdownDocument((current) => markDocumentSaved(current, external.path, external.content, external.revision))
    setExternalFileState(null)
  }, [externalFileState])

  const handleReloadDiskVersion = useCallback(() => {
    if (externalFileState?.kind !== 'conflict') return
    const external = externalFileState.file
    clearCurrentDraft()
    setMarkdownDocument((current) => replaceDocumentContent(current, external.content, external.path, external.revision))
    setExternalFileState(null)
    notify(externalFileUpdatedMessage)
  }, [clearCurrentDraft, externalFileState, externalFileUpdatedMessage, notify])

  const handleSaveFileAs = useCallback(async () => {
    onCloseMenu()
    await saveDocument(true)
  }, [onCloseMenu, saveDocument])

  const ensureDocumentPath = useCallback(async (): Promise<string | null> => {
    return markdownDocument.path ?? saveDocument(true)
  }, [markdownDocument.path, saveDocument])

  const handleContentChange = useCallback((content: string) => {
    setIsWelcomeVisible(false)
    setMarkdownDocument((current) => {
      const nextDocument = updateDocumentDraft(current, content)
      return nextDocument
    })
  }, [])

  const transformDocumentContent = useCallback((transform: (content: string) => string) => {
    setIsWelcomeVisible(false)
    setMarkdownDocument((current) => {
      const nextDocument = updateDocumentDraft(current, transform(current.content))
      return nextDocument
    })
  }, [])

  const restorePendingDraft = useCallback(async () => {
    const draft = pendingDraft
    if (!draft) {
      return
    }

    setPendingDraft(null)
    startDraftSession(draft.id)

    let restoredDocument: MarkdownDocument
    if (draft.path) {
      try {
        const file = await fileAccess.openMarkdownFileAtPath(draft.path)
        restoredDocument = updateDocumentDraft(
          replaceDocumentContent(createInitialDocument(), file.content, file.path, file.revision),
          draft.content,
        )
        rememberRecentFile(file.path)
      } catch {
        restoredDocument = updateDocumentDraft(createInitialDocument(), draft.content)
      }
    } else {
      restoredDocument = updateDocumentDraft(createInitialDocument(), draft.content)
    }

    setMarkdownDocument(restoredDocument)
    setIsWelcomeVisible(false)
    onViewModeChange('edit')
    if (!restoredDocument.isDirty) {
      clearCurrentDraft()
    }
  }, [clearCurrentDraft, fileAccess, onViewModeChange, pendingDraft, rememberRecentFile, startDraftSession])

  const discardPendingDraft = useCallback(() => {
    if (!pendingDraft) {
      return
    }

    clearDocumentDraft(pendingDraft.id)
    startDraftSession()
    setPendingDraft(null)
  }, [pendingDraft, startDraftSession])

  const handleClearRecentFiles = useCallback(() => {
    clearRecentFiles()
    setRecentFiles([])
    setFailedRecentPaths([])
    onCloseMenu()
  }, [onCloseMenu])

  return {
    pendingUnsavedTitle,
    resolveUnsavedChanges,
    failedRecentPaths,
    forgetRecentFile,
    handleLocateRecentFile,
    discardPendingDraft,
    documentSessionId,
    externalFileState,
    handleClearRecentFiles,
    handleContentChange,
    handleKeepLocalEdits,
    handleNewDocument,
    handleImportedDocument,
    handleOpenFile,
    handleOpenRecentFile,
    handleReloadDiskVersion,
    handleSaveFile,
    handleSaveFileAs,
    ensureDocumentPath,
    isSaving,
    isWelcomeVisible,
    markdownDocument,
    canDiscardUnsavedChanges,
    openMarkdownLinkFile,
    pendingDraft: isStartupResolved ? pendingDraft : null,
    recentFiles,
    restorePendingDraft,
    retryExternalFile: checkCurrentFile,
    welcomeStatus,
    transformDocumentContent,
  }
}

function getErrorMessage(error: unknown, fallbackMessage: string): string {
  return error instanceof Error ? error.message : fallbackMessage
}
