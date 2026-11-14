import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/search/search-page').then((m) => m.SearchPage),
    title: 'CarHub — ficha técnica, comparativo e FIPE',
  },
  {
    path: 'versoes/:id',
    loadComponent: () => import('./features/version/version-page').then((m) => m.VersionPage),
  },
  {
    path: 'comparar',
    loadComponent: () => import('./features/compare/compare-page').then((m) => m.ComparePage),
    title: 'Comparativo — CarHub',
  },
  {
    path: 'entrar',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    canActivate: [guestGuard],
    data: { mode: 'login' },
    title: 'Entrar — CarHub',
  },
  {
    path: 'cadastro',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    canActivate: [guestGuard],
    data: { mode: 'register' },
    title: 'Criar conta — CarHub',
  },
  {
    path: 'conta',
    loadComponent: () => import('./features/account/account-page').then((m) => m.AccountPage),
    canActivate: [authGuard],
    title: 'Minha conta — CarHub',
  },
  {
    path: 'u/:slug',
    loadComponent: () => import('./features/profile/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'garagem/:id',
    loadComponent: () => import('./features/garage/garage-car-page').then((m) => m.GarageCarPage),
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
    canActivate: [adminGuard],
    title: 'Admin — CarHub',
  },
  { path: '**', redirectTo: '' },
];
