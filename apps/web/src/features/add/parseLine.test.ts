import { describe, expect, it } from 'vitest'
import { parseLine } from './parseLine'

const now = '2026-12-31' // a Thursday
const read = (text: string, on = now) => parseLine(text, on, ['Kartu kredit', 'Blu'])

describe('the lines from daily use', () => {
  it.each([
    ['kopi 25rb gopay', { type: 'expense', amount: 25_000, merchant: 'Kopi', source: 'GoPay', date: '' }],
    ['bensin 35.000 kemarin', { amount: 35_000, merchant: 'Bensin', date: '2026-12-30' }],
    ['gaji 9,25jt', { type: 'income', amount: 9_250_000, merchant: 'Gaji' }],
    ['makan 60k 28/12', { amount: 60_000, merchant: 'Makan', date: '2026-12-28' }],
    ['25rb kopi senja', { amount: 25_000, merchant: 'Kopi senja' }],
    ['Warung Bu Tini 32 ribu pakai ovo', { amount: 32_000, merchant: 'Warung Bu Tini', source: 'OVO' }],
    ['lunch 45k yesterday cash', { amount: 45_000, merchant: 'Lunch', source: 'Cash', date: '2026-12-30' }],
    ['top up gopay 200rb', { type: 'moved', amount: 200_000, merchant: 'Top up gopay', source: '' }],
    ['tarik tunai 300rb', { type: 'moved', amount: 300_000 }],
    ['+75rb raka', { type: 'income', amount: 75_000, merchant: 'Raka' }],
    ['top up mobile legends 50rb', { type: 'expense', merchant: 'Top up mobile legends' }],
    ['dana darurat 500rb', { merchant: 'Dana darurat', source: '' }],
    ['makan pakai ovo di mall 80rb', { merchant: 'Makan di mall', source: 'OVO' }],
    ['ojek pasar minggu 20rb', { merchant: 'Ojek pasar minggu', date: '' }],
    ['kopi, 25rb, gopay', { merchant: 'Kopi', amount: 25_000, source: 'GoPay' }],
    ['belanja 120rb blu', { merchant: 'Belanja', source: 'Blu' }],
  ])('%s', (text, want) => expect(read(text)).toMatchObject({ amounts: [], badDate: '', ...want }))
})

describe('amounts', () => {
  it.each([
    ['25rb', 25_000],
    ['25 rb', 25_000],
    ['25ribu', 25_000],
    ['25K', 25_000],
    ['2,5rb', 2_500],
    ['1.250rb', 1_250_000],
    ['9.25jt', 9_250_000],
    ['1,5 juta', 1_500_000],
    ['2jt', 2_000_000],
    ['1.125jt', 1_125_000],
    ['35.000', 35_000],
    ['35,000', 35_000],
    ['1.250.000', 1_250_000],
    ['25.000,00', 25_000],
    ['Rp25.000', 25_000],
    ['Rp 25.000', 25_000],
    ['rp500', 500],
    ['25000', 25_000],
    ['1000', 1_000],
  ])('%s', (text, want) => expect(read(`kopi ${text}`)).toMatchObject({ amount: want, amounts: [], merchant: 'Kopi' }))

  it('asks when a number could be rupiah or thousands', () => {
    expect(read('kopi 25')).toMatchObject({ amount: null, amounts: [25, 25_000] })
    expect(read('parkir 999')).toMatchObject({ amount: null, amounts: [999, 999_000] })
  })

  it('asks which of two amounts it is', () => {
    expect(read('kopi 25rb roti 10rb')).toMatchObject({ amount: null, amounts: [25_000, 10_000] })
  })

  it('keeps a number that is part of the name', () => {
    expect(read('indomaret 2 aqua 7000')).toMatchObject({ amount: 7_000, merchant: 'Indomaret 2 aqua' })
    expect(read('7 eleven 25rb')).toMatchObject({ amount: 25_000, merchant: '7 eleven' })
  })

  it('never makes an amount of what it does not understand', () => {
    for (const text of ['kopi', 'kopi 0', 'kopi 1.5', 'kopi 2x25rb', 'kopi 25rbu', 'kopi 1.23.456', 'kopi 99999999999999jt', 'kopi -', '']) {
      expect(read(text), text).toMatchObject({ amount: null, amounts: [] })
    }
  })
})

describe('dates', () => {
  it.each([
    ['hari ini', '2026-12-31'],
    ['today', '2026-12-31'],
    ['kemarin lusa', '2026-12-29'],
    ['2 hari lalu', '2026-12-29'],
    ['3 days ago', '2026-12-28'],
    ['kamis', '2026-12-31'],
    ['kamis lalu', '2026-12-24'],
    ['jumat', '2026-12-25'],
    ['minggu', '2026-12-27'],
    ['monday', '2026-12-28'],
    ['28/12/26', '2026-12-28'],
    ['28-12-2026', '2026-12-28'],
    ['2026-12-28', '2026-12-28'],
    ['28 des', '2026-12-28'],
    ['28 Dec 2025', '2025-12-28'],
    ['5 januari', '2026-01-05'],
    ['tgl 25', '2026-12-25'],
  ])('%s', (text, want) => expect(read(`kopi 25rb ${text}`)).toMatchObject({ date: want, amount: 25_000, merchant: 'Kopi' }))

  it('takes the last such day, not one that is still to come', () => {
    expect(read('kopi 25rb 31/12', '2027-01-02').date).toBe('2026-12-31')
    expect(read('kopi 25rb 29/2', '2027-01-02').date).toBe('2024-02-29')
    expect(read('kopi 25rb tgl 31', '2027-03-02').date).toBe('2027-01-31')
  })

  it('says which date does not exist', () => {
    expect(read('kopi 25rb 31/2')).toMatchObject({ date: '', badDate: '31/2', amount: 25_000, merchant: 'Kopi' })
  })
})

it('keeps the wallet as the name when there is nothing else', () => {
  expect(read('gopay 25rb')).toMatchObject({ merchant: 'Gopay', source: '' })
})
