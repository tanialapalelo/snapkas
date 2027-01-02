import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, extractPhoto, type Transaction } from '../../lib/api'
import { createLimiter } from '../../lib/limiter'
import { resizeImage } from '../../lib/resizeImage'
import { newId } from '../../lib/uuid'
import { emptyEntry, valuesOf } from '../transactions/entry'
import { MAX_CARDS, PhotoQueueContext, type Card, type Row, type Shared } from './usePhotoQueue'

const MAX_UPLOADS = 3
/** The status for a picture that was read and shows no payment. */
const NO_PAYMENT = 422

type Job = Shared & { preview: string; abort: AbortController }

const thumbnail = (file: File) => URL.createObjectURL?.(file) ?? ''
const release = (url: string) => url && URL.revokeObjectURL(url)

/** Holds the cards above the screens, so moving around never loses one. */
export function PhotoQueueProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const [cards, setCards] = useState<Card[]>([])
  const [saved, setSaved] = useState<Transaction[]>([])
  const [known, setKnown] = useState(0)
  const [run] = useState(() => createLimiter(MAX_UPLOADS))
  const jobs = useRef(new Map<string, Job>())

  // Signing out drops the queue; nothing more should be uploaded.
  useEffect(() => {
    const running = jobs.current
    return () =>
      running.forEach((job) => {
        job.abort.abort()
        release(job.preview)
      })
  }, [])

  // The rows are in this page only, and reading a picture again costs again.
  const waiting = cards.length > 0
  useEffect(() => {
    if (!waiting) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [waiting])

  function read(id: string, { file, done }: Shared, preview: string) {
    const { name } = file
    const abort = new AbortController()
    jobs.current.set(id, { file, done, preview, abort })
    const update = (next: Card) => setCards((all) => all.map((c) => (c.id === id ? next : c)))
    run(async () => {
      abort.signal.throwIfAborted()
      const image = await resizeImage(file)
      abort.signal.throwIfAborted()
      return extractPhoto(image, name, abort.signal)
    }).then(
      ({ drafts, cut, skipped }) => {
        done()
        update({ id, name, preview, status: 'ready', cut, skipped, rows: drafts.map(({ doubtful, ...draft }) => ({ id: newId(), values: valuesOf(draft), doubtful })) })
      },
      (failure: unknown) => {
        if (abort.signal.aborted) return
        if (failure instanceof ApiError && failure.status === 401) client.setQueryData(['me'], null)
        const again = !(failure instanceof ApiError && failure.status === NO_PAYMENT)
        if (!again) done()
        const reason = failure instanceof ApiError ? failure.message : 'the photo did not reach Snapkas'
        update({ id, name, preview, status: 'failed', reason, again, rows: [{ id: newId(), values: emptyEntry, doubtful: [] }] })
      },
    )
  }

  const add = (files: Iterable<File>) => addShared([...files].map((file) => ({ file, done: () => {} })))

  function addShared(pictures: Shared[]) {
    // jobs is current even between two renders, unlike cards.
    const images = pictures.filter(({ file }) => file.type.startsWith('image/')).slice(0, MAX_CARDS - jobs.current.size)
    if (images.length === 0) return 0
    setSaved([])
    setKnown(0)
    for (const picture of images) {
      const { file } = picture
      const id = newId()
      const preview = thumbnail(file)
      setCards((all) => [...all, { id, name: file.name, preview, status: 'reading' }])
      read(id, picture, preview)
    }
    return images.length
  }

  function retry(id: string) {
    const job = jobs.current.get(id)
    if (!job) return
    setCards((all) => all.map((c) => (c.id === id ? { id, name: c.name, preview: c.preview, status: 'reading' } : c)))
    read(id, job, job.preview)
  }

  /** Stops the upload of a card that goes away, and frees its picture. */
  function drop(id: string) {
    const job = jobs.current.get(id)
    if (!job) return
    job.abort.abort()
    job.done()
    release(job.preview)
    jobs.current.delete(id)
  }

  function remove(id: string) {
    drop(id)
    setCards((all) => all.filter((c) => c.id !== id))
  }

  const changeRow = (id: string, change: Partial<Omit<Row, 'id'>>) =>
    setCards((all) => all.map((card) => (card.status === 'reading' ? card : { ...card, rows: card.rows.map((row) => (row.id === id ? { ...row, ...change } : row)) })))

  function finished(entries: Transaction[], knownIds: string[], leftIds: string[]) {
    const gone = new Set([...entries.map((t) => t.id), ...knownIds, ...leftIds])
    setSaved((all) => [...all.filter((t) => !gone.has(t.id)), ...entries])
    setKnown((count) => count + knownIds.length)
    const mark = (card: Card) => (card.status === 'reading' ? card : { ...card, rows: card.rows.map((row) => (gone.has(row.id) ? { ...row, done: true } : row)) })
    const isDone = (card: Card) => card.status !== 'reading' && card.rows.every((row) => row.done)
    cards.map(mark).filter(isDone).forEach((card) => drop(card.id))
    setCards((all) => all.map(mark).filter((card) => !isDone(card)))
  }

  function clear() {
    cards.forEach((card) => drop(card.id))
    setCards([])
    setSaved([])
    setKnown(0)
  }

  return <PhotoQueueContext value={{ cards, add, addShared, retry, remove, changeRow, saved, known, finished, clear }}>{children}</PhotoQueueContext>
}
