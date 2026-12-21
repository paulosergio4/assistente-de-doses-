import { describe, expect, test } from 'vitest'
import { amountToAdminister, roundVolumeMl, fromPercent, InvalidInputError, ConcentrationError, convertAmount } from '../supabase/functions/_shared/core/index.ts'

describe('roundVolumeMl', () => {
  test('0,1–10 mL: 2 casas; ≥ 10 mL: 1 casa', () => {
    expect(roundVolumeMl(0.36)).toBe(0.36)
    expect(roundVolumeMl(0.364)).toBe(0.36)
    expect(roundVolumeMl(9.04)).toBe(9.04)
    expect(roundVolumeMl(2.96)).toBe(2.96)
    expect(roundVolumeMl(2.964)).toBe(2.96)
    expect(roundVolumeMl(9.996)).toBe(10)
    expect(roundVolumeMl(10)).toBe(10)
    expect(roundVolumeMl(12.34)).toBe(12.3)
  })
  test('M6: fronteira de 0,1 mL', () => {
    expect(roundVolumeMl(0.1)).toBe(0.1)
    expect(roundVolumeMl(0.0999)).toBe(0.0999)
    expect(roundVolumeMl(0.09999)).toBe(0.1)
    const p = { name: 'X', form: 'ampola', amountPerUnit: 1, amountUnit: 'mg', volumePerUnitMl: 1 } as const
    expect(amountToAdminister(0.1, 'mg', p).warnings.join(' ')).not.toMatch(/diluir/)
    expect(amountToAdminister(0.1, 'mg', p).volumeMl).toBe(0.1)
    expect(amountToAdminister(0.0999, 'mg', p).warnings.join(' ')).toMatch(/diluir/)
  })
  test('volume pequeno não vira zero', () => {
    expect(roundVolumeMl(0.044)).toBe(0.044)
    expect(roundVolumeMl(0.005)).toBe(0.005)
    expect(roundVolumeMl(0.014)).toBe(0.014)
    expect(roundVolumeMl(0.36)).toBe(0.36)
    expect(roundVolumeMl(0.004)).toBe(0.004)
    expect(roundVolumeMl(0.0044444)).toBe(0.00444)
  })
})

describe('convertAmount', () => {
  test('massa ↔ massa e mg ↔ mEq', () => {
    expect(convertAmount(1, 'g', 'mg')).toBe(1000)
    expect(convertAmount(100, 'mEq', 'mg', 'nacl')).toBeCloseTo(5844, 3)
    expect(() => convertAmount(1, 'mEq', 'mg')).toThrow(ConcentrationError)
    expect(() => convertAmount(1, 'UI', 'mg')).toThrow(ConcentrationError)
  })
})

describe('amountToAdminister', () => {
  test('ceftriaxona 900 mg com 100 mg/mL = 9 mL, 1 frasco', () => {
    const p = { name: 'Ceftriaxona 1 g', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 } as const
    const r = amountToAdminister(900, 'mg', p)
    expect(r.volumeMl).toBe(9); expect(r.unitsRounded).toBe(1)
    expect(r.steps.join('\n')).toContain('900 mg ÷ 100 mg/mL = 9 mL')
  })
  test('dipirona 180 mg, 500 mg/mL, 20 gotas/mL → 0,36 mL e 7,2 gotas', () => {
    const p = { name: 'Dipirona gotas', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 } as const
    const r = amountToAdminister(180, 'mg', p)
    expect(r.volumeMl).toBe(0.36); expect(r.drops).toBeCloseTo(7.2, 5)
  })
  test('gotas: passos em mL/gotas, sem passo de unidades nem aviso fracionário', () => {
    const p = { name: 'Dipirona gotas', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 } as const
    const r = amountToAdminister(180, 'mg', p)
    const s = r.steps.join('\n')
    expect(s).not.toMatch(/mg\/gotas/)
    expect(r.warnings).toEqual([])
    expect(s).toContain('0,36 mL'); expect(s).toContain('7,2 gotas')
  })
  test('sem dropsPerMl não há gotas', () => {
    const p = { name: 'X', form: 'solucao_oral', amountPerUnit: 100, amountUnit: 'mg', volumePerUnitMl: 1 } as const
    expect(amountToAdminister(50, 'mg', p).drops).toBeUndefined()
  })
  test('comprimido fracionado gera aviso', () => {
    const p = { name: 'X 500 mg', form: 'comprimido', amountPerUnit: 500, amountUnit: 'mg' } as const
    const r = amountToAdminister(750, 'mg', p)
    expect(r.units).toBe(1.5); expect(r.unitsRounded).toBe(1.5); expect(r.warnings.length).toBeGreaterThan(0)
    expect(r.volumeMl).toBeUndefined()
  })
  test('comprimido inteiro não gera aviso', () => {
    const p = { name: 'X 500 mg', form: 'comprimido', amountPerUnit: 500, amountUnit: 'mg' } as const
    expect(amountToAdminister(1000, 'mg', p).warnings).toEqual([])
  })
  test('NaCl 20%: 100 mEq → 2,92 ampolas, abrir 3', () => {
    const r = amountToAdminister(100, 'mEq', fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl'))
    expect(r.units).toBeCloseTo(2.922, 3); expect(r.unitsRounded).toBe(3)
    expect(r.volumeMl).toBe(29.2)
    const t = r.steps.join('\n')
    expect(t).toContain('mg/ampola = 2,92 ampolas'); expect(t).toContain('Abrir 3 ampolas')
  })
  test('rótulos: singular com 1 e sem "solucao_orals"', () => {
    const f = amountToAdminister(900, 'mg', { name: 'C', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 })
    expect(f.steps.join('\n')).toContain('Abrir 1 frasco;')
    const o = amountToAdminister(50, 'mg', { name: 'X', form: 'solucao_oral', amountPerUnit: 100, amountUnit: 'mg', volumePerUnitMl: 1 })
    expect(o.steps.join('\n')).not.toContain('orals')
  })
  test('volume < 0,1 mL gera aviso de diluir e não vira zero', () => {
    const p = { name: 'X', form: 'ampola', amountPerUnit: 1000, amountUnit: 'mg', volumePerUnitMl: 1 } as const
    const r = amountToAdminister(4, 'mg', p)
    expect(r.volumeMl).toBe(0.004)
    expect(r.warnings.join(' ')).toMatch(/diluir/)
  })
  test('quantidade inválida → InvalidInputError', () => {
    const p = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1 } as const
    for (const a of [0, -1, NaN, Infinity]) expect(() => amountToAdminister(a, 'mg', p)).toThrow(InvalidInputError)
  })
  test('apresentação sem volume e forma líquida → ConcentrationError', () => {
    const p = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg' } as const
    expect(() => amountToAdminister(5, 'mg', p)).toThrow(ConcentrationError)
  })
  test('unidade incompatível → ConcentrationError', () => {
    const p = { name: 'X', form: 'comprimido', amountPerUnit: 500, amountUnit: 'mg' } as const
    expect(() => amountToAdminister(5, 'mEq', p)).toThrow(ConcentrationError)
  })
  test('M1: volume arredondado usa ≈ e não se diz exato', () => {
    const p = { name: 'X 3 mg/mL', form: 'ampola', amountPerUnit: 3, amountUnit: 'mg', volumePerUnitMl: 1 } as const
    const r = amountToAdminister(10, 'mg', p) // 3,333… mL
    expect(r.volumeMl).toBe(3.33)
    const t = r.steps.join('\n')
    expect(t).toContain('10 mg ÷ 3 mg/mL ≈ 3,33 mL')
    expect(t).not.toMatch(/exato/)
    const exato = amountToAdminister(900, 'mg', { name: 'C', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 })
    expect(exato.steps.join('\n')).toContain('900 mg ÷ 100 mg/mL = 9 mL')
    expect(exato.steps.join('\n')).not.toMatch(/exato/)
  })
})
