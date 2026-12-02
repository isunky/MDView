export async function writeFormattedClipboard({ html, text }: { html: string; text: string }) {
  if (navigator.clipboard?.write && typeof ClipboardItem === 'function') {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })])
      return
    } catch {
      // Some embedded browser engines reject ClipboardItem writes but accept copy events.
    }
  }

  writeClipboardWithCopyEvent({ 'text/html': html, 'text/plain': text })
}

export async function writePlainClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Fall back to the copy event where the clipboard API is unavailable.
    }
  }
  writeClipboardWithCopyEvent({ 'text/plain': text })
}

function writeClipboardWithCopyEvent(formats: Record<string, string>) {
  let handled = false
  function handleCopy(event: ClipboardEvent) {
    if (!event.clipboardData) return
    event.preventDefault()
    event.clipboardData.clearData()
    for (const [type, value] of Object.entries(formats)) event.clipboardData.setData(type, value)
    handled = true
  }
  document.addEventListener('copy', handleCopy)
  try {
    if (document.execCommand?.('copy') && handled) return
  } finally {
    document.removeEventListener('copy', handleCopy)
  }
  throw new Error('Unable to write formatted content to the clipboard.')
}
