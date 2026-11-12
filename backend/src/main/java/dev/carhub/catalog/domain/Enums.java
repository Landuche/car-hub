package dev.carhub.catalog.domain;

/**
 * Enums do catálogo. Persistidos como texto (VARCHAR + CHECK no banco).
 * Os rótulos em pt-BR ficam no front; aqui só os códigos estáveis.
 */
public final class Enums {

    private Enums() {
    }

    public enum BodyType { SEDAN, HATCH, SUV, WAGON, COUPE, CONVERTIBLE, PICKUP }

    public enum Propulsion { COMBUSTION, HYBRID, ELECTRIC }

    public enum Fuel { GASOLINE, ETHANOL, FLEX, DIESEL, ELECTRIC }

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
}
