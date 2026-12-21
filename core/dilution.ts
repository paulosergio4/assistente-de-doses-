import type { AmountUnit } from './units.ts'
import { concentrationPerMl, type Presentation } from './presentation.ts'
import { InvalidInputError } from './dose.ts'
import { fmtNum as fmt } from './format.ts'

export type Component = { presentation: Presentation; volumeMl: number }

export class ImpossibleDilutionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImpossibleDilutionError'
  }
}

function pos(field: string, v: number): void {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new InvalidInputError(field)
}

/** Concentração por mL na unidade pedida; diluente puro (amountPerUnit 0) = 0 sem exigir substância. */
function conc(p: Presentation, unit: AmountUnit): number {
  if (p.amountPerUnit === 0) return 0
  return concentrationPerMl(p, unit)
}

export function mix(
  components: Component[],
  unit: AmountUnit,
): { totalVolumeMl: number; totalAmount: number; concentrationPerMl: number; steps: string[] } {
  if (!Array.isArray(components) || components.length === 0) throw new InvalidInputError('components')
  let totalVolumeMl = 0
  let totalAmount = 0
  const steps: string[] = []
  for (const c of components) {
    pos('volumeMl', c.volumeMl)
    const amount = conc(c.presentation, unit) * c.volumeMl
    totalVolumeMl += c.volumeMl
    totalAmount += amount
    steps.push(`${c.presentation.name}: ${fmt(c.volumeMl)} mL → ${fmt(amount)} ${unit}`)
  }
  const concentration = totalAmount / totalVolumeMl
  steps.push(`${fmt(totalAmount)} ${unit} ÷ ${fmt(totalVolumeMl)} mL = ${fmt(concentration)} ${unit}/mL`)
  return { totalVolumeMl, totalAmount, concentrationPerMl: concentration, steps }
}

export function buildSolution(
  target: { concentrationPerMl: number; unit: AmountUnit },
  diluent: { presentation: Presentation; bagVolumeMl: number },
  additive: Presentation,
): { additiveVolumeMl: number; additiveUnits: number; finalVolumeMl: number; steps: string[] } {
  pos('target.concentrationPerMl', target.concentrationPerMl)
  pos('bagVolumeMl', diluent.bagVolumeMl)
  const { unit } = target
  const ct = target.concentrationPerMl
  const cd = conc(diluent.presentation, unit)
  const ca = conc(additive, unit)
  const B = diluent.bagVolumeMl

  if (ct <= cd) {
    throw new ImpossibleDilutionError(
      `a solução desejada (${fmt(ct)} ${unit}/mL) não é mais concentrada que o diluente "${diluent.presentation.name}" (${fmt(cd)} ${unit}/mL); só adicionar aditivo não chega nela`,
    )
  }
  if (ct >= ca) {
    throw new ImpossibleDilutionError(
      `o aditivo "${additive.name}" (${fmt(ca)} ${unit}/mL) é menos concentrado que a solução desejada (${fmt(ct)} ${unit}/mL); não dá para chegar nela com ele`,
    )
  }

  const x = (B * (ct - cd)) / (ca - ct)
  const additiveUnits = x / (additive.volumePerUnitMl as number)
  const finalVolumeMl = B + x
  const plural = additive.form.endsWith('s') ? additive.form : `${additive.form}s`
  const steps = [
    `x = B × (c_t − c_d) ÷ (c_a − c_t) = ${fmt(B)} × (${fmt(ct)} − ${fmt(cd)}) ÷ (${fmt(ca)} − ${fmt(ct)}) (${unit}/mL)`,
    `= ${fmt(x)} mL de ${additive.name}`,
    `(${fmt(additiveUnits)} ${plural})`,
    `Volume final: ${fmt(B)} + ${fmt(x)} = ${fmt(finalVolumeMl)} mL`,
  ]
  return { additiveVolumeMl: x, additiveUnits, finalVolumeMl, steps }
}
