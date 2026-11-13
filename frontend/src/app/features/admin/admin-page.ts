import { ChangeDetectionStrategy, Component, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminAuth } from '../../core/admin/admin-auth';
import { AdminApi, ApiProblem, toProblem } from '../../core/admin/admin.api';
import { CatalogApi } from '../../core/api/catalog.api';
import { BodyType, VersionDetail } from '../../core/api/catalog.models';
import { BODY_LABEL } from '../../shared/labels';
import { FipePanel } from './fipe-panel';
import { ImportPanel } from './import-panel';
import { VersionEditor } from './version-editor';

const optionalNumber = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : numberAttribute(v));

/**
 * Admin provisório do catálogo: escolhe marca → modelo → versão e edita.
 * A seleção mora na URL (?brand=&model=&v=), então dá para recarregar a página.
 */
@Component({
  selector: 'app-admin-page',
  imports: [VersionEditor, ImportPanel, FipePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-page.html',
})
export class AdminPage {
  readonly brand = input(undefined, { transform: optionalNumber });
  readonly model = input(undefined, { transform: optionalNumber });
  readonly v = input(undefined, { transform: optionalNumber });
  readonly nova = input<string>();
  /** ?aba=importar | fipe */
  readonly aba = input<string>();

  protected readonly auth = inject(AdminAuth);
  private readonly admin = inject(AdminApi);
  private readonly catalog = inject(CatalogApi);
  private readonly router = inject(Router);

  protected readonly brands = this.catalog.brands();
  protected readonly models = this.catalog.models(() => this.brand());
  protected readonly versions = this.catalog.modelVersions(() => this.model());

  protected readonly creatingVersion = computed(() => !!this.nova() && !!this.model());
  protected readonly bodyTypes = Object.keys(BODY_LABEL) as BodyType[];
  protected readonly bodyLabel = BODY_LABEL;

  // ---- entrada --------------------------------------------------------------
  protected readonly tokenText = signal('');
  protected readonly signInFailed = signal(false);
  protected readonly signingIn = signal(false);

  protected async signIn(): Promise<void> {
    this.signingIn.set(true);
    const ok = await this.auth.signIn(this.tokenText().trim());
    this.signingIn.set(false);
    this.signInFailed.set(!ok);
    if (ok) this.tokenText.set('');
  }

  // ---- marca / modelo novos (formulários inline) ----------------------------
  protected readonly newBrand = signal<{ name: string; country: string } | null>(null);
  protected readonly newModel = signal<{ name: string; bodyType: BodyType } | null>(null);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly busy = signal(false);

  protected async createBrand(): Promise<void> {
    const b = this.newBrand();
    if (!b?.name.trim()) return;
    await this.attempt(async () => {
      const brand = await this.admin.createBrand(b.name.trim(), b.country.trim().toUpperCase() || null);
      this.newBrand.set(null);
      this.brands.reload();
      this.go({ brand: brand.id, model: null, v: null, nova: null });
    });
  }

  protected async createModel(): Promise<void> {
    const m = this.newModel();
    const brandId = this.brand();
    if (!m?.name.trim() || !brandId) return;
    await this.attempt(async () => {
      const model = await this.admin.createModel(brandId, m.name.trim(), m.bodyType);
      this.newModel.set(null);
      this.models.reload();
      this.go({ model: model.id, v: null, nova: '1' });
    });
  }

  protected onVersionCreated(v: VersionDetail): void {
    this.versions.reload();
    this.go({ v: v.id, nova: null });
  }

  protected onImported(): void {
    this.brands.reload();
    this.models.reload();
    this.versions.reload();
  }

  protected onVersionChanged(): void {
    this.versions.reload();
  }

  protected go(params: Record<string, string | number | null>): void {
    this.problem.set(null);
    this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge' });
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }

  private async attempt(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await action();
    } catch (e) {
      this.problem.set(toProblem(e));
    } finally {
      this.busy.set(false);
    }
  }
}
