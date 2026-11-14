import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Me } from './auth.service';

/** Perfil público (sem e-mail). Garagem e avaliações chegam nos próximos marcos. */
export interface PublicProfile {
  name: string;
  slug: string;
  bio: string | null;
  photoUrl: string | null;
  memberSince: string;
}

@Injectable({ providedIn: 'root' })
export class AccountApi {
  private readonly http = inject(HttpClient);

  updateProfile(name: string, bio: string | null) {
    return firstValueFrom(this.http.put<Me>('/api/me', { name, bio }));
  }

  uploadPhoto(photo: Blob) {
    const body = new FormData();
    body.append('file', photo, 'foto.jpg');
    return firstValueFrom(this.http.post<Me>('/api/me/photo', body));
  }

  removePhoto() {
    return firstValueFrom(this.http.delete<Me>('/api/me/photo'));
  }

  profile(slug: () => string | undefined) {
    return httpResource<PublicProfile>(() => (slug() ? `/api/users/${encodeURIComponent(slug()!)}` : undefined));
  }
}
