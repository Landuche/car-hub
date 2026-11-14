-- Avaliação por critérios: cada um de 0 a 10, opcional ("não sei"); a nota geral é a média dos preenchidos.
-- O texto vira opcional.
ALTER TABLE review
    ADD COLUMN performance  SMALLINT CHECK (performance  BETWEEN 0 AND 10),
    ADD COLUMN economy      SMALLINT CHECK (economy      BETWEEN 0 AND 10),
    ADD COLUMN comfort      SMALLINT CHECK (comfort      BETWEEN 0 AND 10),
    ADD COLUMN handling     SMALLINT CHECK (handling     BETWEEN 0 AND 10),
    ADD COLUMN space        SMALLINT CHECK (space        BETWEEN 0 AND 10),
    ADD COLUMN finish       SMALLINT CHECK (finish       BETWEEN 0 AND 10),
    ADD COLUMN maintenance  SMALLINT CHECK (maintenance  BETWEEN 0 AND 10),
    ADD COLUMN reliability  SMALLINT CHECK (reliability  BETWEEN 0 AND 10),
    ADD COLUMN value        SMALLINT CHECK (value        BETWEEN 0 AND 10);

-- Avaliações antigas (nota única): a nota vale para todos os critérios.
UPDATE review SET performance = score, economy = score, comfort = score, handling = score, space = score,
                  finish = score, maintenance = score, reliability = score, value = score;

-- Nota geral com uma casa (média dos critérios, calculada na gravação).
ALTER TABLE review ALTER COLUMN score TYPE NUMERIC(3,1);

ALTER TABLE review ALTER COLUMN body DROP NOT NULL;
ALTER TABLE review DROP CONSTRAINT review_body_check;
ALTER TABLE review ADD CONSTRAINT review_body_check CHECK (body IS NULL OR char_length(body) BETWEEN 1 AND 2000);

-- Pelo menos três critérios avaliados.
ALTER TABLE review ADD CONSTRAINT review_min_criteria CHECK (
    (performance IS NOT NULL)::int + (economy IS NOT NULL)::int + (comfort IS NOT NULL)::int
  + (handling IS NOT NULL)::int + (space IS NOT NULL)::int + (finish IS NOT NULL)::int
  + (maintenance IS NOT NULL)::int + (reliability IS NOT NULL)::int + (value IS NOT NULL)::int >= 3
);
