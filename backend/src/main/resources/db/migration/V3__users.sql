-- Contas de usuário. E-mail único sem diferenciar maiúsculas; slug é o endereço do perfil (/u/{slug}).
CREATE TABLE app_user (
    id             BIGSERIAL    PRIMARY KEY,
    name           VARCHAR(60)  NOT NULL,
    slug           VARCHAR(70)  NOT NULL UNIQUE,
    email          VARCHAR(254) NOT NULL,
    password_hash  VARCHAR(100) NOT NULL,
    role           VARCHAR(10)  NOT NULL DEFAULT 'USER' CHECK (role IN ('USER','ADMIN')),
    bio            VARCHAR(280),
    photo          VARCHAR(255),                 -- chave no ImageStorage
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_user_email ON app_user (lower(email));

-- Refresh tokens: só o hash (SHA-256) fica no banco. Cada uso gera um novo e revoga o anterior;
-- se um token já revogado aparecer de novo (possível roubo), a família inteira é revogada.
CREATE TABLE refresh_token (
    id           BIGSERIAL    PRIMARY KEY,
    user_id      BIGINT       NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    token_hash   CHAR(64)     NOT NULL UNIQUE,
    family       UUID         NOT NULL,
    expires_at   TIMESTAMPTZ  NOT NULL,
    revoked_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_refresh_user ON refresh_token (user_id);
CREATE INDEX ix_refresh_family ON refresh_token (family);
