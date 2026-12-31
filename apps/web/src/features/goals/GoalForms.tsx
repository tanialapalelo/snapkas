import { useState, type FormEvent } from 'react'
import { ApiError, type Goal } from '../../lib/api'
import { today } from '../../lib/dates'
import { formatRupiah, parseRupiah, shortRupiah, typedRupiah } from '../../lib/money'
import { newId } from '../../lib/uuid'
import { Sheet } from '../../ui/Sheet'
import { useGoalChanges } from './useGoals'

class InputError extends Error {}

function amountOf(text: string): number {
  const amount = parseRupiah(text)
  if (amount === null) throw new InputError('Type an amount like 500.000')
  return amount
}

function useSubmit(send: () => Promise<unknown>, onClose: () => void) {
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSending(true)
    try {
      await send()
      onClose()
    } catch (failure) {
      setError(failure instanceof ApiError || failure instanceof InputError ? failure.message : 'Not saved. Try again.')
      setSending(false)
    }
  }

  return { error, sending, submit }
}

const Problem = ({ text }: { text: string }) =>
  text && (
    <p role="alert" className="text-error">
      {text}
    </p>
  )

/** Creates a goal, or edits one and can delete it. */
export function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [id] = useState(() => goal?.id ?? newId())
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? formatRupiah(goal.target) : '')
  const [due, setDue] = useState(goal?.due ?? '')
  const [deleting, setDeleting] = useState(false)
  const { save, remove } = useGoalChanges()
  const { error, sending, submit } = useSubmit(async () => save({ id, name, target: amountOf(target), due }), onClose)

  return (
    <Sheet title={goal ? `Edit ${goal.name}` : 'New goal'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3">
        <label className="grid gap-1 text-[13px]">
          Name
          <input className="input" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="grid gap-1 text-[13px]">
          Target
          <input className="input amount" inputMode="numeric" required placeholder="Rp 0" value={target} onChange={(event) => setTarget(typedRupiah(event.target.value))} />
        </label>
        <label className="grid gap-1 text-[13px]">
          Wanted by (optional)
          <input className="input" type="month" value={due} onChange={(event) => setDue(event.target.value)} />
        </label>
        <Problem text={error} />
        <button className="btn btn-primary" disabled={sending}>
          Save goal
        </button>
      </form>
      {goal &&
        (deleting ? (
          <div className="flex justify-center gap-4 pt-2 text-sm">
            <span className="self-center">{remove.isError ? 'Not deleted.' : 'Delete it and its history?'}</span>
            <button type="button" className="link !text-error" onClick={() => remove.mutate(goal.id, { onSuccess: onClose })}>
              Yes, delete
            </button>
            <button type="button" className="link" onClick={() => setDeleting(false)}>
              Keep
            </button>
          </div>
        ) : (
          <button type="button" className="link w-full !text-error" onClick={() => setDeleting(true)}>
            Delete goal
          </button>
        ))}
    </Sheet>
  )
}

type DepositProps = {
  goal: Goal
  needed: number | null
  onClose: () => void
  onAdded: (deposit: { id: string; amount: number }) => void
}

export function DepositForm({ goal, needed, onClose, onAdded }: DepositProps) {
  // One id per sheet: a retry or a double tap counts once.
  const [id] = useState(newId)
  const [amount, setAmount] = useState('Rp 500.000')
  const { deposit } = useGoalChanges()
  const { error, sending, submit } = useSubmit(async () => {
    const value = amountOf(amount)
    await deposit({ goalId: goal.id, id, amount: value, date: today() })
    onAdded({ id, amount: value })
  }, onClose)
  const quick = [...new Set([250_000, 500_000, needed ?? 1_000_000])]

  return (
    <Sheet title={`Add money to ${goal.name}`} onClose={onClose}>
      <p className="pb-2 text-[13px] text-[var(--text-secondary)]">Move it to savings first, then log it here.</p>
      <form onSubmit={submit} className="grid gap-3">
        <input
          aria-label="Amount"
          className="amount wide w-full border-b-2 border-ink py-2 text-[32px] font-semibold"
          inputMode="numeric"
          required
          value={amount}
          onChange={(event) => setAmount(typedRupiah(event.target.value))}
        />
        <div className="flex gap-1.5">
          {quick.map((q) => (
            <button key={q} type="button" className="h-9 flex-1 cursor-pointer rounded-lg bg-[var(--bg-raised)] text-[13px]" onClick={() => setAmount(formatRupiah(q))}>
              {shortRupiah(q)}
            </button>
          ))}
        </div>
        <Problem text={error} />
        <button className="btn btn-primary" disabled={sending}>
          Add to goal
        </button>
      </form>
    </Sheet>
  )
}
