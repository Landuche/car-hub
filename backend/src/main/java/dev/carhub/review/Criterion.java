package dev.carhub.review;

/**
 * Critérios da avaliação, cada um de 0 a 10 e opcional. A ordem aqui é a ordem das telas.
 * {@code column} é a coluna na tabela review (nome fixo: nunca vem do usuário).
 */
public enum Criterion {
    PERFORMANCE("performance"),
    ECONOMY("economy"),
    COMFORT("comfort"),
    HANDLING("handling"),
    SPACE("space"),
    FINISH("finish"),
    MAINTENANCE("maintenance"),
    RELIABILITY("reliability"),
    VALUE("value");

    /** Mínimo de critérios preenchidos para a avaliação valer. */
    public static final int MIN_RATED = 3;

    private final String column;

    Criterion(String column) {
        this.column = column;
    }

    public String column() {
        return column;
    }
}
