-- =====================================================================
-- V1 — Catálogo: marca → modelo → versão → ficha técnica (1:1)
-- Enums são VARCHAR + CHECK (mapeados com @Enumerated(STRING) no JPA):
-- legível no banco e fácil de evoluir (basta trocar o CHECK).
-- Unidades ficam no nome da coluna (_mm, _kg, _cv, _kgfm, _kml...).
-- =====================================================================

CREATE TABLE brand (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(80)  NOT NULL,
    slug        VARCHAR(80)  NOT NULL,
    country     CHAR(2),                                  -- ISO 3166-1 alpha-2 (DE, JP, BR...)
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_brand_name UNIQUE (name),
    CONSTRAINT uq_brand_slug UNIQUE (slug)
);

CREATE TABLE car_model (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    brand_id    BIGINT       NOT NULL REFERENCES brand (id),
    name        VARCHAR(80)  NOT NULL,
    slug        VARCHAR(80)  NOT NULL,
    body_type   VARCHAR(20)  NOT NULL
        CHECK (body_type IN ('SEDAN','HATCH','SUV','WAGON','COUPE','CONVERTIBLE','PICKUP')),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_model_brand_slug UNIQUE (brand_id, slug)
);
CREATE INDEX ix_model_brand ON car_model (brand_id);

CREATE TABLE car_version (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model_id        BIGINT       NOT NULL REFERENCES car_model (id),
    model_year      SMALLINT     NOT NULL CHECK (model_year BETWEEN 1900 AND 2100),
    name            VARCHAR(120) NOT NULL,                -- ex.: "323i 2.5"
    slug            VARCHAR(160) NOT NULL,
    generation      VARCHAR(40),                          -- ex.: "E46", "B5"
    propulsion      VARCHAR(20)  NOT NULL
        CHECK (propulsion IN ('COMBUSTION','HYBRID','ELECTRIC')),
    fuel            VARCHAR(20)  NOT NULL
        CHECK (fuel IN ('GASOLINE','ETHANOL','FLEX','DIESEL','ELECTRIC')),
    origin          VARCHAR(20)
        CHECK (origin IN ('NATIONAL','IMPORTED')),
    fipe_code       VARCHAR(8)   CHECK (fipe_code ~ '^[0-9]{6}-[0-9]$'),  -- ex.: 001234-5
    main_photo      VARCHAR(255),                         -- chave no ImageStorage
    status          VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE','ARCHIVED')),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_version UNIQUE (model_id, model_year, slug)
);
CREATE INDEX ix_version_model ON car_version (model_id);
CREATE INDEX ix_version_year  ON car_version (model_year);
CREATE INDEX ix_version_fipe  ON car_version (fipe_code) WHERE fipe_code IS NOT NULL;

-- Ficha técnica: chave primária = id da versão (1:1 de verdade).
-- Tudo opcional: nem toda versão tem todos os dados.
CREATE TABLE technical_sheet (
    version_id              BIGINT PRIMARY KEY REFERENCES car_version (id) ON DELETE CASCADE,

    -- Desempenho
    top_speed_kmh           SMALLINT     CHECK (top_speed_kmh > 0),
    accel_0_100_s           NUMERIC(4,1) CHECK (accel_0_100_s > 0),

    -- Motor
    engine_position         VARCHAR(10)  CHECK (engine_position IN ('FRONT','MID','REAR')),
    engine_layout           VARCHAR(15)  CHECK (engine_layout IN ('LONGITUDINAL','TRANSVERSE')),
    engine_code             VARCHAR(40),
    cylinders               SMALLINT     CHECK (cylinders BETWEEN 1 AND 16),
    cylinder_arrangement    VARCHAR(10)  CHECK (cylinder_arrangement IN ('INLINE','V','BOXER')),
    displacement_cc         INTEGER      CHECK (displacement_cc > 0),
    bore_mm                 NUMERIC(5,2) CHECK (bore_mm > 0),
    stroke_mm               NUMERIC(5,2) CHECK (stroke_mm > 0),
    compression_ratio       NUMERIC(4,1) CHECK (compression_ratio > 0),   -- 10.2 → "10,2:1"
    valves_per_cylinder     SMALLINT     CHECK (valves_per_cylinder BETWEEN 1 AND 6),
    valvetrain              VARCHAR(5)   CHECK (valvetrain IN ('SOHC','DOHC')),
    cam_drive               VARCHAR(10)  CHECK (cam_drive IN ('BELT','CHAIN','GEAR')),
    aspiration              VARCHAR(15)  CHECK (aspiration IN ('NATURAL','TURBO','SUPERCHARGER')),
    fuel_system             VARCHAR(80),                  -- texto livre: "injeção multiponto sequencial"

    -- Potência/torque: valor principal = gasolina (ou combustível único).
    -- *_ethanol só para flex. Rotação em faixa (from/to) porque torque
    -- costuma vir como "1.500–4.500 rpm"; se for um ponto só, *_to fica NULL.
    power_cv                NUMERIC(5,1) CHECK (power_cv > 0),
    power_ethanol_cv        NUMERIC(5,1) CHECK (power_ethanol_cv > 0),
    power_rpm_from          INTEGER      CHECK (power_rpm_from > 0),
    power_rpm_to            INTEGER      CHECK (power_rpm_to > 0),
    torque_kgfm             NUMERIC(5,2) CHECK (torque_kgfm > 0),
    torque_ethanol_kgfm     NUMERIC(5,2) CHECK (torque_ethanol_kgfm > 0),
    torque_rpm_from         INTEGER      CHECK (torque_rpm_from > 0),
    torque_rpm_to           INTEGER      CHECK (torque_rpm_to > 0),
    max_rpm                 INTEGER      CHECK (max_rpm > 0),

    -- Transmissão
    transmission            VARCHAR(15)  CHECK (transmission IN ('MANUAL','AUTOMATIC','CVT','AUTOMATED')),
    gears                   SMALLINT     CHECK (gears BETWEEN 1 AND 12),
    drivetrain              VARCHAR(5)   CHECK (drivetrain IN ('FWD','RWD','AWD')),

    -- Suspensão, freios e direção (texto livre: muita variação entre fabricantes)
    suspension_front        VARCHAR(120),
    suspension_rear         VARCHAR(120),
    brakes_front            VARCHAR(80),
    brakes_rear             VARCHAR(80),
    steering                VARCHAR(15)  CHECK (steering IN ('MECHANICAL','HYDRAULIC','ELECTRIC')),

    -- Rodas e pneus (formato "205/55 R16"; o flanco é calculado daqui)
    tires_front             VARCHAR(20),
    tires_rear              VARCHAR(20),

    -- Dimensões e peso
    length_mm               INTEGER      CHECK (length_mm > 0),
    width_mm                INTEGER      CHECK (width_mm > 0),
    height_mm               INTEGER      CHECK (height_mm > 0),
    wheelbase_mm            INTEGER      CHECK (wheelbase_mm > 0),
    front_track_mm          INTEGER      CHECK (front_track_mm > 0),
    rear_track_mm           INTEGER      CHECK (rear_track_mm > 0),
    weight_kg               INTEGER      CHECK (weight_kg > 0),
    trunk_l                 INTEGER      CHECK (trunk_l >= 0),
    fuel_tank_l             INTEGER      CHECK (fuel_tank_l > 0),
    payload_kg              INTEGER      CHECK (payload_kg > 0),
    seats                   SMALLINT     CHECK (seats BETWEEN 1 AND 12),
    doors                   SMALLINT     CHECK (doors BETWEEN 0 AND 6),

    -- Consumo (km/l). Mesmo esquema da potência: gasolina principal, etanol para flex.
    consumption_city_kml            NUMERIC(4,1) CHECK (consumption_city_kml > 0),
    consumption_highway_kml         NUMERIC(4,1) CHECK (consumption_highway_kml > 0),
    consumption_city_ethanol_kml    NUMERIC(4,1) CHECK (consumption_city_ethanol_kml > 0),
    consumption_highway_ethanol_kml NUMERIC(4,1) CHECK (consumption_highway_ethanol_kml > 0),

    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT ck_power_rpm  CHECK (power_rpm_to  IS NULL OR power_rpm_to  >= power_rpm_from),
    CONSTRAINT ck_torque_rpm CHECK (torque_rpm_to IS NULL OR torque_rpm_to >= torque_rpm_from)
);
