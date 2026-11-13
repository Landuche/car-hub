import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CarArt } from '../../shared/ui/car-art';
import { ImagePrepError, prepareImage } from '../../shared/image-prep';
import { AdminApi, ApiProblem, VersionInput, toProblem } from '../../core/admin/admin.api';
import { CatalogApi } from '../../core/api/catalog.api';
import { Energy, Fuel, Origin, VersionDetail } from '../../core/api/catalog.models';
import { ENERGY_LABEL, ENUM_LABEL, FUEL_LABEL, ORIGIN_LABEL } from '../../shared/labels';
import { ENERGIES_FOR, SHEET_FORM, SheetFormState, filledIn, toFormState, toSheetInput } from './sheet-form';

interface Identity {
  year: string;
  name: string;
  generation: string;
  fuel: Fuel;
  origin: Origin | '';
  fipeCode: string;
}

const BLANK: Identity = { year: '', name: '', generation: '', fuel: 'FLEX', origin: '', fipeCode: '' };

function identityOf(v: VersionDetail | undefined): Identity {
  if (!v) return { ...BLANK };
  return {
    year: String(v.year),
    name: v.name,
    generation: v.generation ?? '',
    fuel: v.fuel,
    origin: v.origin ?? '',
    fipeCode: v.fipeCode ?? '',
  };
}

const EMPTY_SHEET: SheetFormState = { values: {}, consumption: [] };

/**
 * Edição de uma versão: identificação (nome, ano, combustível...) e ficha.
 * Sem versionId, é o formulário de criação dentro do modelo escolhido.
 */
@Component({
  selector: 'app-version-editor',
  imports: [RouterLink, CarArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-editor.html',
})
export class VersionEditor {
  readonly versionId = input<number>();
  /** Modelo onde a versão nova vai ser criada. */
  readonly modelId = input<number>();
  readonly created = output<VersionDetail>();
  readonly changed = output<VersionDetail>();

  private readonly catalog = inject(CatalogApi);
  private readonly admin = inject(AdminApi);

  protected readonly version = this.catalog.version(() => this.versionId());
  protected readonly isNew = computed(() => !this.versionId());

  // Estado dos formulários: volta ao original quando a versão (re)carrega.
  private readonly originalIdentity = computed(() => identityOf(this.version.value()));
  private readonly originalSheet = computed(() => {
    const v = this.version.value();
    return v ? toFormState(v.sheet) : EMPTY_SHEET;
  });
  protected readonly identity = linkedSignal(() => this.originalIdentity());
  protected readonly sheet = linkedSignal(() => structuredClone(this.originalSheet()));

  protected readonly identityDirty = computed(
    () => JSON.stringify(this.identity()) !== JSON.stringify(this.originalIdentity()),
  );
  protected readonly sheetDirty = computed(() => JSON.stringify(this.sheet()) !== JSON.stringify(this.originalSheet()));

  protected readonly saving = signal<'identity' | 'sheet' | null>(null);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly savedAt = signal<string | null>(null);

  protected readonly form = SHEET_FORM;
  protected readonly fuels = Object.keys(FUEL_LABEL) as Fuel[];
  protected readonly origins = Object.keys(ORIGIN_LABEL) as Origin[];
  protected readonly fuelLabel = FUEL_LABEL;
  protected readonly originLabel = ORIGIN_LABEL;
  protected readonly energyLabel = ENERGY_LABEL;
  protected readonly enumLabel = ENUM_LABEL;
  protected readonly filledIn = filledIn;

  /** Energias que ainda dá para adicionar (pelo combustível salvo da versão). */
  protected readonly addableEnergies = computed(() => {
    const fuel = this.version.value()?.fuel;
    if (!fuel) return [];
    const used = new Set(this.sheet().consumption.map((c) => c.energy));
    return ENERGIES_FOR[fuel].filter((e) => !used.has(e));
  });

  protected readonly unitOf = (e: Energy) => (e === 'ELECTRICITY' ? 'km/kWh' : 'km/l');

  protected setIdentity<K extends keyof Identity>(key: K, value: Identity[K]): void {
    this.identity.update((i) => ({ ...i, [key]: value }));
  }

  protected setValue(key: string, value: string): void {
    this.sheet.update((s) => ({ ...s, values: { ...s.values, [key]: value } }));
    this.clearError(key);
  }

  protected setConsumption(i: number, key: 'city' | 'highway', value: string): void {
    this.sheet.update((s) => ({
      ...s,
      consumption: s.consumption.map((c, j) => (j === i ? { ...c, [key]: value } : c)),
    }));
    this.clearError(`consumption[${i}].${key}`);
  }

  protected addConsumption(energy: Energy): void {
    this.sheet.update((s) => ({ ...s, consumption: [...s.consumption, { energy, city: '', highway: '' }] }));
  }

  protected removeConsumption(i: number): void {
    this.sheet.update((s) => ({ ...s, consumption: s.consumption.filter((_, j) => j !== i) }));
  }

  protected resetSheet(): void {
    this.sheet.set(structuredClone(this.originalSheet()));
    this.errors.set({});
    this.problem.set(null);
  }

  async saveIdentity(): Promise<void> {
    const i = this.identity();
    const year = Number(i.year);
    const input: VersionInput = {
      year,
      name: i.name.trim(),
      generation: i.generation.trim() || null,
      fuel: i.fuel,
      origin: i.origin || null,
      fipeCode: i.fipeCode.trim() || null,
    };
    const local: Record<string, string> = {};
    if (!Number.isInteger(year) || year < 1900 || year > 2100) local['year'] = 'ano entre 1900 e 2100';
    if (!input.name) local['name'] = 'obrigatório';
    if (Object.keys(local).length) return this.fail(local);

    await this.run('identity', async () => {
      const id = this.versionId();
      if (id) {
        this.done(await this.admin.updateVersion(id, input));
      } else {
        this.created.emit(await this.admin.createVersion(this.modelId()!, input));
      }
    });
  }

  async saveSheet(): Promise<void> {
    const { sheet, errors } = toSheetInput(this.sheet());
    if (Object.keys(errors).length) return this.fail(errors);
    await this.run('sheet', async () => this.done(await this.admin.replaceSheet(this.versionId()!, sheet)));
  }

  // ---- foto principal --------------------------------------------------------
  protected readonly photo = signal<
    { state: 'idle' } | { state: 'busy'; label: string; progress: number | null } | { state: 'error'; message: string }
  >({ state: 'idle' });
  protected readonly dragging = signal(false);
  protected readonly confirmRemove = signal(false);

  protected onPick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // permite escolher o mesmo arquivo de novo
    if (file) void this.upload(file);
  }

  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) void this.upload(file);
  }

  protected onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(true);
  }

  async upload(file: File): Promise<void> {
    const id = this.versionId();
    if (!id || this.photo().state === 'busy') return;
    this.confirmRemove.set(false);
    try {
      this.photo.set({ state: 'busy', label: 'Preparando…', progress: null });
      const blob = await prepareImage(file);
      this.photo.set({ state: 'busy', label: 'Enviando…', progress: null });
      const v = await this.admin.uploadPhoto(id, blob, (p) =>
        this.photo.set({ state: 'busy', label: 'Enviando…', progress: p }),
      );
      this.done(v);
      this.photo.set({ state: 'idle' });
    } catch (e) {
      const message = e instanceof ImagePrepError ? e.message : toProblem(e).detail;
      this.photo.set({ state: 'error', message });
    }
  }

  async removePhoto(): Promise<void> {
    const id = this.versionId();
    if (!id) return;
    if (!this.confirmRemove()) {
      this.confirmRemove.set(true);
      return;
    }
    this.confirmRemove.set(false);
    this.photo.set({ state: 'busy', label: 'Removendo…', progress: null });
    try {
      this.done(await this.admin.removePhoto(id));
      this.photo.set({ state: 'idle' });
    } catch (e) {
      this.photo.set({ state: 'error', message: toProblem(e).detail });
    }
  }

  private async run(what: 'identity' | 'sheet', action: () => Promise<void>): Promise<void> {
    this.saving.set(what);
    this.problem.set(null);
    this.errors.set({});
    try {
      await action();
    } catch (e) {
      const p = toProblem(e);
      this.problem.set(p);
      this.errors.set(p.fields);
    } finally {
      this.saving.set(null);
    }
  }

  /** Resposta do servidor vira o novo "original" (os formulários se realinham). */
  private done(v: VersionDetail): void {
    this.version.value.set(v);
    this.savedAt.set(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    this.changed.emit(v);
  }

  private fail(errors: Record<string, string>): void {
    this.errors.set(errors);
    this.problem.set({ title: 'Confira os campos', detail: 'Alguns valores não foram aceitos.', fields: errors });
  }

  private clearError(key: string): void {
    if (this.errors()[key]) {
      this.errors.update(({ [key]: _, ...rest }) => rest);
    }
  }
}
