import { sanityWarnings } from './checks.ts'
import { fmtNum as fmt } from './format.ts'
import { SUBSTANCES } from './substances.ts'
import { convertAmount, fromPercent, ConcentrationError, type Form, type Presentation } from './presentation.ts'
import { computeDose, InvalidInputError, MissingDataError } from './dose.ts'
import { amountToAdminister, roundVolumeMl, wasRounded } from './administer.ts'
import { formLabel } from './labels.ts'
import { continuousToMlH, defaultDropSet, dropsPerMin, maintenanceHollidaySegar, rateMlH } from './infusion.ts'
import { buildSolution, ImpossibleDilutionError, mix, SoluteError, type Component } from './dilution.ts'
import type { AmountUnit, MassUnit } from './units.ts'

// ---- listas de valores permitidos: fonte única para schema e validação ----
const MASS_UNITS = ['mcg', 'mg', 'g'] as const
const AMOUNT_UNITS = ['mcg', 'mg', 'g', 'mEq', 'mmol', 'UI'] as const
const BASES = ['fixa', 'por_kg', 'por_m2'] as const
const CONT_BASES = ['fixa', 'por_kg'] as const
const PERIODS = ['por_dose', 'por_dia'] as const
const FORMS = ['ampola', 'frasco', 'bolsa', 'comprimido', 'capsula', 'solucao_oral', 'gotas'] as const
const PER = ['min', 'h'] as const
const DROP_SETS = ['macro', 'micro'] as const
const SUBSTANCE_IDS = Object.keys(SUBSTANCES)

// ---- validação ----
class ValidationError extends Error {
  missing?: string
  constructor(message: string, missing?: string) {
    super(message)
    this.missing = missing
  }
}
type Obj = Record<string, unknown>

function asObj(v: unknown, field: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ValidationError(`"${field}" deve ser um objeto`)
  return v as Obj
}
const has = (o: Obj, k: string) => Object.hasOwn(o, k) && o[k] !== undefined && o[k] !== null

function num(o: Obj, k: string, opts: { required?: boolean; positive?: boolean } = {}): number | undefined {
  const { required = false, positive = true } = opts
  if (!has(o, k)) {
    if (required) throw new ValidationError(`Dado ausente: "${k}" é obrigatório`, k)
    return undefined
  }
  const v = o[k]
  if (typeof v !== 'number' || !Number.isFinite(v) || (positive && v <= 0)) {
    throw new ValidationError(`"${k}" deve ser um número ${positive ? 'maior que zero' : 'finito'}`)
  }
  return v
}
function nreq(o: Obj, k: string, positive = true): number {
  return num(o, k, { required: true, positive }) as number
}
function percentOf(o: Obj, k: string): number {
  const v = nreq(o, k)
  if (v > 100) throw new ValidationError(`"${k}" deve ser um número maior que zero e no máximo 100 (% p/v)`)
  return v
}
function oneOf<T extends string>(o: Obj, k: string, list: readonly T[], required: true): T
function oneOf<T extends string>(o: Obj, k: string, list: readonly T[], required?: false): T | undefined
function oneOf<T extends string>(o: Obj, k: string, list: readonly T[], required = false): T | undefined {
  if (!has(o, k)) {
    if (required) throw new ValidationError(`Dado ausente: "${k}" é obrigatório`, k)
    return undefined
  }
  const v = o[k]
  if (typeof v !== 'string' || !list.includes(v as T)) {
    throw new ValidationError(`"${k}" deve ser um de: ${list.join(', ')}`)
  }
  return v as T
}
function str(o: Obj, k: string, required = false): string | undefined {
  if (!has(o, k)) {
    if (required) throw new ValidationError(`Dado ausente: "${k}" é obrigatório`, k)
    return undefined
  }
  if (typeof o[k] !== 'string' || (o[k] as string).trim() === '') throw new ValidationError(`"${k}" deve ser um texto não vazio`)
  return o[k] as string
}

function parsePresentation(v: unknown, field: string, allowZeroAmount = false): Presentation {
  if (v === undefined || v === null) throw new ValidationError(`Dado ausente: "${field}" é obrigatório`, field)
  const o = asObj(v, field)
  const sub = str(o, 'substanceId')
  if (sub !== undefined && !Object.hasOwn(SUBSTANCES, sub)) {
    throw new ValidationError(`"${field}.substanceId" deve ser um de: ${SUBSTANCE_IDS.join(', ')}`)
  }
  const solute = (() => { try { return str(o, 'solute') } catch { throw new ValidationError(`"${field}.solute" deve ser um texto não vazio`) } })()
  const wrap = <T>(fn: () => T): T => {
    try { return fn() } catch (e) {
      if (e instanceof ValidationError) {
        throw new ValidationError(e.message.replace(/^(Dado ausente: )?"/, `$1"${field}.`), e.missing ? `${field}.${e.missing}` : undefined)
      }
      throw e
    }
  }
  return wrap(() => {
    if (has(o, 'percent')) {
      for (const k of ['amountPerUnit', 'amountUnit', 'volumePerUnitMl']) {
        if (has(o, k)) throw new ValidationError(`"${k}" não pode vir junto com "percent": informe percent OU a forma explícita`)
      }
      const p = fromPercent(percentOf(o, 'percent'), nreq(o, 'volumeMl'), oneOf(o, 'form', FORMS, true) as Form, str(o, 'name', true) as string, sub)
      const dpm = num(o, 'dropsPerMl'); if (dpm !== undefined) p.dropsPerMl = dpm
      if (p.substanceId === undefined) delete p.substanceId
      if (solute !== undefined) p.solute = solute
      return p
    }
    const p: Presentation = {
      name: str(o, 'name', true) as string,
      form: oneOf(o, 'form', FORMS, true) as Form,
      amountPerUnit: nreq(o, 'amountPerUnit', !allowZeroAmount),
      amountUnit: oneOf(o, 'amountUnit', AMOUNT_UNITS, true) as AmountUnit,
    }
    const vol = num(o, 'volumePerUnitMl'); if (vol !== undefined) p.volumePerUnitMl = vol
    if (sub !== undefined) p.substanceId = sub
    if (solute !== undefined) p.solute = solute
    const dpm = num(o, 'dropsPerMl'); if (dpm !== undefined) p.dropsPerMl = dpm
    return p
  })
}

// ---- esquemas ----
const NUM = { type: 'number' }
const PRESENTATION_SCHEMA = {
  type: 'object',
  description:
    'Apresentação/item disponível. Forma explícita: name, form, amountPerUnit (quantidade por unidade, ex.: 500), amountUnit, volumePerUnitMl (mL por unidade; obrigatório para líquidos), substanceId (necessário para converter mg↔mEq), solute (nome do soluto em texto, ex.: "noradrenalina", "glicose", quando não há substanceId), dropsPerMl (gotas por mL, só se informado pelo usuário). Atalho para soluções em % (p/v): percent (ex.: 20), volumeMl (mL da ampola/bolsa), form, name, substanceId ou solute. A concentração é sempre de UM soluto: diluente cujo soluto é outra substância (ex.: SG 5% numa diluição de noradrenalina, SF 0,9% numa diluição de KCl) vai como amountPerUnit 0 (com amountUnit e volumePerUnitMl), ou com o próprio substanceId/solute, que o deixa fora da conta. Nunca invente dados do produto.',
  properties: {
    name: { type: 'string' },
    form: { type: 'string', enum: [...FORMS] },
    amountPerUnit: NUM,
    amountUnit: { type: 'string', enum: [...AMOUNT_UNITS] },
    volumePerUnitMl: NUM,
    substanceId: { type: 'string', enum: SUBSTANCE_IDS },
    solute: { type: 'string', description: 'Soluto em texto (ex.: noradrenalina, glicose); identifica a substância quando não há substanceId' },
    dropsPerMl: NUM,
    percent: NUM,
    volumeMl: NUM,
  },
  required: ['name', 'form'],
}
const enumProp = (list: readonly string[], description?: string) => ({ type: 'string', enum: [...list], ...(description ? { description } : {}) })

export const TOOLS: { name: string; description: string; input_schema: object }[] = [
  {
    name: 'calcular_dose',
    description: 'Calcula a dose (por dose e por dia) a partir da dose informada pelo usuário: fixa, por kg ou por m². Dose "por dia" é dividida pelo número de doses (exige intervalHours). Não sugere dose. Peso é obrigatório para dose por kg; peso e altura para por m².',
    input_schema: {
      type: 'object',
      properties: {
        value: { ...NUM, description: 'Valor da dose informada (ex.: 15)' },
        unit: enumProp(AMOUNT_UNITS),
        basis: enumProp(BASES, 'fixa, por_kg ou por_m2'),
        period: enumProp(PERIODS, 'por_dose ou por_dia'),
        weightKg: NUM, heightCm: NUM,
        intervalHours: { ...NUM, description: 'Intervalo entre doses em horas (ex.: 12 para 12/12h)' },
        maxPerDose: { ...NUM, description: 'Teto por dose informado pelo usuário' },
      },
      required: ['value', 'unit', 'basis', 'period'],
    },
  },
  {
    name: 'quanto_administrar',
    description: 'Converte uma quantidade (ex.: 900 mg) em mL, unidades (ampolas, frascos, comprimidos) e gotas, para a apresentação informada.',
    input_schema: {
      type: 'object',
      properties: { amount: NUM, unit: enumProp(AMOUNT_UNITS), presentation: PRESENTATION_SCHEMA },
      required: ['amount', 'unit', 'presentation'],
    },
  },
  {
    name: 'velocidade_infusao',
    description: 'Velocidade em mL/h: informe volumeMl e hours (tempo total); ou informe só maintenanceWeightKg para a manutenção hídrica pela regra de Holliday-Segar (mL/dia e mL/h).',
    input_schema: {
      type: 'object',
      properties: { volumeMl: NUM, hours: NUM, maintenanceWeightKg: NUM },
    },
  },
  {
    name: 'dose_continua',
    description: 'Converte dose contínua (ex.: 0,1 mcg/kg/min) em mL/h dada a concentração da solução (mesma unidade de massa ou convertida). Passe o número com ponto decimal e a unidade exata (mcg vs mg).',
    input_schema: {
      type: 'object',
      properties: {
        dose: NUM, unit: enumProp(MASS_UNITS), per: enumProp(PER, 'min ou h'),
        basis: enumProp(CONT_BASES, 'fixa ou por_kg'),
        concentration: { ...NUM, description: 'Concentração da solução por mL' },
        concUnit: enumProp(MASS_UNITS), weightKg: NUM,
      },
      required: ['dose', 'unit', 'per', 'basis', 'concentration', 'concUnit'],
    },
  },
  {
    name: 'gotas_por_minuto',
    description: 'Converte mL/h em gotas/min. Macrogotas = 20 gotas/mL; microgotas = 60 microgotas/mL, salvo se ela informar o fator do equipo (dropsPerMlSet, que substitui 20/60). Se ela disse o equipo, passe set; senão, quando a idade é conhecida, passe ageYears em vez de supor set (menor de 16 anos usa micro por padrão).',
    input_schema: {
      type: 'object',
      properties: {
        mlH: NUM, set: enumProp(DROP_SETS),
        ageYears: { type: 'number', description: 'Idade em anos, para escolher o equipo padrão (preferir a set quando a idade é conhecida e ela não disse o equipo)' },
        dropsPerMlSet: { ...NUM, description: 'Fator do equipo em gotas/mL, só se informado (substitui macro 20 / micro 60)' },
      },
      required: ['mlH'],
    },
  },
  {
    name: 'misturar',
    description: 'Calcula volume total e concentração final de UM soluto ao misturar componentes (cada um com apresentação e volume em mL). Diluente de outra substância (ex.: SG 5% com noradrenalina) vai como amountPerUnit 0. Se mais de um componente tiver soluto, informe a substância desejada (substanceId ou solute) e o substanceId/solute de cada componente; os de outra substância entram só com o volume. Soma de substâncias diferentes dá erro.',
    input_schema: {
      type: 'object',
      properties: {
        unit: enumProp(AMOUNT_UNITS, 'Unidade em que a concentração final será dada'),
        substanceId: { type: 'string', enum: SUBSTANCE_IDS, description: 'Substância cuja concentração final se quer (alternativa a solute)' },
        solute: { type: 'string', description: 'Soluto cuja concentração final se quer, em texto (ex.: noradrenalina), quando não há substanceId' },
        components: {
          type: 'array',
          items: { type: 'object', properties: { presentation: PRESENTATION_SCHEMA, volumeMl: NUM }, required: ['presentation', 'volumeMl'] },
        },
      },
      required: ['unit', 'components'],
    },
  },
  {
    name: 'montar_solucao',
    description: 'Calcula quanto aditivo colocar em uma bolsa de diluente para chegar à concentração desejada da substância do aditivo. Informe a concentração desejada por targetPercent (% p/v) ou por targetConcentration + targetUnit. O soluto do diluente só conta se for a mesma substância do aditivo (substanceId/solute iguais); diluente de outra substância (ex.: SF 0,9% numa solução de KCl) entra só com o volume, ou informe-o como amountPerUnit 0. Dá erro se a solução for impossível (ex.: 3% a partir de NaCl 0,9% com aditivo 0,9%).',
    input_schema: {
      type: 'object',
      properties: {
        targetPercent: { ...NUM, description: 'Concentração desejada em % p/v (ex.: 3)' },
        targetConcentration: { ...NUM, description: 'Concentração desejada por mL (alternativa a targetPercent)' },
        targetUnit: enumProp(AMOUNT_UNITS, 'Unidade de targetConcentration'),
        diluent: PRESENTATION_SCHEMA,
        bagVolumeMl: { ...NUM, description: 'Volume da bolsa de diluente em mL' },
        additive: PRESENTATION_SCHEMA,
      },
      required: ['diluent', 'bagVolumeMl', 'additive'],
    },
  },
  {
    name: 'converter_mg_meq',
    description: 'Converte entre unidades de massa (mcg, mg, g) e mEq para uma substância (substanceId); mg↔mEq exige a substância.',
    input_schema: {
      type: 'object',
      properties: {
        value: NUM, from: enumProp(AMOUNT_UNITS), to: enumProp(AMOUNT_UNITS),
        substanceId: { type: 'string', enum: SUBSTANCE_IDS },
      },
      required: ['value', 'from', 'to'],
    },
  },
]

// ---- implementações ----
/** Gotas/min inteiras (arredondadas no core), com o passo; menos de meia gota/min → aviso e mostra o decimal. */
function roundDrops(d: number, label: string, steps: string[]): { n: number; text: string; warnings: string[] } {
  const n = Math.round(d)
  if (wasRounded(n, d)) steps.push(`${fmt(d)} ${label}/min ≈ ${n} ${label}/min`)
  if (n === 0) return { n, text: `${fmt(d)} ${label}/min`, warnings: ['Menos de meia gota por minuto; não dá para controlar em gotas (considerar bomba de infusão).'] }
  return { n, text: `${n} ${label}/min`, warnings: [] }
}

export type ToolResult =
  | { ok: true; result: unknown; resumo: string; warnings: string[] }
  | { ok: false; error: string; missing?: string }

/** resumo: resultado principal em pt-BR, já arredondado no core; o modelo copia na 1ª linha. */
type Impl = (o: Obj) => { result: unknown; resumo: string; warnings?: string[] }

const BY_VOLUME_FORMS: readonly string[] = ['gotas', 'solucao_oral']
const OPEN_WHOLE: readonly string[] = ['ampola', 'frasco', 'bolsa']

const IMPLS: Record<string, Impl> = {
  calcular_dose(o) {
    const r = computeDose({
      value: nreq(o, 'value'),
      unit: oneOf(o, 'unit', AMOUNT_UNITS, true),
      basis: oneOf(o, 'basis', BASES, true),
      period: oneOf(o, 'period', PERIODS, true),
      weightKg: num(o, 'weightKg'),
      heightCm: num(o, 'heightCm'),
      intervalHours: num(o, 'intervalHours'),
      maxPerDose: num(o, 'maxPerDose'),
    })
    const extra = r.cappedByMax ? 'limitada ao teto informado' : r.perDay !== undefined ? `${fmt(r.perDay)} ${r.unit}/dia` : ''
    return { result: r, resumo: `**${fmt(r.perDose)} ${r.unit} por dose**${extra ? ` (${extra})` : ''}` }
  },
  quanto_administrar(o) {
    const amount = nreq(o, 'amount')
    const unit = oneOf(o, 'unit', AMOUNT_UNITS, true)
    if (!has(o, 'presentation')) throw new ValidationError('Dado ausente: "presentation" é obrigatório', 'presentation')
    const p = parsePresentation(o.presentation, 'presentation')
    const r = amountToAdminister(amount, unit, p)
    const byVolume = BY_VOLUME_FORMS.includes(p.form)
    const { warnings: _w, ...noWarn } = r
    const { units: _u, unitsRounded: _ur, ...rest } = noWarn
    const result = byVolume ? rest : noWarn
    const qty = `${fmt(amount)} ${unit}`
    let resumo: string
    if (r.volumeMl !== undefined) {
      const g = r.gotasArredondadas
      const head = g !== undefined && g > 0 ? `${fmt(r.volumeMl)} mL ≈ ${g} gotas` : `${fmt(r.volumeMl)} mL`
      const open = OPEN_WHOLE.includes(p.form) ? `; abrir ${fmt(r.unitsRounded)} ${formLabel(p.form, r.unitsRounded)}` : ''
      const lessDrop = g === 0 ? '; menos de meia gota' : ''
      resumo = `**${head}** (${qty}${open}${lessDrop})`
    } else {
      resumo = `**${fmt(r.units)} ${formLabel(p.form, r.units)}** (${qty})`
    }
    return { result, resumo, warnings: [...r.warnings, ...sanityWarnings({ volumeMl: r.volumeMl, unitsRounded: byVolume ? undefined : r.unitsRounded })] }
  },
  velocidade_infusao(o) {
    const w = num(o, 'maintenanceWeightKg')
    if (w !== undefined) {
      if (has(o, 'volumeMl') || has(o, 'hours')) throw new ValidationError('Informe maintenanceWeightKg OU volumeMl e hours, não os dois')
      const r = maintenanceHollidaySegar(w)
      return { result: r, resumo: `**${fmt(r.mlDay)} mL/dia = ${fmt(r.mlH)} mL/h** (Holliday-Segar, ${fmt(w)} kg)`, warnings: sanityWarnings({ mlH: r.mlH }) }
    }
    const volumeMl = nreq(o, 'volumeMl')
    const hours = nreq(o, 'hours')
    const mlH = rateMlH(volumeMl, hours)
    const steps = [`${fmt(volumeMl)} mL ÷ ${fmt(hours)} h = ${fmt(mlH)} mL/h`]
    return { result: { mlH, steps }, resumo: `**${fmt(mlH)} mL/h** (${fmt(volumeMl)} mL em ${fmt(hours)} h)`, warnings: sanityWarnings({ mlH }) }
  },
  dose_continua(o) {
    const r = continuousToMlH(
      nreq(o, 'dose'), oneOf(o, 'unit', MASS_UNITS, true), oneOf(o, 'per', PER, true),
      oneOf(o, 'basis', CONT_BASES, true), nreq(o, 'concentration'), oneOf(o, 'concUnit', MASS_UNITS, true),
      num(o, 'weightKg'),
    )
    return { result: r, resumo: `**${fmt(r.mlH)} mL/h**`, warnings: sanityWarnings({ mlH: r.mlH }) }
  },
  gotas_por_minuto(o) {
    const mlH = nreq(o, 'mlH')
    const factor = num(o, 'dropsPerMlSet')
    let set = oneOf(o, 'set', DROP_SETS)
    const steps: string[] = []
    if (factor !== undefined) {
      const d = dropsPerMin(mlH, set ?? 'macro', factor)
      steps.push(`${fmt(mlH)} mL/h × ${fmt(factor)} gotas/mL ÷ 60 = ${fmt(d)} gotas/min`)
      const g = roundDrops(d, 'gotas', steps)
      return {
        result: { dropsPerMin: d, gotasPorMinutoArredondadas: g.n, dropsPerMlSet: factor, steps },
        resumo: `**${g.text}** (equipo ${fmt(factor)} gotas/mL; ${fmt(mlH)} mL/h)`,
        warnings: [...g.warnings, ...sanityWarnings({ mlH })],
      }
    }
    if (set === undefined) {
      const age = num(o, 'ageYears', { positive: false })
      if (age === undefined) throw new ValidationError('Dado ausente: informe "set" (macro|micro) ou "ageYears"', 'set')
      set = defaultDropSet(age)
      steps.push(`Equipo padrão para ${fmt(age)} ano(s): ${set === 'micro' ? 'microgotas' : 'macrogotas'}`)
    }
    const d = dropsPerMin(mlH, set)
    steps.push(set === 'macro' ? `${fmt(mlH)} mL/h × 20 gotas/mL ÷ 60 = ${fmt(d)} gotas/min` : `${fmt(mlH)} mL/h = ${fmt(d)} microgotas/min`)
    const g = roundDrops(d, set === 'macro' ? 'gotas' : 'microgotas', steps)
    return {
      result: { dropsPerMin: d, gotasPorMinutoArredondadas: g.n, set, steps },
      resumo: `**${g.text}** (${set === 'macro' ? 'macrogotas' : 'microgotas'}; ${fmt(mlH)} mL/h)`,
      warnings: [...g.warnings, ...sanityWarnings({ mlH })],
    }
  },
  misturar(o) {
    const unit = oneOf(o, 'unit', AMOUNT_UNITS, true)
    if (!Array.isArray(o.components) || o.components.length === 0) throw new ValidationError('"components" deve ser uma lista não vazia', has(o, 'components') ? undefined : 'components')
    const components: Component[] = o.components.map((c, i) => {
      const co = asObj(c, `components[${i}]`)
      const volumeMl = num(co, 'volumeMl', { required: true }) as number
      return { presentation: parsePresentation(co.presentation, `components[${i}].presentation`, true), volumeMl }
    })
    const sub = oneOf(o, 'substanceId', SUBSTANCE_IDS)
    const solute = str(o, 'solute')
    if (sub !== undefined && solute !== undefined) throw new ValidationError('Informe substanceId OU solute (a substância desejada), não os dois')
    const { warnings, ...result } = mix(components, unit, sub ?? solute)
    const resumo = `**${fmt(result.concentrationPerMl)} ${unit}/mL** (${fmt(result.totalAmount)} ${unit} em ${fmt(result.totalVolumeMl)} mL)`
    return { result, resumo, warnings }
  },
  montar_solucao(o) {
    let concentrationPerMl: number
    let unit: AmountUnit
    const pct = has(o, 'targetPercent') ? percentOf(o, 'targetPercent') : undefined
    if (pct !== undefined) {
      if (has(o, 'targetConcentration') || has(o, 'targetUnit')) throw new ValidationError('Informe targetPercent OU targetConcentration + targetUnit, não os dois')
      concentrationPerMl = pct * 10 // 1% = 10 mg/mL
      unit = 'mg'
    } else {
      concentrationPerMl = nreq(o, 'targetConcentration')
      unit = oneOf(o, 'targetUnit', AMOUNT_UNITS, true)
    }
    const diluent = parsePresentation(o.diluent, 'diluent', true)
    const bagVolumeMl = nreq(o, 'bagVolumeMl')
    const additive = parsePresentation(o.additive, 'additive')
    if (additive.volumePerUnitMl === undefined) throw new ValidationError('Dado ausente: "additive.volumePerUnitMl" é obrigatório', 'additive.volumePerUnitMl')
    const { warnings, ...r } = buildSolution({ concentrationPerMl, unit }, { presentation: diluent, bagVolumeMl }, additive)
    const resumo = `**${fmt(roundVolumeMl(r.additiveVolumeMl))} mL de ${additive.name}** (${fmt(r.additiveUnits)} ${formLabel(additive.form, r.additiveUnits)}) em ${fmt(bagVolumeMl)} mL; volume final ${fmt(roundVolumeMl(r.finalVolumeMl))} mL`
    return { result: r, resumo, warnings: [...warnings, ...sanityWarnings({ volumeMl: r.additiveVolumeMl, unitsRounded: Math.ceil(r.additiveUnits - 1e-9) })] }
  },
  converter_mg_meq(o) {
    const value = nreq(o, 'value')
    const from = oneOf(o, 'from', AMOUNT_UNITS, true)
    const to = oneOf(o, 'to', AMOUNT_UNITS, true)
    const sub = oneOf(o, 'substanceId', SUBSTANCE_IDS)
    const out = convertAmount(value, from, to, sub)
    const steps = [`${fmt(value)} ${from} = ${fmt(out)} ${to}${sub ? ` (${SUBSTANCES[sub].name})` : ''}`]
    return { result: { value: out, unit: to, steps }, resumo: `**${fmt(out)} ${to}** (${fmt(value)} ${from}${sub ? `; ${SUBSTANCES[sub].name}` : ''})` }
  },
}


export function runTool(name: string, input: unknown): ToolResult {
  try {
    if (!Object.hasOwn(IMPLS, name)) return { ok: false, error: `Ferramenta desconhecida: "${name}"` }
    const o = input === undefined || input === null ? {} : asObj(input, 'input')
    const { result, resumo, warnings } = IMPLS[name](o)
    return { ok: true, result, resumo, warnings: warnings ?? [] }
  } catch (e) {
    if (e instanceof ValidationError) return e.missing ? { ok: false, error: e.message, missing: e.missing } : { ok: false, error: e.message }
    if (e instanceof MissingDataError) return { ok: false, error: e.message, missing: e.field }
    if (e instanceof ConcentrationError || e instanceof ImpossibleDilutionError || e instanceof SoluteError || e instanceof InvalidInputError) {
      return { ok: false, error: e.message }
    }
    return { ok: false, error: `Erro inesperado: ${e instanceof Error ? e.message : String(e)}` }
  }
}
