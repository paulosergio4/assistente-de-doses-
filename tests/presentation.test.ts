import { describe, expect, test } from 'vitest'
import { ConcentrationError, concentrationPerMl, fromPercent, type Presentation } from '../supabase/functions/_shared/core/presentation.ts'

describe('presentation', () => {
  test('NaCl 20% 10 mL = 2000 mg e 200 mg/mL', () => {
    const p = fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl')
    expect(p.amountPerUnit).toBe(2000)
    expect(p.volumePerUnitMl).toBe(10)
    expect(concentrationPerMl(p, 'mg')).toBe(200)
    expect(concentrationPerMl(p, 'mEq')).toBeCloseTo(3.422, 3)
  })
  test('ceftriaxona 1 g reconstituída em 10 mL = 100 mg/mL', () => {
    const p: Presentation = { name: 'Ceftriaxona 1 g', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 }
    expect(concentrationPerMl(p, 'mg')).toBe(100)
    expect(concentrationPerMl(p, 'g')).toBe(0.1)
  })
  test('mcg e conversão para mcg', () => {
    const p: Presentation = { name: 'Fentanil', form: 'ampola', amountPerUnit: 50, amountUnit: 'mcg', volumePerUnitMl: 1 }
    expect(concentrationPerMl(p, 'mcg')).toBe(50)
    expect(concentrationPerMl(p, 'mg')).toBeCloseTo(0.05, 10)
  })
  test('comprimido sem volume não tem concentração', () => {
    const p: Presentation = { name: 'KCl 600 mg', form: 'comprimido', amountPerUnit: 600, amountUnit: 'mg' }
    expect(() => concentrationPerMl(p, 'mg')).toThrow(ConcentrationError)
  })
  test('mEq sem substância dá erro', () => {
    const p: Presentation = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1 }
    expect(() => concentrationPerMl(p, 'mEq')).toThrow(ConcentrationError)
  })
  test('substância desconhecida dá erro', () => {
    const p: Presentation = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1, substanceId: 'zzz' }
    expect(() => concentrationPerMl(p, 'mEq')).toThrow(ConcentrationError)
  })
  test('apresentação já em mEq', () => {
    const p: Presentation = { name: 'KCl 19,1%', form: 'ampola', amountPerUnit: 25.6, amountUnit: 'mEq', volumePerUnitMl: 10, substanceId: 'kcl' }
    expect(concentrationPerMl(p, 'mEq')).toBeCloseTo(2.56, 10)
    expect(concentrationPerMl(p, 'mg')).toBeCloseTo(191.0, 0)
  })
  test('UI só em UI; outra unidade não-massa dá erro', () => {
    const p: Presentation = { name: 'Insulina', form: 'frasco', amountPerUnit: 1000, amountUnit: 'UI', volumePerUnitMl: 10 }
    expect(concentrationPerMl(p, 'UI')).toBe(100)
    expect(() => concentrationPerMl(p, 'mEq')).toThrow(ConcentrationError)
    expect(() => concentrationPerMl(p, 'mmol')).toThrow(ConcentrationError)
    expect(() => concentrationPerMl(p, 'mg')).toThrow(ConcentrationError)
  })
  test('volume zero ou negativo dá erro', () => {
    const p: Presentation = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 0 }
    expect(() => concentrationPerMl(p, 'mg')).toThrow(ConcentrationError)
  })
})
