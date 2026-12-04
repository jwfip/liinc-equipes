import bcrypt from 'bcryptjs'

export const MIN_PASSWORD_LENGTH = 8
export const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
const TEMP_PASSWORD_LENGTH = 10

export function validatePassword(password: string, username: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
  if (password.trim().toLowerCase() === username.trim().toLowerCase()) return 'A senha não pode ser igual ao usuário.'
  return null
}

/** Senha temporária sem caracteres ambíguos (0/O, 1/l/I). Usa rejeição para evitar viés de módulo. */
export function generateTempPassword(): string {
  const n = TEMP_PASSWORD_ALPHABET.length
  const limit = 256 - (256 % n)
  let out = ''
  while (out.length < TEMP_PASSWORD_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]
      if (b < limit && out.length < TEMP_PASSWORD_LENGTH) out += TEMP_PASSWORD_ALPHABET[b % n]
    }
  }
  return out
}

export function hashPassword(plain: string, cost = 10): Promise<string> {
  return bcrypt.hash(plain, cost)
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}

/** Palavras comuns, sem acento, de 5 a 8 letras: senha fácil de ditar e digitar no celular. */
const EASY_WORDS = [
  'laranja', 'janela', 'cadeira', 'caneta', 'girassol', 'montanha', 'cometa', 'floresta', 'pipoca', 'tambor',
  'violao', 'abacaxi', 'banana', 'tomate', 'cenoura', 'gaivota', 'golfinho', 'tucano', 'coruja', 'pinguim',
  'esquilo', 'canguru', 'foguete', 'planeta', 'estrela', 'nuvem', 'trovao', 'arco', 'ponte', 'farol',
  'veleiro', 'canoa', 'bambu', 'patins', 'pandeiro', 'sanfona', 'chocalho', 'caju', 'goiaba', 'mangueira',
].filter(w => /^[a-z]{5,8}$/.test(w))

const randomInt = (max: number) => {
  // Sem viés de módulo: descarta valores acima do maior múltiplo de `max`.
  const limit = 2 ** 32 - (2 ** 32 % max)
  const buf = new Uint32Array(1)
  do { crypto.getRandomValues(buf) } while (buf[0] >= limit)
  return buf[0] % max
}

/** Senha fácil, no formato palavra-NNNN (ex.: laranja-4821). */
export function generateEasyPassword(): string {
  return `${EASY_WORDS[randomInt(EASY_WORDS.length)]}-${String(randomInt(10_000)).padStart(4, '0')}`
}

/** Senha digitada pelo admin (validada) ou, se em branco, uma senha fácil gerada. */
export function chooseNewPassword(typed: string, username: string): { password: string } | { error: string } {
  const password = typed.trim()
  if (!password) return { password: generateEasyPassword() }
  const error = validatePassword(password, username)
  return error ? { error } : { password }
}
