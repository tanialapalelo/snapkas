import { expect, it } from 'vitest'
import { formatRupiah, parseRupiah } from './money'

it('formats rupiah, with a real minus sign when negative', () => {
  expect(formatRupiah(25000)).toBe('Rp 25.000')
  expect(formatRupiah(-1500)).toBe('−Rp 1.500')
})

it.each(['25.000', 'Rp25000', 'Rp 25.000', ' 25000 '])('parses %j', (text) => {
  expect(parseRupiah(text)).toBe(25000)
})

it.each(['', 'abc', '-5000', '0', '25,5', '1.00', '25.00.000'])('rejects %j', (text) => {
  expect(parseRupiah(text)).toBeNull()
})
