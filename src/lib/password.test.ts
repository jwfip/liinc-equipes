import { describe, it, expect } from 'vitest'
import { validatePassword, generateTempPassword, hashPassword, verifyPassword, TEMP_PASSWORD_ALPHABET } from './password'

describe('validatePassword', () => {
  it('requires at least 8 characters', () => {
    expect(validatePassword('1234567', 'ana')).toBe('A senha precisa ter pelo menos 8 caracteres.')
  })
  it('rejects the username as password, ignoring case', () => {
    expect(validatePassword('Ana.Silva', 'ana.silva')).toBe('A senha não pode ser igual ao usuário.')
  })
  it('accepts a valid password', () => {
    expect(validatePassword('boa-senha-1', 'ana')).toBeNull()
  })
})

describe('generateTempPassword', () => {
  it('has 10 characters from the unambiguous alphabet', () => {
    expect(TEMP_PASSWORD_ALPHABET).toBe('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789')
    const p = generateTempPassword()
    expect(p).toHaveLength(10)
    for (const ch of p) expect(TEMP_PASSWORD_ALPHABET).toContain(ch)
  })
  it('is random', () => {
    expect(new Set(Array.from({ length: 50 }, generateTempPassword)).size).toBe(50)
  })
})

describe('hashPassword / verifyPassword', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('x-senha-1', 4)
    expect(hash).not.toContain('x-senha-1')
    expect(await verifyPassword('x-senha-1', hash)).toBe(true)
    expect(await verifyPassword('outra', hash)).toBe(false)
  })
})

import { generateEasyPassword, chooseNewPassword } from './password'

describe('generateEasyPassword', () => {
  it('is a common word plus 4 digits, easy to type on a phone', () => {
    for (let i = 0; i < 50; i++) expect(generateEasyPassword()).toMatch(/^[a-z]{5,8}-\d{4}$/)
  })
  it('passes the password rules', () => {
    expect(validatePassword(generateEasyPassword(), 'joao.silva')).toBeNull()
  })
})

describe('chooseNewPassword', () => {
  it('uses the password the admin typed', () => {
    expect(chooseNewPassword('  maratona2026 ', 'joao')).toEqual({ password: 'maratona2026' })
  })
  it('generates an easy one when left blank', () => {
    expect(chooseNewPassword('', 'joao')).toEqual({ password: expect.stringMatching(/^[a-z]{5,8}-\d{4}$/) })
  })
  it('refuses a typed password that breaks the rules', () => {
    expect(chooseNewPassword('curta', 'joao')).toEqual({ error: expect.stringContaining('8') })
    expect(chooseNewPassword('joao.silva', 'joao.silva')).toEqual({ error: expect.any(String) })
  })
})
