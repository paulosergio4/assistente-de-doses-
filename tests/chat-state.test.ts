import { expect, test } from 'vitest'
import { createChat, TRIM_NOTICE, UserFacingError } from '../web/chat.ts'

test('ask acumula histórico e envia tudo', async () => {
  const sent: any[] = []
  const c = createChat(async (m) => { sent.push(m.map((x) => ({ ...x }))); return 'ok' })
  await c.ask('a'); await c.ask('b')
  expect(sent[1].map((m: any) => m.content)).toEqual(['a', 'ok', 'b'])
})
test('reset limpa', async () => {
  const c = createChat(async () => 'x'); await c.ask('a'); c.reset()
  expect(c.messages).toEqual([])
})
test('erro de rede vira mensagem visível', async () => {
  const c = createChat(async () => { throw new Error('offline') }); await c.ask('a')
  expect(c.messages.at(-1)?.content).toMatch(/sem conexão|erro/i)
  expect(c.messages.at(-1)?.role).toBe('assistant')
})
test('envia só as últimas 40 mensagens, terminando em user', async () => {
  const sent: any[][] = []
  const c = createChat(async (m) => { sent.push(m.map((x) => ({ ...x }))); return 'r' })
  for (let i = 0; i < 30; i++) await c.ask('m' + i)
  const last = sent.at(-1)!
  expect(last.length).toBeLessThanOrEqual(40)
  expect(last.at(-1).role).toBe('user')
  expect(last[0].role).toBe('user')
  expect(last.at(-1).content).toBe('m29')
})

test('trocas que falharam não voltam ao modelo (nem erro, nem usuário duplicado)', async () => {
  let fail = true
  const sent: any[][] = []
  const c = createChat(async (m) => { sent.push(m.map((x) => ({ ...x }))); if (fail) throw new Error('x'); return 'ok' })
  await c.ask('a')
  fail = false
  await c.ask('a de novo')
  expect(sent[1]).toEqual([{ role: 'user', content: 'a de novo' }])
  expect(c.messages.map((m) => m.content)).toEqual(['a', expect.stringMatching(/erro/i), 'a de novo', 'ok'])
})
test('limita por caracteres e começa em user', async () => {
  const sent: any[][] = []
  const c = createChat(async (m) => { sent.push(m.map((x) => ({ ...x }))); return 'r'.repeat(5000) })
  for (let i = 0; i < 6; i++) await c.ask('u'.repeat(3000) + i)
  for (const p of sent) {
    expect(p.reduce((n, m) => n + m.content.length, 0)).toBeLessThanOrEqual(19000)
    expect(p[0].role).toBe('user')
    expect(p.at(-1).role).toBe('user')
  }
})
test('mensagem sozinha acima do limite não chama o servidor', async () => {
  let calls = 0
  const c = createChat(async () => { calls++; return 'x' })
  await c.ask('z'.repeat(19001))
  expect(calls).toBe(0)
  expect(c.messages.at(-1)?.content).toBe('Mensagem muito longa. Encurte e tente de novo.')
})
test('resposta de caso anterior é descartada após reset', async () => {
  let release!: (s: string) => void
  const c = createChat(() => new Promise<string>((r) => { release = r }))
  const p = c.ask('a')
  c.reset()
  release('velha')
  await p
  expect(c.messages).toEqual([])
})

test('M2: aviso único quando o corte descarta mensagens antigas, e nunca vai ao servidor', async () => {
  const sent: any[][] = []
  const c = createChat(async (m) => { sent.push(m.map((x) => ({ ...x }))); return 'r' })
  for (let i = 0; i < 19; i++) await c.ask('m' + i)
  expect(c.trimmed).toBe(false)
  expect(c.messages.some((m) => m.notice)).toBe(false)
  for (let i = 19; i < 30; i++) await c.ask('m' + i)
  expect(c.trimmed).toBe(true)
  const notices = c.messages.filter((m) => m.notice)
  expect(notices).toHaveLength(1)
  expect(notices[0].content).toBe(TRIM_NOTICE)
  expect(TRIM_NOTICE).toBe('Conversa longa: as primeiras mensagens não estão mais sendo enviadas. Se o caso mudou, use Novo caso.')
  for (const p of sent) expect(p.some((m: any) => m.content === TRIM_NOTICE)).toBe(false)
  c.reset()
  expect(c.trimmed).toBe(false)
})

test('erro com mensagem própria aparece para o usuário e fica fora do payload', async () => {
  const sent: any[] = []
  let fail = true
  const c = createChat(async (m) => {
    sent.push(m)
    if (fail) throw new UserFacingError('Este e-mail não tem acesso ao assistente.')
    return 'ok'
  })
  await c.ask('a')
  expect(c.messages.at(-1)).toMatchObject({ content: 'Este e-mail não tem acesso ao assistente.', error: true })
  fail = false
  await c.ask('b')
  expect(sent.at(-1).map((m: any) => m.content)).toEqual(['b'])
})
