import { HttpClient, HttpParams, httpResource } from '@angular/common/http';
import { Injectable, inject, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Brand, CarModel, Comparison, FipeHistory, Page, SearchFilter, Standing, VersionDetail, VersionSummary } from './catalog.models';

/**
 * Leituras do catálogo como httpResource: cada chamada devolve um recurso
 * reativo (value / isLoading / error) que refaz a requisição quando o
 * sinal de entrada muda.
 */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);

  search(filter: () => SearchFilter | undefined) {
    return httpResource<Page<VersionSummary>>(() => {
      const f = filter();
      return f ? { url: '/api/versions', params: toParams(f) } : undefined;
    });
  }

  version(id: () => number | undefined) {
    return httpResource<VersionDetail>(() => {
      const v = id();
      return v ? `/api/versions/${v}` : undefined;
    });
  }

  standing(id: () => number | undefined) {
    return httpResource<Standing>(() => {
      const v = id();
      return v ? `/api/versions/${v}/standing` : undefined;
    });
  }

  fipeHistory(id: () => number | undefined) {
    return httpResource<FipeHistory>(() => {
      const v = id();
      return v ? `/api/versions/${v}/fipe-history` : undefined;
    });
  }

  /** Históricos de várias versões de uma vez (gráfico do comparativo). */
  fipeHistories(ids: () => number[]) {
    return resource({
      params: () => {
        const v = ids();
        return v.length ? v : undefined;
      },
      loader: ({ params }) =>
        Promise.all(
          params.map((id) =>
            firstValueFrom(this.http.get<FipeHistory>(`/api/versions/${id}/fipe-history`)).catch(() => null),
          ),
        ),
    });
  }

  compare(ids: () => number[]) {
    return httpResource<Comparison>(() => {
      const v = ids();
      return v.length ? { url: '/api/compare', params: { ids: v.join(',') } } : undefined;
    });
  }

  brands() {
    return httpResource<Brand[]>(() => '/api/brands', { defaultValue: [] });
  }

  models(brandId: () => number | undefined) {
    return httpResource<CarModel[]>(() => (brandId() ? `/api/brands/${brandId()}/models` : undefined), {
      defaultValue: [],
    });
  }

  modelVersions(modelId: () => number | undefined) {
    return httpResource<VersionSummary[]>(() => (modelId() ? `/api/models/${modelId()}/versions` : undefined), {
      defaultValue: [],
    });
  }
}

function toParams(f: SearchFilter): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(f)) {
    if (v !== null && v !== undefined && v !== '') {
      p = p.set(k, String(v));
    }
  }
  return p;
}
