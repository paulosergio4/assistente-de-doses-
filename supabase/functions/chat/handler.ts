import { TOOLS, runTool } from '../_shared/core/tools.ts'
import { SYSTEM_PROMPT } from './prompt.ts'
import type { ClaudeResponse } from './claude.ts'

export type Deps = {
  verifyUser(jwt: string): Promise<{ email: string } | null>
  callClaude(body: unknown): Promise<ClaudeResponse>
  allowedEmails: string[]
  model: string
}

const MAX_ROUNDS = 8
const MAX_MESSAGES = 40
const MAX_CHARS = 20_000

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Access-Control-Allow-Origin': '*', 'content-type': 'application/json' },
  })

type Msg = { role: 'user' | 'assistant'; content: string }

function parseMessages(body: unknown): Msg[] | string {
  const msgs = (body as { messages?: unknown } | null)?.messages
  if (!Array.isArray(msgs) || msgs.length === 0) return 'messages deve ser uma lista não vazia'
  if (msgs.length > MAX_MESSAGES) return 'mensagens demais'
  let total = 0
  for (const m of msgs) {
    if (!m || typeof m !== 'object') return 'mensagem inválida'
    const { role, content } = m as { role?: unknown; content?: unknown }
    if (role !== 'user' && role !== 'assistant') return 'role inválido'
    if (typeof content !== 'string') return 'content deve ser texto'
    total += content.length
  }
  if (total > MAX_CHARS) return 'texto grande demais'
  if ((msgs[msgs.length - 1] as Msg).role !== 'user') return 'a última mensagem deve ser do usuário'
  return msgs.map((m) => ({ role: (m as Msg).role, content: (m as Msg).content }))
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'Método não permitido' })

  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')
  if (!m) return json(401, { error: 'Não autenticado' })
  let user: { email: string } | null = null
  try { user = await deps.verifyUser(m[1].trim()) } catch { user = null }
  if (!user?.email) return json(401, { error: 'Não autenticado' })
  const allowed = deps.allowedEmails.map((e) => e.trim().toLowerCase())
  if (!allowed.includes(user.email.trim().toLowerCase())) return json(403, { error: 'Acesso não permitido' })

  let body: unknown
  try { body = await req.json() } catch { return json(400, { error: 'JSON inválido' }) }
  const parsed = parseMessages(body)
  if (typeof parsed === 'string') return json(400, { error: parsed })

  const messages: { role: string; content: unknown }[] = [...parsed]
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const resp = await deps.callClaude({
        model: deps.model, max_tokens: 2048, system: SYSTEM_PROMPT, tools: TOOLS, messages,
      })
      const toolUses = resp.content.filter((b) => b.type === 'tool_use')
      if (resp.stop_reason !== 'tool_use' || toolUses.length === 0) {
        let reply = resp.content
          .filter((b) => b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text as string).join('')
        if (!reply.trim()) reply = 'Não consegui montar a resposta. Pode reformular o pedido?'
        else if (resp.stop_reason === 'max_tokens') reply += '\n\n⚠️ Resposta cortada. Peça de novo.'
        return json(200, { reply })
      }
      const results = toolUses.map((b) => {
        const r = runTool(String(b.name), b.input)
        return { type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(r), ...(r.ok ? {} : { is_error: true }) }
      })
      messages.push({ role: 'assistant', content: resp.content }, { role: 'user', content: results })
    }
    return json(200, { reply: 'Não consegui terminar essa conta. Pode reformular o pedido, com menos etapas de uma vez?' })
  } catch {
    return json(502, { error: 'Falha ao falar com a IA. Tente de novo.' })
  }
}
