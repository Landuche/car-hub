import { HttpClient, HttpErrorResponse, HttpEventType } from '@angular/common/http';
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
export interface ApiProblem {
  title: string;
  detail: string;
  /** "engine.powerCv" → mensagem. */
  fields: Record<string, string>;
}

export function toProblem(e: unknown): ApiProblem {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 401) return { title: 'Sessão expirada', detail: 'Entre de novo com o token.', fields: {} };
    const body = e.error ?? {};
    const fields: Record<string, string> = {};
    for (const err of body.errors ?? []) fields[err.field] = err.message;
    return { title: body.title ?? 'Erro', detail: body.detail ?? 'Não deu para salvar.', fields };
  }
  return { title: 'Erro', detail: 'Não deu para falar com o servidor.', fields: {} };
}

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

  replaceSheet(id: number, sheet: SheetInput) {
    return firstValueFrom(this.http.put<VersionDetail>(`/api/admin/versions/${id}/sheet`, sheet));
  }
}
