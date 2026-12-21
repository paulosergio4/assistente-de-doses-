import { describe, expect, test } from 'vitest'
import {
  buildSolution, concentrationPerMl, fromPercent, ImpossibleDilutionError, InvalidInputError, mix, SoluteError,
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

describe('C1: concentração é por soluto', () => {
  const nora: Presentation = { name: 'Nora 4 mg/4 mL', form: 'ampola', amountPerUnit: 4, amountUnit: 'mg', volumePerUnitMl: 4 }
  const sg5 = fromPercent(5, 250, 'bolsa', 'SG 5%') // glicose 5% sem substância identificada
  const kcl = fromPercent(19.1, 10, 'ampola', 'KCl 19,1%', 'kcl')
  const sf500 = fromPercent(0.9, 500, 'bolsa', 'SF 0,9%', 'nacl')

  test('SG 5% (em %) + noradrenalina sem alvo: erro claro, nunca soma glicose', () => {
    expect(() => mix([{ presentation: nora, volumeMl: 16 }, { presentation: sg5, volumeMl: 234 }], 'mg')).toThrow(SoluteError)
    try { mix([{ presentation: nora, volumeMl: 16 }, { presentation: sg5, volumeMl: 234 }], 'mg') } catch (e) {
      expect((e as Error).message).toMatch(/substâncias diferentes/)
      expect((e as Error).message).toMatch(/amountPerUnit 0/)
    }
  })
  test('SG 5% com soluto glicose + noradrenalina com alvo → 0,064 mg/mL e aviso', () => {
    const r = mix(
      [{ presentation: { ...nora, solute: 'noradrenalina' }, volumeMl: 16 }, { presentation: { ...sg5, solute: 'glicose' }, volumeMl: 234 }],
      'mg', 'Noradrenalina',
    )
    expect(r.totalVolumeMl).toBe(250)
    expect(r.concentrationPerMl).toBeCloseTo(0.064, 9)
    expect(r.warnings.join(' ')).toMatch(/SG 5% contém outra substância; não entrou na conta/)
  })
  test('com alvo, componente com soluto não identificado é erro', () => {
    expect(() => mix([{ presentation: { ...nora, solute: 'noradrenalina' }, volumeMl: 16 }, { presentation: sg5, volumeMl: 234 }], 'mg', 'noradrenalina'))
      .toThrow(SoluteError)
  })
  test('com alvo que nenhum componente tem é erro', () => {
    expect(() => mix([{ presentation: sf500, volumeMl: 500 }], 'mEq', 'kcl')).toThrow(SoluteError)
  })
  test('KCl 19,1% 10 mL em SF 0,9% 500 mL, mEq, sem alvo: erro (não soma Na + K)', () => {
    expect(() => mix([{ presentation: kcl, volumeMl: 10 }, { presentation: sf500, volumeMl: 500 }], 'mEq')).toThrow(SoluteError)
  })
  test('KCl em SF com alvo kcl → K ≈ 0,0502 mEq/mL (25,62 mEq / 510 mL)', () => {
    const r = mix([{ presentation: kcl, volumeMl: 10 }, { presentation: sf500, volumeMl: 500 }], 'mEq', 'kcl')
    expect(r.totalAmount).toBeCloseTo(25.62, 2)
    expect(r.totalVolumeMl).toBe(510)
    expect(r.concentrationPerMl).toBeCloseTo(0.05024, 5)
    expect(r.warnings.join(' ')).toMatch(/SF 0,9% contém outra substância/)
  })
  test('soluto em texto com o nome/id de uma substância da lista equivale ao substanceId', () => {
    const r = mix([{ presentation: kcl, volumeMl: 10 }, { presentation: { ...sf500, substanceId: undefined, solute: 'Cloreto de sódio' }, volumeMl: 500 }], 'mEq', 'KCl')
    expect(r.concentrationPerMl).toBeCloseTo(0.05024, 5)
  })
  test('mesma substância em dois componentes continua somando', () => {
    const r = mix([{ presentation: sf500, volumeMl: 500 }, { presentation: fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl'), volumeMl: 50 }], 'mg')
    expect(r.totalAmount).toBeCloseTo(4500 + 10000, 6)
    expect(r.warnings).toEqual([])
  })
  test('buildSolution: KCl em SF funciona; Na do SF fica fora com aviso', () => {
    const r = buildSolution({ concentrationPerMl: 0.04, unit: 'mEq' }, { presentation: sf500, bagVolumeMl: 500 }, kcl)
    const ca = 1910 / 74.55 / 10
    expect(r.additiveVolumeMl).toBeCloseTo((500 * 0.04) / (ca - 0.04), 6)
    expect(r.warnings.join(' ')).toMatch(/diluente contém outra substância/)
  })
  test('buildSolution: diluente com soluto não identificado é erro claro', () => {
    const add: Presentation = { name: 'X 10 mg/mL', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1 }
    expect(() => buildSolution({ concentrationPerMl: 1, unit: 'mg' }, { presentation: sg5, bagVolumeMl: 90 }, add)).toThrow(SoluteError)
  })
  test('buildSolution: SG 10% a partir de SG 5% + glicose 50% (mesmo soluto em texto)', () => {
    const g50 = { ...fromPercent(50, 10, 'ampola', 'Glicose 50%'), solute: 'glicose' }
    const r = buildSolution({ concentrationPerMl: 100, unit: 'mg' }, { presentation: { ...sg5, solute: 'Glicose' }, bagVolumeMl: 500 }, g50)
    expect(r.additiveVolumeMl).toBeCloseTo(62.5, 6)
    expect(r.warnings).toEqual([])
  })
})
