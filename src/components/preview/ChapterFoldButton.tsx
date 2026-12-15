import { useContext } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { ChapterFoldContext } from './chapterFoldContext'

export function ChapterFoldButton({ chapter, title, collapse, expand }: {
  chapter: string
  title: string
  collapse: (title: string) => string
  expand: (title: string) => string
}) {
  const controls = useContext(ChapterFoldContext)
  if (!controls) return null
  const folded = controls.folded.has(chapter)
  const label = (folded ? expand : collapse)(title)
  const Icon = folded ? ChevronRight : ChevronDown
  return <button type="button" className="chapter-fold-button" aria-label={label} title={label}
    aria-expanded={!folded} onClick={() => controls.toggle(chapter)}><Icon size={14} aria-hidden="true" /></button>
}
