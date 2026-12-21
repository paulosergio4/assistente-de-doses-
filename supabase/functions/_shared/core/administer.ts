import type { AmountUnit } from './units.ts'
import { fmtNum } from './format.ts'
import { InvalidInputError } from './dose.ts'
import { concentrationPerMl, convertAmount, type Presentation } from './presentation.ts'
import { formLabel } from './labels.ts'

export type AdministerResult = {
  volumeMl?: number
  units: number
  unitsRounded: number
  drops?: number
  /** Gotas inteiras (arredondadas no core); 0 quando é menos de meia gota (há aviso). */
  gotasArredondadas?: number
  steps: string[]
  warnings: string[]
}

/** < 0,1 mL: 3 algarismos significativos; 0,1–10 mL: 2 casas; ≥ 10 mL: 1 casa. Nunca devolve 0 para volume positivo. */
export function roundVolumeMl(ml: number): number {
  if (!(ml > 0) || !Number.isFinite(ml)) return ml
  if (ml < 0.1) return Number(ml.toPrecision(3))
  return ml < 10 ? Math.round(ml * 100) / 100 : Math.round(ml * 10) / 10
}

/** true se o valor mostrado difere do exato (aí o passo usa "≈"). */
export function wasRounded(shown: number, exact: number): boolean {
  return Math.abs(shown - exact) > 1e-9 * Math.max(1, Math.abs(exact))
}

const SOLID_FORMS = ['comprimido', 'capsula']
const LIQUID_BY_VOLUME = ['gotas', 'solucao_oral']
const OPEN_WHOLE_FORMS = ['ampola', 'frasco', 'bolsa']

export function amountToAdminister(amount: number, unit: AmountUnit, p: Presentation): AdministerResult {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) throw new InvalidInputError('amount')

  const steps: string[] = []
  const warnings: string[] = []
  const result: AdministerResult = { units: 0, unitsRounded: 0, steps, warnings }

  const inPresUnit = convertAmount(amount, unit, p.amountUnit, p.substanceId, p.name)
  const units = inPresUnit / p.amountPerUnit
  if (unit !== p.amountUnit) {
    steps.push(`${fmtNum(amount)} ${unit} = ${fmtNum(inPresUnit)} ${p.amountUnit}`)
  }
  const byVolume = LIQUID_BY_VOLUME.includes(p.form)
  if (!byVolume) {
    steps.push(`${fmtNum(inPresUnit)} ${p.amountUnit} ÷ ${fmtNum(p.amountPerUnit)} ${p.amountUnit}/${formLabel(p.form, 1)} = ${fmtNum(units)} ${formLabel(p.form, units)}`)
  }

  if (p.volumePerUnitMl !== undefined || !SOLID_FORMS.includes(p.form)) {
    const conc = concentrationPerMl(p, unit) // lança ConcentrationError se faltar volume
    const exactMl = amount / conc
    const volumeMl = roundVolumeMl(exactMl)
    result.volumeMl = volumeMl
    steps.push(`${fmtNum(amount)} ${unit} ÷ ${fmtNum(conc)} ${unit}/mL ${wasRounded(volumeMl, exactMl) ? '≈' : '='} ${fmtNum(volumeMl)} mL`)
    if (exactMl < 0.1) warnings.push('Volume muito pequeno; considerar diluir.')
    if (p.dropsPerMl !== undefined) {
      result.drops = exactMl * p.dropsPerMl
      steps.push(`${fmtNum(exactMl)} mL × ${fmtNum(p.dropsPerMl)} gotas/mL = ${fmtNum(result.drops)} gotas`)
      const g = Math.round(result.drops)
      result.gotasArredondadas = g
      if (wasRounded(g, result.drops)) steps.push(`${fmtNum(result.drops)} gotas ≈ ${g} gotas`)
      if (g === 0) warnings.push('Menos de meia gota; não dá para medir em gotas. Considerar diluir ou outra apresentação.')
    }
  }

  result.units = units
  if (OPEN_WHOLE_FORMS.includes(p.form)) {
    result.unitsRounded = Math.ceil(units - 1e-9)
    steps.push(`Abrir ${fmtNum(result.unitsRounded)} ${formLabel(p.form, result.unitsRounded)}; aspirar só o volume calculado`)
  } else {
    result.unitsRounded = units
    if (!byVolume && Math.abs(units - Math.round(units)) > 1e-9) {
      warnings.push(`Dose corresponde a ${fmtNum(units)} ${formLabel(p.form, units)}; não é um número inteiro (não supor que dá para fracionar).`)
    }
  }
  return result
}
