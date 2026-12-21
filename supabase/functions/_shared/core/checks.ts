/** Avisos de sanidade: só absurdos óbvios, sem nenhum limite clínico. */
export function sanityWarnings(r: { volumeMl?: number; mlH?: number; unitsRounded?: number }): string[] {
  const out: string[] = []
  const check = (v: number | undefined, label: string, max: number, maxText: string) => {
    if (v === undefined) return
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
      out.push(`${label} inválido (zero, negativo ou não numérico); conferir os dados.`)
    } else if (v > max) {
      out.push(`${label} muito alto (acima de ${maxText}); conferir os dados.`)
    }
  }
  check(r.volumeMl, 'Volume', 1000, '1.000 mL')
  check(r.mlH, 'Velocidade', 1000, '1.000 mL/h')
  check(r.unitsRounded, 'Quantidade de unidades', 50, '50 unidades')
  return out
}
