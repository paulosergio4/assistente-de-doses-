import { describe, expect, test } from 'vitest'
import {
  buildSolution, concentrationPerMl, fromPercent, ImpossibleDilutionError, InvalidInputError, mix,
  type Presentation,
} from '../supabase/functions/_shared/core/index.ts'

const sf09 = fromPercent(0.9, 500, 'bolsa', 'SF 0,9% 500 mL', 'nacl')
const ref = (pct: number) => fromPercent(pct, 1000, 'bolsa', '', 'nacl')
const alvo3 = () => ({ concentrationPerMl: concentrationPerMl(ref(3), 'mEq'), unit: 'mEq' as const })

describe('dilution', () => {
  test('NaCl 3% a partir de SF 0,9% 500 mL + NaCl 20% → 61,76 mL', () => {
    const r = buildSolution(alvo3(), { presentation: sf09, bagVolumeMl: 500 }, fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl'))
    expect(r.additiveVolumeMl).toBeCloseTo(61.76, 2)
    expect(r.finalVolumeMl).toBeCloseTo(561.76, 2)
    expect(r.additiveUnits).toBeCloseTo(6.176, 3)
    expect(r.steps.some((s) => s.includes('61,76 mL de NaCl 20%'))).toBe(true)
    expect(r.steps.some((s) => s.includes('6,18 ampolas'))).toBe(true)
  })
  test('mesma solução com NaCl 10% → 150 mL', () => {
    const r = buildSolution(alvo3(), { presentation: sf09, bagVolumeMl: 500 }, fromPercent(10, 10, 'ampola', 'NaCl 10%', 'nacl'))
    expect(r.additiveVolumeMl).toBeCloseTo(150, 2)
    expect(r.additiveUnits).toBeCloseTo(15, 5)
  })
  test('aditivo mais fraco que o alvo é impossível', () => {
    expect(() => buildSolution(alvo3(), { presentation: sf09, bagVolumeMl: 500 }, sf09)).toThrow(ImpossibleDilutionError)
    try { buildSolution(alvo3(), { presentation: sf09, bagVolumeMl: 500 }, sf09) } catch (e) {
      expect((e as Error).message).toContain('menos concentrado')
    }
  })
  test('alvo menor ou igual ao diluente é impossível', () => {
    const ad = fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl')
    expect(() => buildSolution({ concentrationPerMl: concentrationPerMl(sf09, 'mEq'), unit: 'mEq' }, { presentation: sf09, bagVolumeMl: 500 }, ad)).toThrow(ImpossibleDilutionError)
  })
  test('diluente sem soluto (amountPerUnit 0) funciona sem substância', () => {
    const sg: Presentation = { name: 'SG 5%', form: 'bolsa', amountPerUnit: 0, amountUnit: 'mg', volumePerUnitMl: 500 }
    const amp: Presentation = { name: 'X 10 mg/mL', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1 }
    const r = buildSolution({ concentrationPerMl: 1, unit: 'mg' }, { presentation: sg, bagVolumeMl: 90 }, amp)
    expect(r.additiveVolumeMl).toBeCloseTo(10, 6)
  })
  test('entradas inválidas', () => {
    const amp = fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl')
    expect(() => buildSolution(alvo3(), { presentation: sf09, bagVolumeMl: 0 }, amp)).toThrow(InvalidInputError)
    expect(() => buildSolution({ concentrationPerMl: NaN, unit: 'mEq' }, { presentation: sf09, bagVolumeMl: 500 }, amp)).toThrow(InvalidInputError)
    expect(() => mix([], 'mg')).toThrow(InvalidInputError)
    expect(() => mix([{ presentation: amp, volumeMl: -1 }], 'mg')).toThrow(InvalidInputError)
  })
  test('noradrenalina 4 amp 4 mg/4 mL + 234 mL SG → 64 mcg/mL', () => {
    const amp: Presentation = { name: 'Nora 4 mg/4 mL', form: 'ampola', amountPerUnit: 4, amountUnit: 'mg', volumePerUnitMl: 4 }
    const sg: Presentation = { name: 'SG 5%', form: 'bolsa', amountPerUnit: 0, amountUnit: 'mg', volumePerUnitMl: 250 }
    const r = mix([{ presentation: amp, volumeMl: 16 }, { presentation: sg, volumeMl: 234 }], 'mg')
    expect(r.totalVolumeMl).toBe(250)
    expect(r.totalAmount).toBeCloseTo(16, 9)
    expect(r.concentrationPerMl * 1000).toBeCloseTo(64, 6)
    expect(r.steps.length).toBeGreaterThan(0)
  })
})
