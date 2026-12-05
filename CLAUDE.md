# CLAUDE.md — Painel de Acompanhamento de Mentorias
## Plataforma Liinc

---

## Visão geral

Sistema web multi-evento onde mentores e especialistas registram, direto na plataforma, cada sessão com as equipes. O painel atualiza sozinho (polling de 5s).

- **Evento** é a entidade principal: cada evento tem suas **etapas**, **equipes**, **blocos** e **participantes**.
- **Mentores** (pessoas que fazem login) são cadastrados uma vez e escalados por evento com um papel (um por pessoa por evento): **Mentor** (registra **Mentorias**: status, etapa e textos), **Especialista** (registra **Atendimentos**: tema/dúvida, orientação, observações — sem status nem etapa) ou **Facilitador** (conduz o evento: vê o painel, as observações privadas e a tela **Acompanhamento**; não registra).
- Design do facilitador: `docs/superpowers/specs/2026-11-19-facilitador-design.md`.
- Design da v2: `docs/superpowers/specs/2026-11-18-plataforma-v2-design.md`. Planos por fase: `docs/superpowers/plans/`.

**Deploy:** `git push` → Vercel publica.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend + Backend | Next.js 14 (App Router, Server Actions) |
| Banco de dados | Neon (Postgres serverless) via driver `neon-http` |
| ORM | Drizzle ORM |
| Autenticação | NextAuth.js v5 (Credentials com senha individual bcrypt, JWT) |
| Estilo | Tailwind CSS |
| Testes | Vitest (`npm test`) — regras de negócio puras em `src/lib/*.test.ts` |
| Deploy | Vercel |

> `neon-http` **não tem transações interativas**. Para várias escritas atômicas use `db.batch([...])` (ver `activateBlock`).

---

## Estrutura de rotas

```
/                                   → redireciona para /painel (regra em next.config.mjs, com Location: necessário para a prévia do link no WhatsApp)
/login                              → login (usuário + senha)
/conta                              → Configurações (dados da conta e troca de senha)
/conta/senha                        → redireciona para /conta (não há mais troca obrigatória)
/painel                             → dashboard do evento selecionado (requer login)
/mentoria                           → Nova mentoria (Mentor) ou Novo atendimento (Especialista)
/mentoria/edit/[id]                 → edição do próprio registro
/acompanhamento                     → alertas por equipe, sugestão de mentores e controle do bloco ativo (facilitador do evento e admin)
/admin/eventos                      → lista e criação de eventos
/admin/eventos/[id]                 → dados do evento, encerrar/reativar
/admin/eventos/[id]/etapas          → etapas do evento (ordem, renomear, remover se não usada)
/admin/eventos/[id]/equipes         → equipes do evento
/admin/eventos/[id]/blocos          → blocos do evento (1 ativo por evento)
/admin/eventos/[id]/participantes   → escalar mentores (papel Mentor/Especialista), copiar de outro evento
/admin/mentores                     → cadastro global de pessoas (nome e perfil editáveis)
/admin/eventos/[id]/relatorio       → relatório final para a empresa (capa + página por equipe, PDF pela impressão)
/admin/relatorio                    → redireciona para o relatório final do evento selecionado
/admin/ia                           → Uso de IA (chamadas de hoje, falhas, modelo reserva, folga do limite do Groq)
/api/records                        → endpoint do polling (registros, ajustes de etapa, resumos, projetos e blocos do evento selecionado)
/api/transcribe                     → upload do relato por áudio (Groq Whisper + extração)
```

---

## Modelo de dados

Fonte da verdade: `src/schema.ts`.

| Tabela | Papel |
|--------|-------|
| `events` | nome, empresa, datas, `active` (vários podem estar ativos) |
| `event_steps` | etapas do evento, ordenadas por `position` |
| `event_members` | (evento, mentor) → `role` `'mentor' \| 'specialist' \| 'facilitator'` |
| `teams`, `blocks` | pertencem a um evento (`event_id`) |
| `mentoring_records` | `event_id`, `kind` (`'mentoring' \| 'specialist'`), `team_id`, `mentor_id`, `block_id` (nulo em atendimento fora de bloco), `status` (nulo em atendimento), `step_id`, `topic` (atendimento), textos |
| `team_step_changes` | ajustes de etapa feitos pela organização (admin) |
| `team_projects` | versões do projeto da equipe: `kind` `'initial' \| 'pivot' \| 'correction'`, `record_id` (mentoria que registrou), `created_by`; o projeto atual é a mais recente (`src/lib/project.ts`) |
| `mentors` | pessoas que mentoram; `email` guarda o nome de usuário; `active` = pode usar a plataforma; `area`/`experience` = perfil (texto livre, preenchido pelo admin, restrito) |
| `users`, `accounts`, `sessions`, `verificationTokens` | NextAuth; `users.role` `'mentor' \| 'admin'`; `password_hash`, `must_change_password`; liga-se a `mentors` por `email` |
| `login_attempts` | falhas de login por usuário (bloqueio) |
| `team_matchings` | última sugestão de mentores (IA) por equipe: `content` jsonb `{ need, mentors[], specialists[] }`, `requested_by`; restrita a facilitador e admin, fora do polling |
| `ai_usage` | uma linha por chamada à IA: `kind`, `model`, `ok`, `status`, `fallback`, `tokens`, limites lidos nos cabeçalhos do Groq; base dos limites contra abuso e do painel `/admin/ia` |
| `team_summaries` | resumo atual de cada equipe por `kind`: `mentoring`, `specialist` (painel) e `final` (parecer do relatório, editável; `edited_by_admin` protege o texto) |

### Migrações

Mudanças com dados vão em SQL idempotente em `drizzle/NNNN_*.sql`, aplicado com `psql "$DATABASE_URL" -f ...`. Depois, `npx drizzle-kit push` deve reportar nada pendente. Nomeie FKs/PKs no SQL como o Drizzle nomeia (`<tabela>_<coluna>_<tabela-ref>_<coluna-ref>_fk`).

---

## Evento selecionado

`src/lib/event-context.ts` → `getEventContext()` devolve `{ event, role, options, isAdmin, mentorId }`.

- Não-admin vê só eventos em que é participante; admin vê todos (inclusive encerrados).
- Escolha guardada no cookie `liinc_event` (`setCurrentEvent` em `src/actions/events.ts`); regra pura em `src/lib/event-pick.ts`.
- Sem evento → páginas mostram `NoEventNotice`.

---

## Autenticação

- Login por usuário + senha (`src/auth.ts`, regras puras em `src/lib/login.ts`, `src/lib/lockout.ts`, `src/lib/password.ts`).
- Senha: mínimo 8 caracteres, diferente do usuário; hash bcrypt custo 10.
- Ao cadastrar ou em "Redefinir senha", o **admin digita a senha** (mínimo 8 caracteres, diferente do usuário) ou deixa em branco para gerar uma **senha fácil** (`palavra-NNNN`, `generateEasyPassword`/`chooseNewPassword` em `src/lib/password.ts`), mostrada uma vez. **Sem troca obrigatória**: a pessoa já entra com ela e pode trocar em Configurações. `must_change_password` fica sempre `false` (o middleware ainda respeitaria `true`).
- Bloqueio: 5 falhas em 15 minutos para o mesmo usuário. Mensagem genérica para usuário inexistente e senha errada.
- Bootstrap/recuperação do admin: `npm run set-password -- <usuario>` (gera senha fácil, sem troca obrigatória).
- Sem recuperação por e-mail.

---

## IA (Groq)

- Cliente em `src/lib/groq.ts` (`chat`, `transcribe`; timeout 20 s; sem SDK). Chave só no servidor. Toda chamada passa um contexto (`ctx: { kind, eventId?, teamId?, mentorId? }`) e é registrada em `ai_usage` (`src/lib/ai/usage-log.ts`, nunca derruba a chamada). Em 429 ou 5xx tenta uma vez o modelo reserva (`GROQ_FALLBACK_MODEL`, padrão `openai/gpt-oss-120b`; áudio `GROQ_TRANSCRIBE_FALLBACK_MODEL`, padrão `whisper-large-v3`). Resumo automático que ainda falhar com 429 espera o `retry-after` (até 20 s) e tenta mais uma vez.
- **Limites contra abuso** (`src/lib/ai/usage-rules.ts`): "Gerar/Atualizar resumo" só para facilitador e admin (`canRefreshSummary`), só com resumo desatualizado ou ausente, e no máximo a cada 2 min por equipe; resumo automático no máximo a cada 10 min por equipe e tipo (`autoSummaryDue`; o resumo mostra só "Atualizado em", sem marca de desatualizado); sugestão de mentores a cada 5 min por equipe; relato por áudio até 30 por pessoa por dia (horário de Brasília).
- **Resumos** (`team_summaries`, um por equipe e tipo `mentoring`/`specialist`): `generateTeamSummary` em `src/lib/ai/team-summary.ts`, disparado no servidor pelas actions de mentoria/atendimento depois de salvar via `waitUntil` (`@vercel/functions`) — o mentor não espera e falha nunca impede o registro. Botão "Gerar/Atualizar resumo" usa `refreshTeamSummary` (`src/actions/summaries.ts`). Prompts e limpeza em `src/lib/ai/summary-prompt.ts` (últimos 12 registros, conteúdo entre `<registros>` tratado como dado).
- **Matching** (sugestão de mentores, sob demanda): botão por equipe no Acompanhamento → `suggestMatching` (`src/actions/matching.ts`). Prompt e validação em `src/lib/ai/matching.ts`: pessoas por apelido (P1, P2…) trocado pelo id real em `parseMatching`; até 3 mentores e 2 especialistas; textos inteiros, teto do pedido em `AI_MATCHING_MAX_CHARS` (padrão 24.000, para caber em 8.000 tokens/min do plano gratuito) (saem registros inteiros, dos mais antigos; os 3 mais recentes vão sempre); inclui observações privadas. "Já atendeu" é calculado pelo código (`servedBlocks`). Só facilitador e admin.
- **Relato por áudio**: `AudioRecorder` → `POST /api/transcribe` (única outra API route; upload binário) → Whisper + extração em JSON validada por `parseExtraction` (`src/lib/ai/extraction.ts`). Preenche só campos vazios; status/etapa marcados "Sugerido pela IA — confirme". Áudio não é guardado; transcrição vai em `audio_transcript`.

---

## Relatório final

- Página `src/app/(app)/admin/eventos/[id]/relatorio/page.tsx` (só admin), dentro do layout do app (abas do evento); na impressão o app some (`print:hidden`) e o A4 fica limpo. Seções ocultáveis pela URL `?ocultar=` (`src/lib/report/options.ts`); padrão oculta `obs` e `suggestion` (notas internas).
- Parecer final por equipe: `generateFinalSummary` (`src/lib/ai/team-summary.ts`, prompt em `src/lib/ai/final-summary.ts`, sem notas internas), ações `generateFinal`/`saveFinalSummary` em `src/actions/report.ts`. "Gerar resumos finais" roda no navegador, uma equipe por vez; textos editados pelo admin não são substituídos sem confirmação.

---

## Server Actions

Acesso ao banco via Server Actions (`src/actions/`). API routes só para `/api/records` (polling) e `/api/transcribe` (upload de áudio).

- Ações de admin retornam `ActionResult` (`src/lib/action-result.ts`) em vez de lançar; a UI usa `AdminForm` (limpa os campos no sucesso, mostra erro legível) e `ActionButton`.
- `requireAdmin()` em `src/lib/guards.ts`.
- `submitMentoria`/`updateMentoria` em `src/actions/mentoria.ts` validam participação, bloco ativo do evento, equipe do evento (`assertTeamInEvent`) e etapa do evento.

---

## Identidade visual (Liinc)

```js
// tailwind.config.js
theme: {
  extend: {
    colors: {
      orange: { DEFAULT: '#FF7F00', dark: '#C25E00', pale: '#FFF2E5' }, // laranja da logo Liinc
      navy:   { DEFAULT: '#000222', light: '#0B1036', muted: '#3A3F66' }, // azul da logo Liinc
    },
    fontFamily: {
      sans:    ['Lato', 'sans-serif'],
      display: ['Work Sans', 'sans-serif'],
    }
  }
}
```

| Status | Cor | Ícone (lucide) |
|--------|-----|----------------|
| ok — No caminho | `#16A34A` | `Route` |
| attention — Atenção | `#CA8A04` | `TriangleAlert` |
| emergency — Emergência | `#DC2626` | `Siren` |
| flying — Voando | `#2563EB` | `Rocket` |

- **Logo**: `public/brand/liinc-logo.svg` (fundo claro) e `public/brand/liinc-logo-dark-bg.svg` (fundo escuro); favicon `src/app/icon.svg` (anéis). Origem: `liinc-logo.svg` no Google Drive do dono.
- **Tamanhos padrão** (`globals.css`): campos e botões com 44px (`.input`, `.btn-primary/.btn-secondary/.btn-danger`); ações dentro de listas com `.btn-sm` (36px). Campos com 16px no celular (abaixo disso o iPhone dá zoom) e 14px a partir de `sm`. Não usar alturas avulsas (`h-[38px]`).
- **Datas**: `DateField` (`src/components/ui/DateField.tsx`) mostra dd/mm/aaaa e envia aaaa-mm-dd no mesmo `name`; regras em `src/lib/date-input.ts`. Não usar `<input type="date">` visível (segue o idioma do aparelho).
- **Relato por áudio**: roteiro do que falar em `src/lib/ai/audio-guide.ts` (um item por campo que a extração pede; teste garante).
- **Ícones**: `lucide-react` (não usar emoji na interface). Status via `StatusIcon`/`StatusLabel` em `src/components/ui/StatusIcon.tsx`.
- **Navegação**: itens em `src/components/layout/nav-items.ts`; desktop = sidebar (`SidebarNav`), celular = barra inferior fixa (`MobileNav`) com menu "Mais".
- **Gráfico de evolução**: `src/lib/evolution.ts` (`evolutionPoints` e `smoothPath`, curva monotônica que não ultrapassa a etapa; puras) + `src/components/painel/EvolutionChart.tsx` (SVG sem hooks; `fit` no relatório impresso). Aparece no histórico (aba Mentorias) e no relatório.

---

---

## Variáveis de ambiente

```env
# .env.local
DATABASE_URL=postgresql://...          # connection string do Neon
AUTH_SECRET=...                        # openssl rand -hex 32
AUTH_URL=https://seudominio.vercel.app
GROQ_API_KEY=gsk_...                   # IA (resumos e áudio); sem ela a plataforma funciona, só sem IA
GROQ_SUMMARY_MODEL=openai/gpt-oss-20b  # opcional
GROQ_TRANSCRIBE_MODEL=whisper-large-v3-turbo  # opcional
GROQ_FALLBACK_MODEL=openai/gpt-oss-120b       # opcional (modelo reserva)
GROQ_TRANSCRIBE_FALLBACK_MODEL=whisper-large-v3  # opcional
AI_MATCHING_MAX_CHARS=24000                    # opcional (teto do pedido da sugestão de mentores)
```

Configurar também na Vercel em **Settings → Environment Variables**.

---

## Regras de negócio

- **Status do card** = mentoria mais recente da equipe no evento (bloco mais recente na ordem por data e id — `blockRankOf` —, depois maior `createdAt`); só `kind = 'mentoring'` conta.
- **Etapa do card** = a mais recente entre a etapa da última mentoria e o último ajuste da organização (`currentStepFor`). Só admin ajusta.
- **Atendimentos** não alteram status, etapa nem a "Distribuição por Mentor"; aparecem na aba própria do histórico e em seção própria do painel e do relatório. Não exigem bloco ativo.
- **Papel decide o tipo**: Mentor só registra mentoria; Especialista só registra atendimento (`registrationError(ctx, kind)`).
- **Bloco ativo** = no máximo um por evento (índice único parcial); sem bloco ativo, o formulário avisa. Ativar/encerrar: admin em `/admin/eventos/[id]/blocos` ou facilitador (evento ativo) no topo do Acompanhamento (`canManageBlocks`, ações em `src/actions/blocks.ts`, com confirmação); ambos usam `setActiveBlock` (`src/lib/block-writes.ts`, `db.batch`). Criar e editar blocos é só do admin.
- **Etapas** são do evento e valem para todas as equipes dele; etapa usada em registros não pode ser removida.
- **Registros** são editáveis apenas pelo autor; cada envio cria um novo registro.
- **Equipes inativas** não aparecem no painel nem no formulário.
- **Ordenação dos cards** = numérica dentro de cada grupo de status.
- **Grupos de status** = Emergência → Atenção → No caminho → Voando → Sem mentoria ainda.
- Para registrar, a pessoa precisa ser participante do evento (inclusive admins). Facilitador não registra (`registrationError`).
- **Observações para facilitadores** (`obs`, de mentoria e atendimento) são privadas: só facilitador do evento, admin e o autor veem. O filtro é no servidor (`redactPrivateNotes` em `src/lib/privacy.ts`, aplicado no painel e no `/api/records`); `obs` não entra nos prompts dos resumos do painel.
- **Projeto atual**: o primeiro mentor da equipe descreve o projeto; os seguintes o veem só leitura e marcam **"A equipe pivotou"** para trocar (`readProjectInput`). Editar mentoria não mexe no projeto. Corrigir o texto (sem ser pivô): facilitador (evento ativo) ou admin, na aba Projeto do histórico (`correctProject`). O campo `working` é "No que a equipe trabalhou nesta mentoria".
- **Perfil dos mentores** (`area`, `experience`): o admin preenche em `/admin/mentores` (`updateMentor`, validação em `src/lib/mentor-profile.ts`). Só facilitador e admin veem: lido no servidor apenas no Acompanhamento (`getEventPeople`, depois do guard) e no admin; consultas que vão ao navegador para outros papéis selecionam só id/nome/usuário do mentor.
- **Alertas do Acompanhamento** (`eventAlerts` em `src/lib/alerts.ts`, regras puras, sem IA): status Emergência/Atenção, status piorou, parada na mesma etapa por 2 blocos, etapa voltou (ou "pivotou e voltou", ou ajustada para trás pela organização), 2+ etapas abaixo da mediana do grupo, sem mentoria no bloco anterior ao ativo (sem bloco ativo: no último bloco que teve mentoria). A plataforma só aponta; a intervenção é do facilitador.

---

## O que NÃO fazer

- Não usar Supabase, Firebase ou qualquer BaaS
- Não criar API routes para cada operação — usar Server Actions
- Não implementar WebSocket — polling de 5s é suficiente
- Não fazer seed de dados — eventos, equipes e mentores são cadastrados via `/admin`
- Não usar transações interativas (`db.transaction`) — o driver é `neon-http`; use `db.batch`
