-- Preço FIPE por versão, um valor por mês de referência.
-- O histórico é montado aqui: a API gratuita só devolve os últimos meses,
-- então cada sincronização acrescenta o mês novo e o gráfico cresce com o tempo.
CREATE TABLE fipe_price (
    version_id   BIGINT      NOT NULL REFERENCES car_version (id) ON DELETE CASCADE,
    ref_month    DATE        NOT NULL CHECK (EXTRACT(DAY FROM ref_month) = 1),  -- sempre dia 1
    price_cents  BIGINT      NOT NULL CHECK (price_cents > 0),
    source       VARCHAR(10) NOT NULL CHECK (source IN ('API','IMPORT')),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (version_id, ref_month)
);

-- Estado da sincronização de cada versão com código FIPE.
-- fipe_code guarda o código usado: se a versão trocar de código, o vínculo é refeito.
CREATE TABLE fipe_sync (
    version_id     BIGINT       PRIMARY KEY REFERENCES car_version (id) ON DELETE CASCADE,
    fipe_code      VARCHAR(8)   NOT NULL,
    year_code      VARCHAR(12),            -- "2026-5" (ano-combustível na API) ou "32000-5" (0 km)
    year_label     VARCHAR(40),            -- "2026 Flex"
    status         VARCHAR(12)  NOT NULL CHECK (status IN ('OK','NOT_FOUND','ERROR')),
    message        VARCHAR(300),
    checked_month  DATE,                   -- mês de referência vigente na última consulta
    checked_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
