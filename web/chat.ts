export type Msg = { role: 'user' | 'assistant'; content: string }
export const MAX_MESSAGES = 40
export const ERROR_TEXT = 'Sem conexão ou erro no servidor. Tente de novo.'

// Últimas 40 mensagens; a primeira enviada precisa ser 'user'.
function trim(msgs: Msg[]): Msg[] {
  let out = msgs.slice(-MAX_MESSAGES)
  while (out.length && out[0].role !== 'user') out = out.slice(1)
  return out
}

export function createChat(send: (msgs: Msg[]) => Promise<string>) {
  const state = {
    messages: [] as Msg[],
    async ask(text: string): Promise<void> {
      state.messages.push({ role: 'user', content: text })
      try {
        const reply = await send(trim(state.messages))
        state.messages.push({ role: 'assistant', content: reply })
      } catch {
        state.messages.push({ role: 'assistant', content: ERROR_TEXT })
      }
    },
    reset(): void { state.messages.length = 0 },
  }
  return state
}
