-- Avaliações dos donos: uma por usuário por versão (editável).
CREATE TABLE review (
    id          BIGSERIAL    PRIMARY KEY,
    user_id     BIGINT       NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    version_id  BIGINT       NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    score       SMALLINT     NOT NULL CHECK (score BETWEEN 0 AND 10),
    body        TEXT         NOT NULL CHECK (char_length(body) BETWEEN 20 AND 2000),
    owned       BOOLEAN      NOT NULL DEFAULT false,      -- "tenho/tive este carro"
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_review_user_version UNIQUE (user_id, version_id)
);
CREATE INDEX ix_review_version ON review (version_id, created_at DESC);
CREATE INDEX ix_review_user ON review (user_id, created_at DESC);
