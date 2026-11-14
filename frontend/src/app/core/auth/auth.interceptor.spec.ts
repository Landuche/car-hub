import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const user = { id: 1, name: 'Ana', slug: 'ana', email: 'ana@x.dev', role: 'USER', bio: null, photoUrl: null, createdAt: '' };
const session = (token: string) => ({ accessToken: token, expiresAt: '', user });

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => ctrl.verify());

  async function loginAs(token: string) {
    const p = auth.login('ana@x.dev', 'senha-boa-123');
    ctrl.expectOne('/api/auth/login').flush(session(token));
    await p;
  }

  it('manda o Bearer nas chamadas da API, mas não no login', async () => {
    await loginAs('t1');
    const req = firstValueFrom(http.get('/api/me'));
    const r = ctrl.expectOne('/api/me');
    expect(r.request.headers.get('Authorization')).toBe('Bearer t1');
    r.flush(user);
    await req;
  });

  it('com 401, renova pelo cookie e repete o pedido com o token novo', async () => {
    await loginAs('velho');
    const req = firstValueFrom(http.get('/api/me'));
    ctrl.expectOne('/api/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    await Promise.resolve();
    ctrl.expectOne('/api/auth/refresh').flush(session('novo'));
    await new Promise((r) => setTimeout(r));
    const retry = ctrl.expectOne('/api/me');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer novo');
    retry.flush(user);
    await expect(req).resolves.toEqual(user);
  });

  it('dois refresh ao mesmo tempo viram uma chamada só (o servidor gira o token)', async () => {
    const a = auth.refresh();
    const b = auth.refresh();
    ctrl.expectOne('/api/auth/refresh').flush(session('x'));
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(auth.loggedIn()).toBe(true);
  });

  it('refresh recusado desloga', async () => {
    await loginAs('t');
    const p = auth.refresh();
    ctrl.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(await p).toBe(false);
    expect(auth.user()).toBeNull();
  });
});
