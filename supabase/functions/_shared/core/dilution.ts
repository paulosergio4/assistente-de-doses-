import type { AmountUnit } from './units.ts'
import { concentrationPerMl, type Presentation } from './presentation.ts'
import { InvalidInputError } from './dose.ts'
import { fmtNum as fmt } from './format.ts'
import { formLabel } from './labels.ts'
import { SUBSTANCES } from './substances.ts'

export type Component = { presentation: Presentation; volumeMl: number }

export class ImpossibleDilutionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImpossibleDilutionError'
  }
}

/** Componentes com solutos diferentes ou não identificados: não dá para somar como um soluto só. */
export class SoluteError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SoluteError'
  }
}

function pos(field: string, v: number): void {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new InvalidInputError(field)
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * Chave do soluto: substanceId; senão o texto (id ou nome de uma substância da lista vira o substanceId;
 * qualquer outro texto fica normalizado). undefined = soluto não identificado.
 */
export function soluteKey(substanceId?: string, solute?: string): string | undefined {
  if (substanceId) return substanceId
  if (solute === undefined || solute.trim() === '') return undefined
  const n = norm(solute)
  for (const s of Object.values(SUBSTANCES)) {
    if (n === s.id || n === norm(s.name)) return s.id
  }
  return n
}

const keyOf = (p: Presentation) => soluteKey(p.substanceId, p.solute)
const hasSolute = (p: Presentation) => p.amountPerUnit !== 0

/** Concentração do soluto; se o soluto em texto equivale a uma substância da lista, usa-a para converter mEq. */
function soluteConc(p: Presentation, unit: AmountUnit): number {
  const k = keyOf(p)
  const withSub = !p.substanceId && k !== undefined && Object.hasOwn(SUBSTANCES, k) ? { ...p, substanceId: k } : p
  return concentrationPerMl(withSub, unit)
}

const DIFF_MSG =
  'componentes com substâncias diferentes (ou não identificadas); informe o diluente como amountPerUnit 0 ou use a mesma substância (ou informe a substância desejada: substanceId/solute)'

/**
 * Concentração final de UM soluto. Sem `target`: só soma se houver um único componente com soluto
 * ou se todos tiverem a mesma substância identificada; senão erro. Com `target` (substanceId ou nome do
 * soluto): soma os componentes dessa substância; os de outra substância entram só com o volume (aviso);
 * soluto não identificado é erro.
 */
export function mix(
  components: Component[],
  unit: AmountUnit,
  target?: string,
): { totalVolumeMl: number; totalAmount: number; concentrationPerMl: number; steps: string[]; warnings: string[] } {
  if (!Array.isArray(components) || components.length === 0) throw new InvalidInputError('components')
  for (const c of components) pos('volumeMl', c.volumeMl)

  const withSolute = components.filter((c) => hasSolute(c.presentation))
  const targetKey = target === undefined ? undefined : soluteKey(undefined, target)
  if (target !== undefined && targetKey === undefined) throw new InvalidInputError('substância desejada')

  const counts = new Set<Component>()
  const warnings: string[] = []
  if (targetKey === undefined) {
    if (withSolute.length > 1) {
      const keys = withSolute.map((c) => keyOf(c.presentation))
      if (keys.some((k) => k === undefined) || new Set(keys).size > 1) {
        throw new SoluteError(`${DIFF_MSG}: ${withSolute.map((c) => `"${c.presentation.name}"`).join(', ')}`)
      }
    }
    withSolute.forEach((c) => counts.add(c))
  } else {
    for (const c of withSolute) {
      const k = keyOf(c.presentation)
      if (k === undefined) {
        throw new SoluteError(
          `"${c.presentation.name}" tem soluto sem substância identificada; informe substanceId/solute dele ou, se for só diluente de outra substância, amountPerUnit 0`,
        )
      }
      if (k === targetKey) counts.add(c)
      else warnings.push(`${c.presentation.name} contém outra substância; não entrou na conta (só o volume).`)
    }
    if (counts.size === 0) throw new SoluteError(`nenhum componente contém a substância "${target}"`)
  }

  let totalVolumeMl = 0
  let totalAmount = 0
  const steps: string[] = []
  for (const c of components) {
    const amount = counts.has(c) ? soluteConc(c.presentation, unit) * c.volumeMl : 0
    totalVolumeMl += c.volumeMl
    totalAmount += amount
    const note = hasSolute(c.presentation) && !counts.has(c) ? ' (outra substância, só volume)' : ''
    steps.push(`${c.presentation.name}: ${fmt(c.volumeMl)} mL → ${fmt(amount)} ${unit}${note}`)
  }
  const concentration = totalAmount / totalVolumeMl
  steps.push(`${fmt(totalAmount)} ${unit} ÷ ${fmt(totalVolumeMl)} mL = ${fmt(concentration)} ${unit}/mL`)
  return { totalVolumeMl, totalAmount, concentrationPerMl: concentration, steps, warnings }
}

export function buildSolution(
  target: { concentrationPerMl: number; unit: AmountUnit },
  diluent: { presentation: Presentation; bagVolumeMl: number },
  additive: Presentation,
): { additiveVolumeMl: number; additiveUnits: number; finalVolumeMl: number; steps: string[]; warnings: string[] } {
  pos('target.concentrationPerMl', target.concentrationPerMl)
  pos('bagVolumeMl', diluent.bagVolumeMl)
  const { unit } = target
  const ct = target.concentrationPerMl
  const dp = diluent.presentation
  const warnings: string[] = []

  // O soluto do diluente só conta se for a mesma substância do aditivo.
  let cd = 0
  if (hasSolute(dp)) {
    const kd = keyOf(dp)
    const ka = keyOf(additive)
    if (kd === undefined || ka === undefined) {
      throw new SoluteError(
        `não dá para saber se o diluente "${dp.name}" e o aditivo "${additive.name}" têm a mesma substância; informe substanceId/solute dos dois ou o diluente como amountPerUnit 0`,
      )
    }
    if (kd === ka) cd = soluteConc(dp, unit)
    else warnings.push(`O diluente contém outra substância (${dp.name}); não entrou na conta (só o volume).`)
  }
  const ca = hasSolute(additive) ? soluteConc(additive, unit) : 0

  if (ct <= cd) {
    throw new ImpossibleDilutionError(
      `a solução desejada (${fmt(ct)} ${unit}/mL) não é mais concentrada que o diluente "${dp.name}" (${fmt(cd)} ${unit}/mL); só adicionar aditivo não chega nela`,
    )
  }
  if (ct >= ca) {
    throw new ImpossibleDilutionError(
      `o aditivo "${additive.name}" (${fmt(ca)} ${unit}/mL) é menos concentrado que a solução desejada (${fmt(ct)} ${unit}/mL); não dá para chegar nela com ele`,
    )
  }

  const B = diluent.bagVolumeMl
  const x = (B * (ct - cd)) / (ca - ct)
  const additiveUnits = x / (additive.volumePerUnitMl as number)
  const finalVolumeMl = B + x
  const steps = [
    `x = B × (c_t − c_d) ÷ (c_a − c_t) = ${fmt(B)} × (${fmt(ct)} − ${fmt(cd)}) ÷ (${fmt(ca)} − ${fmt(ct)}) (${unit}/mL)`,
    `= ${fmt(x)} mL de ${additive.name}`,
    `(${fmt(additiveUnits)} ${formLabel(additive.form, additiveUnits)})`,
    `Volume final: ${fmt(B)} + ${fmt(x)} = ${fmt(finalVolumeMl)} mL`,
  ]
  return { additiveVolumeMl: x, additiveUnits, finalVolumeMl, steps, warnings }
}
