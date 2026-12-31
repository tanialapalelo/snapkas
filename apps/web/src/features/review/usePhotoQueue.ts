import { createContext, useContext, useEffect, useRef } from 'react'
import type { Transaction } from '../../lib/api'
import type { EntryValues } from '../transactions/entry'

/** One entry that waits to be checked. Its id is the one it is saved with. */
export type Row = {
  id: string
  values: EntryValues
  /** Field names the reader was not sure about. */
  doubtful: string[]
  /** What the user decided, over what Snapkas would do. */
  choice?: 'save' | 'leave'
  /** Saved, or left out by a save. It stays for the comparison until the photo is done. */
  done?: boolean
}

/** preview is an object URL of the photo, empty where the browser has none. */
export type Card = { id: string; name: string; preview: string } & (
  | { status: 'reading' }
  | {
      status: 'ready'
      rows: Row[]
      /** A row at the edge of the picture was left out. */
      cut: boolean
      /** Rows the reader could not make sense of. */
      skipped: number
    }
  /** Nothing could be read. There is one empty row to type it in. */
  | {
      status: 'failed'
      reason: string
      /** False when reading it again cannot help. */
      again: boolean
      rows: Row[]
    }
)

/** A picture from the share menu. done says that it was read, or is not wanted any more. */
export type Shared = { file: File; done: () => void }

export type PhotoQueue = {
  cards: Card[]
  /** Returns how many photos it took. */
  add: (files: Iterable<File>) => number
  /** The same for pictures of the share menu, which are told when they are done. */
  addShared: (pictures: Shared[]) => number
  retry: (id: string) => void
  /** Also stops the upload of a card that is still being read. */
  remove: (id: string) => void
  changeRow: (id: string, change: Partial<Omit<Row, 'id'>>) => void
  /** Saved since photos were last added, to say what was filed. */
  saved: Transaction[]
  /** How many rows were left out because they were in Snapkas already. */
  known: number
  /** Puts away the rows that are saved, known already or left out. */
  finished: (saved: Transaction[], known: string[], left: string[]) => void
  /** Forgets every card. */
  clear: () => void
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
