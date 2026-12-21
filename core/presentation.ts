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

function substanceOf(p: Presentation): Substance {
  if (!p.substanceId) throw new ConcentrationError(`"${p.name}": sem substância informada; não dá para converter entre massa e mEq`)
  const s = SUBSTANCES[p.substanceId]
  if (!s) throw new ConcentrationError(`"${p.name}": substância desconhecida "${p.substanceId}"`)
  return s
}

export function concentrationPerMl(p: Presentation, unit: AmountUnit): number {
  const v = p.volumePerUnitMl
  if (v === undefined || !(v > 0)) {
    throw new ConcentrationError(`"${p.name}" não tem volume (> 0) informado; não há concentração por mL`)
  }
  const perMl = (amount: number) => amount / v

  if (unit === p.amountUnit) return perMl(p.amountPerUnit)

  if (isMass(p.amountUnit)) {
    const mg = toMg(p.amountPerUnit, p.amountUnit)
    if (isMass(unit)) return perMl(fromMg(mg, unit))
    if (unit === 'mEq') return perMl(mgToMEq(mg, substanceOf(p)))
  } else if (p.amountUnit === 'mEq' && isMass(unit)) {
    return perMl(fromMg(mEqToMg(p.amountPerUnit, substanceOf(p)), unit))
  }
  throw new ConcentrationError(`"${p.name}" está em ${p.amountUnit}; não dá para obter concentração em ${unit}`)
}
