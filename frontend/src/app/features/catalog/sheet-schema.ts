import { TechnicalSheet } from '../../core/api/catalog.models';
import { ENERGY_LABEL, ENUM_LABEL } from '../../shared/labels';
import { smartNum } from '../../shared/format';

/**
 * Descrição única da ficha técnica: seções, rótulos, unidades e formatação.
 * A ficha da versão usa isto hoje; o comparativo e o formulário do admin
 * vão reaproveitar a mesma lista.
 */
export interface SheetField {
  key: string;
  label: string;
  unit?: string;
  /** Subdivisão dentro da seção ("Segurança"); a ficha mostra um título quando muda. */
  group?: string;
  value: (s: TechnicalSheet) => string | null;
  /** Rótulo quando depende da ficha (flex: "Potência máxima (gasolina)", como no consumo). */
  labelFor?: (s: TechnicalSheet) => string;
  /** Nota da célula no comparativo, onde o rótulo é um só para todos os carros. */
  note?: (s: TechnicalSheet) => string | null;
}

export interface SheetSection {
  id: keyof TechnicalSheet;
  title: string;
  fields: SheetField[];
  /** Seções cujas linhas dependem dos dados (ex.: consumo, uma linha por energia). */
  dynamicRows?: (s: TechnicalSheet) => { field: SheetField; value: string }[];
}

type Sec = Exclude<keyof TechnicalSheet, 'consumption'>;

const raw = (s: TechnicalSheet, sec: Sec, key: string) => s[sec]?.[key] ?? null;

function n(sec: Sec, key: string): (s: TechnicalSheet) => string | null {
  return (s) => {
    const v = raw(s, sec, key);
    return typeof v === 'number' ? smartNum(v) : null;
  };
}

function e(sec: Sec, key: string): (s: TechnicalSheet) => string | null {
  return (s) => {
    const v = raw(s, sec, key);
    return typeof v === 'string' ? (ENUM_LABEL[v] ?? v) : null;
  };
}

function t(sec: Sec, key: string): (s: TechnicalSheet) => string | null {
  return (s) => {
    const v = raw(s, sec, key);
    return typeof v === 'string' && v.trim() ? v : null;
  };
}

export const SHEET_SCHEMA: SheetSection[] = [
  {
    id: 'performance',
    title: 'Desempenho',
    fields: [
      { key: 'topSpeedKmh', label: 'Velocidade máxima', unit: 'km/h', value: n('performance', 'topSpeedKmh') },
      { key: 'accel0To100S', label: '0–100 km/h', unit: 's', value: n('performance', 'accel0To100S') },
    ],
  },
  {
    id: 'engine',
    title: 'Motor',
    fields: [
      { key: 'position', label: 'Instalação', value: e('engine', 'position') },
      { key: 'layout', label: 'Disposição', value: e('engine', 'layout') },
      { key: 'code', label: 'Código do motor', value: t('engine', 'code') },
      {
        key: 'cylinders',
        label: 'Cilindros',
        value: (s) => {
          const c = raw(s, 'engine', 'cylinders');
          const a = raw(s, 'engine', 'cylinderArrangement');
          if (typeof c !== 'number') return null;
          return typeof a === 'string' ? `${c} ${ENUM_LABEL[a] ?? a}` : String(c);
        },
      },
      { key: 'displacementCc', label: 'Cilindrada', unit: 'cm³', value: n('engine', 'displacementCc') },
      {
        key: 'boreStroke',
        label: 'Diâmetro × curso',
        unit: 'mm',
        value: (s) => {
          const b = raw(s, 'engine', 'boreMm');
          const k = raw(s, 'engine', 'strokeMm');
          return typeof b === 'number' && typeof k === 'number' ? `${smartNum(b)} × ${smartNum(k)}` : null;
        },
      },
      {
        key: 'compressionRatio',
        label: 'Taxa de compressão',
        value: (s) => {
          const v = raw(s, 'engine', 'compressionRatio');
          return typeof v === 'number' ? `${smartNum(v)}:1` : null;
        },
      },
      { key: 'valvesPerCylinder', label: 'Válvulas por cilindro', value: n('engine', 'valvesPerCylinder') },
      { key: 'valvetrain', label: 'Comando de válvulas', value: e('engine', 'valvetrain') },
      { key: 'camDrive', label: 'Acionamento', value: e('engine', 'camDrive') },
      { key: 'aspiration', label: 'Aspiração', value: e('engine', 'aspiration') },
      { key: 'fuelSystem', label: 'Alimentação', value: t('engine', 'fuelSystem') },
      // Flex: uma linha por combustível, como no consumo ("Potência máxima (gasolina)" e "(etanol)").
      {
        key: 'power',
        label: 'Potência máxima',
        labelFor: (s) => (hasEthanol(s) ? 'Potência máxima (gasolina)' : 'Potência máxima'),
        note: (s) => (hasEthanol(s) ? 'gasolina' : null),
        value: (s) => atRpm(raw(s, 'engine', 'powerCv'), 'cv', raw(s, 'engine', 'powerRpm')),
      },
      {
        key: 'powerEthanol',
        label: 'Potência máxima (etanol)',
        value: (s) => atRpm(raw(s, 'engine', 'powerCvEthanol'), 'cv', raw(s, 'engine', 'powerRpmEthanol')),
      },
      {
        key: 'torque',
        label: 'Torque máximo',
        labelFor: (s) => (hasEthanol(s) ? 'Torque máximo (gasolina)' : 'Torque máximo'),
        note: (s) => (hasEthanol(s) ? 'gasolina' : null),
        value: (s) => atRpm(raw(s, 'engine', 'torqueKgfm'), 'kgfm', raw(s, 'engine', 'torqueRpm')),
      },
      {
        key: 'torqueEthanol',
        label: 'Torque máximo (etanol)',
        value: (s) => atRpm(raw(s, 'engine', 'torqueKgfmEthanol'), 'kgfm', raw(s, 'engine', 'torqueRpmEthanol')),
      },
      { key: 'maxRpm', label: 'Rotação máxima', unit: 'rpm', value: n('engine', 'maxRpm') },
    ],
  },
  {
    id: 'drive',
    title: 'Transmissão',
    fields: [
      { key: 'transmission', label: 'Câmbio', value: e('drive', 'transmission') },
      { key: 'gears', label: 'Marchas', value: n('drive', 'gears') },
      { key: 'drivetrain', label: 'Tração', value: e('drive', 'drivetrain') },
    ],
  },
  {
    id: 'chassis',
    title: 'Suspensão, freios e rodas',
    fields: [
      { key: 'suspensionFront', label: 'Suspensão dianteira', value: t('chassis', 'suspensionFront') },
      { key: 'suspensionRear', label: 'Suspensão traseira', value: t('chassis', 'suspensionRear') },
      { key: 'brakesFront', label: 'Freios dianteiros', value: t('chassis', 'brakesFront') },
      { key: 'brakesRear', label: 'Freios traseiros', value: t('chassis', 'brakesRear') },
      { key: 'steering', label: 'Direção', value: e('chassis', 'steering') },
      { key: 'tiresFront', label: 'Pneus dianteiros', value: t('chassis', 'tiresFront') },
      { key: 'tiresRear', label: 'Pneus traseiros', value: t('chassis', 'tiresRear') },
    ],
  },
  {
    id: 'dimensions',
    title: 'Dimensões e peso',
    fields: [
      { key: 'lengthMm', label: 'Comprimento', unit: 'mm', value: n('dimensions', 'lengthMm') },
      { key: 'widthMm', label: 'Largura', unit: 'mm', value: n('dimensions', 'widthMm') },
      { key: 'heightMm', label: 'Altura', unit: 'mm', value: n('dimensions', 'heightMm') },
      { key: 'wheelbaseMm', label: 'Entre-eixos', unit: 'mm', value: n('dimensions', 'wheelbaseMm') },
      { key: 'frontTrackMm', label: 'Bitola dianteira', unit: 'mm', value: n('dimensions', 'frontTrackMm') },
      { key: 'rearTrackMm', label: 'Bitola traseira', unit: 'mm', value: n('dimensions', 'rearTrackMm') },
      { key: 'weightKg', label: 'Peso', unit: 'kg', value: n('dimensions', 'weightKg') },
      { key: 'trunkL', label: 'Porta-malas', unit: 'l', value: n('dimensions', 'trunkL') },
      { key: 'fuelTankL', label: 'Tanque', unit: 'l', value: n('dimensions', 'fuelTankL') },
      { key: 'payloadKg', label: 'Carga útil', unit: 'kg', value: n('dimensions', 'payloadKg') },
      { key: 'seats', label: 'Lugares', value: n('dimensions', 'seats') },
      { key: 'doors', label: 'Portas', value: n('dimensions', 'doors') },
    ],
  },
  {
    id: 'equipment',
    title: 'Equipamentos',
    fields: [
      { key: 'airbags', label: 'Airbags', group: 'Segurança', value: n('equipment', 'airbags') },
      {
        key: 'ncapStars',
        label: 'Latin NCAP',
        group: 'Segurança',
        value: (s) => {
          const stars = raw(s, 'equipment', 'ncapStars');
          const year = raw(s, 'equipment', 'ncapYear');
          if (typeof stars !== 'number') return null;
          return `${stars} ${stars === 1 ? 'estrela' : 'estrelas'}${typeof year === 'number' ? ` (${year})` : ''}`;
        },
      },
      { key: 'abs', label: 'Freios ABS', group: 'Segurança', value: e('equipment', 'abs') },
      { key: 'stabilityControl', label: 'Controle de estabilidade', group: 'Segurança', value: e('equipment', 'stabilityControl') },
      { key: 'tractionControl', label: 'Controle de tração', group: 'Segurança', value: e('equipment', 'tractionControl') },
      { key: 'isofix', label: 'Isofix', group: 'Segurança', value: e('equipment', 'isofix') },
      { key: 'hillStartAssist', label: 'Assistente de partida em rampa', group: 'Segurança', value: e('equipment', 'hillStartAssist') },
      { key: 'autonomousBraking', label: 'Frenagem autônoma de emergência', group: 'Segurança', value: e('equipment', 'autonomousBraking') },
      { key: 'airConditioning', label: 'Ar-condicionado', group: 'Conforto e tecnologia', value: e('equipment', 'airConditioning') },
      { key: 'climateControl', label: 'Ar digital automático', group: 'Conforto e tecnologia', value: e('equipment', 'climateControl') },
      { key: 'smartphoneMirroring', label: 'CarPlay / Android Auto', group: 'Conforto e tecnologia', value: e('equipment', 'smartphoneMirroring') },
      { key: 'rearCamera', label: 'Câmera de ré', group: 'Conforto e tecnologia', value: e('equipment', 'rearCamera') },
      { key: 'parkingSensors', label: 'Sensor de estacionamento', group: 'Conforto e tecnologia', value: e('equipment', 'parkingSensors') },
      { key: 'cruiseControl', label: 'Piloto automático', group: 'Conforto e tecnologia', value: e('equipment', 'cruiseControl') },
      { key: 'adaptiveCruise', label: 'Piloto automático adaptativo', group: 'Conforto e tecnologia', value: e('equipment', 'adaptiveCruise') },
      { key: 'ledHeadlights', label: 'Faróis de LED', group: 'Conforto e tecnologia', value: e('equipment', 'ledHeadlights') },
    ],
  },
  {
    id: 'consumption',
    title: 'Consumo',
    fields: [],
    dynamicRows: (s) =>
      (s.consumption ?? []).flatMap((c) => {
        const rows: { field: SheetField; value: string }[] = [];
        const energy = ENERGY_LABEL[c.energy] ?? c.energy;
        if (c.city !== null) {
          rows.push({ field: { key: `${c.energy}-city`, label: `Urbano (${energy})`, unit: c.unit, value: () => null }, value: smartNum(c.city) });
        }
        if (c.highway !== null) {
          rows.push({ field: { key: `${c.energy}-highway`, label: `Rodoviário (${energy})`, unit: c.unit, value: () => null }, value: smartNum(c.highway) });
        }
        return rows;
      }),
  },
];

/** "140 cv a 6.300 rpm". */
/** Flex: "116 cv a 5.500 rpm (gasolina) · 128 cv a 5.500 rpm (etanol)"; senão, o valor único. */
/** Tem algum número no etanol (potência ou torque)? */
function hasEthanol(s: TechnicalSheet): boolean {
  return typeof raw(s, 'engine', 'powerCvEthanol') === 'number' || typeof raw(s, 'engine', 'torqueKgfmEthanol') === 'number';
}

function atRpm(value: unknown, unit: string, rpm: unknown): string | null {
  if (typeof value !== 'number') return null;
  const base = `${smartNum(value)} ${unit}`;
  return typeof rpm === 'number' ? `${base} a ${smartNum(rpm)} rpm` : base;
}

export interface SheetRow {
  field: SheetField;
  value: string;
  /** Rótulo já resolvido para esta ficha. */
  label?: string;
}

export interface FilledSection {
  section: SheetSection;
  rows: SheetRow[];
  /** Total de campos possíveis (em seções dinâmicas, o que existe). */
  total: number;
}

/** Só os campos preenchidos de cada seção (vazio não vira um mar de "—"). */
export function fillSheet(sheet: TechnicalSheet): FilledSection[] {
  return SHEET_SCHEMA.map((section) => {
    if (section.dynamicRows) {
      const rows = section.dynamicRows(sheet);
      return { section, rows, total: rows.length };
    }
    const rows = section.fields
      .map((field) => ({ field, value: field.value(sheet), label: field.labelFor?.(sheet) ?? field.label }))
      .filter((r): r is SheetRow & { label: string } => r.value !== null);
    return { section, rows, total: section.fields.length };
  });
}
