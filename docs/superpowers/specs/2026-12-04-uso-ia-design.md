# Uso da IA: limites contra abuso e continuidade na maratona — design

## Intenção

1. Evitar uso abusivo da IA, como cliques repetidos em "Atualizar resumo" ou gravações sem fim.
2. Não ficar sem IA no meio de uma maratona.

Medição feita em 04/12/2026 nos cabeçalhos da API do Groq, com a chave deste ambiente. Para `openai/gpt-oss-20b` o limite é **1.000 chamadas por dia e 8.000 tokens por minuto**, valores típicos do plano gratuito. `openai/gpt-oss-120b` e `qwen/qwen3.8-27b` mostram o mesmo limite, cada um com o seu contador. O plano da chave de produção ainda não foi confirmado.

## Fora da plataforma (orientação ao dono)

Antes de cada evento, conferir no console do Groq o plano da chave de produção. Se for o gratuito, passar para o pago e configurar teto de gasto e alertas no próprio console. A plataforma não controla isso.

## Decisões

### 1. Botão de resumo só para facilitador e admin
- `SummaryBox` ganha a prop `canRefresh`. O painel e o histórico passam `true` só para admin e para o facilitador do evento.
- Mentores e especialistas veem o resumo, sem botão. O resumo continua sendo gerado sozinho a cada registro.
- O botão só aparece quando o resumo está **desatualizado** ou **ainda não existe** (já há registro).
- `refreshTeamSummary` no servidor exige `canSeePrivateNotes(ctx)` (admin ou facilitador ativo). Mentor chamando direto recebe "Sem permissão."

### 2. Intervalo mínimo e teto (minhas decisões de números, ajustáveis por constante)
- **Resumo manual:** 2 min por equipe e tipo → "Aguarde N s para gerar de novo."
- **Sugestão de mentores:** 5 min por equipe → mesma mensagem.
- **Relato por áudio:** até 30 gravações por pessoa por dia (dia no horário de Brasília) → "Você atingiu o limite de 30 relatos por áudio hoje. Preencha os campos à mão."
- **Parecer final** (admin): sem limite novo. Ele já é gerado uma equipe por vez.
- Regras puras em `src/lib/ai/usage-rules.ts`: `cooldownLeft(lastAt, now, seconds)` e `dailyCapReached(count, cap)`.

### 3. Registro de uso — tabela `ai_usage` (migração `drizzle/0008_ai_usage.sql`)
- Uma linha por chamada à IA: `id`, `created_at`, `event_id` (nulo se não houver), `team_id` (nulo), `mentor_id` (quem disparou; nulo no automático), `kind` (`'summary' | 'summary_manual' | 'extraction' | 'transcription' | 'matching' | 'final'`), `model`, `ok`, `status` (HTTP), `tokens` (de `usage.total_tokens`, quando vier), `remaining_requests` e `remaining_tokens` (dos cabeçalhos `x-ratelimit-remaining-*`), `limit_requests` e `limit_tokens`.
- Gravação feita no cliente da IA (`src/lib/groq.ts`). `chat` e `transcribe` recebem um contexto `{ kind, eventId?, teamId?, mentorId? }`. A gravação nunca derruba a chamada: se o banco falhar, só registra no log.
- Os intervalos e o teto do item 2 são calculados a partir dessa tabela.

### 4. Modelo reserva e nova tentativa
- **Texto:** em 429 (limite) ou 5xx no modelo principal, tenta **uma vez** o reserva `GROQ_FALLBACK_MODEL` (padrão `openai/gpt-oss-120b`). As duas chamadas ficam registradas.
- **Áudio:** em 429 ou 5xx, tenta uma vez `GROQ_TRANSCRIBE_FALLBACK_MODEL` (padrão `whisper-large-v3`).
- **Resumo automático:** se o principal e o reserva falharem com 429, espera o `retry-after` (até 20 s) e tenta mais uma vez no principal. Se ainda falhar, o resumo fica desatualizado, e o facilitador ou admin vê o botão.
- Funções puras: `shouldFallback(status)` e `retryDelayMs(retryAfterHeader, maxMs)`.

### 5. Teto do pedido da sugestão de mentores
- `MAX_MATCHING_CHARS` passa a vir de `AI_MATCHING_MAX_CHARS`, com padrão **24.000** (cerca de 6 mil tokens, abaixo de 8.000 por minuto). Continuam valendo os 3 registros mais recentes sempre e nenhum perfil cortado.
- Com muitos perfis completos, o pedido ainda pode passar do limite por minuto do plano gratuito. Nesse caso aparece a mensagem de "informação demais" já existente. O documento registra que o plano pago resolve.

### 6. Painel "Uso de IA" (admin) — `/admin/ia`
- Item novo no menu de administração.
- **Hoje (horário de Brasília):** chamadas por tipo, falhas, quantas foram pelo modelo reserva, tokens somados.
- **Folga do limite**, pelo último registro de cada modelo: "restam N chamadas hoje · N tokens neste minuto", com o horário da leitura.
- **Últimas 20 falhas:** horário, tipo, modelo, status.
- Aviso em destaque se `remaining_requests` estiver abaixo de 20% do limite: "A IA está perto do limite diário do Groq. Considere o plano pago antes do próximo bloco."
- Atualização: ao abrir a página, com um botão "Atualizar". Sem polling.

## Não-objetivos

Cobrança ou créditos dentro da plataforma; mudar de provedor; limites por evento; esconder resumos.

## Testes

Regras puras: `cooldownLeft`, `dailyCapReached`, `shouldFallback`, `retryDelayMs`, permissão do botão de resumo (`canRefreshSummary(ctx)`) e a agregação do painel (`summarizeUsage(rows, today)`).
