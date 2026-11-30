-- Potência e torque no etanol (versões flex). Os campos de antes passam a ser os da gasolina
-- (ou do combustível único); estes ficam vazios em carro que não é flex.
ALTER TABLE technical_sheet
    ADD COLUMN power_cv_ethanol     NUMERIC(5,1) CHECK (power_cv_ethanol > 0),
    ADD COLUMN power_rpm_ethanol    INTEGER      CHECK (power_rpm_ethanol > 0),
    ADD COLUMN torque_kgfm_ethanol  NUMERIC(5,2) CHECK (torque_kgfm_ethanol > 0),
    ADD COLUMN torque_rpm_ethanol   INTEGER      CHECK (torque_rpm_ethanol > 0);
