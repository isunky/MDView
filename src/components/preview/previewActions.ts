import type { KeyboardEvent } from 'react'
import { matchesShortcut } from '../../platform/keyboardShortcuts'

export type PreviewClipboardFormat = 'formatted' | 'plain'
type PreviewActionId = PreviewClipboardFormat | 'image' | 'copyImage' | 'edit'

export const previewShortcuts = {
  edit: null,
  copyImage: null,
  formatted: { key: 'c', altKey: false },
  plain: { key: 'c', altKey: true },
  image: { key: 'e', altKey: true },
} as const

export type PreviewAction = { id: PreviewActionId; label: string; run: () => void; disabled?: boolean }

export function runPreviewShortcut(event: KeyboardEvent<HTMLElement>, actions: PreviewAction[]) {
  const action = actions.find(({ id, disabled }) => !disabled && previewShortcuts[id] && matchesShortcut(event, previewShortcuts[id]))
  if (!action) return false
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) action.run()
  return true
}
