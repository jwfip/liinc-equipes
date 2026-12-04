# Acesso simples: senha fácil, sem troca obrigatória — design (mudança pequena)

> **Escopo final (dono):** o admin pode **digitar a senha** ao cadastrar ou redefinir; em branco, a plataforma gera uma senha fácil. **Sem troca obrigatória**: quem recebe a senha já usa a plataforma. Itens 4 (sessão) e 5 (bloqueio) abaixo **ficam fora**: bloqueio continua 5 erros em 15 min.


## Intenção

Hoje a pessoa recebe uma senha temporária de 10 caracteres aleatórios e, no primeiro acesso, é obrigada a trocá-la. Na prática:

- erram ao digitar a senha no celular;
- esquecem a senha nova e dependem do admin para redefinir;
- ficam presas na tela de troca;
- acham o processo burocrático.

O dono decidiu que essa segurança toda não é necessária. O que importa é entrar sem atrito, mantendo um mínimo de proteção, porque há observações privadas e perfis restritos.

## Abordagens

- **A) Senha fácil no cadastro, sem troca obrigatória e sessão longa** — *escolhida.*
- B) Link de acesso sem senha — descartada: o link vale como senha se for encaminhado, e dá mais trabalho.
- C) Entrar só com o usuário — descartada: qualquer pessoa entraria no lugar de outra e veria dados restritos.

## Design

1. **Senha fácil.** `generateTempPassword` vira `generateEasyPassword()`, no formato `palavra-NNNN`, por exemplo `laranja-4821`:
   - a palavra sai de uma lista fixa de cerca de 40 palavras comuns, só letras minúsculas, sem acento, de 5 a 8 letras;
   - o número tem 4 dígitos, com zeros à esquerda;
   - tanto a palavra quanto o número são sorteados com `crypto.getRandomValues`;
   - o resultado tem pelo menos 10 caracteres e passa em `validatePassword`, inclusive ser diferente do usuário.
2. **Sem troca obrigatória.**
   - Cadastro e "Redefinir senha" gravam `must_change_password = false`.
   - Migração `drizzle/0009_senha_simples.sql`: `UPDATE users SET must_change_password = false WHERE must_change_password`. Quem está no meio do fluxo hoje continua entrando com a senha temporária que recebeu.
   - O redirecionamento do middleware para `/conta/senha` deixa de acontecer, porque nada mais grava `true`. A página `/conta/senha` passa a redirecionar para `/conta`.
   - `npm run set-password` também gera a senha fácil, sem exigir troca.
3. **Trocar a senha continua opcional**, em Configurações, com senha atual, nova senha (mínimo 8 caracteres) e repetição.
4. **Sessão longa.** A sessão do NextAuth em JWT já dura 30 dias por padrão (`maxAge`). O design deixa isso explícito no `src/auth.ts` (`maxAge: 30 dias`), sem mudar o comportamento.
5. **Bloqueio mais tolerante.** `LOCKOUT_MAX` passa de 5 para **10** erros em 15 minutos.
6. **Textos.**
   - "Senha temporária" vira "senha" no admin. O aviso depois de cadastrar ou redefinir fica: "Senha de {usuário}: laranja-4821 — repasse para a pessoa. Ela entra com essa senha e pode trocar em Configurações."
   - O `CLAUDE.md` é atualizado: a seção de Autenticação sai do texto sobre senha temporária e troca obrigatória.

## Não-objetivos

Recuperação por e-mail, link de acesso, login sem senha.

## Testes

- `generateEasyPassword`: formato `^[a-z]{5,8}-\d{4}$` e passa em `validatePassword`.
- `LOCKOUT_MAX = 10` nos testes de bloqueio existentes.
- `needsPasswordChange` continua testado. Ele fica sem uso, mas é inofensivo.
