import './startup.css'

const label = document.querySelector('#import-status')
if (label && new URLSearchParams(location.search).has('import')) {
  label.textContent = chrome.i18n.getMessage('importingPage')
}

void (async () => {
  const [{ mountWorkspace }] = await Promise.all([
    import('./workspace'),
    import('./edgeFileAccess').then(({ edgeFileAccess }) => edgeFileAccess.readStartupMarkdownFile()),
  ])
  mountWorkspace()
})()
