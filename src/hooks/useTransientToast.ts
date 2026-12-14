import { useCallback, useRef, useState } from 'react'

export type ToastKind = 'success' | 'info' | 'warning' | 'error'
export type Notify = (message: string, kind?: ToastKind, path?: string | null) => void

type Notice = { id: number; message: string; kind: ToastKind; path?: string | null }

export function useTransientToast() {
  const sequence = useRef(0)
  const [toasts, setToasts] = useState<Notice[]>([])
  const [zoom, setZoom] = useState<{ id: number; message: string } | null>(null)

  const showAppToast = useCallback<Notify>((message, kind = 'info', path) => {
    const next = { id: ++sequence.current, message, kind, path }
    setToasts((current) => [
      ...current.filter((item) => item.message !== message || item.path !== path || item.kind !== kind),
      next,
    ].slice(-3))
  }, [])

  const showPreviewToast = useCallback((message: string) => {
    setZoom({ id: ++sequence.current, message })
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id))
    setZoom((current) => current?.id === id ? null : current)
  }, [])

  return { showAppToast, showPreviewToast, toasts, zoom, dismissToast }
}
