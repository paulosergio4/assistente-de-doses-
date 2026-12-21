import { describe, expect, test } from 'vitest'
import { bsaMosteller, computeDose, InvalidInputError, MissingDataError } from '../supabase/functions/_shared/core/index.ts'

describe('computeDose', () => {
  test('ceftriaxona 100 mg/kg/dia, 18 kg, 12/12h → 900 mg/dose', () => {
    const r = computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 })
    expect(r.perDay).toBe(1800); expect(r.dosesPerDay).toBe(2); expect(r.perDose).toBe(900)
  })
  test('por kg sem peso → MissingDataError(weightKg)', () => {
    expect(() => computeDose({ value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose' })).toThrow(/weightKg/)
    try { computeDose({ value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose' }) }
    catch (e) { expect(e).toBeInstanceOf(MissingDataError); expect((e as MissingDataError).field).toBe('weightKg') }
  })
  test('por dia sem intervalo → MissingDataError(intervalHours)', () => {
    expect(() => computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18 })).toThrow(/intervalHours/)
  })
  test('superfície corporal 170 cm 70 kg', () => {
    expect(bsaMosteller(70, 170)).toBeCloseTo(1.818, 3)
  })
  test('teto informado limita a dose', () => {
    const r = computeDose({ value: 50, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: 80, maxPerDose: 2000 })
    expect(r.perDose).toBe(2000); expect(r.cappedByMax).toBe(true)
    expect(r.steps.join('\n')).toMatch(/teto/)
  })
  test('teto recalcula perDay', () => {
    const r = computeDose({ value: 200, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 80, intervalHours: 8, maxPerDose: 2000 })
    expect(r.perDose).toBe(2000); expect(r.perDay).toBe(6000)
  })
  test('steps mostram a conta', () => {
    const r = computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 })
    expect(r.steps.join('\n')).toContain('100 × 18 = 1.800 mg/dia')
  })
  test('por dose com intervalo informa perDay', () => {
    const r = computeDose({ value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: 10, intervalHours: 6 })
    expect(r.perDose).toBe(150); expect(r.perDay).toBe(600); expect(r.dosesPerDay).toBe(4)
  })
  test('por dose sem intervalo: só perDose', () => {
    const r = computeDose({ value: 500, unit: 'mg', basis: 'fixa', period: 'por_dose' })
    expect(r.perDose).toBe(500); expect(r.perDay).toBeUndefined(); expect(r.dosesPerDay).toBeUndefined()
  })
  test('por m² usa Mosteller e exige peso e altura', () => {
    const r = computeDose({ value: 100, unit: 'mg', basis: 'por_m2', period: 'por_dose', weightKg: 70, heightCm: 170 })
    expect(r.perDose).toBeCloseTo(100 * bsaMosteller(70, 170), 6)
    expect(() => computeDose({ value: 100, unit: 'mg', basis: 'por_m2', period: 'por_dose', weightKg: 70 })).toThrow(/heightCm/)
    expect(() => computeDose({ value: 100, unit: 'mg', basis: 'por_m2', period: 'por_dose', heightCm: 170 })).toThrow(/weightKg/)
  })
  test('valores inválidos → InvalidInputError', () => {
    expect(() => computeDose({ value: 0, unit: 'mg', basis: 'fixa', period: 'por_dose' })).toThrow(InvalidInputError)
    expect(() => computeDose({ value: 5, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: -3 })).toThrow(InvalidInputError)
    expect(() => computeDose({ value: 5, unit: 'mg', basis: 'fixa', period: 'por_dia', intervalHours: NaN })).toThrow(InvalidInputError)
    expect(() => computeDose({ value: 5, unit: 'mg', basis: 'fixa', period: 'por_dose', maxPerDose: 0 })).toThrow(InvalidInputError)
  })
})
