import { describe, expect, test } from 'vitest'
import { runTool } from '../supabase/functions/_shared/core/index.ts'
import casosJson from './golden/casos.json'

type Caso = {
  id: string; descricao: string; tool: string; input: unknown
  esperado: { campo: string; valor: number; tolerancia: number }
  conferidoPor: string | null
}
const casos = casosJson as Caso[]

function get(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj)
}
function roda(c: Caso) {
  const r = runTool(c.tool, c.input)
  expect(r.ok, JSON.stringify(r)).toBe(true)
  if (r.ok) expect(get(r.result, c.esperado.campo)).toBeCloseTo(c.esperado.valor, c.esperado.tolerancia)
}

describe('golden: casos conferidos pela Stefania', () => {
  const conferidos = casos.filter((c) => c.conferidoPor)
  if (conferidos.length === 0) {
    test('0 casos conferidos (liberação para uso real exige conferência)', () => {
      expect(conferidos).toHaveLength(0)
    })
  } else {
    test.each(conferidos)('caso conferido: $id', roda)
  }
})

describe('guarda dos exemplos (todos os casos, conferidos ou não)', () => {
  test.each(casos)('exemplo: $id', roda)
})
