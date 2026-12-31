import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { usePhotoQueue } from '../review/usePhotoQueue'
import { sharedPictures } from './shared'

/** Brings the pictures of the share menu to checking, also when somebody had to log in first. */
export function PickUpShared() {
  const { addShared } = usePhotoQueue()
  const navigate = useNavigate()
  const looked = useRef(false)

  useEffect(() => {
    // Looking twice would read, and pay for, each picture twice.
    if (looked.current) return
    looked.current = true
    sharedPictures().then(
      (pictures) => {
        if (addShared(pictures) > 0) navigate('/me/check', { replace: true })
      },
      () => {}, // Without them the page works as always.
    )
  }, [addShared, navigate])

  return null
}
