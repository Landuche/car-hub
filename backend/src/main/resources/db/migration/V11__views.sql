-- Contador de visitas (interno, não aparece no site por enquanto).
-- Uma linha por carro por dia: dá para saber o total de sempre e o do último mês
-- sem guardar cada visita (e sem guardar IP: a deduplicação é só em memória).
CREATE TABLE version_view_daily (
    version_id  BIGINT  NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    day         DATE    NOT NULL,
    views       INT     NOT NULL DEFAULT 0,
    PRIMARY KEY (version_id, day)
);

-- Comparativos abertos, por par de versões (um comparativo de 3 carros conta 3 pares).
-- Base dos "comparativos relacionados" e do destaque da home.
CREATE TABLE compare_view_daily (
    version_a   BIGINT  NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    version_b   BIGINT  NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    day         DATE    NOT NULL,
    views       INT     NOT NULL DEFAULT 0,
    PRIMARY KEY (version_a, version_b, day),
    CHECK (version_a < version_b)
);
CREATE INDEX compare_view_daily_b ON compare_view_daily (version_b);

-- total_views: famoso de sempre (um Supra). month_views: famoso agora (um lançamento),
-- recalculado de hora em hora a partir de version_view_daily (últimos 30 dias).
ALTER TABLE car_version
    ADD COLUMN total_views BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN month_views INT    NOT NULL DEFAULT 0;
CREATE INDEX car_version_relevance ON car_version (month_views DESC, total_views DESC, model_year DESC);
