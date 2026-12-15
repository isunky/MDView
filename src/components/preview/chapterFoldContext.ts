import { createContext } from 'react'

export const ChapterFoldContext = createContext<{
  folded: ReadonlySet<string>
  toggle: (key: string) => void
} | null>(null)
