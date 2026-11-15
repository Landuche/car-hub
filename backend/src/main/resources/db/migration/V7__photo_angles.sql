-- Galeria por ângulo: catálogo (fotos oficiais) e garagem (fotos dos donos, compartilhadas por opção).

-- Fotos oficiais da versão: uma por ângulo; em OTHER cabem várias.
CREATE TABLE version_photo (
    id          BIGSERIAL    PRIMARY KEY,
    version_id  BIGINT       NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    angle       VARCHAR(12)  NOT NULL
        CHECK (angle IN ('FRONT_34','FRONT','SIDE','REAR_34','REAR','INTERIOR','ENGINE','OTHER')),
    image_key   VARCHAR(255) NOT NULL,
    thumb_key   VARCHAR(255),            -- fotos antigas (de antes da galeria) não têm miniatura
    position    INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_version_photo_angle ON version_photo (version_id, angle) WHERE angle <> 'OTHER';
CREATE INDEX ix_version_photo_version ON version_photo (version_id);

-- A foto principal de hoje vira a "frente 3/4". car_version.main_photo continua sendo a capa
-- (mantida em sincronia pelo backend) para cards e buscas não precisarem de join.
INSERT INTO version_photo (version_id, angle, image_key)
SELECT id, 'FRONT_34', main_photo FROM car_version WHERE main_photo IS NOT NULL;

-- Garagem: ângulo opcional por foto, compartilhamento por carro e moderação por foto.
ALTER TABLE garage_photo
    ADD COLUMN angle VARCHAR(12)
        CHECK (angle IN ('FRONT_34','FRONT','SIDE','REAR_34','REAR','INTERIOR','ENGINE','OTHER')),
    ADD COLUMN hidden BOOLEAN NOT NULL DEFAULT false;     -- escondida pelo admin da página da versão

ALTER TABLE garage_car
    ADD COLUMN share_photos BOOLEAN NOT NULL DEFAULT false;  -- dono autorizou mostrar na página da versão

CREATE INDEX ix_garage_shared ON garage_car (version_id) WHERE share_photos;
