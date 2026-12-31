import { expect, it } from 'vitest'
import { namedCategory, placeKey, recall } from './places'

const places = [
  { key: 'trsf 0912', type: 'moved' as const, categoryId: '' },
  { key: 'kopi senja', type: 'expense' as const, categoryId: 'food' },
  { key: 'shopee', type: 'income' as const, categoryId: 'refunds' },
  { key: 'toko', type: 'expense' as const, categoryId: 'shopping' },
]

it('makes the same key as the API', () => {
  expect(placeKey('  KOPI  Senja ')).toBe('kopi senja')
  expect(placeKey('Warung "Bu Tini" (2)')).toBe('warung bu tini 2')
  expect(placeKey('Café Él')).toBe('café él')
  expect(placeKey('☕')).toBe('')
})

it('recalls a place, and a branch of it, but not one that shares a word', () => {
  expect(recall(places, 'Kopi Senja', 'expense')?.categoryId).toBe('food')
  expect(recall(places, 'KOPI SENJA TEBET', 'expense')?.categoryId).toBe('food')
  expect(recall(places, 'Kopi', 'expense')).toBeUndefined()
  expect(recall(places, 'Toko Segar', 'expense')).toBeUndefined()
  expect(recall(places, 'Shopee', 'expense')).toBeUndefined()
  expect(recall(places, 'TRSF 0912', 'expense')?.type).toBe('moved')
})

it('knows a category by its own name', () => {
  const categories = [
    { id: 't', name: 'Transport', type: 'expense' as const, emoji: '' },
    { id: 's', name: 'Salary', type: 'income' as const, emoji: '' },
  ]
  expect(namedCategory(categories, 'transport ke kantor', 'expense')).toBe('t')
  expect(namedCategory(categories, 'Gaji', 'income')).toBe('s')
  expect(namedCategory(categories, 'Gaji', 'expense')).toBe('')
})
