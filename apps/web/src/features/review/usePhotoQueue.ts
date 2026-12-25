import { createContext, useContext, useEffect, useRef } from 'react'
import type { Draft, Transaction } from '../../lib/api'
import type { FormValues } from '../transactions/TransactionForm'

/** preview is an object URL of the photo, empty where the browser has none. */
export type Card = { id: string; name: string; preview: string } & (
  | { status: 'reading' }
  | { status: 'ready'; draft: Draft }
  | { status: 'failed'; reason: string }
)

export type PhotoQueue = {
  cards: Card[]
  /** Returns how many photos it took. */
  add: (files: Iterable<File>) => number
  retry: (id: string) => void
  /** Also stops the upload of a card that is still being read. */
  remove: (id: string) => void
  /** Confirmed since photos were last added, to say what was filed. */
  saved: Transaction[]
  confirmed: (id: string, transaction: Transaction) => void
  /** Corrections typed on a card, kept while another screen is open. */
  edits: (id: string) => FormValues | undefined
  keepEdits: (id: string, values: FormValues) => void
}

export const PhotoQueueContext = createContext<PhotoQueue | null>(null)

export function usePhotoQueue(): PhotoQueue {
  const queue = useContext(PhotoQueueContext)
  if (!queue) throw new Error('usePhotoQueue needs a PhotoQueueProvider')
  return queue
}

/** Lets a drop or a paste anywhere on the page add photos. */
export function useDropAndPaste(add: (files: Iterable<File>) => unknown) {
  const addRef = useRef(add)
  useEffect(() => {
    addRef.current = add
  })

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
}

/** How many photos one round can hold. */
export const MAX_CARDS = 10
