import { invoke } from '@tauri-apps/api/core'

export type SectionImageFile = { blob: Blob; filename: string }

export function createSectionImageFile(blob: Blob, title: string): SectionImageFile {
  const stem = Array.from(title.replace(/[<>:"/\\|?*]/g, '-').trim())
    .filter((character) => character.charCodeAt(0) >= 32)
    .slice(0, 100).join('').replace(/[. ]+$/g, '') || 'MDView'
  return { blob, filename: `${stem}.png` }
}

export async function saveSectionImageFile({ blob, filename }: SectionImageFile): Promise<string | null> {
  if ('__TAURI_INTERNALS__' in window) {
    const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()))
    return invoke('export_preview_image_dialog', { bytes, defaultPath: filename, extension: 'png' })
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  try {
    link.click()
    return filename
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
