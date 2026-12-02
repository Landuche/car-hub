-- Quando o token foi trocado por um novo (rotação). Diferencia "acabou de ser usado por
-- outra aba" (tolerância de segundos) de "revogado por saída/troca de senha" (nunca volta).
ALTER TABLE refresh_token ADD COLUMN rotated_at TIMESTAMPTZ;
