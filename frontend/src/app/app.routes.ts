import { Routes } from '@angular/router';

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
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-page').then((m) => m.AdminPage),
    title: 'Admin — CarHub',
  },
  { path: '**', redirectTo: '' },
];
