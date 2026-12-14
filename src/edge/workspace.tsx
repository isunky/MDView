import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../App'
import '../index.css'
import { loadReadingPreferences, resolveEffectiveReadingTheme } from '../domain/readingPreferences'
import { bootstrapReadingTheme } from '../platform/readingTheme'
import { unsupportedAppUpdateClient } from '../platform/unsupportedAppUpdates'
import { edgeFileAccess } from './edgeFileAccess'

bootstrapReadingTheme(loadReadingPreferences, (preferences, systemTheme) =>
  resolveEffectiveReadingTheme(preferences.themeMode, systemTheme),
)

export function mountWorkspace() {
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      appUpdateClient={unsupportedAppUpdateClient}
      fileAccess={edgeFileAccess}
      supportsAppUpdates={false}
      reserveBrowserF11
      showDesktopDownload
      openInDesktop={async (content) => {
        if (!await chrome.permissions.request({ permissions: ['nativeMessaging'] })) return
        if (new TextEncoder().encode(JSON.stringify({ content })).length > 8 * 1024 * 1024) {
          throw new Error('Document exceeds the desktop transfer limit.')
        }
        const reply = await chrome.runtime.sendNativeMessage('com.mdview.desktop', { content })
        if (!reply || typeof reply !== 'object' || !('ok' in reply) || reply.ok !== true) {
          throw new Error('Desktop handoff failed.')
        }
      }}
    />
  </StrictMode>,
  )
}
