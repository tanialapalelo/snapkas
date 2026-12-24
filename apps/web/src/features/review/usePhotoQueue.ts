import { useEffect, useRef, useState } from 'react'
import { extractPhoto, type Draft } from '../../lib/api'
import { createLimiter } from '../../lib/limiter'
import { newId } from '../../lib/uuid'
import { resizeImage } from '../../lib/resizeImage'

const MAX_UPLOADS = 3

export type Card = { id: string; name: string } & (
  | { status: 'reading' }
  | { status: 'ready'; draft: Draft }
  | { status: 'failed' }
)

/** One card per photo, added by picking, dropping or pasting. */
export function usePhotoQueue() {
  const [cards, setCards] = useState<Card[]>([])
  const [run] = useState(() => createLimiter(MAX_UPLOADS))

  function add(files: Iterable<File>) {
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue
      const card = { id: newId(), name: file.name }
      setCards((all) => [...all, { ...card, status: 'reading' }])
      const update = (next: Card) => setCards((all) => all.map((c) => (c.id === card.id ? next : c)))
      run(async () => extractPhoto(await resizeImage(file))).then(
        (draft) => update({ ...card, status: 'ready', draft }),
        () => update({ ...card, status: 'failed' }),
      )
    }
  }

  const addRef = useRef(add)
  useEffect(() => {
    addRef.current = add
  })

  // Drop and paste work anywhere on the page.
  useEffect(() => {
    const take = (event: Event, data: DataTransfer | null) => {
      if (!data?.files.length) return
      event.preventDefault()
      addRef.current(data.files)
    }
    const paste = (event: ClipboardEvent) => take(event, event.clipboardData)
    const drop = (event: DragEvent) => take(event, event.dataTransfer)
    // Without this the browser opens a dropped file instead.
    const over = (event: DragEvent) => event.preventDefault()
    window.addEventListener('paste', paste)
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
    }
  }, [])

  const remove = (id: string) => setCards((all) => all.filter((c) => c.id !== id))

  return { cards, add, remove }
}
