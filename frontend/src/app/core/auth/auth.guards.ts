import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';

/** Espera a sessão ser recuperada (cookie) antes de decidir. */
async function settled(auth: AuthService): Promise<void> {
  if (!auth.ready()) await firstValueFrom(toObservable(auth.ready).pipe(filter(Boolean)));
}

/** Só logado; senão vai para /entrar e volta depois. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await settled(auth);
  return auth.loggedIn() || router.createUrlTree(['/entrar'], { queryParams: { volta: state.url } });
};

/** Só ADMIN. Deslogado vai entrar; logado sem papel volta para o início. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await settled(auth);
  if (!auth.loggedIn()) return router.createUrlTree(['/entrar'], { queryParams: { volta: state.url } });
  return auth.isAdmin() || router.createUrlTree(['/']);
};

/** Telas de entrar/cadastro: quem já está logado vai direto para a conta. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router); // inject só funciona antes do primeiro await
  await settled(auth);
  return !auth.loggedIn() || router.createUrlTree(['/conta']);
};
