import { expect, it } from 'vitest'
import { fitWithin } from './resizeImage'

it.each([
  [4000, 3000, 1600, 1200],
  [3000, 4000, 1200, 1600],
  [800, 600, 800, 600],
])('fits %ix%i into %ix%i', (w, h, width, height) => {
  expect(fitWithin(w, h, 1600)).toEqual({ width, height })
})
