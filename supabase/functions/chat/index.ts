// Wiring Deno-only (Deno.serve / Deno.env). Não é importado pelos testes; excluído do tsc.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createClaudeClient } from './claude.ts'
import { handle } from './handler.ts'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!)
const callClaude = createClaudeClient(Deno.env.get('ANTHROPIC_API_KEY')!)
const allowedEmails = (Deno.env.get('ALLOWED_EMAILS') ?? '')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
const model = Deno.env.get('CLAUDE_MODEL') || 'claude-sonnet-5-5'

Deno.serve((req) =>
  handle(req, {
    async verifyUser(jwt) {
      const { data, error } = await supabase.auth.getUser(jwt)
      return error || !data.user?.email ? null : { email: data.user.email }
    },
    callClaude,
    allowedEmails,
    model,
  }),
)
