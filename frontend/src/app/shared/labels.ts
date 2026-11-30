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
  STANDARD: 'De série',
  OPTIONAL: 'Opcional',
  ABSENT: 'Não tem',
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

/** Ângulos das fotos (catálogo e garagem), na ordem das galerias. */
export type PhotoAngle = 'FRONT_34' | 'FRONT' | 'SIDE' | 'REAR_34' | 'REAR' | 'INTERIOR' | 'ENGINE' | 'OTHER';

export const ANGLES: { key: PhotoAngle; label: string }[] = [
  { key: 'FRONT_34', label: 'Frente 3/4' },
  { key: 'FRONT', label: 'Frente' },
  { key: 'SIDE', label: 'Lateral' },
  { key: 'REAR_34', label: 'Traseira 3/4' },
  { key: 'REAR', label: 'Traseira' },
  { key: 'INTERIOR', label: 'Interior' },
  { key: 'ENGINE', label: 'Motor' },
  { key: 'OTHER', label: 'Outros' },
];

export const ANGLE_LABEL = Object.fromEntries(ANGLES.map((a) => [a.key, a.label])) as Record<PhotoAngle, string>;
