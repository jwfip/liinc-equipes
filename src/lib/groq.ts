import 'server-only'
import { logAiUsage, type AiCallContext } from '@/lib/ai/usage-log'
import { shouldFallback } from '@/lib/ai/usage-rules'


const BASE = 'https://api.groq.com/openai/v1'
const TIMEOUT_MS = 20_000

export const SUMMARY_MODEL    = () => process.env.GROQ_SUMMARY_MODEL || 'openai/gpt-oss-20b'
export const TRANSCRIBE_MODEL = () => process.env.GROQ_TRANSCRIBE_MODEL || 'whisper-large-v3-turbo'
export const groqConfigured   = () => !!process.env.GROQ_API_KEY
export const FALLBACK_MODEL            = () => process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-120b'
export const TRANSCRIBE_FALLBACK_MODEL = () => process.env.GROQ_TRANSCRIBE_FALLBACK_MODEL || 'whisper-large-v3'

export class GroqError extends Error {
  /** retryAfter: valor do cabeçalho retry-after da última resposta (segundos), se veio. */
  constructor(public status: number, message: string, public retryAfter: string | null = null) { super(message) }
}

function headers(): Record<string, string> {
  const key = process.env.GROQ_API_KEY
  if (!key) throw new GroqError(0, 'IA não configurada.')
  return { Authorization: `Bearer ${key}` }
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

/**
 * Faz a chamada no modelo principal e, em limite (429) ou erro do servidor (5xx), uma vez no reserva.
 * Toda tentativa fica registrada em ai_usage (base dos limites e do painel "Uso de IA").
 */
async function withFallback<T>(
  ctx: AiCallContext, models: [string, string], attempt: (model: string) => Promise<Response>, read: (res: Response) => Promise<{ value: T; tokens: number | null }>,
): Promise<T> {
  let last: GroqError | null = null
  for (let i = 0; i < models.length; i++) {
    const model = models[i]
    if (i > 0 && (!last || !shouldFallback(last.status) || models[1] === models[0])) break
    let res: Response
    try {
      res = await attempt(model)
    } catch {
      await logAiUsage(ctx, { model, ok: false, status: null, fallback: i > 0 })
      last = new GroqError(0, 'A IA não respondeu a tempo.')
      continue
    }
    if (!res.ok) {
      await logAiUsage(ctx, { model, ok: false, status: res.status, fallback: i > 0, headers: res.headers })
      last = new GroqError(res.status, `Falha na IA (${res.status}).`, res.headers.get('retry-after'))
      continue
    }
    const { value, tokens } = await read(res)
    await logAiUsage(ctx, { model, ok: true, status: res.status, fallback: i > 0, tokens, headers: res.headers })
    return value
  }
  throw last ?? new GroqError(0, 'Falha na IA.')
}

export async function chat(opts: { messages: ChatMessage[]; json?: boolean; maxTokens?: number; model?: string; ctx: AiCallContext }): Promise<string> {
  const primary = opts.model ?? SUMMARY_MODEL()
  return withFallback(opts.ctx, [primary, FALLBACK_MODEL()], model => fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model,
      messages: opts.messages,
      max_completion_tokens: opts.maxTokens ?? 600,
      temperature: 0.3,
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    }),
  }), async res => {
    const data = await res.json()
    const tokens = Number(data?.usage?.total_tokens)
    return { value: String(data?.choices?.[0]?.message?.content ?? ''), tokens: Number.isFinite(tokens) ? tokens : null }
  })
}

export async function transcribe(file: Blob, filename: string, ctx: AiCallContext): Promise<string> {
  return withFallback(ctx, [TRANSCRIBE_MODEL(), TRANSCRIBE_FALLBACK_MODEL()], model => {
    const fd = new FormData()
    fd.set('file', file, filename)
    fd.set('model', model)
    fd.set('language', 'pt')
    fd.set('response_format', 'json')
    return fetch(`${BASE}/audio/transcriptions`, { method: 'POST', headers: headers(), body: fd, signal: AbortSignal.timeout(TIMEOUT_MS * 2) })
  }, async res => {
    const data = await res.json()
    return { value: String(data?.text ?? '').trim(), tokens: null }
  })
}
