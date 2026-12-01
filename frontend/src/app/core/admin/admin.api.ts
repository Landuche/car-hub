import { HttpClient, HttpEventType } from '@angular/common/http';
import type { PhotoAngle } from '../../shared/labels';
import { Injectable, inject } from '@angular/core';
import { filter, firstValueFrom, map, tap } from 'rxjs';
import { BodyType, Brand, CarModel, Consumption, Fuel, Origin, VersionDetail } from '../api/catalog.models';

export interface VersionInput {
  year: number;
  name: string;
  generation: string | null;
  fuel: Fuel;
  origin: Origin | null;
  fipeCode: string | null;
}

export interface SheetInput {
  performance: Record<string, unknown>;
  engine: Record<string, unknown>;
  drive: Record<string, unknown>;
  chassis: Record<string, unknown>;
  dimensions: Record<string, unknown>;
  equipment: Record<string, unknown>;
  consumption: Omit<Consumption, 'unit'>[];
}

export type ImportStatus = 'CREATED' | 'UPDATED' | 'ERROR';

export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  failed: number;
  items: { index: number; label: string; status: ImportStatus; errors: string[] }[];
}

/** Erro do backend já mastigado para a tela. */
export type FipeSyncStatus = 'OK' | 'NOT_FOUND' | 'ERROR';

/** Vínculo da versão com a FIPE (null = ainda não sincronizada). */
export interface FipeSyncState {
  versionId: number;
  fipeCode: string;
  yearCode: string | null;
  yearLabel: string | null;
  status: FipeSyncStatus;
  message: string | null;
  checkedMonth: string | null;
  checkedAt: string;
}

export interface FipeRunReport {
  startedAt: string;
  finishedAt: string;
  reference: string | null;
  linked: number;
  updated: number;
  removed: number;
  notFound: number;
  errors: number;
  pending: number;
  requests: number;
  quotaExceeded: boolean;
  failure: string | null;
}

export interface FipeAdminStatus {
  enabled: boolean;
  hasToken: boolean;
  running: boolean;
  lastRun: FipeRunReport | null;
}

export interface FipePriceRow {
  fipeCode: string;
  year: number;
  month: string;
  price: number;
}

export interface FipePriceReport {
  total: number;
  saved: number;
  keptApi: number;
  unmatched: number;
  errors: { index: number; message: string }[];
}


export { toProblem } from '../api/problem';
export type { ApiProblem } from '../api/problem';

/** Escrita do catálogo (leitura usa os endpoints públicos do CatalogApi). */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  createBrand(name: string, country: string | null) {
    return firstValueFrom(this.http.post<Brand>('/api/admin/brands', { name, country }));
  }

  createModel(brandId: number, name: string, bodyType: BodyType) {
    return firstValueFrom(this.http.post<CarModel>(`/api/admin/brands/${brandId}/models`, { name, bodyType }));
  }

  createVersion(modelId: number, input: VersionInput) {
    return firstValueFrom(this.http.post<VersionDetail>(`/api/admin/models/${modelId}/versions`, input));
  }

  updateVersion(id: number, input: VersionInput) {
    return firstValueFrom(this.http.put<VersionDetail>(`/api/admin/versions/${id}`, input));
  }

  /** Envia a foto já preparada; `onProgress` recebe 0–1 durante o upload. */
  uploadPhoto(id: number, photo: Blob, onProgress: (fraction: number) => void) {
    const body = new FormData();
    body.append('file', photo, 'foto.jpg');
    return firstValueFrom(
      this.http
        .post<VersionDetail>(`/api/admin/versions/${id}/photo`, body, { reportProgress: true, observe: 'events' })
        .pipe(
          tap((e) => e.type === HttpEventType.UploadProgress && e.total && onProgress(e.loaded / e.total)),
          filter((e) => e.type === HttpEventType.Response),
          map((e) => e.body!),
        ),
    );
  }

  /** Foto oficial de um ângulo (em ângulo único, substitui a anterior). */
  putPhoto(id: number, angle: PhotoAngle, photo: Blob) {
    const body = new FormData();
    body.append('file', photo, 'foto.jpg');
    return firstValueFrom(this.http.post<VersionDetail>(`/api/admin/versions/${id}/photos`, body, { params: { angle } }));
  }

  /** Exclui a versão de vez (409 se alguém avaliou ou tem na garagem). Modelo/marca vazios saem junto. */
  deleteVersion(id: number) {
    return firstValueFrom(
      this.http.delete<{ modelRemoved: boolean; brandRemoved: boolean }>(`/api/admin/versions/${id}`),
    );
  }

  deletePhoto(id: number, photoId: number) {
    return firstValueFrom(this.http.delete<VersionDetail>(`/api/admin/versions/${id}/photos/${photoId}`));
  }

  /** Moderação: esconde (ou mostra) uma foto de dono na página da versão. */
  hideOwnerPhoto(photoId: number, hidden: boolean) {
    return firstValueFrom(
      this.http.put<void>(`/api/admin/owner-photos/${photoId}/hidden`, null, { params: { value: hidden } }),
    );
  }

  removePhoto(id: number) {
    return firstValueFrom(this.http.delete<VersionDetail>(`/api/admin/versions/${id}/photo`));
  }

  /** Importação em lote; com dryRun nada é gravado. */
  importVersions(versions: Record<string, unknown>[], dryRun: boolean) {
    return firstValueFrom(
      this.http.post<ImportReport>('/api/admin/import', { versions }, { params: { dryRun: String(dryRun) } }),
    );
  }

  /** Identificação + ficha numa transação (o que a tela de edição usa). */
  saveFull(id: number, version: VersionInput, sheet: SheetInput) {
    return firstValueFrom(this.http.put<VersionDetail>(`/api/admin/versions/${id}/full`, { version, sheet }));
  }

  // ---- FIPE ----------------------------------------------------------------

  fipeStatus() {
    return firstValueFrom(this.http.get<FipeAdminStatus>('/api/admin/fipe'));
  }

  /** Dispara a sincronização geral em segundo plano. */
  fipeSyncAll() {
    return firstValueFrom(this.http.post<FipeAdminStatus>('/api/admin/fipe/sync', null));
  }

  fipeState(versionId: number) {
    return firstValueFrom(this.http.get<FipeSyncState | null>(`/api/admin/versions/${versionId}/fipe`));
  }

  /** Refaz o vínculo da versão agora (espera a resposta da FIPE). */
  fipeSyncVersion(versionId: number) {
    return firstValueFrom(this.http.post<FipeSyncState>(`/api/admin/versions/${versionId}/fipe/sync`, null));
  }

  importFipePrices(prices: FipePriceRow[]) {
    return firstValueFrom(this.http.post<FipePriceReport>('/api/admin/fipe/prices', { prices }));
  }

  replaceSheet(id: number, sheet: SheetInput) {
    return firstValueFrom(this.http.put<VersionDetail>(`/api/admin/versions/${id}/sheet`, sheet));
  }
}
