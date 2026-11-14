import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiProblem, toProblem } from '../../core/api/problem';
import { AccountApi } from '../../core/auth/account.api';
import { AuthService } from '../../core/auth/auth.service';
import { ImagePrepError, prepareImage } from '../../shared/image-prep';
import { Avatar } from '../../shared/ui/avatar';

const BIO_MAX = 280;

/** /conta — perfil (foto, nome, bio), senha e sair. */
@Component({
  selector: 'app-account-page',
  imports: [RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.user(); as me) {
      <section class="flex flex-wrap items-end justify-between gap-4 pt-10">
        <div>
          <p class="kicker">Minha conta</p>
          <h1 class="display mt-2 text-4xl sm:text-5xl">Olá, {{ firstName() }}</h1>
          <p class="mt-2 text-sm text-ink-2">
            {{ me.email }}
            @if (auth.isAdmin()) { · <a routerLink="/admin" class="text-accent hover:underline">admin do catálogo</a> }
          </p>
        </div>
        <a [routerLink]="['/u', me.slug]" class="btn-ghost h-9 border border-line px-3 text-sm">Ver meu perfil público</a>
      </section>

      <div class="mt-10 grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <!-- Perfil -->
        <section class="card p-5 sm:p-6" aria-labelledby="profile-title">
          <p class="kicker">01</p>
          <h2 id="profile-title" class="font-display text-2xl font-bold tracking-tight [font-stretch:112%]">Perfil</h2>

          <div class="mt-5 flex flex-wrap items-center gap-5">
            <app-avatar class="size-24" [size]="96" [name]="name() || me.name" [photoUrl]="me.photoUrl" />
            <div class="space-y-2">
              <div class="flex flex-wrap gap-2">
                <label class="btn-ghost h-9 cursor-pointer border border-line px-3 text-sm" [class.opacity-50]="photoBusy()">
                  {{ photoBusy() ? 'Enviando…' : me.photoUrl ? 'Trocar foto' : 'Enviar foto' }}
                  <input #picker type="file" class="sr-only" accept="image/jpeg,image/png,image/webp"
                         [disabled]="photoBusy()" (change)="onPhoto(picker)" />
                </label>
                @if (me.photoUrl) {
                  <button type="button" class="btn-ghost h-9 px-3 text-sm text-ink-3 hover:text-worst" [disabled]="photoBusy()"
                          (click)="removePhoto()">Remover</button>
                }
              </div>
              <p class="text-xs text-ink-3">JPG ou PNG. A foto é recortada em quadrado.</p>
              @if (photoError(); as e) { <p class="text-xs text-worst">{{ e }}</p> }
            </div>
          </div>

          <form class="mt-6 space-y-4" (submit)="$event.preventDefault(); save()">
            <label class="block">
              <span class="mb-1 block text-xs font-medium text-ink-2">Nome</span>
              <input class="field" autocomplete="name" [value]="name()" (input)="name.set(val($event)); saved.set(false)"
                     [class.!border-worst]="problem()?.fields?.['name']" />
              @if (problem()?.fields?.['name']; as m) { <span class="mt-1 block text-xs text-worst">{{ m }}</span> }
            </label>
            <label class="block">
              <span class="mb-1 flex justify-between text-xs font-medium text-ink-2">
                Bio <span class="num font-normal" [class.text-worst]="bio().length > bioMax">{{ bio().length }}/{{ bioMax }}</span>
              </span>
              <textarea class="field h-auto min-h-24 py-2.5" rows="3" [value]="bio()"
                        placeholder="Que carros você teve? O que você procura num carro?"
                        (input)="bio.set(val($event)); saved.set(false)"></textarea>
            </label>
            @if (problem(); as p) {
              @if (!p.fields['name']) { <p class="text-sm text-worst">{{ p.detail }}</p> }
            }
            <div class="flex items-center gap-3">
              <button type="submit" class="btn-primary h-10 px-5 disabled:opacity-50" [disabled]="busy() || !dirty() || bio().length > bioMax">
                {{ busy() ? 'Salvando…' : 'Salvar perfil' }}
              </button>
              @if (saved()) { <span class="text-sm text-best">Salvo.</span> }
            </div>
          </form>
        </section>

        <div class="space-y-6">
          <!-- Senha -->
          <section class="card p-5" aria-labelledby="password-title">
            <p class="kicker">02</p>
            <h2 id="password-title" class="font-display text-xl font-bold tracking-tight [font-stretch:112%]">Senha</h2>
            <form class="mt-4 space-y-3" (submit)="$event.preventDefault(); changePassword()">
              <input class="field" type="password" autocomplete="current-password" placeholder="Senha atual"
                     aria-label="Senha atual" [value]="current()" (input)="current.set(val($event))" />
              <input class="field" type="password" autocomplete="new-password" placeholder="Nova senha (8+ caracteres)"
                     aria-label="Nova senha" [value]="next()" (input)="next.set(val($event))" />
              @if (passwordMsg(); as m) {
                <p class="text-sm" [class.text-best]="m.ok" [class.text-worst]="!m.ok">{{ m.text }}</p>
              }
              <button type="submit" class="btn-ghost h-9 w-full border border-line text-sm disabled:opacity-50"
                      [disabled]="passwordBusy() || !current() || next().length < 8">
                {{ passwordBusy() ? 'Trocando…' : 'Trocar senha' }}
              </button>
              <p class="text-xs text-ink-3">Trocar a senha encerra a sessão nos outros aparelhos.</p>
            </form>
          </section>

          <!-- Sair -->
          <section class="card flex items-center justify-between gap-3 p-5">
            <div>
              <p class="text-sm font-medium">Sair desta conta</p>
              <p class="text-xs text-ink-3">Neste navegador.</p>
            </div>
            <button type="button" class="btn-ghost h-9 border border-line px-4 text-sm" (click)="logout()">Sair</button>
          </section>
        </div>
      </div>
    }
  `,
})
export class AccountPage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(AccountApi);
  private readonly router = inject(Router);

  protected readonly bioMax = BIO_MAX;
  protected readonly name = linkedSignal(() => this.auth.user()?.name ?? '');
  protected readonly bio = linkedSignal(() => this.auth.user()?.bio ?? '');
  protected readonly dirty = computed(() => {
    const me = this.auth.user();
    return !!me && (this.name().trim() !== me.name || (this.bio().trim() || null) !== (me.bio ?? null));
  });
  protected readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0]);

  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);

  protected readonly photoBusy = signal(false);
  protected readonly photoError = signal<string | null>(null);

  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly passwordBusy = signal(false);
  protected readonly passwordMsg = signal<{ ok: boolean; text: string } | null>(null);

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      this.auth.setUser(await this.api.updateProfile(this.name().trim(), this.bio().trim() || null));
      this.saved.set(true);
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async onPhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.photoBusy.set(true);
    this.photoError.set(null);
    try {
      // Reduz no navegador antes de mandar (foto de celular de vários MB vira poucos KB).
      const blob = await prepareImage(file, 800, 0.9, 160);
      this.auth.setUser(await this.api.uploadPhoto(blob));
    } catch (e) {
      this.photoError.set(e instanceof ImagePrepError ? e.message : toProblem(e).detail);
    } finally {
      this.photoBusy.set(false);
    }
  }

  protected async removePhoto(): Promise<void> {
    this.photoBusy.set(true);
    try {
      this.auth.setUser(await this.api.removePhoto());
    } catch (e) {
      this.photoError.set(toProblem(e).detail);
    } finally {
      this.photoBusy.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    this.passwordBusy.set(true);
    this.passwordMsg.set(null);
    try {
      await this.auth.changePassword(this.current(), this.next());
      this.current.set('');
      this.next.set('');
      this.passwordMsg.set({ ok: true, text: 'Senha trocada.' });
    } catch (e) {
      const p = toProblem(e);
      this.passwordMsg.set({ ok: false, text: p.fields['next'] ?? p.detail });
    } finally {
      this.passwordBusy.set(false);
    }
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    this.router.navigateByUrl('/');
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
}
