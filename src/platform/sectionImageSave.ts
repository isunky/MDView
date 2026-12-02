import { invoke } from '@tauri-apps/api/core'

export type SectionImageFile = { blob: Blob; filename: string; extension: 'png' | 'zip' }

export async function packageSectionImages(pages: Blob[], title: string): Promise<SectionImageFile> {
  const stem = Array.from(title.replace(/[<>:"/\\|?*]/g, '-').trim())
    .filter((character) => character.charCodeAt(0) >= 32)
    .slice(0, 100).join('').replace(/[. ]+$/g, '') || 'MDView'
  if (pages.length === 1) return { blob: pages[0], filename: `${stem}.png`, extension: 'png' }
  const { default: JSZip } = await import('jszip')
  const archive = new JSZip()
  for (const [index, page] of pages.entries()) {
    archive.file(`${stem}-${String(index + 1).padStart(2, '0')}.png`, await page.arrayBuffer())
  }
  return { blob: await archive.generateAsync({ type: 'blob' }), filename: `${stem}.zip`, extension: 'zip' }
}

export async function saveSectionImageFile({ blob, filename, extension }: SectionImageFile): Promise<string | null> {
  if ('__TAURI_INTERNALS__' in window) {
    const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()))
    return extension === 'png'
      ? invoke('export_preview_image_dialog', { bytes, defaultPath: filename, extension })
      : invoke('export_section_image_archive_dialog', { bytes, defaultPath: filename })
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
