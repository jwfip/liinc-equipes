'use server'

import { db } from '@/db'
import { teams, mentors, blocks, users, loginAttempts, eventSteps, teamStepChanges, events } from '@/schema'
import { and, eq, ne } from 'drizzle-orm'
import { requireAdmin } from '@/lib/guards'
import { revalidatePath } from 'next/cache'
import { toActionError, type ActionResult } from '@/lib/action-result'
import { chooseNewPassword, hashPassword } from '@/lib/password'
import { readMentorProfile } from '@/lib/mentor-profile'
import { readTeamFields } from '@/lib/team-fields'
import { setActiveBlock } from '@/lib/block-writes'
import { blockInEventError } from '@/lib/blocks'

// ── Teams ────────────────────────────────────────────────────

function revalidateEventPages(eventId: number) {
  revalidatePath(`/admin/eventos/${eventId}`, 'layout')
  revalidatePath('/painel')
  revalidatePath('/mentoria')
  revalidatePath('/acompanhamento')
}

export async function createTeam(eventId: number, fd: FormData): Promise<ActionResult> {
  try {
    await requireAdmin()
    const { number, name } = readTeamFields(fd)
    const dup = await db.query.teams.findFirst({ where: and(eq(teams.eventId, eventId), eq(teams.number, number)) })
    if (dup) return { ok: false, error: `Já existe a equipe nº ${number} neste evento.` }
    await db.insert(teams).values({ eventId, number, name })
    revalidateEventPages(eventId)
    return { ok: true, message: `Equipe ${number} — ${name} cadastrada.` }
  } catch (err) {
    return toActionError(err)
  }
}

/** Corrige número e nome da equipe. Registros, resumos e projeto continuam ligados a ela (pelo id). */
export async function updateTeam(id: string, fd: FormData): Promise<ActionResult> {
  try {
    await requireAdmin()
    const { number, name } = readTeamFields(fd)
    const team = await db.query.teams.findFirst({ where: eq(teams.id, id) })
    if (!team) return { ok: false, error: 'Equipe não encontrada.' }
    const dup = await db.query.teams.findFirst({ where: and(eq(teams.eventId, team.eventId), eq(teams.number, number), ne(teams.id, id)) })
    if (dup) return { ok: false, error: `Já existe a equipe nº ${number} neste evento.` }
    await db.update(teams).set({ number, name }).where(eq(teams.id, id))
    revalidateEventPages(team.eventId)
    return { ok: true, message: `Equipe ${number} — ${name} atualizada.` }
  } catch (err) {
    return toActionError(err)
  }
}

export async function toggleTeam(id: string, active: boolean): Promise<ActionResult> {
  try {
    await requireAdmin()
    const [t] = await db.update(teams).set({ active }).where(eq(teams.id, id)).returning({ eventId: teams.eventId })
    if (t) revalidateEventPages(t.eventId)
    return { ok: true }
  } catch (err) {
    return toActionError(err)
  }
}

// ── Mentors ──────────────────────────────────────────────────

export async function createMentor(fd: FormData): Promise<ActionResult> {
  try {
    await requireAdmin()
    const name     = String(fd.get('name') ?? '').trim()
    const username = String(fd.get('username') ?? '').toLowerCase().trim()
    if (!name || !username) return { ok: false, error: 'Preencha nome e usuário.' }
    const chosen = chooseNewPassword(String(fd.get('password') ?? ''), username)
    if ('error' in chosen) return { ok: false, error: chosen.error }

    const existing = await db.query.mentors.findFirst({ where: eq(mentors.email, username) })
    if (existing) return { ok: false, error: 'Já existe um mentor com esse usuário.' }

    const passwordHash = await hashPassword(chosen.password)
    await db.insert(mentors).values({ name, email: username })
    // Cria o usuário de login; se já existir (ex.: admin), apenas define a senha. Sem troca obrigatória.
    await db.insert(users)
      .values({ id: crypto.randomUUID(), name, email: username, role: 'mentor', passwordHash, mustChangePassword: false })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, mustChangePassword: false } })
    revalidatePath('/admin/mentores')
    return { ok: true, message: `Mentor ${name} cadastrado.`, secret: chosen.password, subject: username }
  } catch (err) {
    return toActionError(err)
  }
}

/** Nome e perfil (área de atuação, experiência) da pessoa. O perfil só é mostrado a facilitadores e admin. */
export async function updateMentor(id: string, fd: FormData): Promise<ActionResult> {
  try {
    await requireAdmin()
    const profile = readMentorProfile(fd)
    const mentor = await db.query.mentors.findFirst({ where: eq(mentors.id, id) })
    if (!mentor) return { ok: false, error: 'Mentor não encontrado.' }
    await db.batch([
      db.update(mentors).set(profile).where(eq(mentors.id, id)),
      db.update(users).set({ name: profile.name }).where(eq(users.email, mentor.email)),
    ])
    revalidatePath('/admin/mentores')
    return { ok: true, message: `Perfil de ${profile.name} atualizado.` }
  } catch (err) {
    return toActionError(err)
  }
}

export async function resetPassword(mentorId: string, typed = ''): Promise<ActionResult> {
  try {
    await requireAdmin()
    const mentor = await db.query.mentors.findFirst({ where: eq(mentors.id, mentorId) })
    if (!mentor) return { ok: false, error: 'Mentor não encontrado.' }

    const chosen = chooseNewPassword(typed, mentor.email)
    if ('error' in chosen) return { ok: false, error: chosen.error }
    const passwordHash = await hashPassword(chosen.password)
    await db.insert(users)
      .values({ id: crypto.randomUUID(), name: mentor.name, email: mentor.email, role: 'mentor', passwordHash, mustChangePassword: false })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, mustChangePassword: false } })
    await db.delete(loginAttempts).where(eq(loginAttempts.username, mentor.email))
    revalidatePath('/admin/mentores')
    return { ok: true, message: 'Senha redefinida.', secret: chosen.password, subject: mentor.email }
  } catch (err) {
    return toActionError(err)
  }
}

export async function toggleMentor(id: string, active: boolean): Promise<ActionResult> {
  try {
    await requireAdmin()
    await db.update(mentors).set({ active }).where(eq(mentors.id, id))
    revalidatePath('/admin/mentores')
    return { ok: true }
  } catch (err) {
    return toActionError(err)
  }
}

// ── Blocks ───────────────────────────────────────────────────

export async function createBlock(eventId: number, fd: FormData): Promise<ActionResult> {
  try {
    await requireAdmin()
    const label = String(fd.get('label') ?? '').trim()
    const date  = String(fd.get('date') ?? '').trim()
    if (!label || !date) return { ok: false, error: 'Informe nome e data do bloco.' }
    await db.insert(blocks).values({ eventId, label, date, active: false })
    revalidateEventPages(eventId)
    return { ok: true, message: `${label} criado.` }
  } catch (err) {
    return toActionError(err)
  }
}

/**
 * Ativa um bloco e desativa os demais do mesmo evento. Usa db.batch (transação não interativa
 * no neon-http): o índice único parcial é checado linha a linha, então desativar e ativar
 * num único UPDATE falharia.
 */
export async function activateBlock(eventId: number, id: number): Promise<ActionResult> {
  try {
    await requireAdmin()
    const block = await db.query.blocks.findFirst({ where: eq(blocks.id, id) })
    const error = blockInEventError(block, eventId)
    if (error) return { ok: false, error }
    await setActiveBlock(eventId, id)
    revalidateEventPages(eventId)
    return { ok: true }
  } catch (err) {
    return toActionError(err)
  }
}

export async function deactivateBlock(eventId: number, id: number): Promise<ActionResult> {
  try {
    await requireAdmin()
    const block = await db.query.blocks.findFirst({ where: and(eq(blocks.id, id), eq(blocks.eventId, eventId)) })
    if (block?.active) await setActiveBlock(eventId, null)
    revalidateEventPages(eventId)
    return { ok: true }
  } catch (err) {
    return toActionError(err)
  }
}

// ── Ajuste de etapa pela organização ─────────────────────────

export async function adjustTeamStep(teamId: string, stepId: number): Promise<ActionResult> {
  try {
    const session = await requireAdmin()
    const team = await db.query.teams.findFirst({ where: eq(teams.id, teamId) })
    if (!team) return { ok: false, error: 'Equipe não encontrada.' }
    if (!team.active) return { ok: false, error: 'Equipe inativa.' }
    const event = await db.query.events.findFirst({ where: eq(events.id, team.eventId) })
    if (!event?.active) return { ok: false, error: 'Evento encerrado.' }
    const step = await db.query.eventSteps.findFirst({
      where: and(eq(eventSteps.id, stepId), eq(eventSteps.eventId, team.eventId)),
    })
    if (!step) return { ok: false, error: 'Etapa inválida para este evento.' }
    await db.insert(teamStepChanges).values({
      eventId: team.eventId, teamId, stepId, changedBy: session.user.id,
    })
    revalidatePath('/painel')
    return { ok: true, message: `Etapa ajustada para ${step.label}.` }
  } catch (err) {
    return toActionError(err)
  }
}
