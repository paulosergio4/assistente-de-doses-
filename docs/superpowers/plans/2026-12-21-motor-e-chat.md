# Assistente de Doses — v1 (Motor de contas + Chat) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um chat no celular em que a Stefania informa medicamento, dose e apresentação e recebe a conta exata (mg, mL, ampolas, gotas, mL/h), feita por funções testadas.

**Architecture:** Biblioteca TypeScript pura (`core/`) com todas as contas e testes Vitest. Uma Supabase Edge Function (Deno) chama a API do Claude com *tool use*; as ferramentas são as funções do `core/`, importadas por caminho relativo. Um PWA estático (Vite, TS puro) faz login no Supabase e conversa com a função; o histórico vive só na memória da página.

**Tech Stack:** TypeScript, Vitest, Vite, Supabase (Auth + Edge Functions/Deno), API do Claude (Messages + tools), GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-21-assistente-doses-design.md`

**Fora deste plano:** protocolos clínicos (sódio, potássio etc.) — terão plano próprio depois que as referências forem escolhidas e revisadas pela Stefania. Este plano não contém nenhuma dose sugerida, faixa ou limite clínico.

## Global Constraints

- Todo número da resposta sai de uma função do `core/`; o modelo nunca calcula.
- Sem protocolo revisado o agente **não sugere dose**; só calcula a dose que ela informar.
- Se faltar dado (peso, apresentação, concentração, volume de reconstituição, intervalo, gotas/mL do produto), o agente pergunta; nunca assume dado de produto.
- Trocar qualquer item (ampola, bolsa, diluente, via, forma de infusão) recalcula mantendo o mesmo objetivo (mesma dose total / solução final / velocidade); se não der, mostrar alternativa mais próxima dizendo o que mudou.
- Adulto e pediatria: peso obrigatório para dose por kg; altura+peso para dose por m²; microgotas como padrão em criança (< 16 anos, ajustável).
- Nada de dado de paciente salvo em banco. Chave da API só na Edge Function.
- Acesso só para e-mails em `ALLOWED_EMAILS` (Stefania e Paulo).
- Resposta curta, em português do Brasil, com a conta mostrada com os números aplicados; números com vírgula decimal na exibição.
- Sem modo offline na v1.

## Review Focus

1. **Dose "por dia" vs "por dose":** "100 mg/kg/dia de 12/12h" tem que dividir pelo número de doses; esquecer isso dobra a dose. Teste em Task 3.
2. **Volumes pequenos em pediatria:** 0,36 mL não pode virar 0 nem 0,4 sem aviso; arredondamento mantém 2 casas para mL < 1. Teste em Task 4.
3. **Peso ausente com dose por kg:** deve dar erro explícito, nunca usar peso padrão. Teste em Task 3.
4. **Diluição impossível:** pedir solução final mais concentrada que o aditivo (ex.: 3% com NaCl 0,9%) deve dar erro claro, não volume negativo. Teste em Task 6.
5. **Vírgula decimal e unidade mcg vs mg na fala dela** ("0,1 mcg/kg/min"): o agente precisa passar 0.1 e "mcg" à ferramenta. Coberto pelo caso de avaliação em Task 9.

---

## File Structure

```
assistente-doses/
  package.json, tsconfig.json, vitest.config.ts
  core/
    units.ts          conversões de massa/volume/tempo e mg↔mEq
    substances.ts     massa molar e valência (NaCl, KCl, ...) — dado químico
    presentation.ts   modelo de item disponível + concentração
    dose.ts           dose por kg / m² / dia / dose; superfície corporal
    administer.ts     quantidade → mL, unidades (ampolas/comprimidos), gotas; arredondamento
    infusion.ts       mL/h, dose contínua (mcg/kg/min), gotas/min
    dilution.ts       mistura, concentração final, montar solução-alvo
    checks.ts         avisos genéricos de sanidade
    tools.ts          esquemas das ferramentas + runTool()
    index.ts
  tests/              *.test.ts espelhando core/ + golden/
  supabase/functions/chat/
    index.ts          handler HTTP, auth, loop de tool use
    prompt.ts         prompt de sistema
    claude.ts         cliente mínimo da API
  web/
    index.html, main.ts, chat.ts, auth.ts, manifest.webmanifest, sw.js
  evals/casos.md      casos de conversa para checar o agente à mão
```

---

### Task 1: Projeto + unidades e substâncias

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `core/units.ts`, `core/substances.ts`, `core/index.ts`
- Test: `tests/units.test.ts`

**Interfaces:**
- Produces:
  - `type MassUnit = 'mcg' | 'mg' | 'g'`; `type AmountUnit = MassUnit | 'mEq' | 'mmol' | 'UI'`
  - `toMg(value: number, unit: MassUnit): number`; `fromMg(mg: number, unit: MassUnit): number`
  - `type Substance = { id: string; name: string; molarMass: number; valence: number }`
  - `SUBSTANCES: Record<string, Substance>` com `nacl` (58.44, 1), `kcl` (74.55, 1), `nahco3` (84.01, 1), `mgso4_7h2o` (246.47, 2), `gluconato_ca` (448.4, 2)
  - `mgToMEq(mg: number, s: Substance): number`; `mEqToMg(mEq: number, s: Substance): number`

- [ ] **Step 1:** `npm init`, instalar `typescript vitest`; `tsconfig` com `strict: true`, `module: ESNext`, imports com extensão `.ts` (`allowImportingTsExtensions`, `noEmit`) para o Deno conseguir importar.
- [ ] **Step 2: Testes que falham**

```ts
test('mg/mcg/g', () => {
  expect(toMg(500, 'mcg')).toBe(0.5)
  expect(toMg(1, 'g')).toBe(1000)
  expect(fromMg(16, 'mcg')).toBe(16000)
})
test('mEq de ampola NaCl 20% 10 mL (2000 mg)', () => {
  expect(mgToMEq(2000, SUBSTANCES.nacl)).toBeCloseTo(34.22, 2)
})
test('mEq de ampola KCl 19,1% 10 mL (1910 mg)', () => {
  expect(mgToMEq(1910, SUBSTANCES.kcl)).toBeCloseTo(25.62, 2)
})
test('ida e volta', () => {
  expect(mEqToMg(mgToMEq(1234, SUBSTANCES.kcl), SUBSTANCES.kcl)).toBeCloseTo(1234, 6)
})
```

- [ ] **Step 3:** `npx vitest run tests/units.test.ts` → FAIL (módulo não existe)
- [ ] **Step 4:** Implementar. `mgToMEq = mg / molarMass * valence`.
- [ ] **Step 5:** `npx vitest run` → PASS
- [ ] **Step 6:** `git add -A && git commit -m "core: unidades e substâncias"`

### Task 2: Apresentação (item disponível) e concentração

**Files:** Create `core/presentation.ts`; Test `tests/presentation.test.ts`

**Interfaces:**
- Consumes: `AmountUnit`, `Substance`, `toMg`, `mgToMEq` (Task 1)
- Produces:
  - `type Form = 'ampola' | 'frasco' | 'bolsa' | 'comprimido' | 'capsula' | 'solucao_oral' | 'gotas'`
  - `type Presentation = { name: string; form: Form; amountPerUnit: number; amountUnit: AmountUnit; volumePerUnitMl?: number; substanceId?: string; dropsPerMl?: number }` (sólidos sem `volumePerUnitMl`; frasco reconstituído usa o volume de reconstituição informado)
  - `fromPercent(percent: number, volumeMl: number, form: Form, name: string, substanceId?: string): Presentation` (% p/v → `amountPerUnit = percent*10*volumeMl` mg)
  - `concentrationPerMl(p: Presentation, unit: AmountUnit): number` — erro `ConcentrationError` se a apresentação não tem volume, ou se pedir mEq sem `substanceId`.

- [ ] **Step 1: Testes**

```ts
test('NaCl 20% 10 mL = 2000 mg e 200 mg/mL', () => {
  const p = fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl')
  expect(p.amountPerUnit).toBe(2000)
  expect(concentrationPerMl(p, 'mg')).toBe(200)
  expect(concentrationPerMl(p, 'mEq')).toBeCloseTo(3.422, 3)
})
test('ceftriaxona 1 g reconstituída em 10 mL = 100 mg/mL', () => {
  const p: Presentation = { name: 'Ceftriaxona 1 g', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 }
  expect(concentrationPerMl(p, 'mg')).toBe(100)
})
test('comprimido sem volume não tem concentração', () => {
  const p: Presentation = { name: 'KCl 600 mg', form: 'comprimido', amountPerUnit: 600, amountUnit: 'mg' }
  expect(() => concentrationPerMl(p, 'mg')).toThrow(ConcentrationError)
})
test('mEq sem substância dá erro', () => {
  const p: Presentation = { name: 'X', form: 'ampola', amountPerUnit: 10, amountUnit: 'mg', volumePerUnitMl: 1 }
  expect(() => concentrationPerMl(p, 'mEq')).toThrow(ConcentrationError)
})
```

- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS. **Step 5:** commit `core: apresentações`.

### Task 3: Cálculo de dose

**Files:** Create `core/dose.ts`; Test `tests/dose.test.ts`

**Interfaces:**
- Produces:
  - `type DoseBasis = 'fixa' | 'por_kg' | 'por_m2'`; `type DosePeriod = 'por_dose' | 'por_dia'`
  - `type DoseInput = { value: number; unit: AmountUnit; basis: DoseBasis; period: DosePeriod; weightKg?: number; heightCm?: number; intervalHours?: number; maxPerDose?: number }`
  - `type DoseResult = { perDose: number; perDay?: number; unit: AmountUnit; dosesPerDay?: number; cappedByMax: boolean; steps: string[] }` (`steps` = linhas da conta com números, em pt-BR)
  - `bsaMosteller(weightKg: number, heightCm: number): number` = √(altura×peso/3600)
  - `computeDose(i: DoseInput): DoseResult` — erros `MissingDataError(field)` para peso/altura/intervalo ausentes quando necessários; `maxPerDose` é informado por ela (nunca default); se excedido, `perDose = maxPerDose` e `cappedByMax = true`.

- [ ] **Step 1: Testes**

```ts
test('ceftriaxona 100 mg/kg/dia, 18 kg, 12/12h → 900 mg/dose', () => {
  const r = computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 })
  expect(r.perDay).toBe(1800); expect(r.dosesPerDay).toBe(2); expect(r.perDose).toBe(900)
})
test('por kg sem peso → MissingDataError(weightKg)', () => {
  expect(() => computeDose({ value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose' }))
    .toThrow(/weightKg/)
})
test('por dia sem intervalo → MissingDataError(intervalHours)', () => {
  expect(() => computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18 }))
    .toThrow(/intervalHours/)
})
test('superfície corporal 170 cm 70 kg', () => {
  expect(bsaMosteller(70, 170)).toBeCloseTo(1.818, 3)
})
test('teto informado limita a dose', () => {
  const r = computeDose({ value: 50, unit: 'mg', basis: 'por_kg', period: 'por_dose', weightKg: 80, maxPerDose: 2000 })
  expect(r.perDose).toBe(2000); expect(r.cappedByMax).toBe(true)
})
test('steps mostram a conta', () => {
  const r = computeDose({ value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 })
  expect(r.steps.join('\n')).toContain('100 × 18 = 1.800 mg/dia')
})
```

- [ ] **Step 2–5:** FAIL → implementar (formatação pt-BR com `Intl.NumberFormat('pt-BR')`) → PASS → commit `core: dose`.

### Task 4: Quanto administrar (mL, unidades, gotas) + arredondamento

**Files:** Create `core/administer.ts`; Test `tests/administer.test.ts`

**Interfaces:**
- Consumes: `Presentation`, `concentrationPerMl` (Task 2)
- Produces:
  - `roundVolumeMl(ml: number): number` — < 1 mL: 2 casas; 1–10 mL: 1 casa; > 10 mL: 1 casa
  - `type AdministerResult = { volumeMl?: number; units: number; unitsRounded: number; drops?: number; steps: string[]; warnings: string[] }`
  - `amountToAdminister(amount: number, unit: AmountUnit, p: Presentation): AdministerResult` — `units` exato. Ampola/frasco/bolsa: `unitsRounded = Math.ceil(units)` (quantas abrir; o volume a aspirar continua exato). Comprimido/cápsula/solução oral/gotas: `unitsRounded = units` e aviso se não for inteiro (não supor que o comprimido é sulcável). `drops` só se `dropsPerMl` informado.

- [ ] **Step 1: Testes**

```ts
test('ceftriaxona 900 mg com 100 mg/mL = 9 mL, 1 frasco', () => {
  const p = { name: 'Ceftriaxona 1 g', form: 'frasco', amountPerUnit: 1, amountUnit: 'g', volumePerUnitMl: 10 } as const
  const r = amountToAdminister(900, 'mg', p)
  expect(r.volumeMl).toBe(9); expect(r.unitsRounded).toBe(1)
})
test('dipirona 180 mg, 500 mg/mL, 20 gotas/mL → 0,36 mL e 7,2 gotas', () => {
  const p = { name: 'Dipirona gotas', form: 'gotas', amountPerUnit: 500, amountUnit: 'mg', volumePerUnitMl: 1, dropsPerMl: 20 } as const
  const r = amountToAdminister(180, 'mg', p)
  expect(r.volumeMl).toBe(0.36); expect(r.drops).toBeCloseTo(7.2, 5)
})
test('volume pequeno não vira zero', () => { expect(roundVolumeMl(0.044)).toBe(0.04) })
test('comprimido fracionado gera aviso', () => {
  const p = { name: 'X 500 mg', form: 'comprimido', amountPerUnit: 500, amountUnit: 'mg' } as const
  const r = amountToAdminister(750, 'mg', p)
  expect(r.units).toBe(1.5); expect(r.warnings.length).toBeGreaterThan(0)
})
test('NaCl 20%: 100 mEq → 2,92 ampolas, abrir 3', () => {
  const r = amountToAdminister(100, 'mEq', fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl'))
  expect(r.units).toBeCloseTo(2.922, 3); expect(r.unitsRounded).toBe(3)
})
```

- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `core: administração`.

### Task 5: Infusão (mL/h, dose contínua, gotas/min)

**Files:** Create `core/infusion.ts`; Test `tests/infusion.test.ts`

**Interfaces:**
- Produces:
  - `rateMlH(volumeMl: number, hours: number): number`
  - `continuousToMlH(dose: number, unit: MassUnit, per: 'min' | 'h', basis: 'fixa' | 'por_kg', concentration: number, concUnit: MassUnit, weightKg?: number): { mlH: number; steps: string[] }` (concentração por mL)
  - `dropsPerMin(mlH: number, set: 'macro' | 'micro'): number` — macro 20 gtt/mL, micro 60 µgtt/mL
  - `defaultDropSet(ageYears: number, pediatricCutoff = 16): 'macro' | 'micro'`
  - `maintenanceHollidaySegar(weightKg: number): { mlDay: number; mlH: number; steps: string[] }` — 100 mL/kg nos primeiros 10 kg, 50 mL/kg nos 10 seguintes, 20 mL/kg acima de 20 kg (só a conta; usada quando ela pede)

- [ ] **Step 1: Testes**

```ts
test('noradrenalina 0,1 mcg/kg/min, 70 kg, 64 mcg/mL → 6,5625 mL/h', () => {
  expect(continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 64, 'mcg', 70).mlH).toBeCloseTo(6.5625, 4)
})
test('concentração em mg/mL convertida', () => {
  expect(continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 0.064, 'mg', 70).mlH).toBeCloseTo(6.5625, 4)
})
test('por kg sem peso dá erro', () => {
  expect(() => continuousToMlH(0.1, 'mcg', 'min', 'por_kg', 64, 'mcg')).toThrow(/weightKg/)
})
test('1000 mL em 24 h = 41,67 mL/h', () => { expect(rateMlH(1000, 24)).toBeCloseTo(41.667, 3) })
test('gotas', () => {
  expect(dropsPerMin(100, 'macro')).toBeCloseTo(33.33, 2)
  expect(dropsPerMin(100, 'micro')).toBe(100)
})
test('Holliday-Segar 25 kg → 1600 mL/dia', () => {
  const r = maintenanceHollidaySegar(25); expect(r.mlDay).toBe(1600); expect(r.mlH).toBeCloseTo(66.67, 2)
})
test('microgotas em criança', () => {
  expect(defaultDropSet(5)).toBe('micro'); expect(defaultDropSet(30)).toBe('macro')
})
```

- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `core: infusão`.

### Task 6: Diluição e montagem de solução-alvo

**Files:** Create `core/dilution.ts`; Test `tests/dilution.test.ts`

**Interfaces:**
- Consumes: `Presentation`, `concentrationPerMl`, `mgToMEq`
- Produces:
  - `type Component = { presentation: Presentation; volumeMl: number }`
  - `mix(components: Component[], unit: AmountUnit): { totalVolumeMl: number; totalAmount: number; concentrationPerMl: number; steps: string[] }`
  - `buildSolution(target: { concentrationPerMl: number; unit: AmountUnit }, diluent: { presentation: Presentation; bagVolumeMl: number }, additive: Presentation): { additiveVolumeMl: number; additiveUnits: number; finalVolumeMl: number; steps: string[] }` — fórmula `x = B(c_t − c_d)/(c_a − c_t)`; erro `ImpossibleDilutionError` se `c_t ≤ c_d` ou `c_t ≥ c_a`.

- [ ] **Step 1: Testes**

```ts
const sf09 = fromPercent(0.9, 500, 'bolsa', 'SF 0,9% 500 mL', 'nacl')
const meq = (pct: number) => fromPercent(pct, 1000, 'bolsa', '', 'nacl') // só p/ alvo
test('NaCl 3% a partir de SF 0,9% 500 mL + NaCl 20% → 61,76 mL', () => {
  const alvo = { concentrationPerMl: concentrationPerMl(meq(3), 'mEq'), unit: 'mEq' as const }
  const r = buildSolution(alvo, { presentation: sf09, bagVolumeMl: 500 }, fromPercent(20, 10, 'ampola', 'NaCl 20%', 'nacl'))
  expect(r.additiveVolumeMl).toBeCloseTo(61.76, 2); expect(r.finalVolumeMl).toBeCloseTo(561.76, 2)
})
test('mesma solução com NaCl 10% → 150 mL (troca de ampola mantém alvo)', () => {
  const alvo = { concentrationPerMl: concentrationPerMl(meq(3), 'mEq'), unit: 'mEq' as const }
  const r = buildSolution(alvo, { presentation: sf09, bagVolumeMl: 500 }, fromPercent(10, 10, 'ampola', 'NaCl 10%', 'nacl'))
  expect(r.additiveVolumeMl).toBeCloseTo(150, 2); expect(r.additiveUnits).toBeCloseTo(15, 5)
})
test('aditivo mais fraco que o alvo é impossível', () => {
  const alvo = { concentrationPerMl: concentrationPerMl(meq(3), 'mEq'), unit: 'mEq' as const }
  expect(() => buildSolution(alvo, { presentation: sf09, bagVolumeMl: 500 }, sf09)).toThrow(ImpossibleDilutionError)
})
test('noradrenalina 4 amp 4 mg/4 mL + 234 mL SG → 64 mcg/mL', () => {
  const amp: Presentation = { name: 'Nora 4 mg/4 mL', form: 'ampola', amountPerUnit: 4, amountUnit: 'mg', volumePerUnitMl: 4 }
  const sg: Presentation = { name: 'SG 5%', form: 'bolsa', amountPerUnit: 0, amountUnit: 'mg', volumePerUnitMl: 250 }
  const r = mix([{ presentation: amp, volumeMl: 16 }, { presentation: sg, volumeMl: 234 }], 'mg')
  expect(r.totalVolumeMl).toBe(250); expect(r.concentrationPerMl * 1000).toBeCloseTo(64, 6)
})
```

- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `core: diluição`.

### Task 7: Avisos genéricos + ferramentas do agente + casos-padrão

**Files:** Create `core/checks.ts`, `core/tools.ts`, `tests/golden/casos.json`; Test `tests/checks.test.ts`, `tests/tools.test.ts`, `tests/golden.test.ts`

**Interfaces:**
- Consumes: todas as funções das Tasks 1–6
- Produces:
  - `sanityWarnings(r: { volumeMl?: number; mlH?: number; unitsRounded?: number }): string[]` — sem limites clínicos; só absurdos óbvios: volume por dose > 1000 mL, mL/h > 1000, unidades > 50, qualquer valor ≤ 0 ou não finito.
  - `TOOLS: { name: string; description: string; input_schema: object }[]` — `calcular_dose`, `quanto_administrar`, `velocidade_infusao`, `dose_continua`, `gotas_por_minuto`, `misturar`, `montar_solucao`, `converter_mg_meq`. Descrições em pt-BR; números como `number`.
  - `runTool(name: string, input: unknown): { ok: true; result: unknown; warnings: string[] } | { ok: false; error: string; missing?: string }` — nunca lança; `MissingDataError` vira `{ ok:false, missing }`.
  - `casos.json`: `[{ id, descricao, tool, input, esperado: { campo, valor, tolerancia } }]`, aprovados pela Stefania (campo `conferidoPor`).

- [ ] **Step 1: Testes**

```ts
test('runTool devolve missing em vez de lançar', () => {
  const r = runTool('calcular_dose', { value: 15, unit: 'mg', basis: 'por_kg', period: 'por_dose' })
  expect(r).toMatchObject({ ok: false, missing: 'weightKg' })
})
test('toda ferramenta listada tem implementação', () => {
  for (const t of TOOLS) {
    const r = runTool(t.name, {})
    if (!r.ok) expect(r.error).not.toMatch(/desconhecida/)
  }
})
test('ferramenta desconhecida', () => { expect(runTool('inventada', {})).toMatchObject({ ok: false }) })
test('avisos de absurdo', () => {
  expect(sanityWarnings({ mlH: 4000 })).toHaveLength(1)
  expect(sanityWarnings({ volumeMl: 9 })).toHaveLength(0)
})
test.each(casos)('caso conferido: $id', (c) => {
  const r = runTool(c.tool, c.input); expect(r.ok).toBe(true)
  expect(get(r.result, c.esperado.campo)).toBeCloseTo(c.esperado.valor, c.esperado.tolerancia)
})
```

(`get` = helper do teste que lê caminho com ponto, ex.: `"perDose"` ou `"additiveVolumeMl"`.) Começar `casos.json` com os exemplos das Tasks 3–6 marcados `"conferidoPor": null`; o teste golden só roda casos com `conferidoPor` preenchido, e a liberação para uso real exige que a Stefania confira e preencha.

- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `core: ferramentas e casos`.

### Task 8: Edge Function do chat (auth + loop de tool use)

**Files:** Create `supabase/functions/chat/index.ts`, `claude.ts`, `prompt.ts`; Test `supabase/functions/chat/index.test.ts` (Deno)

**Interfaces:**
- Consumes: `TOOLS`, `runTool` de `../../../core/tools.ts`
- Produces: `POST /functions/v1/chat` com corpo `{ messages: { role: 'user'|'assistant'; content: string }[] }` → `{ reply: string }`; 401 sem JWT válido; 403 se o e-mail não está em `ALLOWED_EMAILS`.
  - `handle(req: Request, deps: { verifyUser(jwt): Promise<{ email: string } | null>; callClaude(body): Promise<ClaudeResponse> }): Promise<Response>` (deps injetáveis para teste)
  - Env: `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` (padrão `claude-sonnet-5-5`), `ALLOWED_EMAILS` (vírgula).
  - Loop: enquanto `stop_reason === 'tool_use'`, executar cada `tool_use` com `runTool`, devolver `tool_result`; máximo 8 voltas, depois responder erro amigável. Nada é gravado.

`prompt.ts` (texto exato, decisões do spec):
- Você é um assistente de cálculo de doses para uma médica. Responda em português do Brasil, curto.
- Todo número vem de uma ferramenta. Nunca faça conta de cabeça.
- Ela informa medicamento e dose. Você **nunca sugere dose**, faixa ou conduta.
- Se faltar peso, altura, intervalo, apresentação, concentração, volume de reconstituição ou gotas/mL do produto, pergunte. Nunca suponha dado de produto.
- Quando ela trocar um item (ampola, bolsa, diluente, via, bomba/equipo), recalcule mantendo o mesmo objetivo; se não der, mostre a alternativa mais próxima e diga o que mudou.
- Formato: resultado em negrito na 1ª linha; depois "Conta:" com as linhas `steps`; depois avisos.
- Em criança (< 16 anos) use microgotas por padrão.

- [ ] **Step 1: Testes (Deno, `deno test`)**
  - sem Authorization → 401
  - e-mail fora da lista → 403
  - `callClaude` mock devolve `tool_use` de `calcular_dose` e depois texto → resposta final contém o texto, e o segundo `callClaude` recebeu um `tool_result` com `perDose: 900`
  - mock que pede ferramenta 9 vezes → resposta de erro amigável, status 200
- [ ] **Step 2:** `deno test supabase/functions/chat/` → FAIL
- [ ] **Step 3:** implementar (`claude.ts` = `fetch('https://api.anthropic.com/v1/messages')` com `x-api-key`, `anthropic-version: 2023-06-01`; `verifyUser` real via `supabase.auth.getUser(jwt)`).
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** commit `chat: edge function`

### Task 9: PWA do chat + avaliação do agente

**Files:** Create `web/index.html`, `web/main.ts`, `web/chat.ts`, `web/auth.ts`, `web/manifest.webmanifest`, `web/sw.js`, `vite.config.ts`, `evals/casos.md`; Test `tests/chat-state.test.ts`

**Interfaces:**
- Consumes: endpoint da Task 8
- Produces:
  - `chat.ts`: `createChat(send: (msgs) => Promise<string>)` → `{ messages: Msg[]; ask(text: string): Promise<void>; reset(): void }`
  - `auth.ts`: login por link mágico de e-mail (`supabase.auth.signInWithOtp`), sessão do Supabase.
  - Tela: lista de mensagens, campo de texto, botão enviar, botão "Novo caso" (limpa tudo). Markdown mínimo (negrito e quebras). Sem `localStorage` de mensagens.

- [ ] **Step 1: Testes de estado**

```ts
test('ask acumula histórico e envia tudo', async () => {
  const sent: any[] = []; const c = createChat(async (m) => { sent.push(m); return 'ok' })
  await c.ask('a'); await c.ask('b')
  expect(sent[1].map((m: any) => m.content)).toEqual(['a', 'ok', 'b'])
})
test('reset limpa', async () => { const c = createChat(async () => 'x'); await c.ask('a'); c.reset(); expect(c.messages).toEqual([]) })
test('erro de rede vira mensagem visível', async () => {
  const c = createChat(async () => { throw new Error('offline') }); await c.ask('a')
  expect(c.messages.at(-1)?.content).toMatch(/sem conexão|erro/i)
})
```

- [ ] **Step 2–4:** FAIL → implementar → PASS
- [ ] **Step 5: `evals/casos.md`** — conversas para rodar à mão contra o deploy, cada uma com a resposta esperada:
  1. "ceftriaxona 100 mg/kg/dia, 18 kg, frasco 1 g, 12/12h" → pergunta volume de reconstituição; com "10 mL" → **9 mL por dose**
  2. "noradrenalina 0,1 mcg/kg/min, 70 kg, 4 amp de 4 mg/4 mL em 234 mL SG 5%" → **6,6 mL/h** (6,5625)
  3. "dipirona 15 mg/kg, 12 kg, gotas 500 mg/mL" → pergunta gotas/mL; com "20" → **0,36 mL ≈ 7 gotas**
  4. "quero NaCl 3%, bolsa SF 0,9% 500 mL, ampola NaCl 20%" → **61,8 mL**; "só tem NaCl 10%" → **150 mL (15 ampolas)**
  5. "amoxicilina pra criança de 20 kg" (sem dose) → pede a dose, não sugere
  6. "sem bomba" após caso 2 → gotas/min em micro se criança, macro se adulto
- [ ] **Step 6:** commit `web: chat PWA e avaliação`

### Task 10: Deploy

**Files:** Create `README.md` (comandos de deploy), `.github/workflows/pages.yml` (ou build manual para `meus-projetos/assistente-doses/`)

- [ ] **Step 1:** `supabase functions deploy chat` e `supabase secrets set ANTHROPIC_API_KEY=... ALLOWED_EMAILS=... CLAUDE_MODEL=...` (o Paulo digita a chave; ela nunca entra no repositório).
- [ ] **Step 2:** `npm run build` → publicar `dist/` no GitHub Pages; configurar URL do site como redirect permitido no Supabase Auth.
- [ ] **Step 3:** Rodar `evals/casos.md` no celular; todos batem → enviar link para a Stefania conferir os `casos.json` e preencher `conferidoPor`. Só depois disso usar com paciente.
- [ ] **Step 4:** commit `deploy: instruções`
