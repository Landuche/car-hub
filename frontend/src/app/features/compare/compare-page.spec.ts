import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Comparison } from '../../core/api/catalog.models';
import { CompareStore } from '../../core/compare.store';
import { fakeVersion } from '../catalog/compare-schema.spec';
import { ComparePage, parseIds } from './compare-page';

describe('parseIds', () => {
  it('keeps positive integers, unique, at most three', () => {
    expect(parseIds('3,1,x,3,-2,7,9,11')).toEqual([3, 1, 7, 9]);
    expect(parseIds(undefined)).toEqual([]);
  });
});

describe('ComparePage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const comparison: Comparison = {
    versions: [
      fakeVersion(1, { engine: { powerCv: 140, cylinders: 4 } }),
      fakeVersion(2, { engine: { powerCv: 193, cylinders: 4 } }),
    ],
    marks: { 'engine.power': ['WORST', 'BEST'] },
    directions: { 'engine.power': 'HIGHER_IS_BETTER' },
  };

  beforeEach(async () => {
    try { localStorage.clear(); } catch { /* sem storage */ }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'comparar', component: ComparePage }], withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    extras();
    http.verify();
  });

  /** Responde o que não é o foco destes testes: comparativos relacionados e o contador. Devolve os POSTs do contador. */
  function extras(): string[] {
    http.match((r) => r.url === '/api/compare/related').forEach((r) => r.flush([]));
    return http.match((r) => r.url === '/api/compare/view').map((r) => {
      const ids = r.request.params.get('ids')!;
      r.flush(null);
      return ids;
    });
  }

  async function open(url: string) {
    await harness.navigateByUrl(url);
    TestBed.tick();
    extras();
  }

  /** Responde o comparativo e espera a tela assentar. Devolve os POSTs do contador. */
  async function answer(body: object, ids?: string): Promise<string[]> {
    http.expectOne((r) => r.url === '/api/compare' && (!ids || r.params.get('ids') === ids)).flush(body);
    TestBed.tick();
    const views = extras();
    await harness.fixture.whenStable();
    return [...views, ...extras()];
  }

  const text = () => harness.routeNativeElement!.textContent!.replace(/\s+/g, ' ');

  it('shows the empty state without calling the API', async () => {
    await open('/comparar');
    expect(text()).toContain('Escolha a primeira versão');
    http.expectNone((r) => r.url === '/api/compare');
  });

  it('asks the API for the ids in the URL and colors best and worst', async () => {
    await open('/comparar?v=1,2');
    const views = await answer(comparison, '1,2');
    // o comparativo aberto é contado (uma vez)
    expect(views).toEqual(['1,2']);

    const el = harness.routeNativeElement!;
    expect(el.querySelectorAll('.bg-best-soft')).toHaveLength(1);
    expect(el.querySelectorAll('.bg-worst-soft')).toHaveLength(1);
    expect(el.querySelector('.bg-best-soft')!.textContent).toContain('193 cv');
    expect(text()).toContain('Cilindros');

    // a bandeja passa a refletir o que está na tela
    expect(TestBed.inject(CompareStore).ids()).toEqual([1, 2]);
  });

  it('"Só diferenças" hides attributes where both cars match', async () => {
    await open('/comparar?v=1,2');
    await answer(comparison);

    const toggle = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    toggle.click();
    await harness.fixture.whenStable();

    expect(text()).not.toContain('Cilindros');
    expect(text()).toContain('Potência máxima');
  });

  it('removing a car updates the URL', async () => {
    await open('/comparar?v=1,2');
    await answer(comparison);

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[aria-label^="Remover Modelo 1"]')!.click();
    // navegação é assíncrona; whenStable() esperaria a requisição nova, que fica pendente até o flush
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    extras();

    http.expectOne((r) => r.url === '/api/compare' && r.params.get('ids') === '2')
      .flush({ ...comparison, versions: [comparison.versions[1]], marks: {} });
    expect(TestBed.inject(Router).url).toBe('/comparar?v=2');
    expect(TestBed.inject(CompareStore).ids()).not.toContain(1);
  });
});
