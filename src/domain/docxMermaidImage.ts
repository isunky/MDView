import { renderMermaidDiagram, sanitizeMermaidSvg } from './mermaidRenderer'
import { rasterizeSvgToPng } from './svgRasterization'

let diagramId = 0

export async function renderMermaidToPng(chart: string) {
  const { svg } = await renderMermaidDiagram(`mdview-docx-mermaid-${++diagramId}`, chart, 'light')
  const { blob, width, height } = await rasterizeSvgToPng(
    new Blob([sanitizeMermaidSvg(svg)], { type: 'image/svg+xml' }),
  )
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height }
}
