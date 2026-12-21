export type MassUnit = 'mcg' | 'mg' | 'g'
export type AmountUnit = MassUnit | 'mEq' | 'mmol' | 'UI'

const MG_PER: Record<MassUnit, number> = { mcg: 0.001, mg: 1, g: 1000 }

export function toMg(value: number, unit: MassUnit): number {
  return value * MG_PER[unit]
}

export function fromMg(mg: number, unit: MassUnit): number {
  return mg / MG_PER[unit]
}
