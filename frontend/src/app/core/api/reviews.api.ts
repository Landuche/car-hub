import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Review {
  id: number;
  author: { name: string; slug: string; photoUrl: string | null };
  version: { id: number; brand: string; model: string; name: string; year: number };
  score: number;
  text: string;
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
  /** Quantas avaliações em cada nota (índice 0 a 10). */
  distribution: number[];
}

export const REVIEW_MIN = 20;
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

  save(versionId: number, score: number, text: string, owned: boolean) {
    return firstValueFrom(this.http.put<Review>(`/api/me/reviews/${versionId}`, { score, text, owned }));
  }

  remove(versionId: number) {
    return firstValueFrom(this.http.delete<void>(`/api/me/reviews/${versionId}`));
  }

  /** Moderação (ADMIN). */
  moderate(reviewId: number) {
    return firstValueFrom(this.http.delete<void>(`/api/admin/reviews/${reviewId}`));
  }
}
