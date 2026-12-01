import { ConsumptionPick, DerivedMetrics, Mark, RangeFigure, VersionDetail } from '../../core/api/catalog.models';
import { ENERGY_LABEL } from '../../shared/labels';
import { money, monthLabel, num, smartNum } from '../../shared/format';
import { SHEET_SCHEMA } from './sheet-schema';
import { CRITERIA, Criterion } from '../../core/api/reviews.api';

/** Uma célula do comparativo: número/texto, unidade e uma nota opcional ("gasolina"). */
export interface Cell {
  text: string;
  unit?: string;
  note?: string;
}

export interface CompareRow {
  /** Mesma chave do backend ("engine.power"), usada para buscar as marcas. */
  key: string;
  label: string;
  hint?: string;
  /** Linha filha da anterior (flex: "com etanol"), com rótulo recuado. */
  sub?: boolean;
  value: (v: VersionDetail) => Cell | null;
}

export interface CompareSection {
  id: string;
  title: string;
  rows: CompareRow[];
}

const pick = (p: ConsumptionPick | null): Cell | null =>
  p ? { text: smartNum(p.value), unit: p.unit, note: ENERGY_LABEL[p.energy] } : null;

function bestRange(v: VersionDetail, situation: keyof Pick<RangeFigure, 'cityKm' | 'highwayKm'>): Cell | null {
  const best = v.metrics.range
    .filter((r) => r[situation] !== null)
    .reduce<RangeFigure | null>((acc, r) => (!acc || r[situation]! > acc[situation]! ? r : acc), null);
  return best ? { text: num(best[situation]!), unit: 'km', note: ENERGY_LABEL[best.energy] } : null;
}

function metric(key: keyof DerivedMetrics, unit: string, label: string, hint?: string): CompareRow {
  return {
    key: `metrics.${key}`,
    label,
    hint,
    value: (v) => {
      const x = v.metrics[key];
      return typeof x === 'number' ? { text: smartNum(x), unit } : null;
    },
  };
}

/** Números calculados — também aparecem na ficha da versão. */
export const METRIC_ROWS: CompareRow[] = [
  metric('weightToPowerKgPerCv', 'kg/cv', 'Peso / potência', 'Quanto peso cada cavalo carrega. Menor é melhor.'),
  metric('weightToTorqueKgPerKgfm', 'kg/kgfm', 'Peso / torque', 'Menor é melhor.'),
  metric('specificPowerCvPerL', 'cv/l', 'Potência específica', 'Potência por litro de cilindrada.'),
  metric('specificTorqueKgfmPerL', 'kgfm/l', 'Torque específico', 'Torque por litro de cilindrada.'),
  metric('unitDisplacementCc', 'cm³', 'Cilindrada unitária', 'Cilindrada de cada cilindro.'),
  metric('sidewallFrontMm', 'mm', 'Altura do flanco (diant.)', 'Largura × perfil do pneu.'),
];

/** Consumo e autonomia: cada carro entra com o seu melhor número. */
export const EFFICIENCY_ROWS: CompareRow[] = [
  { key: 'consumption.city', label: 'Consumo urbano', hint: 'Melhor número do carro.', value: (v) => pick(v.metrics.bestCity) },
  { key: 'consumption.highway', label: 'Consumo rodoviário', hint: 'Melhor número do carro.', value: (v) => pick(v.metrics.bestHighway) },
  { key: 'range.city', label: 'Autonomia urbana', hint: 'Tanque × consumo.', value: (v) => bestRange(v, 'cityKm') },
  { key: 'range.highway', label: 'Autonomia rodoviária', hint: 'Tanque × consumo.', value: (v) => bestRange(v, 'highwayKm') },
];

/** Preço FIPE do mês mais recente que o CarHub tem. */
export const PRICE_ROWS: CompareRow[] = [
  {
    key: 'fipe.price',
    label: 'Preço FIPE',
    hint: 'Menor é melhor.',
    value: (v) =>
      v.fipePriceCents === null
        ? null
        : { text: money(v.fipePriceCents), note: v.fipeMonth ? monthLabel(v.fipeMonth) : undefined },
  },
];

/** Opinião dos donos: nota geral e a média de cada critério (0 a 10). */
export const OWNER_ROWS: CompareRow[] = [
  {
    key: 'rating.average',
    label: 'Nota geral',
    hint: 'Média das avaliações.',
    value: (v) =>
      v.ratingAverage === null
        ? null
        : { text: num(v.ratingAverage, 1), unit: '/10', note: `${v.ratingCount} ${v.ratingCount === 1 ? 'avaliação' : 'avaliações'}` },
  },
  ...CRITERIA.map<CompareRow>((c) => ({
    key: `rating.${c.key}`,
    label: c.label,
    hint: c.hint,
    value: (v) => {
      const x = v.ratingCriteria?.[c.key];
      return x == null ? null : { text: num(x, 1), unit: '/10' };
    },
  })),
];

/** Seções do comparativo: preço, a ficha (mesmo SHEET_SCHEMA da versão), consumo e métricas. */
export const COMPARE_SCHEMA: CompareSection[] = [
  { id: 'price', title: 'Preço', rows: PRICE_ROWS },
  ...SHEET_SCHEMA.filter((s) => !s.dynamicRows).map((s) => ({
    id: s.id,
    title: s.title,
    rows: s.fields.map<CompareRow>((f) => ({
      key: `${s.id}.${f.key}`,
      label: f.label,
      sub: f.sub,
      value: (v) => {
        const text = f.value(v.sheet);
        return text === null ? null : { text, unit: f.unit, note: f.note?.(v.sheet) ?? undefined };
      },
    })),
  })),
  { id: 'efficiency', title: 'Consumo e autonomia', rows: EFFICIENCY_ROWS },
  { id: 'metrics', title: 'Números calculados', rows: METRIC_ROWS },
  { id: 'owners', title: 'Opinião dos donos', rows: OWNER_ROWS },
];

export interface FilledRow {
  row: CompareRow;
  cells: (Cell | null)[];
  marks: (Mark | null)[];
  /** Tamanho da barra (0–1, valor ÷ maior valor da linha); null = linha sem barra. */
  bars: (number | null)[] | null;
  /** Todos os carros com o mesmo valor (um sem dado conta como diferença). */
  same: boolean;
}

export interface FilledCompareSection {
  section: CompareSection;
  rows: FilledRow[];
}

/**
 * Monta a tabela: some com linhas sem dado em nenhum carro e, com
 * `onlyDiff`, com as linhas em que todos são iguais.
 */
export function fillComparison(
  versions: VersionDetail[],
  marks: Record<string, (Mark | null)[]>,
  onlyDiff: boolean,
): FilledCompareSection[] {
  return COMPARE_SCHEMA.map((section) => ({
    section,
    rows: section.rows
      .map<FilledRow>((row) => {
        const cells = versions.map((v) => row.value(v));
        const present = cells.map(cellKey);
        return {
          row,
          cells,
          marks: marks[row.key] ?? versions.map(() => null),
          bars: bars(versions.map((v) => numericOf(row.key, v)), cells),
          same: new Set(present).size === 1,
        };
      })
      .filter((r) => r.cells.some((c) => c !== null))
      .filter((r) => !onlyDiff || versions.length < 2 || !r.same),
  })).filter((s) => s.rows.length > 0);
}

const cellKey = (c: Cell | null) => (c ? `${c.text}|${c.unit ?? ''}|${c.note ?? ''}` : '');

/**
 * Valor numérico de uma linha disputada (mesmas chaves do backend).
 * Só estas linhas ganham barra: o resto é texto ou não faz sentido comparar por tamanho.
 */
export function numericOf(key: string, v: VersionDetail): number | null {
  const s = v.sheet;
  const n = (x: unknown) => (typeof x === 'number' ? x : null);
  switch (key) {
    case 'fipe.price':
      return v.fipePriceCents;
    case 'rating.average':
      return v.ratingAverage;
    case 'performance.topSpeedKmh':
      return n(s.performance['topSpeedKmh']);
    case 'performance.accel0To100S':
      return n(s.performance['accel0To100S']);
    case 'engine.displacementCc':
      return n(s.engine['displacementCc']);
    case 'engine.power':
      return n(s.engine['powerCv']);
    case 'engine.powerEthanol':
      return n(s.engine['powerCvEthanol']);
    case 'engine.torque':
      return n(s.engine['torqueKgfm']);
    case 'engine.torqueEthanol':
      return n(s.engine['torqueKgfmEthanol']);
    case 'consumption.city':
      return v.metrics.bestCity?.value ?? null;
    case 'consumption.highway':
      return v.metrics.bestHighway?.value ?? null;
    case 'range.city':
    case 'range.highway': {
      const k = key === 'range.city' ? 'cityKm' : 'highwayKm';
      const all = v.metrics.range.map((r) => r[k]).filter((x): x is number => x !== null);
      return all.length ? Math.max(...all) : null;
    }
  }
  if (key.startsWith('rating.')) return v.ratingCriteria?.[key.slice('rating.'.length) as Criterion] ?? null;
  if (key === 'equipment.airbags' || key === 'equipment.ncapStars') return n(s.equipment?.[key.slice('equipment.'.length)]);
  if (key.startsWith('dimensions.')) return n(s.dimensions[key.slice('dimensions.'.length)]);
  if (key.startsWith('metrics.')) return n(v.metrics[key.slice('metrics.'.length) as keyof DerivedMetrics]);
  return null;
}

/** Barras proporcionais ao maior valor; precisa de pelo menos 2 números e todos na mesma unidade. */
function bars(values: (number | null)[], cells: (Cell | null)[]): (number | null)[] | null {
  const present = values.filter((x): x is number => x !== null && x > 0);
  if (present.length < 2) return null;
  const units = new Set(cells.filter((c, i) => c && values[i] !== null).map((c) => c!.unit ?? ''));
  if (units.size > 1) return null;
  const max = Math.max(...present);
  if (present.every((x) => x === max)) return null; // todos iguais: a barra não diz nada
  return values.map((x) => (x !== null && x > 0 ? x / max : null));
}
