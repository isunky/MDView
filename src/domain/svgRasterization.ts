export async function rasterizeSvgToPng(svg: Blob, backgroundColor = '#ffffff') {
  const url = URL.createObjectURL(svg)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Unable to render the diagram.'))
      image.src = url
    })
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height) throw new Error('Invalid diagram dimensions.')
    const scale = Math.min(2, 4096 / width, 4096 / height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image rendering is unavailable.')
    context.fillStyle = backgroundColor
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error('Unable to create the image.')), 'image/png',
    ))
    return { blob, width, height }
  } finally { URL.revokeObjectURL(url) }
}
