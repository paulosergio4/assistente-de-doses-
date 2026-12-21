import { expect, test } from 'vitest'
import { sanityWarnings } from '../supabase/functions/_shared/core/index.ts'

test('avisos de absurdo', () => {
  expect(sanityWarnings({ mlH: 4000 })).toHaveLength(1)
  expect(sanityWarnings({ volumeMl: 9 })).toHaveLength(0)
  expect(sanityWarnings({ volumeMl: 1500 })).toHaveLength(1)
  expect(sanityWarnings({ unitsRounded: 51 })).toHaveLength(1)
  expect(sanityWarnings({ unitsRounded: 50, mlH: 1000, volumeMl: 1000 })).toHaveLength(0)
})
test('zero, negativo e não finito', () => {
  expect(sanityWarnings({ mlH: 0 })).toHaveLength(1)
  expect(sanityWarnings({ volumeMl: -1 })).toHaveLength(1)
  expect(sanityWarnings({ mlH: NaN })).toHaveLength(1)
  expect(sanityWarnings({ volumeMl: Infinity })).toHaveLength(1)
  expect(sanityWarnings({})).toEqual([])
})
