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
import { CatalogPhoto, Energy, Fuel, Origin, VersionDetail } from '../../core/api/catalog.models';
import { ImagePrepError, prepareImage } from '../../shared/image-prep';
import { ANGLES, ENERGY_LABEL, ENUM_LABEL, FUEL_LABEL, ORIGIN_LABEL, PhotoAngle } from '../../shared/labels';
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

/** Foto escolhida mas ainda não enviada (só vai no "Salvar alterações"). */
interface PendingUpload {
  key: string;
  angle: PhotoAngle;
  blob: Blob;
  previewUrl: string;
}

/** Um quadro da galeria do admin: o que está salvo e o que está pendente naquele ângulo. */
interface Slot {
  angle: PhotoAngle;
  label: string;
  saved: CatalogPhoto | null;
  pending: PendingUpload | null;
  removing: boolean;
}

/**
 * Edição de uma versão. Tudo (identificação, foto e ficha) fica pendente
 * até "Salvar alterações" — inclusive a foto, que mostra só uma prévia.
 * Sem versionId, é o formulário de criação dentro do modelo escolhido.
 */
@Component({
  selector: 'app-version-editor',
  imports: [RouterLink, FipeStatus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-editor.html',
})
export class VersionEditor {
  readonly versionId = input<number>();
  /** Modelo onde a versão nova vai ser criada. */
  readonly modelId = input<number>();
  readonly created = output<VersionDetail>();
  readonly changed = output<VersionDetail>();
  /** Versão excluída: diz se o modelo e a marca ficaram vazios e saíram junto. */
  readonly deleted = output<{ modelRemoved: boolean; brandRemoved: boolean }>();

  /** Excluir pede confirmação na própria tela (sem diálogo do navegador). */
  protected readonly confirmingDelete = linkedSignal<number | undefined, boolean>({
    source: () => this.versionId(),
    computation: () => false, // trocou de versão: a confirmação aberta não vale para a nova
  });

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
  protected readonly pendingUploads = linkedSignal<number | undefined, PendingUpload[]>({
    source: () => this.versionId(),
    computation: () => [],
  });
  protected readonly pendingRemovals = linkedSignal<number | undefined, number[]>({
    source: () => this.versionId(),
    computation: () => [],
  });
  protected readonly photosDirty = computed(() => this.pendingUploads().length + this.pendingRemovals().length > 0);

  /** Ângulos únicos (um quadro cada). */
  protected readonly slots = computed<Slot[]>(() => {
    const photos = this.saved()?.photos ?? [];
    return ANGLES.filter((a) => a.key !== 'OTHER').map((a) => {
      const saved = photos.find((p) => p.angle === a.key) ?? null;
      return {
        angle: a.key,
        label: a.label,
        saved,
        pending: this.pendingUploads().find((u) => u.angle === a.key) ?? null,
        removing: !!saved && this.pendingRemovals().includes(saved.id),
      };
    });
  });
  /** "Outros": várias fotos. */
  protected readonly others = computed(() => (this.saved()?.photos ?? []).filter((p) => p.angle === 'OTHER'));
  protected readonly otherUploads = computed(() => this.pendingUploads().filter((u) => u.angle === 'OTHER'));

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
    if (this.photosDirty()) parts.push('fotos');
    if (this.sheetDirty()) parts.push('ficha');
    return parts;
  });


  protected readonly saving = signal(false);
  protected readonly preparing = signal(false);
  protected readonly progress = signal<number | null>(null);
  protected readonly photoError = signal<string | null>(null);
  /** Ângulo sobre o qual um arquivo está sendo arrastado. */
  protected readonly dragging = signal<PhotoAngle | null>(null);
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
  /** Potência/torque no etanol só aparecem para versões que rodam com etanol. */
  protected readonly runsOnEthanol = computed(() => this.allowedEnergies().includes('ETHANOL'));
  protected readonly addableEnergies = computed(() => {
    const used = new Set(this.sheet().consumption.map((c) => c.energy));
    return this.allowedEnergies().filter((e) => !used.has(e));
  });

  protected readonly unitOf = (e: Energy) => (e === 'ELECTRICITY' ? 'km/kWh' : 'km/l');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pendingUploads().forEach((u) => URL.revokeObjectURL(u.previewUrl)));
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

  // ---- fotos (ficam pendentes até salvar) -------------------------------------
  protected onPick(angle: PhotoAngle, inputEl: HTMLInputElement): void {
    const files = [...(inputEl.files ?? [])];
    inputEl.value = ''; // permite escolher o mesmo arquivo de novo
    void this.stage(angle, angle === 'OTHER' ? files : files.slice(0, 1));
  }

  protected onDrop(angle: PhotoAngle, ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(null);
    const files = [...(ev.dataTransfer?.files ?? [])];
    void this.stage(angle, angle === 'OTHER' ? files : files.slice(0, 1));
  }

  protected onDragOver(angle: PhotoAngle, ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(angle);
  }

  /** Prepara (reduz/converte) e deixa pendente. Num ângulo único, troca o que já estava pendente nele. */
  async stage(angle: PhotoAngle, files: File[]): Promise<void> {
    if (!files.length) return;
    this.photoError.set(null);
    this.preparing.set(true);
    try {
      for (const file of files) {
        const blob = await prepareImage(file);
        const upload: PendingUpload = { key: crypto.randomUUID(), angle, blob, previewUrl: URL.createObjectURL(blob) };
        this.pendingUploads.update((list) => {
          const old = angle === 'OTHER' ? undefined : list.find((u) => u.angle === angle);
          if (old) URL.revokeObjectURL(old.previewUrl);
          return [...list.filter((u) => u !== old), upload];
        });
      }
    } catch (e) {
      this.photoError.set(e instanceof ImagePrepError ? e.message : 'Não consegui abrir essa imagem.');
    } finally {
      this.preparing.set(false);
    }
  }

  protected discardUpload(key: string): void {
    this.pendingUploads.update((list) => {
      const u = list.find((x) => x.key === key);
      if (u) URL.revokeObjectURL(u.previewUrl);
      return list.filter((x) => x.key !== key);
    });
  }

  /** Marca (ou desmarca) uma foto salva para sair ao salvar. */
  protected toggleRemoval(photoId: number): void {
    this.pendingRemovals.update((ids) => (ids.includes(photoId) ? ids.filter((i) => i !== photoId) : [...ids, photoId]));
  }

  protected discardPhotos(): void {
    this.pendingUploads().forEach((u) => URL.revokeObjectURL(u.previewUrl));
    this.pendingUploads.set([]);
    this.pendingRemovals.set([]);
    this.photoError.set(null);
  }

  // ---- salvar ---------------------------------------------------------------
  protected discardAll(): void {
    this.identity.set(this.savedIdentity());
    this.sheet.set(structuredClone(this.savedSheet()));
    this.discardPhotos();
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
      // Fotos: primeiro as remoções, depois os envios (uma de cada vez; o que falhar fica pendente).
      for (const photoId of this.pendingRemovals()) {
        latest = await this.admin.deletePhoto(id, photoId);
        this.pendingRemovals.update((ids) => ids.filter((i) => i !== photoId));
        this.saved.update((v) => (v ? { ...v, photos: latest!.photos, photoUrl: latest!.photoUrl } : latest));
      }
      for (const u of this.pendingUploads()) {
        latest = await this.admin.putPhoto(id, u.angle, u.blob);
        this.discardUpload(u.key);
        this.saved.update((v) => (v ? { ...v, photos: latest!.photos, photoUrl: latest!.photoUrl } : latest));
      }
      if (latest) {
        this.savedAt.set(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        this.changed.emit(latest);
      }
    });
  }

  async deleteVersion(): Promise<void> {
    const id = this.versionId();
    if (!id || this.saving()) return;
    await this.guard(async () => {
      const r = await this.admin.deleteVersion(id);
      this.confirmingDelete.set(false);
      this.deleted.emit(r);
    });
    this.confirmingDelete.set(false);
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

}

/** "version.name" → "name"; "sheet.engine.powerCv" → "engine.powerCv" (chaves dos campos da tela). */
export function normalizeFields(fields: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) out[k.replace(/^(version|sheet)\./, '')] = v;
  return out;
}
