import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, extractPhoto, type Transaction } from '../../lib/api'
import { createLimiter } from '../../lib/limiter'
import { resizeImage } from '../../lib/resizeImage'
import { newId } from '../../lib/uuid'
import type { FormValues } from '../transactions/TransactionForm'
import { MAX_CARDS, PhotoQueueContext, type Card } from './usePhotoQueue'

const MAX_UPLOADS = 3

type Job = { file: File; preview: string; abort: AbortController }

/** Holds the cards above the screens, so moving around never loses one. */
const thumbnail = (file: File) => URL.createObjectURL?.(file) ?? ''
const release = (url: string) => url && URL.revokeObjectURL(url)

export function PhotoQueueProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [cards, setCards] = useState<Card[]>([])
  const [saved, setSaved] = useState<Transaction[]>([])
  const [run] = useState(() => createLimiter(MAX_UPLOADS))
  const jobs = useRef(new Map<string, Job>())
  // A ref: typing must not redraw every card.
  const typed = useRef(new Map<string, FormValues>())

  // Signing out drops the queue; nothing more should be uploaded.
  useEffect(() => {
    const running = jobs.current
    return () =>
      running.forEach((job) => {
        job.abort.abort()
        release(job.preview)
      })
  }, [])

  function read(id: string, name: string, file: File, preview: string) {
    const abort = new AbortController()
    jobs.current.set(id, { file, preview, abort })
    const update = (next: Card) => {
      // A new reading replaces what was typed over the old one. Not sooner: the
      // old form may still report its fields after "Try again" is pressed.
      typed.current.delete(id)
      setCards((all) => all.map((c) => (c.id === id ? next : c)))
    }
    run(async () => {
      abort.signal.throwIfAborted()
      const image = await resizeImage(file)
      abort.signal.throwIfAborted()
      return extractPhoto(image, name, abort.signal)
    }).then(
      (draft) => update({ id, name, preview, status: 'ready', draft }),
      (failure: unknown) => {
        if (abort.signal.aborted) return
        if (failure instanceof ApiError && failure.status === 401) client.setQueryData(['me'], null)
        const reason = failure instanceof ApiError ? failure.message : 'the photo did not reach Snapkas'
        update({ id, name, preview, status: 'failed', reason })
      },
    )
  }

  function add(files: Iterable<File>) {
    // jobs is current even between two renders, unlike cards.
    const images = [...files].filter((file) => file.type.startsWith('image/')).slice(0, MAX_CARDS - jobs.current.size)
    if (images.length === 0) return 0
    setSaved([])
    for (const file of images) {
      const id = newId()
      const preview = thumbnail(file)
      setCards((all) => [...all, { id, name: file.name, preview, status: 'reading' }])
      read(id, file.name, file, preview)
    }
    return images.length
  }

  function retry(id: string) {
    const job = jobs.current.get(id)
    if (!job) return
    setCards((all) => all.map((c) => (c.id === id ? { id, name: c.name, preview: c.preview, status: 'reading' } : c)))
    read(id, job.file.name, job.file, job.preview)
  }

  function remove(id: string) {
    const job = jobs.current.get(id)
    if (job) {
      job.abort.abort()
      release(job.preview)
      jobs.current.delete(id)
    }
    typed.current.delete(id)
    setCards((all) => all.filter((c) => c.id !== id))
  }

  function confirmed(id: string, transaction: Transaction) {
    remove(id)
    setSaved((all) => [...all.filter((t) => t.id !== transaction.id), transaction])
  }

  const edits = (id: string) => typed.current.get(id)
  const keepEdits = (id: string, values: FormValues) => void typed.current.set(id, values)

  return <PhotoQueueContext value={{ cards, add, retry, remove, saved, confirmed, edits, keepEdits }}>{children}</PhotoQueueContext>
}
