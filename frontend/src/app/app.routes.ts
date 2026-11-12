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
  { path: '**', redirectTo: '' },
];
