/** Número e nome da equipe (cadastro e edição pelo admin). Lança com mensagem legível. */
export function readTeamFields(fd: FormData): { number: number; name: string } {
  const raw = String(fd.get('number') ?? '').trim()
  const number = /^\d+$/.test(raw) ? parseInt(raw, 10) : NaN
  const name = String(fd.get('name') ?? '').trim()
  if (!Number.isInteger(number) || number < 1 || !name) throw new Error('Informe número e nome da equipe.')
  return { number, name }
}
