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

  afterEach(() => http.verify());

  async function open(url: string) {
    await harness.navigateByUrl(url);
    TestBed.tick();
  }

  const text = () => harness.routeNativeElement!.textContent!.replace(/\s+/g, ' ');

  it('shows the empty state without calling the API', async () => {
    await open('/comparar');
    expect(text()).toContain('Escolha a primeira versão');
    http.expectNone((r) => r.url === '/api/compare');
  });

  it('asks the API for the ids in the URL and colors best and worst', async () => {
    await open('/comparar?v=1,2');
    http.expectOne((r) => r.url === '/api/compare' && r.params.get('ids') === '1,2').flush(comparison);
    await harness.fixture.whenStable();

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
    http.expectOne((r) => r.url === '/api/compare').flush(comparison);
    await harness.fixture.whenStable();

    const toggle = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    toggle.click();
    await harness.fixture.whenStable();

    expect(text()).not.toContain('Cilindros');
    expect(text()).toContain('Potência máxima');
  });

  it('removing a car updates the URL', async () => {
    await open('/comparar?v=1,2');
    http.expectOne((r) => r.url === '/api/compare').flush(comparison);
    await harness.fixture.whenStable();

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[aria-label^="Remover Modelo 1"]')!.click();
    // navegação é assíncrona; whenStable() esperaria a requisição nova, que fica pendente até o flush
    await new Promise((r) => setTimeout(r));
    TestBed.tick();

    http.expectOne((r) => r.url === '/api/compare' && r.params.get('ids') === '2')
      .flush({ ...comparison, versions: [comparison.versions[1]], marks: {} });
    expect(TestBed.inject(Router).url).toBe('/comparar?v=2');
    expect(TestBed.inject(CompareStore).ids()).not.toContain(1);
  });
});
