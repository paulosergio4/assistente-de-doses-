import type { Form } from './presentation.ts'

const LABELS: Record<Form, { one: string; many: string }> = {
  ampola: { one: 'ampola', many: 'ampolas' },
  frasco: { one: 'frasco', many: 'frascos' },
  bolsa: { one: 'bolsa', many: 'bolsas' },
  comprimido: { one: 'comprimido', many: 'comprimidos' },
  capsula: { one: 'cápsula', many: 'cápsulas' },
  solucao_oral: { one: 'solução oral', many: 'solução oral' },
  gotas: { one: 'gotas', many: 'gotas' },
}

/** Rótulo pt-BR da forma; singular para 0 < count ≤ 1 (ex.: 0,5 ampola; 1 ampola; 2 ampolas). */
export function formLabel(form: Form, count: number): string {
  const l = Object.hasOwn(LABELS, form) ? LABELS[form] : { one: form, many: form }
  return count > 0 && count <= 1 ? l.one : l.many
}
