import { describe, expect, test } from 'vitest'
import {
  continuousToMlH, defaultDropSet, dropsPerMin, InvalidInputError,
  maintenanceHollidaySegar, MissingDataError, rateMlH,
} from '../supabase/functions/_shared/core/index.ts'

describe('infusion', () => {
  test('noradrenalina 0,1 mcg/kg/min, 70 kg, 64 mcg/mL → 6,5625 mL/h', () => {
    const r = continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 64, 'mcg', 70)
    expect(r.mlH).toBeCloseTo(6.5625, 4)
    expect(r.steps[0]).toBe('0,1 mcg/kg/min × 70 kg × 60 = 420 mcg/h')
    expect(r.steps[1]).toBe('420 mcg/h ÷ 64 mcg/mL = 6,56 mL/h')
  })
  test('concentração em mg/mL convertida', () => {
    expect(continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 0.064, 'mg', 70).mlH).toBeCloseTo(6.5625, 4)
  })
  test('I3: unidades diferentes mostram a concentração convertida', () => {
    const r = continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 0.064, 'mg', 70)
    expect(r.steps[1]).toBe('0,064 mg/mL = 64 mcg/mL; 420 mcg/h ÷ 64 mcg/mL = 6,56 mL/h')
  })
  test('M3: fator do equipo informado substitui 20/60', () => {
    expect(dropsPerMin(60, 'macro', 15)).toBe(15)
    expect(dropsPerMin(60, 'micro', 15)).toBe(15)
    expect(() => dropsPerMin(60, 'macro', 0)).toThrow(InvalidInputError)
  })
  test('dose fixa por hora', () => {
    expect(continuousToMlH(2, 'mg', 'h', 'fixa', 1, 'mg').mlH).toBe(2)
  })
  test('por kg sem peso dá erro', () => {
    expect(() => continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 64, 'mcg')).toThrow(/weightKg/)
    try { continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 64, 'mcg') } catch (e) {
      expect(e).toBeInstanceOf(MissingDataError)
      expect((e as MissingDataError).field).toBe('weightKg')
    }
  })
  test('entradas inválidas', () => {
    expect(() => continuousToMlH(0, 'mcg', 'min', 'fixa', 64, 'mcg')).toThrow(InvalidInputError)
    expect(() => continuousToMlH(1, 'mcg', 'min', 'fixa', NaN, 'mcg')).toThrow(InvalidInputError)
    expect(() => continuousToMlH(1, 'mcg', 'min', 'por_kg', 1, 'mcg', -3)).toThrow(InvalidInputError)
    expect(() => rateMlH(1000, 0)).toThrow(InvalidInputError)
    expect(() => rateMlH(Infinity, 2)).toThrow(InvalidInputError)
    expect(() => dropsPerMin(-1, 'macro')).toThrow(InvalidInputError)
    expect(() => maintenanceHollidaySegar(0)).toThrow(InvalidInputError)
    expect(() => defaultDropSet(-1)).toThrow(InvalidInputError)
    expect(() => defaultDropSet(NaN)).toThrow(InvalidInputError)
  })
  test('1000 mL em 24 h = 41,67 mL/h', () => { expect(rateMlH(1000, 24)).toBeCloseTo(41.667, 3) })
  test('gotas', () => {
    expect(dropsPerMin(100, 'macro')).toBeCloseTo(33.33, 2)
    expect(dropsPerMin(100, 'micro')).toBe(100)
  })
  test('Holliday-Segar 25 kg → 1600 mL/dia', () => {
    const r = maintenanceHollidaySegar(25)
    expect(r.mlDay).toBe(1600)
    expect(r.mlH).toBeCloseTo(66.67, 2)
    expect(r.steps.length).toBeGreaterThanOrEqual(3)
  })
  test('Holliday-Segar faixas menores', () => {
    expect(maintenanceHollidaySegar(8).mlDay).toBe(800)
    expect(maintenanceHollidaySegar(15).mlDay).toBe(1250)
  })
  test('microgotas em criança', () => {
    expect(defaultDropSet(5)).toBe('micro')
    expect(defaultDropSet(0)).toBe('micro')
    expect(defaultDropSet(30)).toBe('macro')
    expect(defaultDropSet(16)).toBe('macro')
    expect(defaultDropSet(12, 12)).toBe('macro')
  })
})
