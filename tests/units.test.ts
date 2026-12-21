import { expect, test } from 'vitest'
import { toMg, fromMg } from '../supabase/functions/_shared/core/units.ts'
import { SUBSTANCES, mgToMEq, mEqToMg } from '../supabase/functions/_shared/core/substances.ts'

test('mg/mcg/g', () => {
  expect(toMg(500, 'mcg')).toBe(0.5)
  expect(toMg(1, 'g')).toBe(1000)
  expect(fromMg(16, 'mcg')).toBe(16000)
})
test('mEq de ampola NaCl 20% 10 mL (2000 mg)', () => {
  expect(mgToMEq(2000, SUBSTANCES.nacl)).toBeCloseTo(34.22, 2)
})
test('mEq de ampola KCl 19,1% 10 mL (1910 mg)', () => {
  expect(mgToMEq(1910, SUBSTANCES.kcl)).toBeCloseTo(25.62, 2)
})
test('ida e volta', () => {
  expect(mEqToMg(mgToMEq(1234, SUBSTANCES.kcl), SUBSTANCES.kcl)).toBeCloseTo(1234, 6)
})
