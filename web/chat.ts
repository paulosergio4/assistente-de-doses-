export type Msg = { role: 'user' | 'assistant'; content: string; error?: boolean; notice?: boolean }
export type WireMsg = { role: 'user' | 'assistant'; content: string }
export const MAX_MESSAGES = 40
export const MAX_CHARS = 19_000 // backend rejeita > 20 000
export const ERROR_TEXT = 'Sem conexão ou erro no servidor. Tente de novo.'
export const TOO_LONG_TEXT = 'Mensagem muito longa. Encurte e tente de novo.'
/** Erro com mensagem própria para mostrar ao usuário (ex.: e-mail sem acesso). */
export class UserFacingError extends Error {}

export const TRIM_NOTICE = 'Conversa longa: as primeiras mensagens não estão mais sendo enviadas. Se o caso mudou, use Novo caso.'

// Monta o payload: ignora avisos locais e trocas que falharam (mensagem do usuário + erro),
// limita a 40 mensagens e 19 000 caracteres, começando sempre em 'user'.
// dropped = o corte descartou mensagens antigas.
function payload(msgs: Msg[]): { out: WireMsg[]; dropped: boolean } {
  const real = msgs.filter((m) => !m.notice)
  const ok: WireMsg[] = []
  for (let i = 0; i < real.length; i++) {
    const m = real[i]
    if (m.error) continue
    if (m.role === 'user' && real[i + 1]?.error) continue
    ok.push({ role: m.role, content: m.content })
  }
  let out = ok.slice(-MAX_MESSAGES)
  const chars = (a: WireMsg[]) => a.reduce((n, m) => n + m.content.length, 0)
  while (out.length && (out[0].role !== 'user' || chars(out) > MAX_CHARS)) out = out.slice(1)
  return { out, dropped: out.length < ok.length }
}

export function createChat(send: (msgs: WireMsg[]) => Promise<string>) {
  let generation = 0
  const state = {
    messages: [] as Msg[],
    /** true depois que o corte começou a descartar mensagens antigas (o aviso aparece uma vez por caso). */
    trimmed: false,
    async ask(text: string): Promise<void> {
      const gen = generation
      state.messages.push({ role: 'user', content: text })
      if (text.length > MAX_CHARS) {
        state.messages.push({ role: 'assistant', content: TOO_LONG_TEXT, error: true })
        return
      }
      const { out, dropped } = payload(state.messages)
      let reply: Msg
      try {
        reply = { role: 'assistant', content: await send(out) }
      } catch (e) {
        const content = e instanceof UserFacingError ? e.message : ERROR_TEXT
        reply = { role: 'assistant', content, error: true }
      }
      if (gen !== generation) return // caso foi reiniciado enquanto esperava
      state.messages.push(reply)
      if (dropped && !state.trimmed) {
        state.trimmed = true
        state.messages.push({ role: 'assistant', content: TRIM_NOTICE, notice: true })
      }
    },
    reset(): void { generation++; state.messages.length = 0; state.trimmed = false },
  }
  return state
}
