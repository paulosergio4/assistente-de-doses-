export type Msg = { role: 'user' | 'assistant'; content: string; error?: boolean }
export type WireMsg = { role: 'user' | 'assistant'; content: string }
export const MAX_MESSAGES = 40
export const MAX_CHARS = 19_000 // backend rejeita > 20 000
export const ERROR_TEXT = 'Sem conexão ou erro no servidor. Tente de novo.'
export const TOO_LONG_TEXT = 'Mensagem muito longa. Encurte e tente de novo.'

// Monta o payload: ignora trocas que falharam (mensagem do usuário + erro),
// limita a 40 mensagens e 19 000 caracteres, começando sempre em 'user'.
function payload(msgs: Msg[]): WireMsg[] {
  const ok: WireMsg[] = []
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]
    if (m.error) continue
    if (m.role === 'user' && msgs[i + 1]?.error) continue
    ok.push({ role: m.role, content: m.content })
  }
  let out = ok.slice(-MAX_MESSAGES)
  const chars = (a: WireMsg[]) => a.reduce((n, m) => n + m.content.length, 0)
  while (out.length && (out[0].role !== 'user' || chars(out) > MAX_CHARS)) out = out.slice(1)
  return out
}

export function createChat(send: (msgs: WireMsg[]) => Promise<string>) {
  let generation = 0
  const state = {
    messages: [] as Msg[],
    async ask(text: string): Promise<void> {
      const gen = generation
      state.messages.push({ role: 'user', content: text })
      if (text.length > MAX_CHARS) {
        state.messages.push({ role: 'assistant', content: TOO_LONG_TEXT, error: true })
        return
      }
      let reply: Msg
      try {
        reply = { role: 'assistant', content: await send(payload(state.messages)) }
      } catch {
        reply = { role: 'assistant', content: ERROR_TEXT, error: true }
      }
      if (gen !== generation) return // caso foi reiniciado enquanto esperava
      state.messages.push(reply)
    },
    reset(): void { generation++; state.messages.length = 0 },
  }
  return state
}
