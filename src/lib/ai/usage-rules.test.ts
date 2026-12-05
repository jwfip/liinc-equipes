import { describe, it, expect } from 'vitest'
import { cooldownLeft, dailyCapReached, brDayStart, shouldFallback, retryDelayMs, summarizeUsage, nearDailyLimit, autoSummaryDue } from './usage-rules'

const now = new Date('2026-12-04T15:00:00Z')

describe('cooldownLeft', () => {
  it('counts the seconds still to wait, rounded up', () => {
    expect(cooldownLeft('2026-12-04T14:59:00.500Z', now, 120)).toBe(61)
  })
  it('is 0 when free or never used', () => {
    expect(cooldownLeft('2026-12-04T14:50:00Z', now, 120)).toBe(0)
    expect(cooldownLeft(null, now, 120)).toBe(0)
  })
})

describe('dailyCapReached', () => {
  it('blocks at the cap', () => {
    expect(dailyCapReached(29, 30)).toBe(false)
    expect(dailyCapReached(30, 30)).toBe(true)
  })
})

describe('brDayStart', () => {
  it('is midnight in Brasília (03:00 UTC)', () => {
    expect(brDayStart(now).toISOString()).toBe('2026-12-04T03:00:00.000Z')
  })
  it('before 03:00 UTC still belongs to the previous Brazilian day', () => {
    expect(brDayStart(new Date('2026-12-04T02:30:00Z')).toISOString()).toBe('2026-12-03T03:00:00.000Z')
  })
})

describe('shouldFallback', () => {
  it('falls back on rate limit and server errors only', () => {
    expect(shouldFallback(429)).toBe(true)
    expect(shouldFallback(503)).toBe(true)
    expect(shouldFallback(400)).toBe(false)
    expect(shouldFallback(413)).toBe(false)
  })
})

describe('retryDelayMs', () => {
  it('uses retry-after seconds, capped', () => {
    expect(retryDelayMs('3', 20000)).toBe(3000)
    expect(retryDelayMs('90', 20000)).toBe(20000)
  })
  it('waits the cap when the header is missing or invalid', () => {
    expect(retryDelayMs(null, 20000)).toBe(20000)
    expect(retryDelayMs('amanhã', 20000)).toBe(20000)
  })
})

describe('summarizeUsage', () => {
  const day = new Date('2026-12-04T03:00:00Z')
  const row = (o: object) => ({ createdAt: '2026-12-04T12:00:00Z', kind: 'summary', model: 'openai/gpt-oss-20b', ok: true, status: 200,
    tokens: 100, remainingRequests: 900, limitRequests: 1000, remainingTokens: 7000, ...o })
  it('counts today by kind, failures, fallbacks and tokens; latest limits per model', () => {
    const s = summarizeUsage([
      row({}), row({ kind: 'matching', tokens: 50 }), row({ ok: false, status: 429, tokens: null }),
      row({ model: 'openai/gpt-oss-120b', fallback: true, createdAt: '2026-12-04T13:00:00Z', remainingRequests: 990 }),
      row({ createdAt: '2026-12-03T12:00:00Z' }),
    ], day)
    expect(s.byKind).toEqual({ summary: 3, matching: 1 })
    expect(s.failures).toBe(1)
    expect(s.fallbacks).toBe(1)
    expect(s.tokens).toBe(250)
    expect(s.latestByModel['openai/gpt-oss-120b'].remainingRequests).toBe(990)
  })
})

describe('nearDailyLimit', () => {
  it('warns below 20% of the daily limit', () => {
    expect(nearDailyLimit(199, 1000)).toBe(true)
    expect(nearDailyLimit(200, 1000)).toBe(false)
    expect(nearDailyLimit(null, 1000)).toBe(false)
  })
})

describe('autoSummaryDue', () => {
  it('generates when there is no summary yet', () => {
    expect(autoSummaryDue(null, now)).toBe(true)
  })
  it('waits 10 minutes after the last summary of that team and type', () => {
    expect(autoSummaryDue('2026-12-04T14:52:00Z', now)).toBe(false)
    expect(autoSummaryDue('2026-12-04T14:50:00Z', now)).toBe(true)
  })
})
