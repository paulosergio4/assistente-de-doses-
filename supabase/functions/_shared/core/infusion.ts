import type { MassUnit } from './units.ts'
import { InvalidInputError, MissingDataError } from './dose.ts'
import { fmtNum as fmt } from './format.ts'

const MCG_PER: Record<MassUnit, number> = { mcg: 1, mg: 1000, g: 1_000_000 }

function pos(field: string, v: number | undefined): asserts v is number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new InvalidInputError(field)
}

export function rateMlH(volumeMl: number, hours: number): number {
  pos('volumeMl', volumeMl)
  pos('hours', hours)
  return volumeMl / hours
}

export function continuousToMlH(
  dose: number,
  unit: MassUnit,
  per: 'min' | 'h',
  basis: 'fixa' | 'por_kg',
  concentration: number,
  concUnit: MassUnit,
  weightKg?: number,
): { mlH: number; steps: string[] } {
  pos('dose', dose)
  pos('concentration', concentration)
  if (basis === 'por_kg') {
    if (weightKg === undefined) throw new MissingDataError('weightKg')
    pos('weightKg', weightKg)
  } else if (weightKg !== undefined) {
    pos('weightKg', weightKg)
  }

  const kg = basis === 'por_kg' ? (weightKg as number) : 1
  const factor = per === 'min' ? 60 : 1
  const doseMcgH = dose * MCG_PER[unit] * kg * factor
  const concMcgMl = concentration * MCG_PER[concUnit]
  const mlH = doseMcgH / concMcgMl

  const doseLabel = `${fmt(dose)} ${unit}${basis === 'por_kg' ? '/kg' : ''}/${per}`
  const mult = (basis === 'por_kg' ? ` × ${fmt(kg)} kg` : '') + (per === 'min' ? ' × 60' : '')
  const doseInUnit = doseMcgH / MCG_PER[unit]
  const concInUnit = concMcgMl / MCG_PER[unit]
  const conv = unit !== concUnit ? `${fmt(concentration)} ${concUnit}/mL = ${fmt(concInUnit)} ${unit}/mL; ` : ''
  const steps = [
    `${doseLabel}${mult} = ${fmt(doseInUnit)} ${unit}/h`,
    `${conv}${fmt(doseInUnit)} ${unit}/h ÷ ${fmt(concInUnit)} ${unit}/mL = ${fmt(mlH)} mL/h`,
  ]
  return { mlH, steps }
}

/** gotas/min = mL/h × fator ÷ 60. Fator: dropsPerMlSet se informado; senão macro 20, micro 60. */
export function dropsPerMin(mlH: number, set: 'macro' | 'micro', dropsPerMlSet?: number): number {
  pos('mlH', mlH)
  if (dropsPerMlSet !== undefined) {
    pos('dropsPerMlSet', dropsPerMlSet)
    return (mlH * dropsPerMlSet) / 60
  }
  return set === 'macro' ? (mlH * 20) / 60 : mlH
}

export function defaultDropSet(ageYears: number, pediatricCutoff = 16): 'macro' | 'micro' {
  if (typeof ageYears !== 'number' || !Number.isFinite(ageYears) || ageYears < 0) {
    throw new InvalidInputError('ageYears')
  }
  return ageYears < pediatricCutoff ? 'micro' : 'macro'
}

export function maintenanceHollidaySegar(weightKg: number): { mlDay: number; mlH: number; steps: string[] } {
  pos('weightKg', weightKg)
  const b1 = Math.min(weightKg, 10)
  const b2 = Math.min(Math.max(weightKg - 10, 0), 10)
  const b3 = Math.max(weightKg - 20, 0)
  const steps: string[] = []
  if (b1 > 0) steps.push(`Até 10 kg: ${fmt(b1)} kg × 100 mL/kg = ${fmt(b1 * 100)} mL`)
  if (b2 > 0) steps.push(`10–20 kg: ${fmt(b2)} kg × 50 mL/kg = ${fmt(b2 * 50)} mL`)
  if (b3 > 0) steps.push(`Acima de 20 kg: ${fmt(b3)} kg × 20 mL/kg = ${fmt(b3 * 20)} mL`)
  const mlDay = b1 * 100 + b2 * 50 + b3 * 20
  const mlH = mlDay / 24
  steps.push(`Total: ${fmt(mlDay)} mL/dia ÷ 24 = ${fmt(mlH)} mL/h`)
  return { mlDay, mlH, steps }
}
