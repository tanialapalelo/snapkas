import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { usePhotoQueue, type Shared } from '../review/usePhotoQueue'
import { sharedPictures } from './shared'

/**
 * Brings the pictures of the share menu to checking, also when somebody had to
 * log in first. Pictures that may have come from elsewhere are only offered.
 */
export function PickUpShared() {
  const { addShared } = usePhotoQueue()
  const navigate = useNavigate()
  const looked = useRef(false)
  const [offered, setOffered] = useState<Shared[]>([])

  useEffect(() => {
    // Looking twice would read, and pay for, each picture twice.
    if (looked.current) return
    looked.current = true
    sharedPictures().then(
      ({ vouched, others }) => {
        setOffered(others)
        if (addShared(vouched) > 0) navigate('/me/check', { replace: true })
      },
      () => {}, // Without them the page works as always.
    )
  }, [addShared, navigate])

  if (offered.length === 0) return null
  const one = offered.length === 1
  return (
    <div className="screen pb-0!">
      <section aria-label="Shared pictures" className="card flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-56">{one ? 'A picture was' : `${offered.length} pictures were`} sent to Snapkas. If that was you, let Snapkas read {one ? 'it' : 'them'}.</p>
        <button
          type="button"
          className="btn btn-small btn-dark"
          onClick={() => {
            setOffered([])
            if (addShared(offered) > 0) navigate('/me/check')
          }}
        >
          {one ? 'Read it' : 'Read them'}
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            offered.forEach((picture) => picture.done())
            setOffered([])
          }}
        >
          Remove
        </button>
      </section>
    </div>
  )
}
