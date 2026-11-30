-- Equipamentos da versão. Cada item: de série (STANDARD), opcional (OPTIONAL), não tem (ABSENT)
-- ou NULL = sem informação (nunca vira "não tem" sozinho).
ALTER TABLE technical_sheet
    -- Segurança
    ADD COLUMN airbags              SMALLINT CHECK (airbags BETWEEN 0 AND 12),
    ADD COLUMN ncap_stars           SMALLINT CHECK (ncap_stars BETWEEN 0 AND 5),
    ADD COLUMN ncap_year            SMALLINT CHECK (ncap_year BETWEEN 1997 AND 2100),
    ADD COLUMN eq_abs               VARCHAR(10) CHECK (eq_abs IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_stability         VARCHAR(10) CHECK (eq_stability IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_traction          VARCHAR(10) CHECK (eq_traction IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_isofix            VARCHAR(10) CHECK (eq_isofix IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_hill_assist       VARCHAR(10) CHECK (eq_hill_assist IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_auto_braking      VARCHAR(10) CHECK (eq_auto_braking IN ('STANDARD','OPTIONAL','ABSENT')),
    -- Conforto e tecnologia
    ADD COLUMN eq_air_conditioning  VARCHAR(10) CHECK (eq_air_conditioning IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_climate_control   VARCHAR(10) CHECK (eq_climate_control IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_smartphone        VARCHAR(10) CHECK (eq_smartphone IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_rear_camera       VARCHAR(10) CHECK (eq_rear_camera IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_parking_sensors   VARCHAR(10) CHECK (eq_parking_sensors IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_cruise_control    VARCHAR(10) CHECK (eq_cruise_control IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_adaptive_cruise   VARCHAR(10) CHECK (eq_adaptive_cruise IN ('STANDARD','OPTIONAL','ABSENT')),
    ADD COLUMN eq_led_headlights    VARCHAR(10) CHECK (eq_led_headlights IN ('STANDARD','OPTIONAL','ABSENT'));
