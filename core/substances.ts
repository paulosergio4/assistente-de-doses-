export type Substance = { id: string; name: string; molarMass: number; valence: number }

export const SUBSTANCES: Record<string, Substance> = {
  nacl: { id: 'nacl', name: 'Cloreto de sódio', molarMass: 58.44, valence: 1 },
  kcl: { id: 'kcl', name: 'Cloreto de potássio', molarMass: 74.55, valence: 1 },
  nahco3: { id: 'nahco3', name: 'Bicarbonato de sódio', molarMass: 84.01, valence: 1 },
  mgso4_7h2o: { id: 'mgso4_7h2o', name: 'Sulfato de magnésio heptahidratado', molarMass: 246.47, valence: 2 },
  gluconato_ca: { id: 'gluconato_ca', name: 'Gluconato de cálcio', molarMass: 448.4, valence: 2 },
}

export function mgToMEq(mg: number, s: Substance): number {
  return (mg / s.molarMass) * s.valence
}

export function mEqToMg(mEq: number, s: Substance): number {
  return (mEq * s.molarMass) / s.valence
}
