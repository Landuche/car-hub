import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

const user = { id: 1, name: 'Ana', slug: 'ana', email: 'ana@x.dev', role: 'USER', bio: null, photoUrl: null, createdAt: '' };

describe('AuthService.refresh', () => {
  let ctrl: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    const p = auth.login('ana@x.dev', 'senha-boa-123');
    ctrl.expectOne('/api/auth/login').flush({ accessToken: 't1', expiresAt: '', user });
    await p;
  });

  afterEach(() => ctrl.verify());

  it('servidor fora do ar não desloga (o cookie continua valendo)', async () => {
    const p = auth.refresh();
    ctrl.expectOne('/api/auth/refresh').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(await p).toBe(false);
    expect(auth.loggedIn()).toBe(true);
  });

  it('401 desloga', async () => {
    const p = auth.refresh();
    ctrl.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(await p).toBe(false);
    expect(auth.loggedIn()).toBe(false);
  });
});
