package dev.carhub.catalog.domain;

/**
 * Enums do catálogo. Persistidos como texto (VARCHAR + CHECK no banco).
 * Os rótulos em pt-BR ficam no front; aqui só os códigos estáveis.
 */
public final class Enums {

    private Enums() {
    }

    public enum BodyType { SEDAN, HATCH, SUV, WAGON, COUPE, CONVERTIBLE, PICKUP }

    /** Energia da versão: um campo só para combustão, híbridos e elétricos. */
    public enum Fuel { GASOLINE, ETHANOL, FLEX, DIESEL, HYBRID, PLUG_IN_HYBRID, ELECTRIC }

    /** Fonte de energia de uma linha de consumo. Define a unidade (km/l ou km/kWh). */
    public enum Energy {
        GASOLINE("km/l"), ETHANOL("km/l"), DIESEL("km/l"), ELECTRICITY("km/kWh");

        private final String unit;

        Energy(String unit) {
            this.unit = unit;
        }

        public String unit() {
            return unit;
        }
    }

    public enum Origin { NATIONAL, IMPORTED }

    public enum VersionStatus { ACTIVE, ARCHIVED }

    public enum EnginePosition { FRONT, MID, REAR }

    public enum EngineLayout { LONGITUDINAL, TRANSVERSE }

    public enum CylinderArrangement { INLINE, V, BOXER }

    public enum Valvetrain { SOHC, DOHC }

    public enum CamDrive { BELT, CHAIN, GEAR }

    public enum Aspiration { NATURAL, TURBO, SUPERCHARGER }

    public enum Transmission { MANUAL, AUTOMATIC, CVT, AUTOMATED }

    public enum Drivetrain { FWD, RWD, AWD }

    public enum Steering { MECHANICAL, HYDRAULIC, ELECTRIC }

    /** Equipamento na versão: de série, opcional ou não tem (null = sem informação). */
    public enum Availability { STANDARD, OPTIONAL, ABSENT }
}
