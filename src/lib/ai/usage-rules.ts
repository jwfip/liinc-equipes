/** Regras puras de uso da IA: intervalos, teto diário, modelo reserva e o resumo do painel "Uso de IA". */

type Stamp = Date | string | null | undefined
const ms = (d: Stamp) => (d ? new Date(d).getTime() : 0)

export const SUMMARY_COOLDOWN_S = 120
export const MATCHING_COOLDOWN_S = 300
export const AUDIO_DAILY_CAP = 30
export const RETRY_MAX_MS = 20_000

/** Segundos que ainda faltam para poder repetir (arredondado para cima); 0 se já pode. */
export function cooldownLeft(lastAt: Stamp, now: Date, seconds: number): number {
  if (!lastAt) return 0
  return Math.max(0, Math.ceil((ms(lastAt) + seconds * 1000 - now.getTime()) / 1000))
}

export function dailyCapReached(count: number, cap: number): boolean {
  return count >= cap
}

/** 00:00 de hoje no horário de Brasília (UTC−3, sem horário de verão), em UTC. */
export function brDayStart(now: Date): Date {
  const br = new Date(now.getTime() - 3 * 3600_000)
  return new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), 3))
}

/** Limite (429) ou erro do servidor (5xx): vale tentar o modelo reserva. */
export function shouldFallback(status: number): boolean {
  return status === 429 || status >= 500
}

/** Espera antes de tentar de novo, pelo cabeçalho retry-after (segundos), limitada a `maxMs`. */
export function retryDelayMs(header: string | null, maxMs: number): number {
  const s = header === null ? NaN : Number(header)
  return Number.isFinite(s) && s >= 0 ? Math.min(s * 1000, maxMs) : maxMs
}

export type UsageRow = {
  createdAt: Stamp; kind: string; model: string; ok: boolean; status: number | null; fallback?: boolean
  tokens: number | null; remainingRequests: number | null; limitRequests: number | null; remainingTokens: number | null
}
export type ModelLimits = { remainingRequests: number | null; limitRequests: number | null; remainingTokens: number | null; at: string }

/** Totais do dia (a partir de `dayStart`) e a leitura de limite mais recente de cada modelo. */
export function summarizeUsage(rows: UsageRow[], dayStart: Date) {
  const today = rows.filter(r => ms(r.createdAt) >= dayStart.getTime())
  const byKind: Record<string, number> = {}
  const latestByModel: Record<string, ModelLimits> = {}
  let failures = 0, fallbacks = 0, tokens = 0
  for (const r of today) {
    byKind[r.kind] = (byKind[r.kind] ?? 0) + 1
    if (!r.ok) failures++
    if (r.fallback) fallbacks++
    tokens += r.tokens ?? 0
    const prev = latestByModel[r.model]
    if (r.remainingRequests !== null && (!prev || ms(r.createdAt) > ms(prev.at))) {
      latestByModel[r.model] = {
        remainingRequests: r.remainingRequests, limitRequests: r.limitRequests, remainingTokens: r.remainingTokens,
        at: new Date(ms(r.createdAt)).toISOString(),
      }
    }
  }
  return { byKind, failures, fallbacks, tokens, latestByModel }
}

/** Aviso quando resta menos de 20% do limite diário de chamadas. */
export function nearDailyLimit(remaining: number | null, limit: number | null): boolean {
  return remaining !== null && !!limit && remaining < limit * 0.2
}

/** Resumo automático: no máximo um a cada 10 min por equipe e tipo (economiza a cota no pico do fim do bloco). */
export const SUMMARY_AUTO_INTERVAL_S = 600

export function autoSummaryDue(lastSummaryAt: Stamp, now: Date, seconds = SUMMARY_AUTO_INTERVAL_S): boolean {
  return cooldownLeft(lastSummaryAt, now, seconds) === 0
}
