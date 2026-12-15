import { flushSync } from 'react-dom'
import { useSplitLayout } from './hooks/useSplitLayout'
import { useReadingHistory } from './hooks/useReadingHistory'
import { UnsavedChangesDialog } from './components/dialogs/UnsavedChangesDialog'
import {
  Suspense,
  lazy,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { FileOutput, FolderOpen, PanelLeftOpen } from 'lucide-react'
import './App.css'
import { SplitScrollControl } from './components/workspace/SplitScrollControl'
import { Toast } from './components/shell/Toast'
import { AppToolbar } from './components/shell/AppToolbar'
import { AppLogo } from './components/shell/AppLogo'
import { DocumentOutline } from './components/workspace/DocumentOutline'
import { DocumentSearchBar } from './components/editor/DocumentSearchBar'
import { ExternalFileBanner } from './components/workspace/ExternalFileBanner'
import { ImageImportNotice } from './components/editor/ImageImportNotice'
import { EditorStatusBar } from './components/editor/EditorStatusBar'
import { LazyMarkdownPreview, preloadMarkdownPreview } from './components/preview/lazyMarkdownPreview'
import { MarkdownEditor, type MarkdownEditorHandle } from './components/editor/MarkdownEditor'
import { WelcomeWorkspace } from './components/workspace/WelcomeWorkspace'
import {
  getLoadedTranslation,
  getLanguageLocale,
  loadAppLanguage,
  loadTranslation,
  saveAppLanguage,
  translations,
  type AppLanguage,
  type Translation,
} from './i18n'
import {
  MAX_OUTLINE_WIDTH,
  MIN_OUTLINE_WIDTH,
  useOutlineNavigation,
} from './hooks/useOutlineNavigation'
import { useAppMenu } from './hooks/useAppMenu'
import { useAppUpdater } from './hooks/useAppUpdater'
import { useDocumentController } from './hooks/useDocumentController'
import { useDocumentSearch } from './hooks/useDocumentSearch'
import { useImageInsertion } from './hooks/useImageInsertion'
import { usePreviewController } from './hooks/usePreviewController'
import { useReadingSession } from './hooks/useReadingSession'
import { useReadingPreferences } from './hooks/useReadingPreferences'
import { useTransientToast } from './hooks/useTransientToast'
import { measureEditorRangeRects } from './domain/editorLinePositions'
import { useFocusReading } from './hooks/useFocusReading'
import { useSplitScrollSync } from './hooks/useSplitScrollSync'
import { useDocumentExport } from './hooks/useDocumentExport'
import { buildFormattedClipboardContent } from './domain/formattedClipboardContent'
import { writeFormattedClipboard, writePlainClipboard } from './platform/formattedClipboard'
import type { PreviewClipboardFormat } from './components/preview/previewActions'
import type { FileAccess } from './platform/fileAccess'
import type { DocxImportStatus } from './platform/fileAccess'
import { openExternalLink } from './platform/externalLinks'
import type { AppUpdateClient } from './platform/appUpdates'
import { unsupportedAppUpdateClient } from './platform/unsupportedAppUpdates'
import {
  withShortcutTitle,
} from './platform/keyboardShortcuts'
import { useFileShortcuts } from './hooks/useFileShortcuts'
import { getLineStartOffsets } from './domain/documentStatistics'
import { createEditorSelectionStore } from './domain/editorSelectionStore'
import type { ReadingViewMode } from './domain/readingSessions'
import { nativeWindowFrame, type AppWindowFrame } from './platform/windowFrame'
import { ShortcutSettingsProvider } from './platform/shortcutSettings'

const AppDialogs = lazy(async () => ({ default: (await import('./components/shell/AppDialogs')).AppDialogs }))
const ShortcutsDialog = lazy(() => import('./components/dialogs/ShortcutsDialog'))

type ViewMode = ReadingViewMode

type AppProps = {
  appUpdateClient?: AppUpdateClient
  fileAccess: FileAccess
  initialLanguage?: AppLanguage
  supportsAppUpdates?: boolean
  showDesktopDownload?: boolean
  reserveBrowserF11?: boolean
  openInDesktop?: (content: string) => Promise<void>
  windowFrame?: AppWindowFrame
}

type AppWorkspaceProps = Omit<AppProps, 'initialLanguage'> & {
  language: AppLanguage
  t: Translation
  onLanguageSelect: (language: AppLanguage) => void
}

function AppWorkspace({
  appUpdateClient = unsupportedAppUpdateClient,
  fileAccess,
  language,
  t,
  onLanguageSelect,
  supportsAppUpdates = true,
  showDesktopDownload = false,
  reserveBrowserF11 = false,
  openInDesktop,
  windowFrame = nativeWindowFrame,
}: AppWorkspaceProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('preview')
  const splitLayout = useSplitLayout()
  const [recentFilesHidden, setRecentFilesHidden] = useState(false)
  const [isAboutOpen, setIsAboutOpen] = useState(false)
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false)
  const [isReadingSettingsOpen, setIsReadingSettingsOpen] = useState(false)
  const [isDocxImportOpen, setIsDocxImportOpen] = useState(false)
  const [docxImportPhase, setDocxImportPhase] = useState<'checking' | 'idle' | 'installing' | 'converting'>('idle')
  const [docxImportStatus, setDocxImportStatus] = useState<DocxImportStatus | null>(null)
  const [editorSelectionStore] = useState(() => createEditorSelectionStore())
  const previewPanelRef = useRef<HTMLElement | null>(null)
  const previewRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<MarkdownEditorHandle | null>(null)
  const {
    effectiveTheme,
    preferences: readingPreferences,
    updatePreferences: updateReadingPreferences,
  } = useReadingPreferences()
  const readingFontKey = `${readingPreferences.fontFamily}:${readingPreferences.customFontFamily ?? ''}`
  const {
    activeMenu,
    closeMenu,
    handleMenuKeyDown,
    menuBarRef,
    toggleMenu,
  } = useAppMenu()
  const {
    showAppToast,
    showPreviewToast,
    toasts, zoom, dismissToast,
  } = useTransientToast()
  const {
    failedRecentPaths,
    forgetRecentFile,
    handleLocateRecentFile,
    pendingUnsavedTitle,
    resolveUnsavedChanges,
    handleClearRecentFiles,
    handleContentChange,
    canDiscardUnsavedChanges,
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
    openMarkdownLinkFile,
    pendingDraft,
    recentFiles,
    restorePendingDraft,
    retryExternalFile,
    discardPendingDraft,
    documentSessionId,
    externalFileState,
    welcomeStatus,
    transformDocumentContent,
  } = useDocumentController({
    fileAccess,
    draftBackupFailedMessage: t.draftBackupFailed,
    externalFileUpdatedMessage: t.externalFileUpdated,
    notify: showAppToast,
    savedMessage: t.saved,
    externalFileSaveBlockedMessage: t.externalFileSaveBlocked,
    recentFileOpenFailedMessage: t.recentFileOpenFailed,
    fileOperationFailedMessage: t.fileOperationFailed,
    onCloseMenu: closeMenu,
    onViewModeChange: setViewMode,
  })
  const closeDocxImport = useCallback(() => {
    if (docxImportPhase === 'installing' || docxImportPhase === 'converting') {
      void fileAccess.docxImport?.cancel()
    }
    setDocxImportPhase('idle')
    setIsDocxImportOpen(false)
  }, [docxImportPhase, fileAccess.docxImport])
  const checkDocxImport = useCallback(async () => {
    const importer = fileAccess.docxImport
    if (!importer) return
    setDocxImportPhase('checking')
    try {
      setDocxImportStatus(await importer.getStatus())
    } catch (error) {
      setDocxImportStatus({ state: 'componentsBroken', canInstallPython: false, message: getErrorMessage(error) })
    } finally {
      setDocxImportPhase('idle')
    }
  }, [fileAccess.docxImport])
  const openDocxImport = useCallback(() => {
    if (!fileAccess.docxImport) return
    closeMenu()
    menuBarRef.current?.querySelector<HTMLButtonElement>('[data-menu-trigger="file"]')?.focus()
    setIsDocxImportOpen(true)
    if (!docxImportStatus) void checkDocxImport()
  }, [checkDocxImport, closeMenu, docxImportStatus, fileAccess.docxImport, menuBarRef])
  const installDocxImport = useCallback(async () => {
    const importer = fileAccess.docxImport
    if (!importer) return
    setDocxImportPhase('installing')
    try {
      setDocxImportStatus(await importer.install())
    } catch (error) {
      setDocxImportStatus({ state: 'componentsBroken', canInstallPython: false, message: getErrorMessage(error) })
    } finally {
      setDocxImportPhase('idle')
    }
  }, [fileAccess.docxImport])
  const selectDocxPython = useCallback(async () => {
    const importer = fileAccess.docxImport
    if (!importer) return
    setDocxImportPhase('checking')
    try {
      setDocxImportStatus(await importer.selectPython())
    } catch (error) {
      setDocxImportStatus({ state: 'pythonUnsupported', canInstallPython: true, message: getErrorMessage(error) })
    } finally {
      setDocxImportPhase('idle')
    }
  }, [fileAccess.docxImport])
  const convertDocx = useCallback(async () => {
    const importer = fileAccess.docxImport
    if (!importer || !await canDiscardUnsavedChanges()) return
    setDocxImportPhase('converting')
    try {
      const imported = await importer.importFile()
      if (imported) {
        handleImportedDocument(imported.content, imported.suggestedFilename)
        setIsDocxImportOpen(false)
        showAppToast(t.docxImportSuccess, 'success')
      }
    } catch (error) {
      setDocxImportStatus({ state: 'componentsBroken', canInstallPython: false, message: getErrorMessage(error) })
    } finally {
      setDocxImportPhase('idle')
    }
  }, [canDiscardUnsavedChanges, fileAccess.docxImport, handleImportedDocument, showAppToast, t.docxImportSuccess])
  const handleNewDocumentWithPreviewPreload = useCallback(() => {
    preloadMarkdownPreview()
    return handleNewDocument()
  }, [handleNewDocument])
  const handleOpenFileWithPreviewPreload = useCallback(async () => {
    preloadMarkdownPreview()
    await handleOpenFile()
  }, [handleOpenFile])
  const handleOpenRecentFileWithPreviewPreload = useCallback(async (path: string) => {
    preloadMarkdownPreview()
    await handleOpenRecentFile(path)
  }, [handleOpenRecentFile])
  const {
    checkForUpdates,
    dismiss: dismissUpdateDialog,
    distribution,
    errorMessage: updateErrorMessage,
    installUpdate,
    openPortableDownload,
    phase: updatePhase,
    progress: updateProgress,
    update: availableUpdate,
  } = useAppUpdater({
    client: appUpdateClient,
    checkFailedMessage: t.updateCheckFailed,
    installFailedMessage: t.updateInstallFailed,
    releaseOpenFailedMessage: t.updateReleaseOpenFailed,
    unsupportedMessage: t.updateUnavailable,
  })
  const shortcutPlatform = useFileShortcuts({
    supportsNativeFiles: fileAccess.supportsNativeFiles,
    onCloseMenu: closeMenu,
    onNew: handleNewDocumentWithPreviewPreload,
    onOpen: handleOpenFileWithPreviewPreload,
    onSave: handleSaveFile,
    onSaveAs: handleSaveFileAs,
  })
  const {
    freezePreview,
    previewContent,
    previewZoom,
    prepareSplitPreview,
    restorePreviewZoom,
  } = usePreviewController({
    content: markdownDocument.content,
    isEnabled: !isWelcomeVisible,
    isPreview: !isWelcomeVisible && viewMode === 'preview',
    isSplit: viewMode === 'split',
    previewPanelRef,
    onZoomChange: showPreviewToast,
  })
  const {
    isSplitScrollSyncEnabled,
    toggleSplitScrollSync,
    prepareViewChange,
  } = useSplitScrollSync({
    editorRef,
    isSplit: viewMode === 'split',
    viewMode,
    previewContent,
    documentSessionId,
    readingFontKey,
    previewPanelRef,
    previewRef,
    previewZoom,
  })
  const handleToggleSplitScrollSync = useCallback(() => {
    const nextEnabled = !isSplitScrollSyncEnabled
    toggleSplitScrollSync()
    showAppToast(nextEnabled ? t.splitScrollSyncEnabled : t.splitScrollSyncDisabled)
  }, [isSplitScrollSyncEnabled, showAppToast, t, toggleSplitScrollSync])
  const {
    activeOutlineId,
    collapsedOutlineIds,
    setOutlineSubtree,
    toggleOutlineBranch,
    setAllOutlineBranches,
    beginOutlineResize,
    cancelHeadingJump,
    closeOutline,
    handleOutlineJump,
    handleOutlineResizeKey,
    isOutlineOpen,
    openOutline,
    outlineDepth,
    outlineItems,
    outlineWidth,
    queueHeadingJump,
    restoreOutlineLayout,
    setOutlineDepth,
  } = useOutlineNavigation({
    documentSessionId,
    content: markdownDocument.content,
    isPreview: !isWelcomeVisible && viewMode === 'preview',
    readingFontKey,
    previewZoom,
    previewPanelRef,
    previewRef,
  })
  const restoreHistoryScroll = useCallback((scrollTop: number) => {
    const restore = () => { if (previewPanelRef.current) previewPanelRef.current.scrollTop = scrollTop }
    if (viewMode === 'edit') {
      setViewMode('preview')
      window.requestAnimationFrame(restore)
    } else restore()
  }, [setViewMode, viewMode])
  const { canBack, canForward, recordJump, openLink, move, takeNavigationRestore } = useReadingHistory({
    path: markdownDocument.path,
    session: documentSessionId,
    panel: previewPanelRef,
    openDocument: openMarkdownLinkFile,
    restoreHere: restoreHistoryScroll,
    cancelHeadingJump,
  })
  const jumpFromOutline = useCallback((id: string) => {
    recordJump()
    handleOutlineJump(id)
  }, [handleOutlineJump, recordJump])
  const handleOpenMarkdownLink = useCallback(async (path: string, headingId?: string) => {
    if (path === markdownDocument.path) {
      if (!headingId) {
        recordJump()
        restoreHistoryScroll(0)
      } else if (previewRef.current?.contains(document.getElementById(headingId))) {
        jumpFromOutline(headingId)
      }
      return
    }
    preloadMarkdownPreview()
    if (await openLink(path, headingId)) queueHeadingJump(headingId)
  }, [jumpFromOutline, markdownDocument.path, openLink, queueHeadingJump, recordJump, restoreHistoryScroll])
  const moveReadingHistory = useCallback((direction: 'back' | 'forward') => {
    closeMenu()
    void move(direction)
  }, [closeMenu, move])
  useEffect(() => {
    if (reserveBrowserF11 || isWelcomeVisible) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const direction = event.key === 'ArrowLeft' && canBack ? 'back' : event.key === 'ArrowRight' && canForward ? 'forward' : null
      if (!direction || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      event.preventDefault()
      if (!event.repeat) moveReadingHistory(direction)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canBack, canForward, isWelcomeVisible, moveReadingHistory, reserveBrowserF11])
  const handleRestoreReadingSession = useCallback((session: {
    previewZoom: number
    viewMode: ViewMode
    outlineWidth: number
    isOutlineOpen: boolean
  }) => {
    restorePreviewZoom(session.previewZoom)
    restoreOutlineLayout({ width: session.outlineWidth, isOpen: session.isOutlineOpen })
    setViewMode(session.viewMode)
  }, [restoreOutlineLayout, restorePreviewZoom])
  useReadingSession({
    documentPath: markdownDocument.path,
    takeNavigationRestore,
    isOutlineOpen,
    onRestore: handleRestoreReadingSession,
    outlineWidth,
    previewPanelRef,
    previewZoom,
    viewMode,
  })
  const documentSearch = useDocumentSearch({
    enabled: !isWelcomeVisible,
    content: markdownDocument.content,
    editorRef,
    onContentChange: handleContentChange,
    onOpen: closeMenu,
    viewMode,
  })
  const {
    dismissFailedImages,
    failedFiles: failedImageImports,
    importImages,
    isImportingImages,
    progress: imageImportProgress,
    retryFailedImages,
  } = useImageInsertion({
    content: markdownDocument.content,
    contextKey: documentSessionId,
    documentPath: markdownDocument.path,
    ensureDocumentPath,
    fileAccess,
    messages: {
      failed: t.imageImportFailed,
      invalid: t.imageImportInvalid,
      partial: t.imageImportPartial,
      success: t.imageImportSuccess,
      unsupported: t.imageImportUnsupported,
    },
    onContentTransform: transformDocumentContent,
    onNotify: showAppToast,
  })

  const { isOpen: searchOpen, close: closeSearch } = documentSearch
  const handleEditSource = useCallback((offset: number) => {
    window.getSelection()?.removeAllRanges()
    // Measure only after the editor is visible and search has released its selection.
    flushSync(() => {
      if (searchOpen) closeSearch()
      if (viewMode === 'preview') {
        freezePreview()
        setViewMode('edit')
      }
    })
    const editor = editorRef.current?.getScrollElement()
    if (!editor) return
    editorRef.current?.setSelection({ start: offset, end: offset })
    const [rect] = measureEditorRangeRects(editor, offset, offset + 1)
    if (rect) editor.scrollTop = Math.max(0, rect.top - editor.clientHeight / 3)
  }, [closeSearch, freezePreview, searchOpen, viewMode])

  const prepareExportPreview = useCallback(() => flushSync(() => freezePreview()), [freezePreview])
  const handleCopyContent = useCallback(async (selection: Range | null, format: PreviewClipboardFormat) => {
    try {
      if (!selection) prepareExportPreview()
      const preview = previewRef.current
      if (!preview) {
        showAppToast(t.copyFormattedFailed, 'error')
        return
      }
      if (selection && (selection.collapsed || !preview.contains(selection.commonAncestorContainer))) {
        showAppToast(t.copyFormattedEmpty, 'warning')
        return
      }
      const payload = buildFormattedClipboardContent(preview, selection)
      if (!payload.text && (format === 'plain' || !payload.html.includes('<img '))) {
        showAppToast(t.copyFormattedEmpty, 'warning')
        return
      }
      if (format === 'plain') {
        await writePlainClipboard(payload.text)
        showAppToast(t.copyPlainSuccess, 'success')
      } else {
        await writeFormattedClipboard(payload)
        showAppToast(t.copyFormattedSuccess, 'success')
      }
    } catch {
      showAppToast(t.copyFormattedFailed, 'error')
    }
  }, [prepareExportPreview, showAppToast, t])

  const { exportDocx: handleExportDocx, exportHtml: handleExportHtml, exportPdf: handleExportPdf,
    copySectionImage: handleCopySectionImage,
    exportSectionImage: handleExportSectionImage,
    isExporting, exportProgress } = useDocumentExport({
    closeMenu,
    preparePreview: prepareExportPreview,
    document: markdownDocument,
    fileAccess,
    language,
    previewRef,
    notify: showAppToast,
    t,
  })

  async function handleRevealRecentFile(path: string) {
    try {
      await fileAccess.revealFileInFolder(path)
    } catch (error) {
      showAppToast(getErrorMessage(error), 'error')
    }
  }

  function handleOpenAboutFromAppMenu() {
    closeMenu()
    menuBarRef.current?.querySelector<HTMLButtonElement>('[data-menu-trigger="app"]')?.focus()
    setIsAboutOpen(true)
  }

  function handleLanguageSelect(nextLanguage: AppLanguage) {
    closeMenu()
    onLanguageSelect(nextLanguage)
  }

  function handleOpenReadingSettings() {
    closeMenu()
    menuBarRef.current?.querySelector<HTMLButtonElement>('[data-menu-trigger="reading"]')?.focus()
    setIsReadingSettingsOpen(true)
  }

  async function handleCheckForUpdates() {
    closeMenu()
    await checkForUpdates()
  }

  async function handleInstallUpdate() {
    if (markdownDocument.isDirty) {
      showAppToast(t.updateSaveFirst, 'warning')
      return
    }

    await installUpdate()
  }

  const { active: isFocusReading, toggle: toggleFocusReading, progressRef } = useFocusReading(
    previewPanelRef, !isWelcomeVisible && viewMode === 'preview' ? documentSessionId : null,
    !reserveBrowserF11, closeMenu,
  )
  const isOutlineVisible = viewMode === 'preview' && isOutlineOpen
  const workspaceClasses = [
    'workspace',
    viewMode === 'preview' && isOutlineOpen ? 'outline-open' : '',
    viewMode === 'preview' && !isOutlineOpen ? 'outline-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const nativeFileTitle = fileAccess.supportsNativeFiles
    ? undefined
    : t.nativeFileUnavailable
  const canRevealFiles = fileAccess.canRevealFile ?? fileAccess.supportsNativeFiles
  const updateActionTitle = distribution === 'unsupported' ? t.updateUnavailable : undefined
  const openDefaultApps = distribution === 'windows-packaged' && appUpdateClient.openDefaultApps
  const handleDefaultApps = openDefaultApps ? () => {
    closeMenu()
    void openDefaultApps().catch(() => showAppToast(t.defaultAppsFallback, 'error'))
  } : undefined
  const newTitle = withShortcutTitle(t.createNewLabel, { key: 'n' }, shortcutPlatform)
  const openTitle = withShortcutTitle(t.openLabel, { key: 'o' }, shortcutPlatform)
  const saveTitle = withShortcutTitle(t.saveLabel, { key: 's' }, shortcutPlatform)
  const saveAsTitle = withShortcutTitle(t.saveAsLabel, { key: 's', shiftKey: true }, shortcutPlatform)
  const previewPanelStyle = { '--preview-zoom': previewZoom } as CSSProperties
  const lineStartOffsets = useMemo(
    () => getLineStartOffsets(markdownDocument.content),
    [markdownDocument.content],
  )

  function openResult(path: string, folder: boolean) {
    void fileAccess.openExportResult?.(path, folder).catch((error) => showAppToast(getErrorMessage(error), 'error'))
  }

  return (
    <main
      className={`app-shell view-${viewMode} ${isWelcomeVisible ? 'welcome-open' : ''}`}
      data-focus-reading={isFocusReading || undefined}
      data-mdview-color-theme={effectiveTheme}
      lang={getLanguageLocale(language)}
    >
      {isFocusReading && <div className="reading-progress" aria-hidden="true" ref={progressRef} />}
      <AppToolbar
        onReadingBack={canBack && !isWelcomeVisible ? () => moveReadingHistory('back') : undefined}
        onReadingForward={canForward && !isWelcomeVisible ? () => moveReadingHistory('forward') : undefined}
        enableReadingHistoryShortcut={!reserveBrowserF11}
        focusReading={isFocusReading}
        onFocusReading={viewMode === 'preview' && !isWelcomeVisible ? toggleFocusReading : undefined}
        enableFocusShortcut={!reserveBrowserF11}
        activeMenu={activeMenu}
        isExporting={isExporting}
        saveStateLabel={isSaving ? t.saving : !markdownDocument.path ? t.notSavedToFile : markdownDocument.isDirty ? t.unsaved : t.saved}
        hasUnsavedChanges={!markdownDocument.path || markdownDocument.isDirty}
        failedRecentPaths={failedRecentPaths}
        recentFilesHidden={recentFilesHidden}
        onToggleRecentVisibility={() => setRecentFilesHidden((hidden) => !hidden)}
        onRemoveRecent={forgetRecentFile}
        onLocateRecent={(path) => void handleLocateRecentFile(path)}
        canRevealFiles={canRevealFiles}
        documentPath={markdownDocument.path}
        documentTitle={markdownDocument.title}
        isSaving={isSaving}
        isWelcomeVisible={isWelcomeVisible}
        language={language}
        menuBarRef={menuBarRef}
        onMenuKeyDown={handleMenuKeyDown}
        nativeFileTitle={nativeFileTitle}
        newTitle={newTitle}
        openTitle={openTitle}
        recentFiles={recentFiles}
        saveAsTitle={saveAsTitle}
        saveTitle={saveTitle}
        supportsAppUpdates={supportsAppUpdates && distribution !== 'windows-packaged'}
        onDefaultApps={handleDefaultApps}
        showDesktopDownload={showDesktopDownload}
        onOpenInDesktop={openInDesktop && (() => {
          void openInDesktop(markdownDocument.content).catch(() => {
            showAppToast(t.desktopOpenFailed, 'error')
          })
        })}
        t={t}
        updateActionTitle={updateActionTitle}
        updatePhase={updatePhase}
        viewMode={viewMode}
        windowFrame={windowFrame}
        onWindowPinError={() => showAppToast(t.windowPinFailed, 'error')}
        onAbout={handleOpenAboutFromAppMenu}
        onShortcuts={() => {
          closeMenu()
          menuBarRef.current?.querySelector<HTMLButtonElement>('[data-menu-trigger="app"]')?.focus()
          setIsShortcutsOpen(true)
        }}
        onCheckUpdates={() => void handleCheckForUpdates()}
        onClearRecent={handleClearRecentFiles}
        onExportDocx={() => void handleExportDocx()}
        onExportHtml={() => void handleExportHtml()}
        onExportPdf={() => void handleExportPdf()}
        onImportDocx={fileAccess.docxImport ? openDocxImport : undefined}
        onLanguage={handleLanguageSelect}
        onNew={handleNewDocumentWithPreviewPreload}
        onOpen={() => void handleOpenFileWithPreviewPreload()}
        onOpenRecent={(path) => void handleOpenRecentFileWithPreviewPreload(path)}
        onOpenReadingSettings={handleOpenReadingSettings}
        onFind={documentSearch.open}
        isFindOpen={documentSearch.isOpen}
        findTitle={withShortcutTitle(t.find, { key: 'f' }, shortcutPlatform)}
        onReveal={(path) => void handleRevealRecentFile(path)}
        onSave={() => void handleSaveFile()}
        onSaveAs={() => void handleSaveFileAs()}
        onToggleMenu={toggleMenu}
        onViewMode={(mode) => {
          prepareViewChange(viewMode, mode)
          if (mode === 'edit') freezePreview()
          if (mode === 'split') prepareSplitPreview()
          setViewMode(mode)
        }}
      />

      {isWelcomeVisible ? (
        <WelcomeWorkspace
          showDesktopDownload={showDesktopDownload}
          recentFiles={recentFiles}
          failedRecentPaths={failedRecentPaths}
          recentFilesHidden={recentFilesHidden}
          onToggleRecentVisibility={() => setRecentFilesHidden((hidden) => !hidden)}
          onRemoveRecent={forgetRecentFile}
          onLocateRecent={(path) => void handleLocateRecentFile(path)}
          onReveal={canRevealFiles ? (path) => void handleRevealRecentFile(path) : undefined}
          canOpenFiles={fileAccess.supportsNativeFiles}
          statusMessage={welcomeStatus}
          onNew={handleNewDocumentWithPreviewPreload}
          onOpen={handleOpenFileWithPreviewPreload}
          onImportDocx={fileAccess.docxImport ? openDocxImport : undefined}
          onOpenRecent={handleOpenRecentFileWithPreviewPreload}
          onClearRecent={handleClearRecentFiles}
          t={t}
        />
      ) : <>
        {externalFileState ? <ExternalFileBanner
          state={externalFileState}
          labels={{ conflict: t.externalFileConflict, missing: t.externalFileMissing, keepEdits: t.keepMyEdits, reload: t.reloadDiskVersion, retry: t.retryFile, saveAs: t.saveAs }}
          onKeepEdits={handleKeepLocalEdits}
          onReload={() => {
            if (window.confirm(t.reloadDiskVersion)) handleReloadDiskVersion()
          }}
          onRetry={() => void retryExternalFile()}
          onSaveAs={() => void handleSaveFileAs()}
        /> : null}
        <section className={workspaceClasses} aria-label={t.workspace} style={{ '--split-editor-width': `${splitLayout.ratio}%` } as CSSProperties}>
        <DocumentSearchBar
          activeIndex={documentSearch.activeIndex}
          inputRef={documentSearch.inputRef}
          isOpen={documentSearch.isOpen}
          isReplaceOpen={documentSearch.isReplaceOpen}
          isSourceSearch={documentSearch.isSourceSearch}
          isSearchPending={documentSearch.isSearchPending}
          labels={{
            clear: t.clearFind,
            close: t.closeFind,
            find: t.find,
            findInPreview: t.findInPreview,
            findInSource: t.findInSource,
            noResults: t.findNoResults,
            searching: t.findSearching,
            matchCount: t.findMatchCount,
            next: t.findNext,
            previous: t.findPrevious,
            replace: t.replaceCurrent,
            replaceAll: t.replaceAll,
            replaceCurrent: t.replaceCurrent,
            replacement: t.replacement,
            toggleReplace: t.toggleReplace,
          }}
          matchCount={documentSearch.matchCount}
          onClose={documentSearch.close}
          onMove={documentSearch.move}
          onQueryChange={documentSearch.setQuery}
          onReplaceAll={documentSearch.replaceAll}
          onReplaceCurrent={documentSearch.replaceCurrent}
          onReplacementChange={documentSearch.setReplacement}
          onToggleReplace={() => documentSearch.setIsReplaceOpen((current) => !current)}
          query={documentSearch.query}
          replacement={documentSearch.replacement}
        />
        {isOutlineVisible ? (
          <aside
            className="outline-panel"
            aria-label={t.outlinePanel}
            style={{ width: `${outlineWidth}px` }}
          >
            <DocumentOutline
              collapsedIds={collapsedOutlineIds}
              onSetSubtree={setOutlineSubtree}
              onToggleBranch={toggleOutlineBranch}
              onSetAllBranches={setAllOutlineBranches}
              items={outlineItems}
              activeId={activeOutlineId}
              maxDepth={outlineDepth}
              onJump={jumpFromOutline}
              onMaxDepthChange={setOutlineDepth}
              onClose={closeOutline}
              t={t}
            />
          </aside>
        ) : null}
        {isOutlineVisible ? (
          <div
            className="outline-resizer"
            role="separator"
            aria-label={t.resizeOutline}
            aria-orientation="vertical"
            aria-valuemin={MIN_OUTLINE_WIDTH}
            aria-valuemax={MAX_OUTLINE_WIDTH}
            aria-valuenow={outlineWidth}
            tabIndex={0}
            onPointerDown={(event) => beginOutlineResize(event.clientX)}
            onKeyDown={handleOutlineResizeKey}
          />
        ) : null}
        {viewMode === 'preview' && !isOutlineOpen ? (
          <button
            type="button"
            className="outline-reopen"
            onClick={openOutline}
            aria-label={t.expandOutline}
          >
            <PanelLeftOpen aria-hidden="true" />
          </button>
        ) : null}
        <section className="editor-panel" aria-label={t.sourceEditorPanel}>
          <MarkdownEditor
            ref={editorRef}
            value={markdownDocument.content}
            searchMatch={documentSearch.activeSourceMatch}
            historyKey={documentSessionId}
            onChange={handleContentChange}
            onImportImages={(files, selection) => void importImages(files, selection)}
            supportsImageImport={fileAccess.supportsImageImport}
            isImportingImages={isImportingImages}
            imageImportBusyLabel={imageImportProgress
              ? t.imageImportProgress(imageImportProgress.completed, imageImportProgress.total)
              : t.imageImportPreparing}
            imageDropLabel={t.imageDropLabel}
            onSelectionChange={editorSelectionStore.setSelection}
            label={t.markdownSource}
            placeholder={t.editorPlaceholder}
            t={t}
            showToolbar={viewMode !== 'preview'}
            toolbarEnd={viewMode === 'split' ? (
              <SplitScrollControl
                disableLabel={t.disableSplitScrollSync}
                enableLabel={t.enableSplitScrollSync}
                enabled={isSplitScrollSyncEnabled}
                statusLabel={isSplitScrollSyncEnabled ? t.splitScrollSyncEnabled : t.splitScrollSyncDisabled}
                onToggle={handleToggleSplitScrollSync}
              />
            ) : undefined}
          />
          <ImageImportNotice
            count={failedImageImports.length}
            dismissLabel={t.imageImportDismiss}
            message={t.imageImportRetryNotice}
            onDismiss={dismissFailedImages}
            onRetry={() => void retryFailedImages(editorSelectionStore.getSnapshot())}
            retryLabel={t.imageImportRetry}
          />
        </section>
        {viewMode === 'split' ? <div className="split-resizer" role="separator" aria-label={t.resizeSplit}
          aria-orientation="vertical" aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(splitLayout.ratio)} tabIndex={0}
          onPointerDown={splitLayout.onPointerDown} onPointerMove={splitLayout.onPointerMove}
          onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
          onDoubleClick={splitLayout.reset} onKeyDown={splitLayout.onKeyDown} /> : null}
        <section
          className="preview-panel"
          aria-label={t.previewPanel}
          ref={previewPanelRef}
          style={previewPanelStyle}
        >
          <Suspense fallback={<PreviewLoading label={t.previewLoading} />}>
            <LazyMarkdownPreview
              content={previewContent}
              documentKey={documentSessionId}
              theme={effectiveTheme}
              previewRef={previewRef}
              sourcePath={markdownDocument.path}
              readLocalImageFile={fileAccess.readLocalImageFile}
              onOpenMarkdownLink={handleOpenMarkdownLink}
              onFragmentJump={recordJump}
              onEditSource={viewMode !== 'edit' && previewContent === markdownDocument.content ? handleEditSource : undefined}
              onCopyContent={viewMode !== 'edit' ? handleCopyContent : undefined}
              onCopyImage={viewMode !== 'edit' ? handleCopySectionImage : undefined}
              onExportSectionImage={viewMode !== 'edit' ? handleExportSectionImage : undefined}
              isExportingImage={isExporting}
              labels={t.previewLabels}
              searchQuery={viewMode === 'preview' ? documentSearch.appliedQuery : ''}
              activeSearchIndex={documentSearch.activeIndex}
              onSearchMatchCountChange={documentSearch.setPreviewMatchCount}
            />
          </Suspense>
        </section>
        {zoom && (
          <Toast key={zoom.id} id={zoom.id} label={t.toastNotification} placement="preview"
            showPreviewLayer={viewMode !== 'edit'} onDismiss={dismissToast}>
            {zoom.message}
          </Toast>
        )}
      </section>
      {!isFocusReading && <EditorStatusBar
        key={documentSessionId}
        content={markdownDocument.content}
        mode={viewMode}
        session={documentSessionId}
        editorRef={editorRef}
        previewPanelRef={previewPanelRef}
        previewRef={previewRef}
        hasFile={Boolean(markdownDocument.path)}
        isDirty={markdownDocument.isDirty}
        isSaving={isSaving}
        labels={{
          characterCount: t.characterCount,
          cursorPosition: t.cursorPosition,
          documentStatus: t.documentStatus,
          readingTime: t.readingTime,
          readingProgress: t.readingProgress,
          remainingReadingTime: t.remainingReadingTime,
          selection: t.selectionStatistics,
          saved: t.saved,
          notSavedToFile: t.notSavedToFile,
          saving: t.saving,
          unsaved: t.unsaved,
          wordCount: t.wordCount,
        }}
        lineStartOffsets={lineStartOffsets}
        selectionStore={editorSelectionStore}
      />}
      </>}
      <div className="toast-stack">
        {exportProgress && <Toast label={t.toastNotification} kind="progress">{exportProgress}</Toast>}
        {imageImportProgress && <Toast label={t.toastNotification} kind="progress">
          {t.imageImportProgress(imageImportProgress.completed, imageImportProgress.total)}
        </Toast>}
        {toasts.map(({ id, message, kind, path }) => (
          <Toast key={id} id={id} kind={kind} label={t.toastNotification} onDismiss={dismissToast}
            closeLabel={kind === 'error' || kind === 'warning' || path ? t.dismissToast : undefined}
            actions={path && fileAccess.openExportResult ? (
              <>
                <button type="button" title={t.openExportFile} aria-label={t.openExportFile} onClick={() => openResult(path, false)}>
                  <FileOutput size={16} />
                </button>
                <button type="button" title={t.openExportFolder} aria-label={t.openExportFolder} onClick={() => openResult(path, true)}>
                  <FolderOpen size={16} />
                </button>
              </>
            ) : null}>
            {message}
          </Toast>
        ))}
      </div>
      {(pendingDraft || isAboutOpen || isReadingSettingsOpen || isDocxImportOpen || updatePhase !== 'idle') ? (
        <Suspense fallback={null}>
          <AppDialogs
            availableUpdate={availableUpdate}
            distribution={distribution}
            isAboutOpen={isAboutOpen}
            isDocxImportOpen={isDocxImportOpen}
            docxImportPhase={docxImportPhase}
            docxImportStatus={docxImportStatus}
            isReadingSettingsOpen={isReadingSettingsOpen}
            pendingDraft={pendingDraft}
            readingPreferences={readingPreferences}
            t={t}
            updateErrorMessage={updateErrorMessage}
            updatePhase={updatePhase}
            updateProgress={updateProgress}
            onCheckUpdates={() => void handleCheckForUpdates()}
            onCloseAbout={() => setIsAboutOpen(false)}
            onCloseReadingSettings={() => setIsReadingSettingsOpen(false)}
            onDismissUpdate={dismissUpdateDialog}
            onDiscardDraft={discardPendingDraft}
            onInstallUpdate={() => void handleInstallUpdate()}
            onOpenPortableDownload={() => void openPortableDownload()}
            onRestoreDraft={() => void restorePendingDraft()}
            onUpdateReadingPreferences={updateReadingPreferences}
            onCloseDocxImport={closeDocxImport}
            onConvertDocx={() => void convertDocx()}
            onInstallDocx={() => void installDocxImport()}
            onRefreshDocxImport={() => void checkDocxImport()}
            onSelectDocxPython={() => void selectDocxPython()}
            onOpenPythonDownload={() => void openExternalLink('https://www.python.org/downloads/')}
          />
        </Suspense>
      ) : null}
      {isShortcutsOpen ? <Suspense fallback={null}><ShortcutsDialog language={language} onClose={() => setIsShortcutsOpen(false)} /></Suspense> : null}
      <UnsavedChangesDialog open={pendingUnsavedTitle !== null} title={pendingUnsavedTitle ?? markdownDocument.title}
        saving={isSaving} canSave={fileAccess.supportsNativeFiles} onChoose={(choice) => void resolveUnsavedChanges(choice)} t={t} />
    </main>
  )
}

function PreviewLoading({ label }: { label: string }) {
  return <div className="preview-loading" role="status">{label}</div>
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : translations.en.fileOperationFailed
}

function TranslationLoadingWorkspace(props: Omit<AppWorkspaceProps, 't'>) {
  const t = use(loadTranslation(props.language))
  return <AppWorkspace {...props} t={t} />
}

function LocalizedApp(props: AppProps) {
  const [language, setLanguage] = useState<AppLanguage>(() => props.initialLanguage ?? loadAppLanguage())
  const languageRequestRef = useRef(0)
  useEffect(() => {
    document.documentElement.lang = getLanguageLocale(language)
  }, [language])
  const t = getLoadedTranslation(language)

  function handleLanguageSelect(nextLanguage: AppLanguage) {
    const request = ++languageRequestRef.current
    void loadTranslation(nextLanguage).then(() => {
      if (request !== languageRequestRef.current) return
      setLanguage(nextLanguage)
      saveAppLanguage(nextLanguage)
    })
  }

  const workspaceProps = { ...props, language, onLanguageSelect: handleLanguageSelect }
  return t
    ? <AppWorkspace {...workspaceProps} t={t} />
    : <TranslationLoadingWorkspace {...workspaceProps} />
}

export default function App(props: AppProps) {
  return (
    <ShortcutSettingsProvider><Suspense fallback={<div className="app-language-loading" role="status" aria-label="MDView"><AppLogo /></div>}>
      <LocalizedApp {...props} />
    </Suspense></ShortcutSettingsProvider>
  )
}
