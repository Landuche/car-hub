import { TechnicalSheet } from '../../core/api/catalog.models';
import { ENUM_LABEL } from '../../shared/labels';
import { rpmRange, smartNum } from '../../shared/format';

/**
 * Descrição única da ficha técnica: seções, rótulos, unidades e formatação.
 * A ficha da versão usa isto hoje; o comparativo e o formulário do admin
 * vão reaproveitar a mesma lista.
 */
export interface SheetField {
  key: string;
  label: string;
  unit?: string;
  value: (s: TechnicalSheet) => string | null;
}

export interface SheetSection {
  id: keyof TechnicalSheet;
  title: string;
  fields: SheetField[];
}

type Sec = keyof TechnicalSheet;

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
      {
        key: 'power',
        label: 'Potência máxima',
        value: (s) => withRpm(raw(s, 'engine', 'powerCv'), raw(s, 'engine', 'powerEthanolCv'), 'cv',
          rpmRange(raw(s, 'engine', 'powerRpmFrom'), raw(s, 'engine', 'powerRpmTo'))),
      },
      {
        key: 'torque',
        label: 'Torque máximo',
        value: (s) => withRpm(raw(s, 'engine', 'torqueKgfm'), raw(s, 'engine', 'torqueEthanolKgfm'), 'kgfm',
          rpmRange(raw(s, 'engine', 'torqueRpmFrom'), raw(s, 'engine', 'torqueRpmTo'))),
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
    id: 'consumption',
    title: 'Consumo',
    fields: [
      { key: 'cityKml', label: 'Urbano (gasolina)', unit: 'km/l', value: n('consumption', 'cityKml') },
      { key: 'highwayKml', label: 'Rodoviário (gasolina)', unit: 'km/l', value: n('consumption', 'highwayKml') },
      { key: 'cityEthanolKml', label: 'Urbano (etanol)', unit: 'km/l', value: n('consumption', 'cityEthanolKml') },
      { key: 'highwayEthanolKml', label: 'Rodoviário (etanol)', unit: 'km/l', value: n('consumption', 'highwayEthanolKml') },
    ],
  },
];

/** "140 cv (G) / 138 cv (E) a 6.300 rpm" — etanol só aparece em flex. */
function withRpm(main: unknown, ethanol: unknown, unit: string, rpm: string | null): string | null {
  if (typeof main !== 'number') return null;
  let out = typeof ethanol === 'number'
    ? `${smartNum(main)} ${unit} (G) / ${smartNum(ethanol)} ${unit} (E)`
    : `${smartNum(main)} ${unit}`;
  if (rpm) out += ` a ${rpm} rpm`;
  return out;
}

export interface FilledSection {
  section: SheetSection;
  rows: { field: SheetField; value: string }[];
}

/** Só os campos preenchidos de cada seção (vazio não vira um mar de "—"). */
export function fillSheet(sheet: TechnicalSheet): FilledSection[] {
  return SHEET_SCHEMA.map((section) => ({
    section,
    rows: section.fields
      .map((field) => ({ field, value: field.value(sheet) }))
      .filter((r): r is { field: SheetField; value: string } => r.value !== null),
  }));
}

