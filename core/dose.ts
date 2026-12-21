import type { AmountUnit } from './units.ts'

export type DoseBasis = 'fixa' | 'por_kg' | 'por_m2'
export type DosePeriod = 'por_dose' | 'por_dia'

export type DoseInput = {
  value: number
  unit: AmountUnit
  basis: DoseBasis
  period: DosePeriod
  weightKg?: number
  heightCm?: number
  intervalHours?: number
  maxPerDose?: number
}

export type DoseResult = {
  perDose: number
  perDay?: number
  unit: AmountUnit
  dosesPerDay?: number
  cappedByMax: boolean
  steps: string[]
}

export class MissingDataError extends Error {
  field: string
  constructor(field: string) {
    super(`Dado ausente: ${field}`)
    this.name = 'MissingDataError'
    this.field = field
  }
}

export class InvalidInputError extends Error {
  field: string
  constructor(field: string) {
    super(`Valor inválido para ${field}: deve ser um número maior que zero`)
    this.name = 'InvalidInputError'
    this.field = field
  }
}

const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const fmt = (n: number) => nf.format(n)

function check(field: string, v: number | undefined): void {
  if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v <= 0)) {
    throw new InvalidInputError(field)
  }
}

export function bsaMosteller(weightKg: number, heightCm: number): number {
  return Math.sqrt((heightCm * weightKg) / 3600)
}

export function computeDose(i: DoseInput): DoseResult {
  check('value', i.value)
  if (i.value === undefined) throw new MissingDataError('value')
  check('weightKg', i.weightKg)
  check('heightCm', i.heightCm)
  check('intervalHours', i.intervalHours)
  check('maxPerDose', i.maxPerDose)

  const steps: string[] = []
  const u = i.unit
  let total = i.value

  if (i.basis === 'por_kg') {
    if (i.weightKg === undefined) throw new MissingDataError('weightKg')
    total = i.value * i.weightKg
    steps.push(`${fmt(i.value)} × ${fmt(i.weightKg)} = ${fmt(total)} ${u}/${i.period === 'por_dia' ? 'dia' : 'dose'}`)
  } else if (i.basis === 'por_m2') {
    if (i.weightKg === undefined) throw new MissingDataError('weightKg')
    if (i.heightCm === undefined) throw new MissingDataError('heightCm')
    const bsa = bsaMosteller(i.weightKg, i.heightCm)
    total = i.value * bsa
    steps.push(`Superfície corporal (Mosteller): √(${fmt(i.heightCm)} × ${fmt(i.weightKg)} / 3.600) = ${fmt(bsa)} m²`)
    steps.push(`${fmt(i.value)} × ${fmt(bsa)} = ${fmt(total)} ${u}/${i.period === 'por_dia' ? 'dia' : 'dose'}`)
  }

  const dosesPerDay = i.intervalHours !== undefined ? 24 / i.intervalHours : undefined
  let perDose: number
  let perDay: number | undefined

  if (i.period === 'por_dia') {
    if (dosesPerDay === undefined) throw new MissingDataError('intervalHours')
    perDay = total
    perDose = perDay / dosesPerDay
    steps.push(`24 ÷ ${fmt(i.intervalHours!)} = ${fmt(dosesPerDay)} doses/dia`)
    steps.push(`${fmt(perDay)} ÷ ${fmt(dosesPerDay)} = ${fmt(perDose)} ${u}/dose`)
  } else {
    perDose = total
    if (dosesPerDay !== undefined) {
      perDay = perDose * dosesPerDay
      steps.push(`24 ÷ ${fmt(i.intervalHours!)} = ${fmt(dosesPerDay)} doses/dia`)
      steps.push(`${fmt(perDose)} × ${fmt(dosesPerDay)} = ${fmt(perDay)} ${u}/dia`)
    }
  }

  let cappedByMax = false
  if (i.maxPerDose !== undefined && perDose > i.maxPerDose) {
    cappedByMax = true
    steps.push(`Dose calculada ${fmt(perDose)} ${u} excede o teto informado de ${fmt(i.maxPerDose)} ${u}/dose; limitada ao teto`)
    perDose = i.maxPerDose
    if (dosesPerDay !== undefined) {
      perDay = perDose * dosesPerDay
      steps.push(`Com o teto: ${fmt(perDose)} × ${fmt(dosesPerDay)} = ${fmt(perDay)} ${u}/dia`)
    }
  }

  const r: DoseResult = { perDose, unit: u, cappedByMax, steps }
  if (perDay !== undefined) r.perDay = perDay
  if (dosesPerDay !== undefined) r.dosesPerDay = dosesPerDay
  return r
}
