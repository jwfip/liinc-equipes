-- Liinc Mentorias — Acesso simples: sem troca obrigatória de senha
-- Quem ainda estava com senha temporária continua entrando com ela, sem a tela de troca. Idempotente.

UPDATE users SET must_change_password = false WHERE must_change_password;
