const nf2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const nfSig = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 3 })

/** pt-BR: |n| ≥ 1 → até 2 casas; 0 < |n| < 1 → 3 algarismos significativos; 0 → "0". */
export function fmtNum(n: number): string {
  if (n === 0) return '0'
  return Math.abs(n) >= 1 ? nf2.format(n) : nfSig.format(n)
}
