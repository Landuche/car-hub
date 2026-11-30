import { Consumption, Energy, Fuel, TechnicalSheet } from '../../core/api/catalog.models';
import { SheetInput } from '../../core/admin/admin.api';
import { SHEET_SCHEMA } from '../catalog/sheet-schema';

/**
 * Campos editáveis da ficha, um por coluna. A exibição (SHEET_SCHEMA) junta
 * alguns (potência + rotação numa linha só); aqui cada coluna tem seu input.
 * Títulos e ordem das seções vêm do SHEET_SCHEMA.
 */
export type FieldKind = 'int' | 'dec' | 'text' | 'enum';

export interface FormField {
  /** "engine.powerCv" — mesmo caminho que o backend usa nos erros. */
  key: string;
  label: string;
  kind: FieldKind;
  unit?: string;
  options?: string[];
  placeholder?: string;
  /** Ocupa a linha inteira no grid. */
  wide?: boolean;
  /** Só aparece quando a versão roda com etanol (flex e híbridos flex). */
  ethanolOnly?: boolean;
}

export type SectionId = 'performance' | 'engine' | 'drive' | 'chassis' | 'dimensions' | 'equipment';

export interface FormSection {
  id: SectionId;
  title: string;
  fields: FormField[];
}

const f = (section: SectionId, key: string, label: string, kind: FieldKind, extra: Partial<FormField> = {}): FormField => ({
  key: `${section}.${key}`,
  label,
  kind,
  ...extra,
});

const FIELDS: Record<SectionId, FormField[]> = {
  performance: [
    f('performance', 'topSpeedKmh', 'Velocidade máxima', 'int', { unit: 'km/h' }),
    f('performance', 'accel0To100S', '0–100 km/h', 'dec', { unit: 's' }),
  ],
  engine: [
    f('engine', 'position', 'Instalação', 'enum', { options: ['FRONT', 'MID', 'REAR'] }),
    f('engine', 'layout', 'Disposição', 'enum', { options: ['LONGITUDINAL', 'TRANSVERSE'] }),
    f('engine', 'code', 'Código do motor', 'text', { placeholder: 'ex.: M52B25' }),
    f('engine', 'cylinders', 'Cilindros', 'int'),
    f('engine', 'cylinderArrangement', 'Arranjo', 'enum', { options: ['INLINE', 'V', 'BOXER'] }),
    f('engine', 'displacementCc', 'Cilindrada', 'int', { unit: 'cm³' }),
    f('engine', 'boreMm', 'Diâmetro', 'dec', { unit: 'mm' }),
    f('engine', 'strokeMm', 'Curso', 'dec', { unit: 'mm' }),
    f('engine', 'compressionRatio', 'Taxa de compressão', 'dec', { unit: ':1' }),
    f('engine', 'valvesPerCylinder', 'Válvulas por cilindro', 'int'),
    f('engine', 'valvetrain', 'Comando', 'enum', { options: ['SOHC', 'DOHC'] }),
    f('engine', 'camDrive', 'Acionamento', 'enum', { options: ['BELT', 'CHAIN', 'GEAR'] }),
    f('engine', 'aspiration', 'Aspiração', 'enum', { options: ['NATURAL', 'TURBO', 'SUPERCHARGER'] }),
    f('engine', 'fuelSystem', 'Alimentação', 'text', { placeholder: 'ex.: injeção multiponto' }),
    f('engine', 'powerCv', 'Potência', 'dec', { unit: 'cv' }),
    f('engine', 'powerRpm', 'a', 'int', { unit: 'rpm' }),
    f('engine', 'torqueKgfm', 'Torque', 'dec', { unit: 'kgfm' }),
    f('engine', 'torqueRpm', 'a', 'int', { unit: 'rpm' }),
    f('engine', 'powerCvEthanol', 'Potência no etanol', 'dec', { unit: 'cv', ethanolOnly: true }),
    f('engine', 'powerRpmEthanol', 'a', 'int', { unit: 'rpm', ethanolOnly: true }),
    f('engine', 'torqueKgfmEthanol', 'Torque no etanol', 'dec', { unit: 'kgfm', ethanolOnly: true }),
    f('engine', 'torqueRpmEthanol', 'a', 'int', { unit: 'rpm', ethanolOnly: true }),
    f('engine', 'maxRpm', 'Rotação máxima', 'int', { unit: 'rpm' }),
  ],
  drive: [
    f('drive', 'transmission', 'Câmbio', 'enum', { options: ['MANUAL', 'AUTOMATIC', 'CVT', 'AUTOMATED'] }),
    f('drive', 'gears', 'Marchas', 'int'),
    f('drive', 'drivetrain', 'Tração', 'enum', { options: ['FWD', 'RWD', 'AWD'] }),
  ],
  chassis: [
    f('chassis', 'suspensionFront', 'Suspensão dianteira', 'text', { wide: true }),
    f('chassis', 'suspensionRear', 'Suspensão traseira', 'text', { wide: true }),
    f('chassis', 'brakesFront', 'Freios dianteiros', 'text'),
    f('chassis', 'brakesRear', 'Freios traseiros', 'text'),
    f('chassis', 'steering', 'Direção', 'enum', { options: ['MECHANICAL', 'HYDRAULIC', 'ELECTRIC'] }),
    f('chassis', 'tiresFront', 'Pneus dianteiros', 'text', { placeholder: '205/55 R16' }),
    f('chassis', 'tiresRear', 'Pneus traseiros', 'text', { placeholder: '205/55 R16' }),
  ],
  dimensions: [
    f('dimensions', 'lengthMm', 'Comprimento', 'int', { unit: 'mm' }),
    f('dimensions', 'widthMm', 'Largura', 'int', { unit: 'mm' }),
    f('dimensions', 'heightMm', 'Altura', 'int', { unit: 'mm' }),
    f('dimensions', 'wheelbaseMm', 'Entre-eixos', 'int', { unit: 'mm' }),
    f('dimensions', 'frontTrackMm', 'Bitola dianteira', 'int', { unit: 'mm' }),
    f('dimensions', 'rearTrackMm', 'Bitola traseira', 'int', { unit: 'mm' }),
    f('dimensions', 'weightKg', 'Peso', 'int', { unit: 'kg' }),
    f('dimensions', 'trunkL', 'Porta-malas', 'int', { unit: 'l' }),
    f('dimensions', 'fuelTankL', 'Tanque', 'int', { unit: 'l' }),
    f('dimensions', 'payloadKg', 'Carga útil', 'int', { unit: 'kg' }),
    f('dimensions', 'seats', 'Lugares', 'int'),
    f('dimensions', 'doors', 'Portas', 'int'),
  ],
  equipment: [
    f('equipment', 'airbags', 'Airbags', 'int'),
    f('equipment', 'ncapStars', 'Latin NCAP (estrelas)', 'int', { placeholder: '0 a 5' }),
    f('equipment', 'ncapYear', 'Ano do teste', 'int'),
    f('equipment', 'abs', 'Freios ABS', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'stabilityControl', 'Controle de estabilidade', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'tractionControl', 'Controle de tração', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'isofix', 'Isofix', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'hillStartAssist', 'Partida em rampa', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'autonomousBraking', 'Frenagem autônoma', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'airConditioning', 'Ar-condicionado', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'climateControl', 'Ar digital automático', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'smartphoneMirroring', 'CarPlay / Android Auto', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'rearCamera', 'Câmera de ré', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'parkingSensors', 'Sensor de estacionamento', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'cruiseControl', 'Piloto automático', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'adaptiveCruise', 'Piloto adaptativo', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
    f('equipment', 'ledHeadlights', 'Faróis de LED', 'enum', { options: ['STANDARD', 'OPTIONAL', 'ABSENT'] }),
  ],
};

export const SHEET_FORM: FormSection[] = SHEET_SCHEMA.filter((s) => s.id !== 'consumption').map((s) => ({
  id: s.id as SectionId,
  title: s.title,
  fields: FIELDS[s.id as SectionId],
}));

/** Mesma regra do backend (AdminService.ALLOWED_ENERGY). */
export const ENERGIES_FOR: Record<Fuel, Energy[]> = {
  GASOLINE: ['GASOLINE'],
  ETHANOL: ['ETHANOL'],
  FLEX: ['GASOLINE', 'ETHANOL'],
  DIESEL: ['DIESEL'],
  HYBRID: ['GASOLINE', 'ETHANOL'],
  PLUG_IN_HYBRID: ['GASOLINE', 'ETHANOL', 'ELECTRICITY'],
  ELECTRIC: ['ELECTRICITY'],
};

/** Estado do formulário: tudo texto, do jeito que a pessoa digitou. */
export interface SheetFormState {
  values: Record<string, string>;
  consumption: { energy: Energy; city: string; highway: string }[];
}

/** Ficha da API → texto nos inputs (decimal com vírgula). */
export function toFormState(sheet: TechnicalSheet): SheetFormState {
  const values: Record<string, string> = {};
  for (const section of SHEET_FORM) {
    for (const field of section.fields) {
      const [sec, key] = field.key.split('.') as [SectionId, string];
      const v = sheet[sec]?.[key];
      values[field.key] = v === null || v === undefined ? '' : typeof v === 'number' ? decText(v) : String(v);
    }
  }
  return {
    values,
    consumption: sheet.consumption.map((c: Consumption) => ({
      energy: c.energy,
      city: c.city === null ? '' : decText(c.city),
      highway: c.highway === null ? '' : decText(c.highway),
    })),
  };
}

export interface ParseResult {
  sheet: SheetInput;
  /** Erros de digitação antes de ir ao servidor ("engine.powerCv" → mensagem). */
  errors: Record<string, string>;
}

/** Texto dos inputs → payload do PUT /sheet. Vazio vira null; "10,5" vira 10.5. */
export function toSheetInput(state: SheetFormState): ParseResult {
  const errors: Record<string, string> = {};
  const sheet: SheetInput = { performance: {}, engine: {}, drive: {}, chassis: {}, dimensions: {}, equipment: {}, consumption: [] };

  for (const section of SHEET_FORM) {
    for (const field of section.fields) {
      const [sec, key] = field.key.split('.') as [SectionId, string];
      const raw = (state.values[field.key] ?? '').trim();
      let value: unknown = null;
      if (raw) {
        if (field.kind === 'int' || field.kind === 'dec') {
          const n = parseNum(raw, field.kind === 'int');
          if (n === null) errors[field.key] = field.kind === 'int' ? 'número inteiro' : 'número inválido';
          value = n;
        } else {
          value = raw;
        }
      }
      sheet[sec][key] = value;
    }
  }

  state.consumption.forEach((c, i) => {
    const city = c.city.trim() ? parseNum(c.city, false) : null;
    const highway = c.highway.trim() ? parseNum(c.highway, false) : null;
    if (c.city.trim() && city === null) errors[`consumption[${i}].city`] = 'número inválido';
    if (c.highway.trim() && highway === null) errors[`consumption[${i}].highway`] = 'número inválido';
    if (!c.city.trim() && !c.highway.trim()) errors[`consumption[${i}].city`] = 'preencha urbano ou rodoviário';
    sheet.consumption.push({ energy: c.energy, city, highway });
  });

  return { sheet, errors };
}

/** Aceita "1.998" (milhar) só em inteiros; em decimais, vírgula ou ponto viram separador decimal. */
export function parseNum(raw: string, integer: boolean): number | null {
  const s = raw.trim().replace(/\s/g, '');
  const normalized = integer ? s.replace(/\./g, '') : s.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  if (integer && !Number.isInteger(n)) return null;
  return n;
}

const decText = (n: number) => String(n).replace('.', ',');

/** Quantos campos da seção estão preenchidos (para o "3/12" do cabeçalho). */
export function filledIn(section: FormSection, state: SheetFormState): number {
  return section.fields.filter((fl) => (state.values[fl.key] ?? '').trim() !== '').length;
}
