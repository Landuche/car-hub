import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, numberAttribute, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { GarageApi, GarageCar, MAX_GARAGE_PHOTOS } from '../../core/api/garage.api';
import { toProblem } from '../../core/api/problem';
import { Notice } from '../../core/notice';
import { AuthService } from '../../core/auth/auth.service';
import { ImagePrepError, prepareImage } from '../../shared/image-prep';
import { Avatar } from '../../shared/ui/avatar';
import { CarArt } from '../../shared/ui/car-art';
import { ANGLES, ANGLE_LABEL, PhotoAngle } from '../../shared/labels';

/**
 * /garagem/:id — um carro da garagem de alguém: galeria, apelido, história e link para a ficha.
 * O dono vê os controles de edição na própria página (fotos, capa, textos, apagar).
 */
@Component({
  selector: 'app-garage-car-page',
  imports: [RouterLink, Avatar, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (notFound()) {
      <div class="mx-auto mt-20 max-w-md text-center">
        <p class="display text-3xl">Carro não encontrado.</p>
        <p class="mt-2 text-sm text-ink-2">Ele pode ter saído da garagem.</p>
        <a routerLink="/" class="btn-primary mt-5">Voltar ao catálogo</a>
      </div>
    } @else if (car(); as c) {
      <nav class="flex items-center gap-1.5 pt-6 text-sm text-ink-3" aria-label="Trilha">
        <a [routerLink]="['/u', c.owner.slug]" class="flex items-center gap-1.5 hover:text-ink">
          <app-avatar class="size-5" [size]="20" [name]="c.owner.name" [photoUrl]="c.owner.photoUrl" /> {{ c.owner.name }}
        </a>
        <span aria-hidden="true">/</span>
        <span>Garagem</span>
      </nav>

      <section class="mt-5 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
        <!-- Galeria -->
        <div>
          <div class="card relative aspect-[16/10] overflow-hidden rounded-3xl">
            @if (selected(); as p) {
              <img [src]="p.url" [alt]="title()" class="h-full w-full object-cover" />
            } @else {
              <app-car-art class="h-full w-full" [photoUrl]="c.fallbackPhotoUrl" [label]="title()" />
              @if (c.fallbackPhotoUrl) {
                <span class="absolute bottom-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-[11px] text-white backdrop-blur">Foto do catálogo</span>
              }
            }
          </div>
          @if (c.photos.length > 1 || isOwner()) {
            <div class="mt-3 flex gap-2 overflow-x-auto pb-1">
              @for (p of c.photos; track p.id) {
                <div class="group relative shrink-0">
                  <button type="button" class="block h-16 w-24 overflow-hidden rounded-lg border-2 transition"
                          [class.border-accent]="selected()?.id === p.id" [class.border-transparent]="selected()?.id !== p.id"
                          (click)="selectedId.set(p.id)" [attr.aria-label]="'Ver foto ' + ($index + 1)">
                    <img [src]="p.thumbUrl" alt="" class="h-full w-full object-cover" loading="lazy" />
                  </button>
                  @if (c.coverPhotoId === p.id) {
                    <span class="pointer-events-none absolute top-1 left-1 rounded bg-accent px-1 text-[9px] font-semibold text-accent-ink">CAPA</span>
                  }
                  @if (isOwner() && p.hidden) {
                    <span class="pointer-events-none absolute right-1 bottom-1 rounded bg-black/70 px-1 text-[9px] text-white" title="Escondida da página da versão pela moderação">oculta</span>
                  }
                </div>
              }
              @if (isOwner() && c.photos.length < maxPhotos) {
                <label class="grid h-16 w-24 shrink-0 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-center text-[11px] text-ink-3 transition hover:border-accent hover:text-accent"
                       [class.opacity-50]="uploading()">
                  {{ uploading() ? 'Enviando…' : '+ Fotos' }}
                  <input #picker type="file" class="sr-only" multiple accept="image/jpeg,image/png,image/webp"
                         [disabled]="uploading()" (change)="onPhotos(picker)" />
                </label>
              }
            </div>
          }
          @if (selected(); as p) {
            @if (!isOwner() && p.angle) { <p class="mt-2 text-xs text-ink-3">{{ angleLabel[p.angle] }}</p> }
          }
          @if (isOwner() && selected(); as p) {
            <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <label class="flex items-center gap-1.5 text-ink-2">
                Ângulo
                <select class="field h-8 w-auto py-0 pr-8 text-xs" (change)="setAngle(p.id, val($event))" aria-label="Ângulo da foto">
                  <option value="" [selected]="!p.angle">não informado</option>
                  @for (a of angles; track a.key) {
                    <option [value]="a.key" [selected]="p.angle === a.key">{{ a.label }}</option>
                  }
                </select>
              </label>
              @if (c.coverPhotoId !== p.id) {
                <button type="button" class="btn-ghost h-8 border border-line px-3 text-xs" (click)="setCover(p.id)">Usar como capa</button>
              }
              <button type="button" class="btn-ghost h-8 px-3 text-xs text-ink-3 hover:text-worst" (click)="removePhoto(p.id)">
                {{ confirmPhoto() === p.id ? 'Confirmar: apagar foto' : 'Apagar esta foto' }}
              </button>
              <span class="self-center text-ink-3">{{ c.photos.length }}/{{ maxPhotos }} fotos</span>
            </div>
          }
          @if (photoError(); as e) { <p class="mt-2 text-sm text-worst">{{ e }}</p> }
        </div>

        <!-- Texto -->
        <div class="flex flex-col">
          <p class="kicker">
            {{ c.current ? 'Na garagem' : 'Já foi da garagem' }}@if (c.sharePhotos) { · fotos na página da versão }
          </p>
          @if (!editing()) {
            <h1 class="display mt-2 text-4xl sm:text-5xl">{{ c.nickname ?? c.version.model }}</h1>
            <a [routerLink]="['/versoes', c.version.id]" class="mt-2 text-lg text-ink-2 hover:text-accent">
              {{ c.version.brand }} {{ c.version.model }} {{ c.version.name }} <span class="num">{{ c.version.year }}</span>
            </a>
            @if (c.description) {
              <p class="mt-5 leading-relaxed whitespace-pre-line">{{ c.description }}</p>
            } @else if (isOwner()) {
              <p class="mt-5 text-sm text-ink-3">Conte a história dele: quando comprou, o que já fez, o que mais gosta.</p>
            }
            <div class="mt-auto flex flex-wrap gap-2 pt-6">
              <a [routerLink]="['/versoes', c.version.id]" class="btn-ghost border border-line">Ver ficha técnica</a>
              @if (isOwner()) {
                <button type="button" class="btn-primary" (click)="editing.set(true)">Editar</button>
              }
            </div>
          } @else {
            <form class="mt-3 space-y-4" (submit)="$event.preventDefault(); save()">
              <label class="block">
                <span class="mb-1 block text-xs font-medium text-ink-2">Apelido <span class="font-normal text-ink-3">(opcional)</span></span>
                <input class="field" maxlength="60" [placeholder]="c.version.model" [value]="nickname()" (input)="nickname.set(val($event))" />
              </label>
              <label class="block">
                <span class="mb-1 flex justify-between text-xs font-medium text-ink-2">
                  História <span class="num font-normal text-ink-3">{{ description().length }}/2000</span>
                </span>
                <textarea class="field h-auto min-h-36 py-2.5 leading-relaxed" maxlength="2000" [value]="description()"
                          placeholder="Quando comprou, quilometragem, o que já trocou, viagens marcantes…"
                          (input)="description.set(val($event))"></textarea>
              </label>
              <div class="flex gap-2" role="radiogroup" aria-label="Situação">
                @for (opt of [{ v: true, l: 'Tenho agora' }, { v: false, l: 'Já tive' }]; track opt.l) {
                  <button type="button" role="radio" [attr.aria-checked]="current() === opt.v"
                          class="h-9 rounded-full border px-4 text-sm transition"
                          [class]="current() === opt.v ? 'border-ink bg-ink text-bg' : 'border-line text-ink-2 hover:text-ink'"
                          (click)="current.set(opt.v)">{{ opt.l }}</button>
                }
              </div>
              <div class="rounded-xl border border-line p-3">
                <label class="flex cursor-pointer items-start gap-2.5 text-sm select-none">
                  <input type="checkbox" class="mt-0.5 size-4 accent-[var(--accent)]" [checked]="share()" (change)="share.set(!share())" />
                  <span>
                    <span class="font-medium">Mostrar minhas fotos na página desta versão</span>
                    <span class="block text-xs text-ink-3">Elas aparecem em “Fotos dos donos”, com o seu nome e link para este carro. Dá para desligar quando quiser.</span>
                  </span>
                </label>
                @if (share() && !c.sharePhotos) {
                  <label class="mt-3 flex cursor-pointer items-start gap-2.5 text-sm select-none">
                    <input type="checkbox" class="mt-0.5 size-4 accent-[var(--accent)]" [checked]="rights()" (change)="rights.set(!rights())" />
                    <span>Confirmo que as fotos são minhas ou que tenho direito de usá-las.</span>
                  </label>
                  <p class="mt-2 text-xs text-ink-3">Dica: evite fotos com a placa visível.</p>
                }
              </div>
              @if (error(); as e) { <p class="text-sm text-worst">{{ e }}</p> }
              <div class="flex flex-wrap gap-2">
                <button type="submit" class="btn-primary disabled:opacity-50" [disabled]="busy() || (share() && !c.sharePhotos && !rights())">{{ busy() ? 'Salvando…' : 'Salvar' }}</button>
                <button type="button" class="btn-ghost" (click)="cancel()">Cancelar</button>
                <button type="button" class="btn-ghost ml-auto text-ink-3 hover:text-worst" (click)="removeCar()">
                  {{ confirmCar() ? 'Confirmar: tirar da garagem' : 'Tirar da garagem' }}
                </button>
              </div>
            </form>
          }
        </div>
      </section>
    } @else {
      <div class="mt-11 grid gap-8 lg:grid-cols-[1.4fr_1fr]" aria-busy="true">
        <div class="aspect-[16/10] animate-pulse rounded-3xl bg-surface-2"></div>
        <div class="space-y-3">
          <div class="h-3 w-24 animate-pulse rounded bg-surface-2"></div>
          <div class="h-10 w-2/3 animate-pulse rounded bg-surface-2"></div>
        </div>
      </div>
    }
  `,
})
export class GarageCarPage {
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(GarageApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly titleService = inject(Title);

  protected readonly car = signal<GarageCar | null>(null);
  protected readonly notFound = signal(false);
  protected readonly isOwner = computed(() => !!this.car() && this.auth.user()?.slug === this.car()!.owner.slug);
  protected readonly title = computed(() => {
    const c = this.car();
    return c ? (c.nickname ?? `${c.version.brand} ${c.version.model}`) : '';
  });
  protected readonly maxPhotos = MAX_GARAGE_PHOTOS;

  // galeria
  protected readonly selectedId = linkedSignal<GarageCar | null, number | null>({
    source: this.car,
    computation: (c, prev) =>
      c?.photos.some((p) => p.id === prev?.value) ? prev!.value : (c?.coverPhotoId ?? c?.photos[0]?.id ?? null),
  });
  protected readonly selected = computed(() => this.car()?.photos.find((p) => p.id === this.selectedId()) ?? null);
  protected readonly uploading = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly confirmPhoto = signal<number | null>(null);

  // edição
  protected readonly editing = signal(false);
  protected readonly nickname = linkedSignal(() => this.car()?.nickname ?? '');
  protected readonly description = linkedSignal(() => this.car()?.description ?? '');
  protected readonly current = linkedSignal(() => this.car()?.current ?? true);
  protected readonly share = linkedSignal(() => this.car()?.sharePhotos ?? false);
  protected readonly rights = signal(false);
  protected readonly angles = ANGLES;
  protected readonly angleLabel = ANGLE_LABEL;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmCar = signal(false);

  constructor() {
    effect(() => void this.load(this.id()));
    effect(() => {
      const t = this.title();
      if (t) this.titleService.setTitle(`${t} — garagem — CarHub`);
    });
  }

  protected async onPhotos(input: HTMLInputElement): Promise<void> {
    const files = [...(input.files ?? [])];
    input.value = '';
    const c = this.car();
    if (!c || !files.length) return;
    const room = MAX_GARAGE_PHOTOS - c.photos.length;
    this.uploading.set(true);
    this.photoError.set(files.length > room ? `Só cabem mais ${room} fotos; as outras ficaram de fora.` : null);
    try {
      for (const f of files.slice(0, room)) {
        const blob = await prepareImage(f);
        const updated = await this.api.addPhoto(c.id, blob);
        this.car.set(updated);
        this.selectedId.set(updated.photos[updated.photos.length - 1]?.id ?? null);
      }
    } catch (e) {
      this.photoError.set(e instanceof ImagePrepError ? e.message : toProblem(e).detail);
    } finally {
      this.uploading.set(false);
    }
  }

  private readonly notice = inject(Notice);

  protected async setAngle(photoId: number, value: string): Promise<void> {
    await this.attempt(async () =>
      this.car.set(await this.api.setAngle(this.car()!.id, photoId, (value || null) as PhotoAngle | null)));
  }

  protected async setCover(photoId: number): Promise<void> {
    await this.attempt(async () => this.car.set(await this.api.setCover(this.car()!.id, photoId)));
  }

  /** Ações rápidas: se falharem, o aviso global mostra o motivo. */
  private async attempt(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (e) {
      this.notice.error(e);
    }
  }

  protected async removePhoto(photoId: number): Promise<void> {
    if (this.confirmPhoto() !== photoId) {
      this.confirmPhoto.set(photoId);
      setTimeout(() => this.confirmPhoto.set(null), 4000);
      return;
    }
    this.confirmPhoto.set(null);
    await this.attempt(async () => this.car.set(await this.api.removePhoto(this.car()!.id, photoId)));
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.car.set(
        await this.api.update(this.car()!.id, this.nickname().trim() || null, this.description().trim() || null,
          this.current(), this.share(), this.rights()),
      );
      this.editing.set(false);
      this.rights.set(false);
    } catch (e) {
      this.error.set(toProblem(e).detail);
    } finally {
      this.busy.set(false);
    }
  }

  protected cancel(): void {
    const c = this.car();
    this.nickname.set(c?.nickname ?? '');
    this.description.set(c?.description ?? '');
    this.current.set(c?.current ?? true);
    this.share.set(c?.sharePhotos ?? false);
    this.rights.set(false);
    this.editing.set(false);
  }

  protected async removeCar(): Promise<void> {
    if (!this.confirmCar()) {
      this.confirmCar.set(true);
      setTimeout(() => this.confirmCar.set(false), 4000);
      return;
    }
    const c = this.car()!;
    this.confirmCar.set(false);
    await this.attempt(async () => {
      await this.api.remove(c.id);
      this.router.navigate(['/u', c.owner.slug]);
    });
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  private async load(id: number): Promise<void> {
    this.notFound.set(false);
    try {
      const c = await this.api.car(id);
      if (id === this.id()) this.car.set(c);
    } catch {
      if (id === this.id()) this.notFound.set(true);
    }
  }
}
