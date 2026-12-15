import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'

type Location = { path: string | null; session: string; scrollTop: number }
type Direction = 'back' | 'forward'
type History = Record<Direction, Location[]>
type OpenDocument = (path: string, beforeLoad: (resolvedPath: string) => void) => Promise<boolean>
const empty: History = { back: [], forward: [] }
const limit = 100

export function useReadingHistory({ path, session, panel, openDocument, restoreHere, cancelHeadingJump }: {
  path: string | null
  session: string
  panel: RefObject<HTMLElement | null>
  openDocument: OpenDocument
  restoreHere: (scrollTop: number) => void
  cancelHeadingJump: () => void
}) {
  const stacks = useRef<History>(empty)
  const [history, setHistory] = useState(empty)
  const busy = useRef(false)
  const linkedLoad = useRef(false)
  const navigationRestore = useRef<{ path: string; scrollTop?: number } | null>(null)
  const update = useCallback((next: History) => {
    stacks.current = next
    setHistory(next)
  }, [])
  useLayoutEffect(() => {
    if (linkedLoad.current) linkedLoad.current = false
    else update(empty)
  }, [session, update])

  const capture = useCallback((): Location => ({ path, session, scrollTop: panel.current?.scrollTop ?? 0 }), [panel, path, session])
  const record = useCallback((location: Location) => {
    const previous = stacks.current.back.at(-1)
    if (previous?.session === location.session && previous.scrollTop === location.scrollTop) {
      if (stacks.current.forward.length) update({ ...stacks.current, forward: [] })
      return
    }
    update({ back: [...stacks.current.back, location].slice(-limit), forward: [] })
  }, [update])
  const recordJump = useCallback(() => {
    if (!busy.current) record(capture())
  }, [capture, record])

  const openLink = useCallback(async (target: string, headingId?: string) => {
    if (busy.current) return false
    const origin = capture()
    busy.current = true
    try {
      const opened = await openDocument(target, (resolvedPath) => {
        linkedLoad.current = true
        if (headingId) navigationRestore.current = { path: resolvedPath }
      })
      if (opened) {
        if (origin.path) record(origin)
        else update(empty)
      }
      return opened
    } finally {
      busy.current = false
    }
  }, [capture, openDocument, record, update])

  const move = useCallback(async (direction: Direction) => {
    const before = stacks.current
    const target = before[direction].at(-1)
    if (busy.current || !target) return
    const origin = capture()
    const other = direction === 'back' ? 'forward' : 'back'
    busy.current = true
    try {
      if (target.session === origin.session || (target.path && target.path === origin.path)) {
        cancelHeadingJump()
        restoreHere(target.scrollTop)
      } else {
        if (!target.path || !await openDocument(target.path, (resolvedPath) => {
          cancelHeadingJump()
          linkedLoad.current = true
          navigationRestore.current = { path: resolvedPath, scrollTop: target.scrollTop }
        })) return
      }
      update({ ...before, [direction]: before[direction].slice(0, -1), [other]: [...before[other], origin].slice(-limit) })
    } finally {
      busy.current = false
    }
  }, [cancelHeadingJump, capture, openDocument, restoreHere, update])

  const takeNavigationRestore = useCallback((target: string | null) => {
    const pending = navigationRestore.current
    navigationRestore.current = null
    return pending?.path === target ? pending : null
  }, [])
  return { canBack: history.back.length > 0, canForward: history.forward.length > 0, recordJump, openLink, move, takeNavigationRestore }
}
