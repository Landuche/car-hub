// Espelho dos contratos do backend (dev.carhub.catalog.web.CatalogDtos).

export type BodyType = 'SEDAN' | 'HATCH' | 'SUV' | 'WAGON' | 'COUPE' | 'CONVERTIBLE' | 'PICKUP';
export type Fuel = 'GASOLINE' | 'ETHANOL' | 'FLEX' | 'DIESEL' | 'ELECTRIC';
export type Propulsion = 'COMBUSTION' | 'HYBRID' | 'ELECTRIC';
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
  consumption: Record<string, unknown>;
}

export interface VersionDetail {
  id: number;
  brand: Brand;
  model: CarModel;
  name: string;
  slug: string;
  year: number;
  generation: string | null;
  propulsion: Propulsion;
  fuel: Fuel;
  origin: Origin | null;
  fipeCode: string | null;
  photoUrl: string | null;
  sheet: TechnicalSheet;
  fipePriceCents: number | null;
  ratingAverage: number | null;
  ratingCount: number;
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
