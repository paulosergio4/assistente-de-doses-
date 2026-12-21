import { fromMg, toMg, type AmountUnit, type MassUnit } from './units.ts'
import { mEqToMg, mgToMEq, SUBSTANCES, type Substance } from './substances.ts'

export type Form = 'ampola' | 'frasco' | 'bolsa' | 'comprimido' | 'capsula' | 'solucao_oral' | 'gotas'

export type Presentation = {
  name: string
  form: Form
  amountPerUnit: number
  amountUnit: AmountUnit
  volumePerUnitMl?: number
  substanceId?: string
  /** Soluto/princípio ativo em texto (ex.: "noradrenalina", "glicose") quando não há substanceId; só identifica a substância. */
  solute?: string
  dropsPerMl?: number
}

export class ConcentrationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConcentrationError'
  }
}

const MASS_UNITS: readonly string[] = ['mcg', 'mg', 'g']
const isMass = (u: AmountUnit): u is MassUnit => MASS_UNITS.includes(u)

/** % p/v: 1% = 10 mg/mL, logo amountPerUnit = percent*10*volumeMl (mg). */
export function fromPercent(
  percent: number,
  volumeMl: number,
  form: Form,
  name: string,
  substanceId?: string,
): Presentation {
  return { name, form, amountPerUnit: percent * 10 * volumeMl, amountUnit: 'mg', volumePerUnitMl: volumeMl, substanceId }
}

function substanceOf(substanceId: string | undefined, label: string): Substance {
  if (!substanceId) throw new ConcentrationError(`"${label}": sem substância informada; não dá para converter entre massa e mEq`)
  if (!Object.hasOwn(SUBSTANCES, substanceId)) throw new ConcentrationError(`"${label}": substância desconhecida "${substanceId}"`)
  return SUBSTANCES[substanceId]
}

/** Converte uma quantidade entre unidades (massa↔massa, massa↔mEq com a substância). */
export function convertAmount(
  value: number,
  from: AmountUnit,
  to: AmountUnit,
  substanceId?: string,
  label: string = 'quantidade',
): number {
  if (from === to) return value
  if (isMass(from)) {
    const mg = toMg(value, from)
    if (isMass(to)) return fromMg(mg, to)
    if (to === 'mEq') return mgToMEq(mg, substanceOf(substanceId, label))
  } else if (from === 'mEq' && isMass(to)) {
    return fromMg(mEqToMg(value, substanceOf(substanceId, label)), to)
  }
  throw new ConcentrationError(`"${label}" está em ${from}; não dá para converter para ${to}`)
}

export function concentrationPerMl(p: Presentation, unit: AmountUnit): number {
  const v = p.volumePerUnitMl
  if (v === undefined || !(v > 0)) {
    throw new ConcentrationError(`"${p.name}" não tem volume (> 0) informado; não há concentração por mL`)
  }
  return convertAmount(p.amountPerUnit, p.amountUnit, unit, p.substanceId, p.name) / v
}
