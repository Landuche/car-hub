import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type Criterion =
  | 'PERFORMANCE'
  | 'ECONOMY'
  | 'COMFORT'
  | 'HANDLING'
  | 'SPACE'
  | 'FINISH'
  | 'MAINTENANCE'
  | 'RELIABILITY'
  | 'VALUE';

/** Critérios na ordem das telas, com uma dica do que avaliar. */
export const CRITERIA: { key: Criterion; label: string; hint: string }[] = [
  { key: 'PERFORMANCE', label: 'Desempenho', hint: 'Motor, retomadas, câmbio' },
  { key: 'ECONOMY', label: 'Consumo', hint: 'Na vida real, não no catálogo' },
  { key: 'COMFORT', label: 'Conforto', hint: 'Suspensão, bancos, ruído' },
  { key: 'HANDLING', label: 'Estabilidade', hint: 'Curvas, freios, direção' },
  { key: 'SPACE', label: 'Espaço', hint: 'Cabine e porta-malas' },
  { key: 'FINISH', label: 'Acabamento', hint: 'Materiais e montagem' },
  { key: 'MAINTENANCE', label: 'Manutenção', hint: 'Custo e facilidade de peças' },
  { key: 'RELIABILITY', label: 'Confiabilidade', hint: 'Quebra pouco? Deixou na mão?' },
  { key: 'VALUE', label: 'Custo-benefício', hint: 'Vale o que custa?' },
];

export const CRITERION_LABEL = Object.fromEntries(CRITERIA.map((c) => [c.key, c.label])) as Record<Criterion, string>;

/** Mínimo de critérios com nota (os outros podem ficar em "não sei"). */
export const MIN_RATED = 3;

export interface Review {
  id: number;
  author: { name: string; slug: string; photoUrl: string | null };
  version: { id: number; brand: string; model: string; name: string; year: number };
  /** Média dos critérios avaliados. */
  overall: number;
  scores: Partial<Record<Criterion, number>>;
  text: string | null;
  /** "Tenho/tive este carro". */
  owned: boolean;
  createdAt: string;
  edited: boolean;
}

export interface ReviewPage {
  items: Review[];
  total: number;
  page: number;
  size: number;
  hasMore: boolean;
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  /** Quantas avaliações em cada nota geral arredondada (índice 0 a 10). */
  distribution: number[];
  /** Média de cada critério (só os que alguém avaliou). */
  criteria: Partial<Record<Criterion, number>>;
}

export const REVIEW_MAX = 2000;

@Injectable({ providedIn: 'root' })
export class ReviewsApi {
  private readonly http = inject(HttpClient);

  summary(versionId: () => number | undefined) {
    return httpResource<ReviewSummary>(() => (versionId() ? `/api/versions/${versionId()}/reviews/summary` : undefined));
  }

  page(versionId: number, page: number, size = 10) {
    return firstValueFrom(this.http.get<ReviewPage>(`/api/versions/${versionId}/reviews`, { params: { page, size } }));
  }

  ofUser(slug: string, page: number, size = 10) {
    return firstValueFrom(
      this.http.get<ReviewPage>(`/api/users/${encodeURIComponent(slug)}/reviews`, { params: { page, size } }),
    );
  }

  /** null quando ainda não avaliou (204). */
  mine(versionId: number) {
    return firstValueFrom(this.http.get<Review | null>(`/api/me/reviews/${versionId}`));
  }

  save(versionId: number, scores: Partial<Record<Criterion, number>>, text: string | null, owned: boolean) {
    return firstValueFrom(this.http.put<Review>(`/api/me/reviews/${versionId}`, { scores, text, owned }));
  }

  remove(versionId: number) {
    return firstValueFrom(this.http.delete<void>(`/api/me/reviews/${versionId}`));
  }

  /** Moderação (ADMIN). */
  moderate(reviewId: number) {
    return firstValueFrom(this.http.delete<void>(`/api/admin/reviews/${reviewId}`));
  }
}
