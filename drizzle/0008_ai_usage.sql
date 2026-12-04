-- Liinc Mentorias — Registro de uso da IA (limites contra abuso e painel "Uso de IA")
-- Idempotente e aditiva.

BEGIN;

CREATE TABLE IF NOT EXISTS ai_usage (
  id                  serial PRIMARY KEY,
  created_at          timestamp NOT NULL DEFAULT now(),
  event_id            integer CONSTRAINT ai_usage_event_id_events_id_fk REFERENCES events(id) ON DELETE SET NULL,
  team_id             uuid    CONSTRAINT ai_usage_team_id_teams_id_fk REFERENCES teams(id) ON DELETE SET NULL,
  mentor_id           uuid    CONSTRAINT ai_usage_mentor_id_mentors_id_fk REFERENCES mentors(id) ON DELETE SET NULL,
  kind                text    NOT NULL,
  model               text    NOT NULL,
  ok                  boolean NOT NULL,
  status              integer,
  fallback            boolean NOT NULL DEFAULT false,
  tokens              integer,
  remaining_requests  integer,
  limit_requests      integer,
  remaining_tokens    integer,
  limit_tokens        integer
);

CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON ai_usage (created_at);
CREATE INDEX IF NOT EXISTS ai_usage_team_kind_idx ON ai_usage (team_id, kind, created_at);
CREATE INDEX IF NOT EXISTS ai_usage_mentor_kind_idx ON ai_usage (mentor_id, kind, created_at);

COMMIT;
