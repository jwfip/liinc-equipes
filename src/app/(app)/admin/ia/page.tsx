import Link from 'next/link'
import { desc, gte } from 'drizzle-orm'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { db } from '@/db'
import { aiUsage } from '@/schema'
import { brDayStart, nearDailyLimit, summarizeUsage } from '@/lib/ai/usage-rules'

export const dynamic = 'force-dynamic'

const KIND_LABEL: Record<string, string> = {
  summary: 'Resumos automáticos', summary_manual: 'Resumos gerados à mão', extraction: 'Relatos por áudio (preenchimento)',
  transcription: 'Relatos por áudio (transcrição)', matching: 'Sugestões de mentores', final: 'Pareceres do relatório',
}
const fmtTime = (d: Date | string | null) =>
  d ? new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '—'
const n = (v: number) => v.toLocaleString('pt-BR')

/** Uso da IA hoje (horário de Brasília) e a folga do limite do Groq, pela última resposta de cada modelo. Só admin (middleware de /admin). */
export default async function UsoIaPage() {
  const dayStart = brDayStart(new Date())
  const rows = await db.select().from(aiUsage).where(gte(aiUsage.createdAt, dayStart)).orderBy(desc(aiUsage.createdAt))
  const s = summarizeUsage(rows, dayStart)
  const failures = rows.filter(r => !r.ok).slice(0, 20)
  const models = Object.entries(s.latestByModel)
  const total = rows.length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="font-display font-bold text-2xl">Uso de IA</h1>
          <p className="text-slate-500 text-sm mt-1">Hoje (horário de Brasília). Limites lidos nas respostas do Groq.</p>
        </div>
        <Link href="/admin/ia" className="btn-secondary btn-sm"><RefreshCw aria-hidden="true" size={14} />Atualizar</Link>
      </div>

      {models.some(([, m]) => nearDailyLimit(m.remainingRequests, m.limitRequests)) && (
        <div role="alert" className="card border-yellow-300 bg-yellow-50 flex gap-3 items-start">
          <TriangleAlert aria-hidden="true" size={20} className="text-yellow-700 shrink-0 mt-0.5" />
          <p className="text-sm text-yellow-900 font-semibold">
            A IA está perto do limite diário do Groq. Considere o plano pago antes do próximo bloco.
          </p>
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Totais de hoje">
        {([['Chamadas', total], ['Falhas', s.failures], ['Pelo modelo reserva', s.fallbacks], ['Tokens', s.tokens]] as const).map(([label, v]) => (
          <div key={label} className="card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
            <p className="font-display font-bold text-3xl mt-1">{n(v)}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="card" aria-labelledby="ia-tipos">
          <h2 id="ia-tipos" className="font-display font-semibold text-sm text-slate-600 mb-3">Por tipo</h2>
          {total === 0 ? <p className="text-sm text-slate-500">Nenhuma chamada à IA hoje.</p> : (
            <ul className="divide-y divide-slate-100">
              {Object.entries(s.byKind).sort((a, b) => b[1] - a[1]).map(([kind, count]) => (
                <li key={kind} className="flex justify-between py-2 text-sm"><span>{KIND_LABEL[kind] ?? kind}</span><span className="font-bold">{n(count)}</span></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="ia-folga">
          <h2 id="ia-folga" className="font-display font-semibold text-sm text-slate-600 mb-3">Folga do limite (por modelo)</h2>
          {models.length === 0 ? <p className="text-sm text-slate-500">Sem leitura de limite hoje.</p> : (
            <ul className="divide-y divide-slate-100">
              {models.map(([model, m]) => (
                <li key={model} className="py-2 text-sm">
                  <p className="font-semibold text-navy">{model}</p>
                  <p className={nearDailyLimit(m.remainingRequests, m.limitRequests) ? 'text-yellow-800 font-semibold' : 'text-slate-600'}>
                    restam {m.remainingRequests === null ? '—' : n(m.remainingRequests)}{m.limitRequests ? ` de ${n(m.limitRequests)}` : ''} chamadas hoje
                    {m.remainingTokens !== null && <> · {n(m.remainingTokens)} tokens neste minuto</>}
                  </p>
                  <p className="text-xs text-slate-500">leitura às {fmtTime(m.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="ia-falhas">
        <h2 id="ia-falhas" className="font-display font-semibold text-sm text-slate-600 mb-3">Últimas falhas</h2>
        {failures.length === 0 ? <p className="text-sm text-slate-500">Nenhuma falha hoje.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {failures.map(f => (
              <li key={f.id} className="py-2 flex flex-wrap gap-x-3">
                <span className="text-slate-500">{fmtTime(f.createdAt)}</span>
                <span>{KIND_LABEL[f.kind] ?? f.kind}</span>
                <span className="text-slate-500">{f.model}</span>
                <span className="font-semibold text-red-700">{f.status === 429 ? 'limite (429)' : f.status ? `erro ${f.status}` : 'sem resposta'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
