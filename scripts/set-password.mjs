// Define uma senha para um usuário (ex.: o primeiro admin), no formato fácil palavra-NNNN.
// Uso: npm run set-password -- <usuario>
// Lê DATABASE_URL de .env.local. Sem troca obrigatória: a pessoa já entra com essa senha.
import { config } from 'dotenv'
import { neon } from '@neondatabase/serverless'
import bcrypt from 'bcryptjs'
import { webcrypto } from 'node:crypto'

config({ path: '.env.local' })

const WORDS = ['laranja', 'janela', 'cadeira', 'caneta', 'girassol', 'montanha', 'cometa', 'floresta', 'pipoca', 'tambor', 'abacaxi', 'banana', 'tomate', 'coruja', 'pinguim', 'foguete', 'planeta', 'estrela', 'veleiro', 'goiaba']
function easyPassword() {
  const [w, n] = webcrypto.getRandomValues(new Uint32Array(2))
  return `${WORDS[w % WORDS.length]}-${String(n % 10000).padStart(4, '0')}`
}

const username = String(process.argv[2] ?? '').trim().toLowerCase()
if (!username) { console.error('Uso: npm run set-password -- <usuario>'); process.exit(1) }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL não definida (.env.local).'); process.exit(1) }

const sql = neon(process.env.DATABASE_URL)
const password = easyPassword()
const hash = await bcrypt.hash(password, 10)
const rows = await sql`UPDATE users SET password_hash = ${hash}, must_change_password = false WHERE email = ${username} RETURNING email`
if (rows.length === 0) { console.error(`Usuário "${username}" não encontrado na tabela users.`); process.exit(1) }
await sql`DELETE FROM login_attempts WHERE username = ${username}`

console.log(`Senha de ${username}: ${password}`)
console.log('A pessoa já entra com ela e pode trocar em Configurações.')
