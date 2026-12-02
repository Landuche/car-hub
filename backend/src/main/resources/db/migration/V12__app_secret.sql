-- Segredos gerados pela própria aplicação na primeira subida (ex.: chave dos logins
-- quando JWT_SECRET não é definido). Vivem junto com o banco: apagar o volume troca a chave.
CREATE TABLE app_secret (
    name        VARCHAR(40)  PRIMARY KEY,
    value       TEXT         NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
