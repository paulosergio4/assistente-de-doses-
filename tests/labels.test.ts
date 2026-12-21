import { expect, test } from 'vitest'
import { formLabel } from '../supabase/functions/_shared/core/index.ts'

test('singular e plural em pt-BR', () => {
  expect(formLabel('ampola', 1)).toBe('ampola')
  expect(formLabel('ampola', 3)).toBe('ampolas')
  expect(formLabel('ampola', 2.92)).toBe('ampolas')
  expect(formLabel('ampola', 0.5)).toBe('ampola')
  expect(formLabel('frasco', 2)).toBe('frascos')
  expect(formLabel('bolsa', 1)).toBe('bolsa')
  expect(formLabel('comprimido', 2)).toBe('comprimidos')
  expect(formLabel('capsula', 1)).toBe('cápsula')
  expect(formLabel('capsula', 2)).toBe('cápsulas')
  expect(formLabel('solucao_oral', 1)).toBe('solução oral')
  expect(formLabel('solucao_oral', 2)).toBe('solução oral')
  expect(formLabel('gotas', 1)).toBe('gotas')
})
