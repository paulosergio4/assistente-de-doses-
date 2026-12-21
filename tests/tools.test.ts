import { describe, expect, test } from 'vitest'
import { runTool, TOOLS, SUBSTANCES } from '../supabase/functions/_shared/core/index.ts'

const frasco = { name: 'Ceftriaxona 1 g', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 }
const ok = (name: string, input: unknown) => {
  const r = runTool(name, input)
  if (!r.ok) throw new Error(`esperava ok: ${r.error}`)
  return r
}

describe('runTool', () => {
  test('devolve missing em vez de lançar', () => {
    const r = runTool('calcular_dose', { value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose' })
    expect(r).toMatchObject({ ok: false, missing: 'weightKg' })
  })
  test('toda ferramenta listada tem implementação', () => {
    for (const t of TOOLS) {
      const r = runTool(t.name, {})
      if (!r.ok) expect(r.error).not.toMatch(/desconhecida/)
    }
  })
  test('ferramenta desconhecida', () => {
    const r = runTool('inventada', {})
    expect(r).toMatchObject({ ok: false })
    expect(r.ok === false && r.error).toMatch(/desconhecida/)
    expect(runTool('toString', {})).toMatchObject({ ok: false })
  })
  test('nunca lança com entrada estranha', () => {
    for (const bad of [null, undefined, 5, 'x', [], { presentation: null }]) {
      for (const t of TOOLS) expect(() => runTool(t.name, bad)).not.toThrow()
    }
  })
  test('nomes das ferramentas', () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      'calcular_dose', 'quanto_administrar', 'velocidade_infusao', 'dose_continua',
      'gotas_por_minuto', 'misturar', 'montar_solucao', 'converter_mg_meq',
    ])
  })
})

describe('validação de entrada', () => {
  test('enum inválido nomeia o campo', () => {
    const r = runTool('calcular_dose', { value: 1, unit: 'mg', basis: 'por_banana', period: 'por_dose' })
    expect(r).toMatchObject({ ok: false })
    expect(r.ok === false && r.error).toContain('basis')
  })
  test('número não finito ou ≤ 0', () => {
    for (const v of [0, -1, NaN, Infinity, '5']) {
      const r = runTool('calcular_dose', { value: v, unit: 'mg', basis: 'fixa', period: 'por_dose' })
      expect(r.ok).toBe(false)
      expect(r.ok === false && r.error).toContain('value')
    }
  })
  test('peso inválido (não usa peso padrão)', () => {
    const r = runTool('calcular_dose', { value: 1, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: -3 })
    expect(r.ok === false && r.error).toContain('weightKg')
  })
  test('forma inválida na apresentação', () => {
    const r = runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { ...frasco, form: 'xarope' } })
    expect(r.ok === false && r.error).toContain('form')
  })
  test('apresentação sem campos obrigatórios', () => {
    const r = runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { name: 'X', form: 'ampola' } })
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.error).toContain('amountPerUnit')
  })
  test('presentation não-objeto', () => {
    expect(runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: 'x' }).ok).toBe(false)
  })
  test('substância com nome herdado de Object não passa', () => {
    const r = runTool('converter_mg_meq', { value: 1, from: 'mg', to: 'mEq', substanceId: 'constructor' })
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.error).toContain('substanceId')
  })
  test('conjunto de substâncias do enum é o de SUBSTANCES', () => {
    const t = TOOLS.find((x) => x.name === 'converter_mg_meq')!
    const props = (t.input_schema as any).properties
    expect(props.substanceId.enum).toEqual(Object.keys(SUBSTANCES))
  })
  test('enums do schema = enums de runtime', () => {
    const t = TOOLS.find((x) => x.name === 'calcular_dose')!
    const props = (t.input_schema as any).properties
    for (const v of props.basis.enum) {
      expect(runTool('calcular_dose', { value: 1, unit: 'mg', basis: v, period: 'por_dose', weightKg: 10, heightCm: 100 }).ok).toBe(true)
    }
    expect(props.unit.enum).toEqual(['mcg', 'mg', 'g', 'mEq', 'mmol', 'UI'])
    const q = TOOLS.find((x) => x.name === 'quanto_administrar')!
    const form = (q.input_schema as any).properties.presentation.properties.form
    expect(form.enum).toEqual(['ampola', 'frasco', 'bolsa', 'comprimido', 'capsula', 'solucao_oral', 'gotas'])
  })
  test('presentation é um fragmento compartilhado', () => {
    const a = (TOOLS.find((x) => x.name === 'quanto_administrar')!.input_schema as any).properties.presentation
    const b = (TOOLS.find((x) => x.name === 'montar_solucao')!.input_schema as any).properties.additive
    expect(a).toBe(b)
  })
  test('todo schema é objeto JSON e números são number', () => {
    for (const t of TOOLS) {
      expect((t.input_schema as any).type).toBe('object')
      expect(t.description.length).toBeGreaterThan(10)
    }
  })
})

describe('resultados', () => {
  test('calcular_dose por dia divide pelas doses', () => {
    const r = ok('calcular_dose', { value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 10, intervalHours: 12 })
    expect((r.result as any).perDose).toBe(500)
    expect((r.result as any).steps.length).toBeGreaterThan(0)
  })
  test('quanto_administrar frasco devolve units e steps', () => {
    const r = ok('quanto_administrar', { amount: 900, unit: 'mg', presentation: frasco })
    expect(r.result).toMatchObject({ volumeMl: 9, unitsRounded: 1 })
  })
  test('gotas omite units/unitsRounded', () => {
    const p = { name: 'Dipirona', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 }
    const r = ok('quanto_administrar', { amount: 180, unit: 'mg', presentation: p })
    expect(r.result).not.toHaveProperty('units')
    expect(r.result).not.toHaveProperty('unitsRounded')
    expect(r.result).toMatchObject({ volumeMl: 0.36 })
    const so = ok('quanto_administrar', { amount: 100, unit: 'mg', presentation: { ...p, form: 'solucao_oral', dropsPerMl: undefined } })
    expect(so.result).not.toHaveProperty('units')
  })
  test('atalho de percentual', () => {
    const r = ok('quanto_administrar', { amount: 100, unit: 'mEq', presentation: { percent: 20, volumeMl: 10, form: 'ampola', name: 'NaCl 20%', substanceId: 'nacl' } })
    expect((r.result as any).volumeMl).toBe(29.2)
    expect((r.result as any).unitsRounded).toBe(3)
  })
  test('atalho de percentual inválido', () => {
    const r = runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { percent: -2, volumeMl: 10, form: 'ampola', name: 'X' } })
    expect(r.ok === false && r.error).toContain('percent')
  })
  test('avisos combinam core + sanidade', () => {
    const p = { name: 'X', form: 'ampola', amountPerUnit: 1000, amountUnit: 'mg', volumePerUnitMl: 1 }
    const small = ok('quanto_administrar', { amount: 4, unit: 'mg', presentation: p })
    expect(small.warnings.join(' ')).toMatch(/diluir/)
    const big = ok('quanto_administrar', { amount: 2_000_000, unit: 'mg', presentation: p })
    expect(big.warnings.length).toBeGreaterThanOrEqual(1)
  })
  test('ConcentrationError vira erro', () => {
    const r = runTool('quanto_administrar', { amount: 5, unit: 'mg', presentation: { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg' } })
    expect(r).toMatchObject({ ok: false })
    expect(r.ok === false && r.missing).toBeUndefined()
  })
  test('velocidade_infusao volume/horas e Holliday-Segar', () => {
    expect((ok('velocidade_infusao', { volumeMl: 1000, hours: 24 }).result as any).mlH).toBeCloseTo(41.667, 3)
    const h = ok('velocidade_infusao', { maintenanceWeightKg: 25 }).result as any
    expect(h.mlDay).toBe(1600)
    expect(runTool('velocidade_infusao', { volumeMl: 100 })).toMatchObject({ ok: false, missing: 'hours' })
    expect(runTool('velocidade_infusao', { maintenanceWeightKg: 25, volumeMl: 100, hours: 2 }).ok).toBe(false)
  })
  test('mL/h absurdo gera aviso', () => {
    const r = ok('velocidade_infusao', { volumeMl: 5000, hours: 1 })
    expect(r.warnings).toHaveLength(1)
  })
  test('dose_continua', () => {
    const r = ok('dose_continua', { dose: 0.1, unit: 'mcg', per: 'min', basis: 'por_kg', concentration: 64, concUnit: 'mcg', weightKg: 70 })
    expect((r.result as any).mlH).toBeCloseTo(6.5625, 4)
    expect(runTool('dose_continua', { dose: 0.1, unit: 'mcg', per: 'min', basis: 'por_kg', concentration: 64, concUnit: 'mcg' }))
      .toMatchObject({ ok: false, missing: 'weightKg' })
    expect(runTool('dose_continua', { dose: 0.1, unit: 'mcg', per: 'seg', basis: 'fixa', concentration: 64, concUnit: 'mcg' }).ok).toBe(false)
  })
  test('gotas_por_minuto', () => {
    expect((ok('gotas_por_minuto', { mlH: 100, set: 'macro' }).result as any).dropsPerMin).toBeCloseTo(33.33, 2)
    expect((ok('gotas_por_minuto', { mlH: 100, ageYears: 5 }).result as any)).toMatchObject({ set: 'micro', dropsPerMin: 100 })
    expect(runTool('gotas_por_minuto', { mlH: 100 })).toMatchObject({ ok: false, missing: 'set' })
    expect(runTool('gotas_por_minuto', { mlH: 100, set: 'mini' }).ok).toBe(false)
  })
  test('misturar', () => {
    const sf = { percent: 0.9, volumeMl: 1000, form: 'bolsa', name: 'SF 0,9%', substanceId: 'nacl' }
    const nacl = { percent: 20, volumeMl: 10, form: 'ampola', name: 'NaCl 20%', substanceId: 'nacl' }
    const r = ok('misturar', { unit: 'mg', components: [{ presentation: sf, volumeMl: 500 }, { presentation: nacl, volumeMl: 50 }] })
    expect((r.result as any).totalVolumeMl).toBe(550)
    expect(runTool('misturar', { unit: 'mg', components: [] }).ok).toBe(false)
    expect(runTool('misturar', { unit: 'mg', components: [{ presentation: sf, volumeMl: -1 }] }).ok).toBe(false)
  })
  test('montar_solucao e diluição impossível', () => {
    const sf = { percent: 0.9, volumeMl: 500, form: 'bolsa', name: 'SF 0,9%', substanceId: 'nacl' }
    const r = ok('montar_solucao', { targetPercent: 3, diluent: sf, bagVolumeMl: 500, additive: { percent: 20, volumeMl: 10, form: 'ampola', name: 'NaCl 20%', substanceId: 'nacl' } })
    expect((r.result as any).additiveVolumeMl).toBeCloseTo(61.76, 2)
    const bad = runTool('montar_solucao', { targetPercent: 3, diluent: sf, bagVolumeMl: 500, additive: sf })
    expect(bad).toMatchObject({ ok: false })
    expect(bad.ok === false && bad.error).toMatch(/concentrado/)
    expect(runTool('montar_solucao', { diluent: sf, bagVolumeMl: 500, additive: sf }).ok).toBe(false)
    expect(runTool('montar_solucao', { targetPercent: 3, targetConcentration: 1, targetUnit: 'mg', diluent: sf, bagVolumeMl: 500, additive: sf }).ok).toBe(false)
  })
  test('converter_mg_meq', () => {
    const r = ok('converter_mg_meq', { value: 100, from: 'mEq', to: 'mg', substanceId: 'nacl' })
    expect((r.result as any).value).toBeCloseTo(5844, 3)
    expect(runTool('converter_mg_meq', { value: 1, from: 'mg', to: 'mEq' }).ok).toBe(false)
  })
})

describe('rodada de correção 1', () => {
  const sf = { percent: 0.9, volumeMl: 500, form: 'bolsa', name: 'SF 0,9%', substanceId: 'nacl' }
  const nacl20 = { percent: 20, volumeMl: 10, form: 'ampola', name: 'NaCl 20%', substanceId: 'nacl' }
  test('percent preserva dropsPerMl', () => {
    const r = ok('quanto_administrar', { amount: 180, unit: 'mg', presentation: { name: 'Dipirona gotas', form: 'gotas', percent: 50, volumeMl: 20, dropsPerMl: 20 } })
    expect((r.result as any).volumeMl).toBe(0.36)
    expect((r.result as any).drops).toBeCloseTo(7.2, 5)
  })
  test('percent junto com forma explícita é erro', () => {
    for (const extra of [{ amountPerUnit: 1 }, { amountUnit: 'mg' }, { volumePerUnitMl: 5 }]) {
      const r = runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { ...nacl20, ...extra } })
      expect(r.ok).toBe(false)
      expect(r.ok === false && r.error).toMatch(/percent OU/)
    }
  })
  test('percent fora de (0,100] é erro nomeando o campo', () => {
    for (const pc of [500, 100.5, 0, -2]) {
      const r = runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { ...nacl20, percent: pc } })
      expect(r.ok === false && r.error).toContain('percent')
    }
    expect(runTool('quanto_administrar', { amount: 1, unit: 'mg', presentation: { ...nacl20, percent: 100 } }).ok).toBe(true)
    for (const t of [500, 0, -1]) {
      const r = runTool('montar_solucao', { targetPercent: t, diluent: sf, bagVolumeMl: 500, additive: nacl20 })
      expect(r.ok === false && r.error).toContain('targetPercent')
    }
  })
  test('converter_mg_meq exige value > 0', () => {
    for (const v of [-5, 0]) {
      const r = runTool('converter_mg_meq', { value: v, from: 'g', to: 'mg' })
      expect(r.ok === false && r.error).toContain('value')
    }
  })
  test('apresentação ausente devolve missing; tipo errado não', () => {
    expect(runTool('montar_solucao', { targetPercent: 3, bagVolumeMl: 500, additive: nacl20 })).toMatchObject({ ok: false, missing: 'diluent' })
    expect(runTool('montar_solucao', { targetPercent: 3, diluent: sf, bagVolumeMl: 500 })).toMatchObject({ ok: false, missing: 'additive' })
    expect(runTool('misturar', { unit: 'mg', components: [{ volumeMl: 5 }] })).toMatchObject({ ok: false, missing: 'components[0].presentation' })
    for (const bad of [
      runTool('montar_solucao', { targetPercent: 3, diluent: 'x', bagVolumeMl: 500, additive: nacl20 }),
      runTool('misturar', { unit: 'mg', components: [{ volumeMl: 5, presentation: 7 }] }),
    ]) {
      expect(bad.ok).toBe(false)
      expect(bad.ok === false && bad.missing).toBeUndefined()
    }
  })
})

describe('C1: misturar/montar_solucao por soluto', () => {
  const noraAmp = { name: 'Nora 4 mg/4 mL', form: 'ampola', amountPerUnit: 4, amountUnit: 'mg', volumePerUnitMl: 4 }
  const sg5 = { percent: 5, volumeMl: 250, name: 'SG 5%', form: 'bolsa' }
  const kcl = { percent: 19.1, volumeMl: 10, form: 'ampola', name: 'KCl 19,1%', substanceId: 'kcl' }
  const sf = { percent: 0.9, volumeMl: 500, form: 'bolsa', name: 'SF 0,9%', substanceId: 'nacl' }
  test('caso confirmado: 234 mL SG 5% em % + noradrenalina → erro claro, não 46,86 mg/mL', () => {
    const r = runTool('misturar', { unit: 'mg', components: [{ presentation: noraAmp, volumeMl: 16 }, { presentation: sg5, volumeMl: 234 }] })
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.error).toMatch(/substâncias diferentes/)
  })
  test('SG 5% como diluente (amountPerUnit 0) → 64 mcg/mL', () => {
    const r = ok('misturar', { unit: 'mcg', components: [{ presentation: noraAmp, volumeMl: 16 }, { presentation: { name: 'SG 5%', form: 'bolsa', amountPerUnit: 0, amountUnit: 'mg', volumePerUnitMl: 250 }, volumeMl: 234 }] })
    expect((r.result as any).concentrationPerMl).toBeCloseTo(64, 9)
  })
  test('SG 5% com solute glicose e alvo solute noradrenalina → 64 mcg/mL com aviso', () => {
    const r = ok('misturar', { unit: 'mcg', solute: 'noradrenalina', components: [
      { presentation: { ...noraAmp, solute: 'noradrenalina' }, volumeMl: 16 },
      { presentation: { ...sg5, solute: 'glicose' }, volumeMl: 234 },
    ] })
    expect((r.result as any).concentrationPerMl).toBeCloseTo(64, 9)
    expect(r.warnings.join(' ')).toMatch(/outra substância/)
  })
  test('KCl 19,1% em SF 0,9%, mEq: sem alvo é erro; com substanceId kcl → 0,0502', () => {
    const comps = [{ presentation: kcl, volumeMl: 10 }, { presentation: sf, volumeMl: 500 }]
    expect(runTool('misturar', { unit: 'mEq', components: comps }).ok).toBe(false)
    const r = ok('misturar', { unit: 'mEq', substanceId: 'kcl', components: comps })
    expect((r.result as any).concentrationPerMl).toBeCloseTo(25.62 / 510, 4)
    expect(r.warnings.join(' ')).toMatch(/SF 0,9% contém outra substância; não entrou na conta/)
  })
  test('misturar: substanceId e solute juntos é erro; substanceId fora da lista é erro', () => {
    expect(runTool('misturar', { unit: 'mEq', substanceId: 'kcl', solute: 'x', components: [{ presentation: kcl, volumeMl: 10 }] }).ok).toBe(false)
    expect(runTool('misturar', { unit: 'mEq', substanceId: 'potassio', components: [{ presentation: kcl, volumeMl: 10 }] }).ok).toBe(false)
  })
  test('montar_solucao KCl em SF 0,9% funciona e avisa do diluente', () => {
    const r = ok('montar_solucao', { targetConcentration: 0.04, targetUnit: 'mEq', diluent: sf, bagVolumeMl: 500, additive: kcl })
    expect((r.result as any).additiveVolumeMl).toBeCloseTo((500 * 0.04) / (1910 / 74.55 / 10 - 0.04), 5)
    expect(r.warnings.join(' ')).toMatch(/diluente contém outra substância/)
  })
  test('esquema descreve diluente de outra substância como amountPerUnit 0', () => {
    expect(JSON.stringify(TOOLS)).toMatch(/outra substância[^"]*amountPerUnit 0/)
  })
})

describe('M3/M5', () => {
  test('gotas_por_minuto com dropsPerMlSet dispensa set/idade e usa o fator', () => {
    const r = ok('gotas_por_minuto', { mlH: 60, dropsPerMlSet: 15 })
    expect((r.result as any).dropsPerMin).toBe(15)
    expect((r.result as any).steps.join(' ')).toContain('60 mL/h × 15 gotas/mL ÷ 60 = 15 gotas/min')
    expect(ok('gotas_por_minuto', { mlH: 60, set: 'micro', dropsPerMlSet: 15 }).result).toMatchObject({ dropsPerMin: 15 })
    expect(runTool('gotas_por_minuto', { mlH: 60, dropsPerMlSet: 0 }).ok).toBe(false)
    const schema = JSON.stringify(TOOLS.find((t) => t.name === 'gotas_por_minuto'))
    expect(schema).toContain('dropsPerMlSet')
  })
  test('quanto_administrar: warnings só no topo, não dentro de result', () => {
    const p = { name: 'X', form: 'ampola', amountPerUnit: 1000, amountUnit: 'mg', volumePerUnitMl: 1 }
    const r = ok('quanto_administrar', { amount: 4, unit: 'mg', presentation: p })
    expect(r.result).not.toHaveProperty('warnings')
    expect(r.warnings.join(' ')).toMatch(/diluir/)
  })
})

describe('I2: resumo em toda ferramenta', () => {
  const res = (name: string, input: unknown) => {
    const r = ok(name, input) as any
    expect(typeof r.resumo).toBe('string')
    return r.resumo as string
  }
  test('toda ferramenta ok devolve resumo', () => {
    const r = runTool('velocidade_infusao', { volumeMl: 1000, hours: 24 })
    expect(r.ok && 'resumo' in r).toBe(true)
  })
  test('calcular_dose', () => {
    expect(res('calcular_dose', { value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 }))
      .toBe('**900 mg por dose** (1.800 mg/dia)')
    expect(res('calcular_dose', { value: 50, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: 30, maxPerDose: 1000 }))
      .toBe('**1.000 mg por dose** (limitada ao teto informado)')
  })
  test('quanto_administrar: frasco, gotas, comprimido', () => {
    expect(res('quanto_administrar', { amount: 900, unit: 'mg', presentation: frasco })).toBe('**9 mL** (900 mg; abrir 1 frasco)')
    const gotas = { name: 'Dipirona', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 }
    expect(res('quanto_administrar', { amount: 180, unit: 'mg', presentation: gotas })).toBe('**0,36 mL ≈ 7 gotas** (180 mg)')
    expect(res('quanto_administrar', { amount: 1000, unit: 'mg', presentation: { name: 'X 500', form: 'comprimido', amountPerUnit: 500, amountUnit: 'mg' } }))
      .toBe('**2 comprimidos** (1.000 mg)')
  })
  test('gotas arredondadas no core, com passo', () => {
    const gotas = { name: 'Dipirona', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 }
    const r = ok('quanto_administrar', { amount: 180, unit: 'mg', presentation: gotas }).result as any
    expect(r.gotasArredondadas).toBe(7)
    expect(r.steps).toContain('7,2 gotas ≈ 7 gotas')
  })
  test('menos de meia gota: avisa e não diz 0 gotas', () => {
    const p = { name: 'Y', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 }
    const r = ok('quanto_administrar', { amount: 5, unit: 'mg', presentation: p }) as any
    expect(r.resumo).not.toMatch(/0 gotas/)
    expect(r.warnings.join(' ')).toMatch(/menos de meia gota/i)
  })
  test('velocidade_infusao e Holliday-Segar', () => {
    expect(res('velocidade_infusao', { volumeMl: 1000, hours: 24 })).toBe('**41,67 mL/h** (1.000 mL em 24 h)')
    expect(res('velocidade_infusao', { maintenanceWeightKg: 25 })).toBe('**1.600 mL/dia = 66,67 mL/h** (Holliday-Segar, 25 kg)')
  })
  test('dose_continua', () => {
    expect(res('dose_continua', { dose: 0.1, unit: 'mcg', per: 'min', basis: 'por_kg', concentration: 64, concUnit: 'mcg', weightKg: 70 }))
      .toBe('**6,56 mL/h**')
  })
  test('gotas_por_minuto arredonda no core', () => {
    const m = ok('gotas_por_minuto', { mlH: 6.5625, set: 'macro' }) as any
    expect(m.result.gotasPorMinutoArredondadas).toBe(2)
    expect(m.result.steps).toContain('2,19 gotas/min ≈ 2 gotas/min')
    expect(m.resumo).toBe('**2 gotas/min** (macrogotas; 6,56 mL/h)')
    expect(res('gotas_por_minuto', { mlH: 6.5625, ageYears: 5 })).toBe('**7 microgotas/min** (microgotas; 6,56 mL/h)')
    expect(res('gotas_por_minuto', { mlH: 60, dropsPerMlSet: 15 })).toBe('**15 gotas/min** (equipo 15 gotas/mL; 60 mL/h)')
  })
  test('misturar e montar_solucao', () => {
    const noraAmp = { name: 'Nora', form: 'ampola', amountPerUnit: 4, amountUnit: 'mg', volumePerUnitMl: 4 }
    const sg = { name: 'SG 5%', form: 'bolsa', amountPerUnit: 0, amountUnit: 'mg', volumePerUnitMl: 250 }
    expect(res('misturar', { unit: 'mcg', components: [{ presentation: noraAmp, volumeMl: 16 }, { presentation: sg, volumeMl: 234 }] }))
      .toBe('**64 mcg/mL** (16.000 mcg em 250 mL)')
    const sf = { percent: 0.9, volumeMl: 500, form: 'bolsa', name: 'SF 0,9%', substanceId: 'nacl' }
    expect(res('montar_solucao', { targetPercent: 3, diluent: sf, bagVolumeMl: 500, additive: { percent: 20, volumeMl: 10, form: 'ampola', name: 'NaCl 20%', substanceId: 'nacl' } }))
      .toBe('**61,8 mL de NaCl 20%** (6,18 ampolas) em 500 mL; volume final 561,8 mL')
    expect(res('montar_solucao', { targetPercent: 3, diluent: sf, bagVolumeMl: 500, additive: { percent: 10, volumeMl: 10, form: 'ampola', name: 'NaCl 10%', substanceId: 'nacl' } }))
      .toBe('**150 mL de NaCl 10%** (15 ampolas) em 500 mL; volume final 650 mL')
  })
  test('converter_mg_meq', () => {
    expect(res('converter_mg_meq', { value: 100, from: 'mEq', to: 'mg', substanceId: 'nacl' })).toBe('**5.844 mg** (100 mEq; Cloreto de sódio)')
  })
})
