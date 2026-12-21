import { expect, test } from 'vitest'
import { createChat } from '../web/chat.ts'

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
