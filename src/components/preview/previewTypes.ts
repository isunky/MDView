import type { GithubAlertTitles } from '../../domain/githubAlerts'

export type MarkdownPreviewLabels = {
  previewContextMenu: string
  copyFormatted: string
  copyPlain: string
  copyImage: string
  exportLongImage: string
  editHere: string
  githubAlertTitles: GithubAlertTitles
  footnoteSection: string
  footnoteTitle: (number: string) => string
  footnoteJump: string
  footnoteClose: string
  footnoteReturn: (number: number, occurrence: number) => string
  copyCode: string
  wrapCode: string
  viewTable: string
  closeTable: string
  copyExcel: string
  tableCopyFailed: string
  copiedCode: string
  collapseChapter: (title: string) => string
  expandChapter: (title: string) => string
  plainCodeBlock: string
  codeBlock: (language: string) => string
  mermaidDiagram: string
  mermaidLoading: string
  mermaidError: string
  openMermaidPreview: string
  closeMermaidPreview: string
  previewZoomIn: string
  previewZoomOut: string
  previewReset: string
  previewInteractionHint: string
  previewPrevious: string
  previewNext: string
  previewPosition: (current: number, total: number) => string
  previewSave: string
  previewSaving: string
  previewSaved: string
  previewSaveCanceled: string
  previewSaveFailed: string
  previewReadFailed?: string
  previewRenderFailed?: string
  previewWriteFailed?: string
  imagePreview: string
  closeImagePreview: string
  imagePreviewAlt: (alt: string) => string
}
