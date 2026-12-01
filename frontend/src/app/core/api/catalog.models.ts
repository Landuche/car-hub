import type { Criterion } from './reviews.api';
import type { PhotoAngle } from '../../shared/labels';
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
  /** Miniatura (640 px) da capa, para cards; sem miniatura, a própria foto. */
  thumbUrl: string | null;
  fipePriceCents: number | null;
  ratingAverage: number | null;
  ratingCount: number;
  /** Números de vitrine (null quando a ficha não tem). */
  powerCv: number | null;
  accel0To100S: number | null;
  cityKmL: number | null;
}

/** Ficha agrupada por seção; todos os campos podem ser null. */
export interface TechnicalSheet {
  performance: Record<string, unknown>;
  engine: Record<string, unknown>;
  drive: Record<string, unknown>;
  chassis: Record<string, unknown>;
  dimensions: Record<string, unknown>;
  /** Itens: STANDARD (de série) | OPTIONAL | ABSENT; null = sem informação. Mais airbags e Latin NCAP. */
  equipment: Record<string, unknown>;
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
  /** Mês de referência do preço FIPE ("2026-11"). */
  fipeMonth: string | null;
  ratingAverage: number | null;
  ratingCount: number;
  /** Média de cada critério da opinião dos donos ("ECONOMY" → 8.2). */
  ratingCriteria: Partial<Record<Criterion, number>>;
  /** Fotos oficiais na ordem dos ângulos (a primeira é a capa). */
  photos: CatalogPhoto[];
  /** Fotos que os donos autorizaram mostrar (mais recentes primeiro). */
  ownerPhotos: OwnerPhoto[];
}

export interface CatalogPhoto {
  id: number;
  angle: PhotoAngle;
  url: string;
  thumbUrl: string;
}

export interface OwnerPhoto {
  id: number;
  angle: PhotoAngle | null;
  url: string;
  thumbUrl: string;
  carId: number;
  ownerName: string;
  ownerSlug: string;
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

/** Ordem da busca; ausente = mais relevantes (visitas do mês, depois de sempre, depois ano). */
export type SearchOrder = 'popular' | 'newest' | 'oldest';

export interface SearchFilter {
  q?: string;
  order?: SearchOrder | null;
  brand?: number | null;
  model?: number | null;
  body?: BodyType | null;
  yearFrom?: number | null;
  yearTo?: number | null;
  fuel?: Fuel | null;
  page?: number;
  size?: number;
}

/** GET /api/versions/{id}/fipe-history — o histórico é montado mês a mês pelo CarHub. */
export interface FipeHistory {
  versionId: number;
  fipeCode: string | null;
  /** Ano-combustível usado na FIPE ("2026 Flex"). */
  yearLabel: string | null;
  /** Preço de 0 km (a FIPE ainda não lista o ano da versão). */
  zeroKm: boolean;
  points: FipePoint[];
  latest: { priceCents: number; month: string } | null;
  changeTotalPct: number | null;
  change12mPct: number | null;
}

export interface FipePoint {
  month: string;
  priceCents: number;
  source: 'API' | 'IMPORT';
}

/** GET /api/versions/{id}/standing — onde a versão fica no catálogo em cada número-chave. */
export interface Standing {
  versionId: number;
  bodyType: BodyType;
  metrics: StandingMetric[];
}

export interface StandingMetric {
  key: 'power' | 'torque' | 'accel' | 'topSpeed' | 'weightToPower' | 'cityConsumption' | 'trunk';
  direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER';
  value: number;
  /** Carroceria comparada (null = catálogo todo, quando há poucos carros dela). */
  scope: BodyType | null;
  /** Valores de todo o escopo, incluindo o deste carro, em ordem crescente. */
  values: number[];
  /** Quantos carros do escopo ficam atrás deste. */
  beaten: number;
}

/** GET /api/home: tudo escolhido pelas visitas (sem visitas, pelos mais novos). */
export interface HomeData {
  /** Até 20 versões relevantes com foto e ficha (a vitrine sorteia uma). */
  spotlight: VersionSummary[];
  models: { id: number; name: string; brand: string }[];
  /** Comparativo em destaque (2 ou 3 versões; vazio se não houver o que comparar). */
  featured: VersionSummary[];
}

/** GET /api/compare/related: um comparativo sugerido (a versão já aberta vem primeiro). */
export interface RelatedCompare {
  versions: VersionSummary[];
  score: number;
}
