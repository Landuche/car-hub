package dev.carhub.catalog.domain;

/**
 * Ângulos das fotos (catálogo e garagem). A ordem aqui é a ordem das galerias.
 * Em OTHER cabem várias fotos; nos demais, o catálogo tem no máximo uma por versão.
 */
public enum PhotoAngle {
    FRONT_34, FRONT, SIDE, REAR_34, REAR, INTERIOR, ENGINE, OTHER;

    public boolean single() {
        return this != OTHER;
    }
}
