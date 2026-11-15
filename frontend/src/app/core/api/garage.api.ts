import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { PhotoAngle } from '../../shared/labels';

export interface GarageVersion {
  id: number;
  brand: string;
  model: string;
  name: string;
  year: number;
}

/** Card no perfil (capa em miniatura ou a foto da versão). */
export interface GarageCard {
  id: number;
  nickname: string | null;
  description: string | null;
  /** true = tem agora; false = já teve. */
  current: boolean;
  version: GarageVersion;
  coverUrl: string | null;
  photoCount: number;
}

export interface GaragePhoto {
  id: number;
  url: string;
  thumbUrl: string;
  angle: PhotoAngle | null;
  /** Escondida pela moderação da página da versão (continua na garagem). */
  hidden: boolean;
}

export interface GarageCar {
  id: number;
  owner: { name: string; slug: string; photoUrl: string | null };
  nickname: string | null;
  description: string | null;
  current: boolean;
  /** Fotos aparecem na página da versão (o dono autorizou). */
  sharePhotos: boolean;
  version: GarageVersion;
  coverPhotoId: number | null;
  photos: GaragePhoto[];
  /** Foto da versão no catálogo, para quando o carro ainda não tem fotos. */
  fallbackPhotoUrl: string | null;
  createdAt: string;
}

export const MAX_GARAGE_PHOTOS = 10;

@Injectable({ providedIn: 'root' })
export class GarageApi {
  private readonly http = inject(HttpClient);

  ofUser(slug: string) {
    return firstValueFrom(this.http.get<GarageCard[]>(`/api/users/${encodeURIComponent(slug)}/garage`));
  }

  car(id: number) {
    return firstValueFrom(this.http.get<GarageCar>(`/api/garage/${id}`));
  }

  add(versionId: number, nickname: string | null = null, description: string | null = null, current = true) {
    return firstValueFrom(this.http.post<GarageCar>('/api/me/garage', { versionId, nickname, description, current }));
  }

  update(id: number, nickname: string | null, description: string | null, current: boolean,
         sharePhotos: boolean, rightsConfirmed = false) {
    return firstValueFrom(
      this.http.put<GarageCar>(`/api/me/garage/${id}`, { nickname, description, current, sharePhotos, rightsConfirmed }),
    );
  }

  setAngle(id: number, photoId: number, angle: PhotoAngle | null) {
    return firstValueFrom(
      this.http.put<GarageCar>(`/api/me/garage/${id}/photos/${photoId}/angle`, null, angle ? { params: { value: angle } } : {}),
    );
  }

  remove(id: number) {
    return firstValueFrom(this.http.delete<void>(`/api/me/garage/${id}`));
  }

  reorder(ids: number[]) {
    return firstValueFrom(this.http.put<GarageCard[]>('/api/me/garage/order', { ids }));
  }

  addPhoto(id: number, photo: Blob) {
    const body = new FormData();
    body.append('file', photo, 'foto.jpg');
    return firstValueFrom(this.http.post<GarageCar>(`/api/me/garage/${id}/photos`, body));
  }

  removePhoto(id: number, photoId: number) {
    return firstValueFrom(this.http.delete<GarageCar>(`/api/me/garage/${id}/photos/${photoId}`));
  }

  setCover(id: number, photoId: number) {
    return firstValueFrom(this.http.put<GarageCar>(`/api/me/garage/${id}/cover/${photoId}`, null));
  }
}
