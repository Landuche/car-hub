import { FipeStatus } from './fipe-status';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi, ApiProblem, VersionInput, toProblem } from '../../core/admin/admin.api';
import { CatalogApi } from '../../core/api/catalog.api';
import { Energy, Fuel, Origin, VersionDetail } from '../../core/api/catalog.models';
import { ImagePrepError, prepareImage } from '../../shared/image-prep';
import { ENERGY_LABEL, ENUM_LABEL, FUEL_LABEL, ORIGIN_LABEL } from '../../shared/labels';
import { CarArt } from '../../shared/ui/car-art';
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
const EMPTY_SHEET: SheetFormState = { values: {}, consumption: [] };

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

/** Foto escolhida mas ainda não salva. */
type PendingPhoto = { kind: 'upload'; blob: Blob; previewUrl: string } | { kind: 'remove' };

/**
 * Edição de uma versão. Tudo (identificação, foto e ficha) fica pendente
 * até "Salvar alterações" — inclusive a foto, que mostra só uma prévia.
 * Sem versionId, é o formulário de criação dentro do modelo escolhido.
 */
@Component({
  selector: 'app-version-editor',
  imports: [RouterLink, CarArt, FipeStatus],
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

  // "Salvo" = o que o servidor tem. Atualizado a cada salvamento, sem recarregar a versão.
  private readonly saved = linkedSignal<VersionDetail | undefined>(() => this.version.value());
  private readonly savedIdentity = computed(() => identityOf(this.saved()));
  private readonly savedSheet = computed(() => {
    const v = this.saved();
    return v ? toFormState(v.sheet) : EMPTY_SHEET;
  });

  // Rascunho: o que está nos campos.
  protected readonly identity = linkedSignal(() => this.savedIdentity());
  protected readonly sheet = linkedSignal(() => structuredClone(this.savedSheet()));
  protected readonly pendingPhoto = linkedSignal<number | undefined, PendingPhoto | null>({
    source: () => this.versionId(),
    computation: () => null,
  });

  /** Código FIPE já salvo (o quadro FIPE só faz sentido para ele). */
  protected readonly savedFipe = computed(() => {
    const v = this.saved();
    return v?.fipeCode ? { code: v.fipeCode, priceCents: v.fipePriceCents, month: v.fipeMonth } : null;
  });
  protected readonly identityDirty = computed(() => JSON.stringify(this.identity()) !== JSON.stringify(this.savedIdentity()));
  protected readonly sheetDirty = computed(() => JSON.stringify(this.sheet()) !== JSON.stringify(this.savedSheet()));
  protected readonly dirtyParts = computed(() => {
    const parts: string[] = [];
    if (this.identityDirty()) parts.push('identificação');
    if (this.pendingPhoto()) parts.push('foto');
    if (this.sheetDirty()) parts.push('ficha');
    return parts;
  });

  /** O que a prévia mostra: a foto pendente, ou a salva (null = ilustração). */
  protected readonly previewUrl = computed(() => {
    const p = this.pendingPhoto();
    if (p?.kind === 'upload') return p.previewUrl;
    if (p?.kind === 'remove') return null;
    return this.saved()?.photoUrl ?? null;
  });

  protected readonly saving = signal(false);
  protected readonly preparing = signal(false);
  protected readonly progress = signal<number | null>(null);
  protected readonly photoError = signal<string | null>(null);
  protected readonly dragging = signal(false);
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

  /** Energias permitidas pelo combustível escolhido no formulário (salvo junto). */
  protected readonly allowedEnergies = computed(() => ENERGIES_FOR[this.identity().fuel] ?? []);
  protected readonly addableEnergies = computed(() => {
    const used = new Set(this.sheet().consumption.map((c) => c.energy));
    return this.allowedEnergies().filter((e) => !used.has(e));
  });

  protected readonly unitOf = (e: Energy) => (e === 'ELECTRICITY' ? 'km/kWh' : 'km/l');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokePreview());
  }

  // ---- edição ---------------------------------------------------------------
  protected setIdentity<K extends keyof Identity>(key: K, value: Identity[K]): void {
    this.identity.update((i) => ({ ...i, [key]: value }));
    this.clearError(key);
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

  // ---- foto (fica pendente até salvar) --------------------------------------
  protected onPick(inputEl: HTMLInputElement): void {
    const file = inputEl.files?.[0];
    inputEl.value = ''; // permite escolher o mesmo arquivo de novo
    if (file) void this.stagePhoto(file);
  }

  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) void this.stagePhoto(file);
  }

  protected onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(true);
  }

  async stagePhoto(file: File): Promise<void> {
    this.photoError.set(null);
    this.preparing.set(true);
    try {
      const blob = await prepareImage(file);
      this.revokePreview();
      this.pendingPhoto.set({ kind: 'upload', blob, previewUrl: URL.createObjectURL(blob) });
    } catch (e) {
      this.photoError.set(e instanceof ImagePrepError ? e.message : 'Não consegui abrir essa imagem.');
    } finally {
      this.preparing.set(false);
    }
  }

  protected stageRemoval(): void {
    this.revokePreview();
    this.pendingPhoto.set(this.saved()?.photoUrl ? { kind: 'remove' } : null);
  }

  protected discardPhoto(): void {
    this.revokePreview();
    this.pendingPhoto.set(null);
    this.photoError.set(null);
  }

  // ---- salvar ---------------------------------------------------------------
  protected discardAll(): void {
    this.identity.set(this.savedIdentity());
    this.sheet.set(structuredClone(this.savedSheet()));
    this.discardPhoto();
    this.errors.set({});
    this.problem.set(null);
  }

  /** Criação: só a identificação (a ficha e a foto vêm depois, já na edição). */
  async create(): Promise<void> {
    const input = this.identityInput();
    if (!input) return;
    await this.guard(async () => this.created.emit(await this.admin.createVersion(this.modelId()!, input)));
  }

  /**
   * Edição: identificação + ficha vão juntas (uma transação, o combustível
   * valida o consumo); a foto vai em seguida. Se a foto falhar, o resto já
   * ficou salvo e ela continua pendente.
   */
  async saveAll(): Promise<void> {
    const id = this.versionId();
    if (!id || this.saving()) return;
    const version = this.identityInput();
    const { sheet, errors } = toSheetInput(this.sheet());
    if (!version || Object.keys(errors).length) return this.fail({ ...this.errors(), ...errors });

    await this.guard(async () => {
      let latest: VersionDetail | undefined;
      if (this.identityDirty() || this.sheetDirty()) {
        latest = await this.admin.saveFull(id, version, sheet);
        this.saved.set(latest);
      }
      const photo = this.pendingPhoto();
      if (photo) {
        this.progress.set(null);
        latest =
          photo.kind === 'upload'
            ? await this.admin.uploadPhoto(id, photo.blob, (p) => this.progress.set(p))
            : await this.admin.removePhoto(id);
        this.saved.update((v) => (v ? { ...v, photoUrl: latest!.photoUrl } : latest));
        this.discardPhoto();
      }
      if (latest) {
        this.savedAt.set(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        this.changed.emit(latest);
      }
    });
  }

  private identityInput(): VersionInput | null {
    const i = this.identity();
    const year = Number(i.year);
    const local: Record<string, string> = {};
    if (!Number.isInteger(year) || year < 1900 || year > 2100) local['year'] = 'ano entre 1900 e 2100';
    if (!i.name.trim()) local['name'] = 'obrigatório';
    if (Object.keys(local).length) {
      this.fail(local);
      return null;
    }
    return {
      year,
      name: i.name.trim(),
      generation: i.generation.trim() || null,
      fuel: i.fuel,
      origin: i.origin || null,
      fipeCode: i.fipeCode.trim() || null,
    };
  }

  private async guard(action: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    this.problem.set(null);
    this.errors.set({});
    try {
      await action();
    } catch (e) {
      const p = toProblem(e);
      this.problem.set(p);
      this.errors.set(normalizeFields(p.fields));
    } finally {
      this.saving.set(false);
      this.progress.set(null);
    }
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

  private revokePreview(): void {
    const p = this.pendingPhoto();
    if (p?.kind === 'upload') URL.revokeObjectURL(p.previewUrl);
  }
}

/** "version.name" → "name"; "sheet.engine.powerCv" → "engine.powerCv" (chaves dos campos da tela). */
export function normalizeFields(fields: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) out[k.replace(/^(version|sheet)\./, '')] = v;
  return out;
}
