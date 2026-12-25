/** Longest side of an uploaded photo: enough to read a receipt. */
export const MAX_PHOTO_PX = 1600

const JPEG_QUALITY = 0.85

/** The size that keeps the shape and never exceeds maxPx, never scaling up. */
export function fitWithin(width: number, height: number, maxPx: number) {
  const scale = Math.min(1, maxPx / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export async function resizeImage(file: Blob, maxPx = MAX_PHOTO_PX): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxPx)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('no 2d canvas')
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('could not encode the photo'))), 'image/jpeg', JPEG_QUALITY),
  )
}
