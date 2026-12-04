import { describe, it, expect, vi, beforeEach } from 'vitest'

const logged: { model: string; ok: boolean; fallback: boolean; status: number | null }[] = []
vi.mock('@/lib/ai/usage-log', () => ({
  logAiUsage: vi.fn(async (_ctx: unknown, call: { model: string; ok: boolean; fallback: boolean; status: number | null }) => { logged.push(call) }),
}))

import { chat, GroqError } from './groq'

const ok = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }], usage: { total_tokens: 42 } }), { status: 200 })
const fail = (status: number, retryAfter?: string) => new Response('{}', { status, headers: retryAfter ? { 'retry-after': retryAfter } : {} })
const ctx = { kind: 'summary' as const }
const models = (calls: unknown[][]) => calls.map(c => JSON.parse(String((c[1] as RequestInit).body)).model)

beforeEach(() => {
  logged.length = 0
  process.env.GROQ_API_KEY = 'x'
  delete process.env.GROQ_SUMMARY_MODEL
  delete process.env.GROQ_FALLBACK_MODEL
})

describe('chat with fallback model', () => {
  it('uses the main model when it answers', async () => {
    const f = vi.fn().mockResolvedValueOnce(ok('resumo'))
    vi.stubGlobal('fetch', f)
    expect(await chat({ messages: [], ctx })).toBe('resumo')
    expect(models(f.mock.calls)).toEqual(['openai/gpt-oss-20b'])
    expect(logged).toEqual([expect.objectContaining({ model: 'openai/gpt-oss-20b', ok: true, fallback: false })])
  })
  it('tries the fallback once when the main model hits the limit', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(429)).mockResolvedValueOnce(ok('reserva'))
    vi.stubGlobal('fetch', f)
    expect(await chat({ messages: [], ctx })).toBe('reserva')
    expect(models(f.mock.calls)).toEqual(['openai/gpt-oss-20b', 'openai/gpt-oss-120b'])
    expect(logged.map(l => [l.ok, l.fallback])).toEqual([[false, false], [true, true]])
  })
  it('does not fall back on a bad request', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(400))
    vi.stubGlobal('fetch', f)
    await expect(chat({ messages: [], ctx })).rejects.toMatchObject({ status: 400 })
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('reports the last status and retry-after when both models are limited', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(fail(429)).mockResolvedValueOnce(fail(429, '7')))
    const err = await chat({ messages: [], ctx }).catch(e => e)
    expect(err).toBeInstanceOf(GroqError)
    expect(err).toMatchObject({ status: 429, retryAfter: '7' })
  })
  it('logs a network failure (timeout) without waiting on the fallback too', async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error('timeout'))
    vi.stubGlobal('fetch', f)
    await expect(chat({ messages: [], ctx })).rejects.toMatchObject({ status: 0 })
    expect(f).toHaveBeenCalledTimes(1)
    expect(logged[0]).toMatchObject({ ok: false, status: null })
  })
})
