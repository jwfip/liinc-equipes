import { describe, it, expect } from 'vitest'
import { readTeamFields } from './team-fields'

const fd = (v: Record<string, string>) => { const f = new FormData(); for (const [k, x] of Object.entries(v)) f.set(k, x); return f }

describe('readTeamFields', () => {
  it('reads number and trimmed name', () => {
    expect(readTeamFields(fd({ number: '07', name: '  Alvorada ' }))).toEqual({ number: 7, name: 'Alvorada' })
  })
  it('refuses a missing or invalid number, or an empty name', () => {
    const msg = 'Informe número e nome da equipe.'
    expect(() => readTeamFields(fd({ number: '0', name: 'A' }))).toThrow(msg)
    expect(() => readTeamFields(fd({ number: 'x', name: 'A' }))).toThrow(msg)
    expect(() => readTeamFields(fd({ number: '3', name: '   ' }))).toThrow(msg)
  })
})
