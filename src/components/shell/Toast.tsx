import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CircleCheck, CircleAlert, TriangleAlert, Info, LoaderCircle, X } from 'lucide-react'
import type { ToastKind } from '../../hooks/useTransientToast'

const icons = { success: CircleCheck, info: Info, warning: TriangleAlert, error: CircleAlert, progress: LoaderCircle }
const durations = { success: 1800, info: 2000, warning: 4000, error: 6000, progress: 0 }

type ToastProps = {
  children: ReactNode
  label: string
  placement?: 'app' | 'preview'
  showPreviewLayer?: boolean
  kind?: ToastKind | 'progress'
  actions?: ReactNode
  closeLabel?: string
  id?: number
  onDismiss?: (id: number) => void
}

export function Toast({
  children, label, placement = 'app', showPreviewLayer = true, kind = 'info',
  actions, closeLabel, id, onDismiss,
}: ToastProps) {
  const preview = placement === 'preview'
  const Icon = icons[kind]
  const duration = preview ? 1000 : actions ? 6000 : durations[kind]
  const remaining = useRef(duration)
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hover || focused
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!duration || paused || id === undefined || !onDismiss) return
    const start = performance.now()
    const fade = window.setTimeout(() => setLeaving(true), Math.max(0, remaining.current - 140))
    const end = window.setTimeout(() => onDismiss(id), remaining.current)
    return () => {
      window.clearTimeout(fade)
      window.clearTimeout(end)
      remaining.current = Math.max(0, remaining.current - (performance.now() - start))
    }
  }, [duration, id, onDismiss, paused])

  const state = leaving && !paused ? ' toast--leaving' : ''
  if (preview) {
    return showPreviewLayer ? (
      <div className="toast-layer">
        <div className={`toast toast--zoom${state}`} role="status" aria-label={label}>{children}</div>
      </div>
    ) : null
  }

  return (
    <div className={`toast toast--app toast--${kind}${state}`}
      role={kind === 'error' ? 'alert' : 'status'} aria-label={label}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocused(true)} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}>
      <Icon className="toast-icon" size={17} aria-hidden="true" />
      <span className="toast-message">{children}</span>
      {actions}
      {closeLabel && id !== undefined && onDismiss && (
        <button type="button" title={closeLabel} aria-label={closeLabel} onClick={() => onDismiss(id)}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
