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

  let handled = false
  function handleCopy(event: ClipboardEvent) {
    if (!event.clipboardData) return
    event.preventDefault()
    event.clipboardData.setData('text/html', html)
    event.clipboardData.setData('text/plain', text)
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
