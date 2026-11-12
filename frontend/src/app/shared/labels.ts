import { BodyType, Energy, Fuel, Origin } from '../core/api/catalog.models';

export const BODY_LABEL: Record<BodyType, string> = {
  SEDAN: 'Sedã',
  HATCH: 'Hatch',
  SUV: 'SUV',
  WAGON: 'Perua',
  COUPE: 'Cupê',
  CONVERTIBLE: 'Conversível',
  PICKUP: 'Picape',
};

export const FUEL_LABEL: Record<Fuel, string> = {
  GASOLINE: 'Gasolina',
  ETHANOL: 'Etanol',
  FLEX: 'Flex',
  DIESEL: 'Diesel',
  HYBRID: 'Híbrido',
  PLUG_IN_HYBRID: 'Híbrido plug-in',
  ELECTRIC: 'Elétrico',
};

export const ENERGY_LABEL: Record<Energy, string> = {
  GASOLINE: 'gasolina',
  ETHANOL: 'etanol',
  DIESEL: 'diesel',
  ELECTRICITY: 'eletricidade',
};

export const ORIGIN_LABEL: Record<Origin, string> = {
  NATIONAL: 'Nacional',
  IMPORTED: 'Importado',
};

/** Rótulos dos enums da ficha técnica. */
export const ENUM_LABEL: Record<string, string> = {
  FRONT: 'Dianteiro',
  MID: 'Central',
  REAR: 'Traseiro',
  LONGITUDINAL: 'Longitudinal',
  TRANSVERSE: 'Transversal',
  INLINE: 'em linha',
  V: 'em V',
  BOXER: 'boxer',
  SOHC: 'Simples no cabeçote (SOHC)',
  DOHC: 'Duplo no cabeçote (DOHC)',
  BELT: 'Correia',
  CHAIN: 'Corrente',
  GEAR: 'Engrenagens',
  NATURAL: 'Aspirado',
  TURBO: 'Turbo',
  SUPERCHARGER: 'Compressor',
  MANUAL: 'Manual',
  AUTOMATIC: 'Automático',
  CVT: 'CVT',
  AUTOMATED: 'Automatizado',
  FWD: 'Dianteira',
  RWD: 'Traseira',
  AWD: 'Integral',
  MECHANICAL: 'Mecânica',
  HYDRAULIC: 'Hidráulica',
  ELECTRIC: 'Elétrica',
};
