-- Garagem: carros que o usuário tem ou teve, ligados a uma versão do catálogo.
CREATE TABLE garage_car (
    id              BIGSERIAL    PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    -- RESTRICT: versão que está em alguma garagem não pode ser apagada (só arquivada).
    version_id      BIGINT       NOT NULL REFERENCES car_version (id) ON DELETE RESTRICT,
    nickname        VARCHAR(60),
    description     TEXT         CHECK (description IS NULL OR char_length(description) <= 2000),
    is_current      BOOLEAN      NOT NULL DEFAULT true,     -- tenho agora / já tive
    position        INTEGER      NOT NULL DEFAULT 0,        -- ordem no perfil
    cover_photo_id  BIGINT,                                 -- FK abaixo (depende de garage_photo)
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_garage_user ON garage_car (user_id, position);
CREATE INDEX ix_garage_version ON garage_car (version_id);

CREATE TABLE garage_photo (
    id          BIGSERIAL    PRIMARY KEY,
    car_id      BIGINT       NOT NULL REFERENCES garage_car (id) ON DELETE CASCADE,
    image_key   VARCHAR(255) NOT NULL,   -- até 1600 px
    thumb_key   VARCHAR(255) NOT NULL,   -- miniatura para cards
    position    INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_garage_photo_car ON garage_photo (car_id, position);

ALTER TABLE garage_car
    ADD CONSTRAINT fk_garage_cover FOREIGN KEY (cover_photo_id) REFERENCES garage_photo (id) ON DELETE SET NULL;
