'use client'

import { useState, useTransition } from 'react'
import { resetPassword } from '@/actions/admin'
import TempPasswordNotice from './TempPasswordNotice'

/** Redefinir a senha: o admin digita uma senha ou deixa em branco para gerar uma fácil. Sem troca obrigatória. */
export default function ResetPasswordButton({ mentorId, name }: { mentorId: string; name: string }) {
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [secret, setSecret] = useState<{ subject: string; value: string } | null>(null)

  function save() {
    setError(null); setSecret(null)
    startTransition(async () => {
      const r = await resetPassword(mentorId, typed).catch(() => ({ ok: false as const, error: 'Erro inesperado. Tente novamente.' }))
      if (r.ok && r.secret) { setSecret({ subject: r.subject ?? '', value: r.secret }); setOpen(false); setTyped('') }
      else if (!r.ok) setError(r.error)
    })
  }

  return (
    <div className="flex flex-col items-stretch sm:items-end gap-1 w-full sm:w-auto">
      {!open ? (
        <button type="button" className="btn-secondary btn-sm" onClick={() => { setOpen(true); setSecret(null) }}>Redefinir senha</button>
      ) : (
        <div className="flex flex-col gap-2 w-full sm:w-64">
          <label className="label mb-0" htmlFor={`pw-${mentorId}`}>Nova senha de {name}</label>
          <input id={`pw-${mentorId}`} type="text" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off"
            autoCapitalize="none" placeholder="Em branco: gerar uma fácil" className="input" />
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={isPending} className="btn-primary btn-sm flex-1">{isPending ? 'Salvando…' : 'Salvar senha'}</button>
            <button type="button" onClick={() => { setOpen(false); setError(null) }} className="btn-secondary btn-sm">Cancelar</button>
          </div>
        </div>
      )}
      {error && <span role="alert" className="text-[11px] font-semibold text-red-600">{error}</span>}
      {secret && <TempPasswordNotice username={secret.subject} password={secret.value} />}
    </div>
  )
}
