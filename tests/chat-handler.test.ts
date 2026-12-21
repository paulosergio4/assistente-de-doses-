import { describe, expect, test, vi, afterEach } from 'vitest'
import { handle, type Deps } from '../supabase/functions/chat/handler.ts'
import { createClaudeClient } from '../supabase/functions/chat/claude.ts'
import { SYSTEM_PROMPT } from '../supabase/functions/chat/prompt.ts'

const textResp = (t: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: t }] })
const toolResp = () => ({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', id: 'tu_1', name: 'calcular_dose',
    input: { value: 100, unit: 'mg', basis: 'por_kg', period: 'por_dia', weightKg: 18, intervalHours: 12 } }],
})
const mkDeps = (over: Partial<Deps> = {}): Deps => ({
  verifyUser: async () => ({ email: 'Stefania@Example.com' }),
  callClaude: async () => textResp('oi'),
  allowedEmails: ['stefania@example.com'],
  model: 'm-test',
  ...over,
})
const post = (body: unknown, auth: string | null = 'Bearer jwt') =>
  new Request('http://x/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
const okBody = { messages: [{ role: 'user', content: 'oi' }] }

describe('handle', () => {
  test('OPTIONS → 204 com CORS', async () => {
    const r = await handle(new Request('http://x/chat', { method: 'OPTIONS' }), mkDeps())
    expect(r.status).toBe(204)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(r.headers.get('Access-Control-Allow-Headers')).toBe('authorization, content-type, apikey, x-client-info')
    expect(r.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS')
  })
  test('sem Authorization → 401', async () => {
    const r = await handle(post(okBody, null), mkDeps())
    expect(r.status).toBe(401)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
  test('JWT inválido → 401', async () => {
    expect((await handle(post(okBody), mkDeps({ verifyUser: async () => null }))).status).toBe(401)
  })
  test('e-mail fora da lista → 403', async () => {
    const r = await handle(post(okBody), mkDeps({ allowedEmails: ['outro@x.com'] }))
    expect(r.status).toBe(403)
  })
  test('e-mail casa sem diferenciar maiúsculas', async () => {
    const r = await handle(post(okBody), mkDeps())
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ reply: 'oi' })
  })
  test.each([
    ['json ruim', '{nope'],
    ['sem messages', {}],
    ['vazio', { messages: [] }],
    ['último é assistant', { messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }],
    ['role inválido', { messages: [{ role: 'system', content: 'a' }] }],
    ['content não string', { messages: [{ role: 'user', content: 5 }] }],
    ['41 mensagens', { messages: Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'a' })).slice(0, 41) }],
    ['muito texto', { messages: [{ role: 'user', content: 'a'.repeat(20001) }] }],
  ])('corpo inválido (%s) → 400', async (_n, body) => {
    const r = await handle(post(body as unknown), mkDeps())
    expect(r.status).toBe(400)
    expect(typeof (await r.json()).error).toBe('string')
  })
  test('loop de tool use: executa ferramenta e devolve texto', async () => {
    const calls: any[] = []
    const seq = [toolResp(), textResp('**900 mg** por dose')]
    const callClaude = vi.fn(async (b: any) => { calls.push(structuredClone(b)); return seq.shift() as any })
    const r = await handle(post(okBody), mkDeps({ callClaude }))
    expect(r.status).toBe(200)
    expect((await r.json()).reply).toBe('**900 mg** por dose')
    expect(callClaude).toHaveBeenCalledTimes(2)
    expect(calls[0]).toMatchObject({ model: 'm-test', max_tokens: 2048, system: SYSTEM_PROMPT })
    expect(calls[0].tools.length).toBeGreaterThan(0)
    const last = calls[1].messages.at(-1)
    expect(last.role).toBe('user')
    expect(last.content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu_1' })
    expect(last.content[0].is_error).toBeFalsy()
    expect(JSON.parse(last.content[0].content).result.perDose).toBe(900)
    expect(calls[1].messages.at(-2)).toEqual({ role: 'assistant', content: toolResp().content })
  })
  test('tool_result com erro marca is_error', async () => {
    const calls: any[] = []
    const seq = [
      { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'inventada', input: {} }] },
      textResp('ok'),
    ]
    await handle(post(okBody), mkDeps({ callClaude: async (b: any) => { calls.push(structuredClone(b)); return seq.shift() as any } }))
    expect(calls[1].messages.at(-1).content[0].is_error).toBe(true)
  })
  test('9 pedidos de ferramenta → 200 com mensagem amigável', async () => {
    const callClaude = vi.fn(async () => toolResp() as any)
    const r = await handle(post(okBody), mkDeps({ callClaude }))
    expect(r.status).toBe(200)
    expect((await r.json()).reply).toMatch(/reformul/i)
    expect(callClaude).toHaveBeenCalledTimes(8)
  })
  test('callClaude lança → 502 sem vazar', async () => {
    const r = await handle(post(okBody), mkDeps({ callClaude: async () => { throw new Error('401 sk-ant-SEGREDO upstream body') } }))
    expect(r.status).toBe(502)
    const t = await r.text()
    expect(t).not.toMatch(/SEGREDO|sk-ant|upstream/)
    expect(JSON.parse(t).error).toBe('Falha ao falar com a IA. Tente de novo.')
  })
})

describe('respostas atípicas', () => {
  test('tool_use sem blocos tool_use → resposta final', async () => {
    const callClaude = vi.fn(async () => ({ stop_reason: 'tool_use', content: [{ type: 'text', text: 'texto' }] }))
    const r = await handle(post(okBody), mkDeps({ callClaude }))
    expect(callClaude).toHaveBeenCalledTimes(1)
    expect((await r.json()).reply).toBe('texto')
  })
  test('tool_use sem nenhum bloco → mensagem amigável, sem content vazio', async () => {
    const callClaude = vi.fn(async () => ({ stop_reason: 'tool_use', content: [] }))
    const r = await handle(post(okBody), mkDeps({ callClaude }))
    expect(callClaude).toHaveBeenCalledTimes(1)
    expect((await r.json()).reply).toMatch(/reformular/)
  })
  test('max_tokens acrescenta aviso', async () => {
    const r = await handle(post(okBody), mkDeps({ callClaude: async () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'parcial' }] }) }))
    expect((await r.json()).reply).toBe('parcial\n\n⚠️ Resposta cortada. Peça de novo.')
  })
  test('texto vazio → mensagem amigável', async () => {
    const r = await handle(post(okBody), mkDeps({ callClaude: async () => ({ stop_reason: 'end_turn', content: [] }) }))
    expect((await r.json()).reply).toMatch(/reformular/)
  })
})

describe('prompt', () => {
  test('vírgula e unidade', () => {
    expect(SYSTEM_PROMPT).toContain('Ao chamar ferramentas, converta vírgula decimal para ponto e mantenha exatamente a unidade dita (mcg não é mg).')
  })
  test('regras principais', () => {
    expect(SYSTEM_PROMPT).toContain('Copie as linhas de `steps` das ferramentas na seção Conta; não reescreva números.')
    expect(SYSTEM_PROMPT).toContain('Se a ferramenta devolver `missing`, pergunte esse dado.')
    expect(SYSTEM_PROMPT).toMatch(/nunca sugere dose/i)
  })
  test('I2: 1ª linha copia resumo', () => {
    expect(SYSTEM_PROMPT).toContain('A 1ª linha copia `resumo` da ferramenta, sem mudar números.')
  })
  test('I1: idade e peso sempre', () => {
    expect(SYSTEM_PROMPT).toContain('Se faltar idade ou peso do paciente, pergunte antes de calcular.')
  })
})

describe('createClaudeClient', () => {
  afterEach(() => vi.unstubAllGlobals())
  test('envia headers certos', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(textResp('x')), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const out = await createClaudeClient('KEY')({ a: 1 })
    expect(out).toEqual(textResp('x'))
    const [url, init] = f.mock.calls[0] as any
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ 'x-api-key': 'KEY', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' })
    expect(init.body).toBe('{"a":1}')
  })
  test('não-2xx lança com status, sem corpo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('corpo secreto', { status: 529 })))
    const p = createClaudeClient('KEY')({})
    await expect(p).rejects.toThrow(/529/)
    await expect(p).rejects.not.toThrow(/secreto/)
  })
})
