import { createClient, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js'
import { UserFacingError } from './chat.ts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const fnName = (import.meta.env.VITE_FUNCTION_NAME as string | undefined) || 'chat'

export const configOk = Boolean(url && key)
export const supabase: SupabaseClient | null = configOk ? createClient(url!, key!, {
      // Chave própria: outros sites em paulosergio4.github.io usam o mesmo projeto Supabase
      // e não podem compartilhar a sessão com o assistente.
      auth: { storageKey: 'assistente-doses-auth' },
    }) : null

export async function getSession() {
  const { data } = await supabase!.auth.getSession()
  return data.session
}

export function onAuthChange(cb: (signedIn: boolean) => void) {
  supabase!.auth.onAuthStateChange((_e, s) => cb(Boolean(s)))
}

export async function sendMagicLink(email: string): Promise<string | null> {
  const { error } = await supabase!.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.href.split('#')[0], shouldCreateUser: false },
  })
  return error ? error.message : null
}

export async function signOut() { await supabase!.auth.signOut() }

export async function sendToAgent(messages: { role: string; content: string }[]): Promise<string> {
  const { data, error } = await supabase!.functions.invoke(fnName, { body: { messages } })
  if (error) {
    const status = error instanceof FunctionsHttpError ? (error.context as Response | undefined)?.status : undefined
    if (status === 403) throw new UserFacingError('Este e-mail não tem acesso ao assistente. Clique em Sair e entre com o e-mail autorizado.')
    if (status === 401) throw new UserFacingError('Sessão expirada. Clique em Sair e entre de novo.')
    throw error
  }
  if (!data || typeof data.reply !== 'string') throw new Error('resposta inválida')
  return data.reply
}
