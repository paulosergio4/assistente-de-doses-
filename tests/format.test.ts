import { describe, expect, test } from 'vitest'
import { fmtNum } from '../supabase/functions/_shared/core/format.ts'

describe('fmtNum', () => {
  test('>= 1: até 2 casas, vírgula decimal, milhar com ponto', () => {
    expect(fmtNum(9)).toBe('9')
    expect(fmtNum(1.5)).toBe('1,5')
    expect(fmtNum(2.9222)).toBe('2,92')
    expect(fmtNum(1800)).toBe('1.800')
  })
  test('< 1: 3 algarismos significativos', () => {
    expect(fmtNum(0.004)).toBe('0,004')
    expect(fmtNum(0.36)).toBe('0,36')
    expect(fmtNum(0.0444)).toBe('0,0444')
    expect(fmtNum(0.04444)).toBe('0,0444')
  })
  test('zero e negativos', () => {
    expect(fmtNum(0)).toBe('0')
    expect(fmtNum(-0.0444)).toBe('-0,0444')
    expect(fmtNum(-2.5)).toBe('-2,5')
  })
})
