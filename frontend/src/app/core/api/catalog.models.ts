// Espelho dos contratos do backend (dev.carhub.catalog.web.CatalogDtos).

export type BodyType = 'SEDAN' | 'HATCH' | 'SUV' | 'WAGON' | 'COUPE' | 'CONVERTIBLE' | 'PICKUP';
export type Fuel = 'GASOLINE' | 'ETHANOL' | 'FLEX' | 'DIESEL' | 'HYBRID' | 'PLUG_IN_HYBRID' | 'ELECTRIC';
export type Energy = 'GASOLINE' | 'ETHANOL' | 'DIESEL' | 'ELECTRICITY';
export type Origin = 'NATIONAL' | 'IMPORTED';

export interface Page<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  country: string | null;
}

export interface CarModel {
  id: number;
  brandId: number;
  name: string;
  slug: string;
  bodyType: BodyType;
}

export interface VersionSummary {
  id: number;
  brand: string;
  model: string;
  name: string;
  year: number;
  generation: string | null;
  bodyType: BodyType;
  fuel: Fuel;
  photoUrl: string | null;
  fipePriceCents: number | null;
  ratingAverage: number | null;
  ratingCount: number;
}

/** Ficha agrupada por seção; todos os campos podem ser null. */
export interface TechnicalSheet {
  performance: Record<string, unknown>;
  engine: Record<string, unknown>;
  drive: Record<string, unknown>;
  chassis: Record<string, unknown>;
  dimensions: Record<string, unknown>;
  consumption: Consumption[];
}

/** Consumo de uma fonte de energia (flex tem duas linhas, elétrico usa km/kWh). */
export interface Consumption {
  energy: Energy;
  city: number | null;
  highway: number | null;
  unit: string;
}

export interface VersionDetail {
  id: number;
  brand: Brand;
  model: CarModel;
  name: string;
  slug: string;
  year: number;
  generation: string | null;
  fuel: Fuel;
  origin: Origin | null;
  fipeCode: string | null;
  photoUrl: string | null;
  sheet: TechnicalSheet;
  metrics: DerivedMetrics;
  fipePriceCents: number | null;
  ratingAverage: number | null;
  ratingCount: number;
}

/** Números calculados no backend a partir da ficha (null quando falta entrada). */
export interface DerivedMetrics {
  weightToPowerKgPerCv: number | null;
  weightToTorqueKgPerKgfm: number | null;
  specificPowerCvPerL: number | null;
  specificTorqueKgfmPerL: number | null;
  unitDisplacementCc: number | null;
  sidewallFrontMm: number | null;
  bestCity: ConsumptionPick | null;
  bestHighway: ConsumptionPick | null;
  range: RangeFigure[];
}

export interface ConsumptionPick {
  energy: Energy;
  value: number;
  unit: string;
}

export interface RangeFigure {
  energy: Energy;
  cityKm: number | null;
  highwayKm: number | null;
}

export type Mark = 'BEST' | 'MID' | 'WORST';
export type Direction = 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER' | 'NEUTRAL';

/** GET /api/compare: marcas por chave de atributo, uma por versão (na ordem pedida). */
export interface Comparison {
  versions: VersionDetail[];
  marks: Record<string, (Mark | null)[]>;
  directions: Record<string, Direction>;
}

export interface SearchFilter {
  q?: string;
  brand?: number | null;
  body?: BodyType | null;
  yearFrom?: number | null;
  yearTo?: number | null;
  fuel?: Fuel | null;
  page?: number;
  size?: number;
}
