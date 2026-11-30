import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { isExternalWebUrl, openExternalLink } from '../../platform/externalLinks'

type ReleaseNotesProps = {
  label: string
  notes: string
}

export default function ReleaseNotes({ label, notes }: ReleaseNotesProps) {
  return (
    <section className="update-notes" aria-label={label}>
      <h3>{label}</h3>
      <div className="update-notes-content">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a({ href, children, node, ...props }) {
              void node
              if (!isExternalWebUrl(href)) return <span>{children}</span>
              return (
                <a
                  {...props}
                  href={href}
                  rel="noreferrer"
                  onClick={(event) => {
                    event.preventDefault()
                    void openExternalLink(href).catch((error) => console.error('Failed to open release note link', error))
                  }}
                >
                  {children}
                </a>
              )
            },
          }}
        >
          {notes}
        </ReactMarkdown>
      </div>
    </section>
  )
}
