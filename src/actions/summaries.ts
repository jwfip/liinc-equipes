'use server'

import { and, desc, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { aiUsage, teams } from '@/schema'
import { canRefreshSummary } from '@/lib/participation'
import { cooldownLeft, SUMMARY_COOLDOWN_S } from '@/lib/ai/usage-rules'
import { requireActiveSession } from '@/lib/guards'
import { getEventContext } from '@/lib/event-context'
import { generateTeamSummary, type SummaryKind } from '@/lib/ai/team-summary'
import { toActionError, type ActionResult } from '@/lib/action-result'

/** Botão "Gerar/Atualizar resumo": facilitador do evento da equipe ou admin, com intervalo mínimo por equipe. */
export async function refreshTeamSummary(teamId: string, kind: SummaryKind): Promise<ActionResult> {
  try {
    if (kind !== 'mentoring' && kind !== 'specialist') return { ok: false, error: 'Tipo inválido.' }
    await requireActiveSession()
    const team = await db.query.teams.findFirst({ where: eq(teams.id, teamId) })
    if (!team) return { ok: false, error: 'Equipe não encontrada.' }
    const ctx = await getEventContext()
    // Só facilitador do evento da equipe ou admin (o resumo automático já roda a cada registro).
    if (!canRefreshSummary(ctx) || (!ctx.isAdmin && ctx.event?.id !== team.eventId)) return { ok: false, error: 'Sem permissão.' }

    const last = await db.query.aiUsage.findFirst({
      // Só gerações que deram certo contam: falha não pode bloquear o "Tente de novo".
      where: and(eq(aiUsage.teamId, teamId), eq(aiUsage.kind, 'summary_manual'), eq(aiUsage.ok, true)),
      columns: { createdAt: true }, orderBy: [desc(aiUsage.createdAt)],
    })
    const wait = cooldownLeft(last?.createdAt ?? null, new Date(), SUMMARY_COOLDOWN_S)
    if (wait > 0) return { ok: false, error: `Aguarde ${wait} s para gerar de novo.` }

    const error = await generateTeamSummary(teamId, kind, { manual: true, mentorId: ctx.mentorId })
    if (error) return { ok: false, error }
    revalidatePath('/painel')
    return { ok: true }
  } catch (err) {
    return toActionError(err)
  }
}
