export type ContentBlock = { type: string; text?: string; id?: string; name?: string; input?: unknown }

export type ClaudeResponse = { stop_reason: string; content: ContentBlock[] }

export function createClaudeClient(apiKey: string): (body: unknown) => Promise<ClaudeResponse> {
  return async (body) => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`Anthropic API status ${res.status}`)
    return (await res.json()) as ClaudeResponse
  }
}
