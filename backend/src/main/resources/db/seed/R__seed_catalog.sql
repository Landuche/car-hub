-- =====================================================================
-- Seed do catálogo (perfil "seed"). Migration repetível e idempotente.
--
-- ATENÇÃO: aqui entram SÓ os fatos já descritos no SPEC.md (identidade da
-- versão + poucos campos da ficha). Os números da ficha (potência, torque,
-- dimensões, consumo...) serão preenchidos pelo dono do projeto a partir de
-- fontes próprias — não copiar de sites de terceiros.
-- =====================================================================

INSERT INTO brand (name, slug, country) VALUES
    ('BMW',        'bmw',        'DE'),
    ('Volkswagen', 'volkswagen', 'DE'),
    ('Honda',      'honda',      'JP')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO car_model (brand_id, name, slug, body_type)
SELECT b.id, m.name, m.slug, m.body_type
FROM (VALUES
    ('bmw',        'Série 3', 'serie-3', 'SEDAN'),
    ('volkswagen', 'Passat',  'passat',  'SEDAN'),
    ('honda',      'Civic',   'civic',   'SEDAN')
) AS m (brand_slug, name, slug, body_type)
JOIN brand b ON b.slug = m.brand_slug
ON CONFLICT (brand_id, slug) DO NOTHING;

INSERT INTO car_version (model_id, model_year, name, slug, generation, propulsion, fuel, origin)
SELECT cm.id, v.model_year, v.name, v.slug, v.generation, 'COMBUSTION', v.fuel, v.origin
FROM (VALUES
    ('bmw',        'serie-3', 1999, '323i 2.5',    '323i-2-5',    'E46',          'GASOLINE', 'IMPORTED'),
    ('volkswagen', 'passat',  1999, '2.8 V6',      '2-8-v6',      'B5',           'GASOLINE', 'IMPORTED'),
    ('honda',      'civic',   2010, 'LXS 1.8 AT',  'lxs-1-8-at',  '8ª geração',   'FLEX',     'NATIONAL')
) AS v (brand_slug, model_slug, model_year, name, slug, generation, fuel, origin)
JOIN brand b      ON b.slug = v.brand_slug
JOIN car_model cm ON cm.brand_id = b.id AND cm.slug = v.model_slug
ON CONFLICT (model_id, model_year, slug) DO NOTHING;

-- Ficha: apenas o que o SPEC.md afirma.
INSERT INTO technical_sheet (version_id, cylinders, cylinder_arrangement, transmission, gears, drivetrain)
SELECT cv.id, s.cylinders, s.arrangement, s.transmission, s.gears, s.drivetrain
FROM (VALUES
    ('serie-3', '323i-2-5',   6,    'INLINE', 'AUTOMATIC', NULL::smallint, 'RWD'),
    ('passat',  '2-8-v6',     6,    'V',      'MANUAL',    5::smallint,    NULL),
    ('civic',   'lxs-1-8-at', NULL, NULL,     'AUTOMATIC', NULL::smallint, NULL)
) AS s (model_slug, version_slug, cylinders, arrangement, transmission, gears, drivetrain)
JOIN car_model cm   ON cm.slug = s.model_slug
JOIN car_version cv ON cv.model_id = cm.id AND cv.slug = s.version_slug
ON CONFLICT (version_id) DO NOTHING;
