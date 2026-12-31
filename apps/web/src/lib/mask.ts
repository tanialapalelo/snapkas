import { useSyncExternalStore } from 'react'
import { formatPlain, formatRupiah, shortRupiah } from './money'

/** Hiding amounts is for a screen others can see. It is remembered per browser. */
const KEY = 'snapkas-hide-amounts'
const listeners = new Set<() => void>()
const read = () => localStorage.getItem(KEY) === '1'

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useMoney() {
  const hidden = useSyncExternalStore(subscribe, read)
  return {
    hidden,
    toggle: () => {
      localStorage.setItem(KEY, hidden ? '0' : '1')
      listeners.forEach((listener) => listener())
    },
    // Rp and its number stay on one line.
    money: (amount: number) => (hidden ? 'Rp ••••••' : formatRupiah(amount)).replace(' ', '\u00a0'),
    plain: (amount: number) => (hidden ? '••••••' : formatPlain(amount)),
    short: (amount: number) => (hidden ? '•••' : shortRupiah(amount)),
  }
}
