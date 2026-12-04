import 'server-only'
import { db } from '@/db'
import { aiUsage } from '@/schema'

export type AiCallKind = 'summary' | 'summary_manual' | 'extraction' | 'transcription' | 'matching' | 'final'
export type AiCallContext = { kind: AiCallKind; eventId?: number | null; teamId?: string | null; mentorId?: string | null }

const num = (h: Headers, name: string) => {
  const v = Number(h.get(name))
  return h.get(name) !== null && Number.isFinite(v) ? Math.round(v) : null
}

/** Registra uma chamada à IA. Nunca lança: falha no registro não pode derrubar a chamada. */
export async function logAiUsage(ctx: AiCallContext, call: {
  model: string; ok: boolean; status: number | null; fallback: boolean; tokens?: number | null; headers?: Headers | null
}): Promise<void> {
  try {
    const h = call.headers
    await db.insert(aiUsage).values({
      eventId: ctx.eventId ?? null, teamId: ctx.teamId ?? null, mentorId: ctx.mentorId ?? null, kind: ctx.kind,
      model: call.model, ok: call.ok, status: call.status, fallback: call.fallback, tokens: call.tokens ?? null,
      remainingRequests: h ? num(h, 'x-ratelimit-remaining-requests') : null,
      limitRequests:     h ? num(h, 'x-ratelimit-limit-requests') : null,
      remainingTokens:   h ? num(h, 'x-ratelimit-remaining-tokens') : null,
      limitTokens:       h ? num(h, 'x-ratelimit-limit-tokens') : null,
    })
  } catch (err) {
    console.error('logAiUsage', err)
  }
}
