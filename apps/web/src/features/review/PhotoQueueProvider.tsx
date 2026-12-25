import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, extractPhoto, type Transaction } from '../../lib/api'
import { createLimiter } from '../../lib/limiter'
import { resizeImage } from '../../lib/resizeImage'
import { newId } from '../../lib/uuid'
import { PhotoQueueContext, type Card } from './usePhotoQueue'

const MAX_UPLOADS = 3

type Job = { file: File; abort: AbortController }

/** Holds the cards above the screens, so moving around never loses one. */
export function PhotoQueueProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [cards, setCards] = useState<Card[]>([])
  const [saved, setSaved] = useState<Transaction | null>(null)
  const [run] = useState(() => createLimiter(MAX_UPLOADS))
  const jobs = useRef(new Map<string, Job>())

  // Signing out drops the queue; nothing more should be uploaded.
  useEffect(() => {
    const running = jobs.current
    return () => running.forEach((job) => job.abort.abort())
  }, [])

  function read(id: string, name: string, file: File) {
    const abort = new AbortController()
    jobs.current.set(id, { file, abort })
    const update = (next: Card) => setCards((all) => all.map((c) => (c.id === id ? next : c)))
    run(async () => {
      abort.signal.throwIfAborted()
      const image = await resizeImage(file)
      abort.signal.throwIfAborted()
      return extractPhoto(image, abort.signal)
    }).then(
      (draft) => update({ id, name, status: 'ready', draft }),
      (failure: unknown) => {
        if (abort.signal.aborted) return
        if (failure instanceof ApiError && failure.status === 401) client.setQueryData(['me'], null)
        const reason = failure instanceof ApiError ? failure.message : 'the photo did not reach Snapkas'
        update({ id, name, status: 'failed', reason })
      },
    )
  }

  function add(files: Iterable<File>) {
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue
      const id = newId()
      setSaved(null)
      setCards((all) => [...all, { id, name: file.name, status: 'reading' }])
      read(id, file.name, file)
    }
  }

  function retry(id: string) {
    const job = jobs.current.get(id)
    if (!job) return
    setCards((all) => all.map((c) => (c.id === id ? { id, name: c.name, status: 'reading' } : c)))
    read(id, job.file.name, job.file)
  }

  function remove(id: string) {
    jobs.current.get(id)?.abort.abort()
    jobs.current.delete(id)
    setCards((all) => all.filter((c) => c.id !== id))
  }

  function confirmed(id: string, transaction: Transaction) {
    remove(id)
    setSaved(transaction)
  }

  return <PhotoQueueContext value={{ cards, add, retry, remove, saved, confirmed }}>{children}</PhotoQueueContext>
}
