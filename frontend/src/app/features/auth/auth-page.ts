import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { toProblem } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';

/** /entrar e /cadastro (mesmo formulário; o modo vem do data da rota). */
@Component({
  selector: 'app-auth-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto mt-12 max-w-md sm:mt-20">
      <p class="kicker">{{ isRegister() ? 'Nova conta' : 'Bem-vindo de volta' }}</p>
      <h1 class="display mt-2 text-4xl sm:text-5xl">{{ isRegister() ? 'Criar conta' : 'Entrar' }}</h1>
      <p class="mt-2 text-sm text-ink-2">
        @if (isRegister()) {
          Para montar sua garagem e avaliar os carros que você teve.
        } @else {
          Sua garagem e suas avaliações ficam aqui.
        }
      </p>

      <form class="card mt-8 space-y-4 p-5 sm:p-6" (submit)="$event.preventDefault(); submit()" novalidate>
        @if (isRegister()) {
          <label class="block">
            <span class="mb-1 block text-xs font-medium text-ink-2">Nome</span>
            <input class="field" autocomplete="name" [value]="name()" (input)="name.set(val($event))"
                   [class.!border-worst]="fields()['name']" [attr.aria-invalid]="!!fields()['name']" />
            @if (fields()['name']; as m) { <span class="mt-1 block text-xs text-worst">{{ m }}</span> }
          </label>
        }
        <label class="block">
          <span class="mb-1 block text-xs font-medium text-ink-2">E-mail</span>
          <input class="field" type="email" autocomplete="email" inputmode="email" [value]="email()"
                 (input)="email.set(val($event))" [class.!border-worst]="fields()['email']"
                 [attr.aria-invalid]="!!fields()['email']" />
          @if (fields()['email']; as m) { <span class="mt-1 block text-xs text-worst">{{ m }}</span> }
        </label>
        <label class="block">
          <span class="mb-1 flex items-baseline justify-between text-xs font-medium text-ink-2">
            Senha
            @if (isRegister()) { <span class="font-normal text-ink-3">mínimo 8 caracteres</span> }
          </span>
          <div class="relative">
            <input class="field pr-16" [type]="showPassword() ? 'text' : 'password'"
                   [attr.autocomplete]="isRegister() ? 'new-password' : 'current-password'"
                   [value]="password()" (input)="password.set(val($event))"
                   [class.!border-worst]="fields()['password']" [attr.aria-invalid]="!!fields()['password']" />
            <button type="button" class="absolute inset-y-0 right-0 px-3 text-xs text-ink-2 hover:text-ink"
                    (click)="showPassword.set(!showPassword())" [attr.aria-pressed]="showPassword()">
              {{ showPassword() ? 'ocultar' : 'mostrar' }}
            </button>
          </div>
          @if (fields()['password']; as m) { <span class="mt-1 block text-xs text-worst">{{ m }}</span> }
        </label>

        @if (error(); as e) {
          <p class="rounded-xl border border-worst/40 bg-worst-soft px-3 py-2 text-sm" role="alert">{{ e }}</p>
        }

        <button type="submit" class="btn-primary h-11 w-full disabled:opacity-50" [disabled]="busy() || !canSubmit()">
          {{ busy() ? 'Um instante…' : isRegister() ? 'Criar conta' : 'Entrar' }}
        </button>
      </form>

      <p class="mt-5 text-center text-sm text-ink-2">
        @if (isRegister()) {
          Já tem conta? <a routerLink="/entrar" [queryParams]="{ volta: volta() }" class="font-medium text-accent hover:underline">Entrar</a>
        } @else {
          Primeira vez aqui? <a routerLink="/cadastro" [queryParams]="{ volta: volta() }" class="font-medium text-accent hover:underline">Criar conta</a>
        }
      </p>
    </div>
  `,
})
export class AuthPage {
  /** data: { mode } da rota. */
  readonly mode = input<'login' | 'register'>('login');
  /** ?volta=/admin — para onde ir depois de entrar. */
  readonly volta = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly isRegister = computed(() => this.mode() === 'register');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fields = signal<Record<string, string>>({});

  protected readonly canSubmit = computed(
    () => !!this.email().trim() && !!this.password() && (!this.isRegister() || !!this.name().trim()),
  );

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) return;
    this.busy.set(true);
    this.error.set(null);
    this.fields.set({});
    try {
      if (this.isRegister()) {
        await this.auth.register(this.name().trim(), this.email().trim(), this.password());
      } else {
        await this.auth.login(this.email().trim(), this.password());
      }
      this.router.navigateByUrl(this.safeReturn());
    } catch (e) {
      const p = toProblem(e);
      this.fields.set(p.fields);
      // 401 do login: a mensagem do servidor ("E-mail ou senha incorretos.") é a que importa
      const detail = (e as { error?: { detail?: string } })?.error?.detail;
      this.error.set(Object.keys(p.fields).length ? null : (detail ?? p.detail));
    } finally {
      this.busy.set(false);
    }
  }

  /** Só caminhos internos (evita redirecionar para outro site). */
  private safeReturn(): string {
    const v = this.volta();
    return v && v.startsWith('/') && !v.startsWith('//') ? v : this.isRegister() ? '/conta' : '/';
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
