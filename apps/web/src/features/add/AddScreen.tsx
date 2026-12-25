import { useQuery } from '@tanstack/react-query'
import { Camera, Image as ImageIcon, ImageUp, X } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { listCategories } from '../../lib/api'
import { dayLabel } from '../../lib/dates'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { MAX_CARDS, usePhotoQueue } from '../review/usePhotoQueue'
import { TransactionForm } from '../transactions/TransactionForm'
import { useTransactionChanges } from '../transactions/useTransactionChanges'

/** Typing one in by hand, for cash. */
function ByHand() {
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const { create } = useTransactionChanges()
  const [saved, setSaved] = useState<{ merchant: string; date: string } | null>(null)

  if (!categories.data) {
    return categories.isError ? <LoadFailed onRetry={() => void categories.refetch()} /> : <p className="text-muted">Loading…</p>
  }
  return (
    <>
      {saved && (
        <p role="status" className="card">
          Saved {saved.merchant}, {dayLabel(saved.date)}.{' '}
          <Link className="underline" to={`/me/activity?month=${saved.date.slice(0, 7)}`}>
            See it
          </Link>
        </p>
      )}
      <div className="card">
        <TransactionForm
          categories={categories.data}
          onSave={async (transaction) => {
            await create(transaction)
            setSaved(transaction)
          }}
        />
      </div>
    </>
  )
}

export function AddScreen() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const byHand = params.has('by-hand')
  const [camera, setCamera] = useState(false)
  const { add, cards } = usePhotoQueue()

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const taken = add(event.target.files ?? [])
    event.target.value = ''
    if (taken > 0) navigate('/me/check')
  }

  const Icon = camera ? Camera : ImageUp

  return (
    <div className="screen screen-narrow">
      <Header
        title="Add"
        before={
          <Link to="/me" className="iconbtn" aria-label="Close">
            <X aria-hidden size={18} />
          </Link>
        }
      />
      {byHand ? (
        <>
          <ByHand />
          <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>
            Read a photo instead
          </button>
        </>
      ) : (
        <>
          <div className="segmented" role="group" aria-label="Where the photo comes from">
            <button type="button" aria-pressed={!camera} onClick={() => setCamera(false)}>
              <ImageIcon aria-hidden size={16} />
              Screenshots
            </button>
            <button type="button" aria-pressed={camera} onClick={() => setCamera(true)}>
              <Camera aria-hidden size={16} />
              Camera
            </button>
          </div>
          {cards.length > 0 && (
            <Link to="/me/check" className="card font-medium underline">
              {cards.length} waiting to be checked
            </Link>
          )}
          <label className="grid min-h-72 cursor-pointer place-items-center content-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface p-6 text-center focus-within:outline-2">
            <span className="grid size-16 place-items-center rounded-full bg-accent">
              <Icon aria-hidden size={28} strokeWidth={1.75} />
            </span>
            <span className="text-lg font-semibold">{camera ? 'Take a photo' : 'Add from photos'}</span>
            <span aria-hidden className="text-[13px] text-muted">
              {camera ? 'Point at a receipt' : `Receipts, GoPay, OVO, QRIS or bank screens. Up to ${MAX_CARDS} at once.`}
            </span>
            {camera ? (
              <input key="camera" type="file" accept="image/*" capture="environment" aria-label="Take a photo" className="sr-only" onChange={pick} />
            ) : (
              <input key="photos" type="file" accept="image/*" multiple aria-label="Add from photos" className="sr-only" onChange={pick} />
            )}
          </label>
          <p className="text-center text-xs text-muted">You can also drop or paste screenshots. The image isn't saved.</p>
          <button type="button" className="link" onClick={() => setParams({ 'by-hand': '' }, { replace: true })}>
            Type it instead
          </button>
        </>
      )}
    </div>
  )
}
