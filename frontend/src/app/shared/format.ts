const nf = new Map<number, Intl.NumberFormat>();

/** Número no padrão pt-BR (1.998 / 10,2). */
export function num(value: number, decimals = 0): string {
  let f = nf.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    nf.set(decimals, f);
  }
  return f.format(value);
}

/** Casas decimais "naturais": 10.0 → "10", 10.5 → "10,5", 22.45 → "22,45". */
export function smartNum(value: number): string {
  const decimals = Number.isInteger(value) ? 0 : Math.round(value * 10) === value * 10 ? 1 : 2;
  return num(value, decimals);
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export function money(cents: number): string {
  return brl.format(cents / 100);
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro',
  'outubro', 'novembro', 'dezembro'];

/** "2026-09" → "set/26" (ou "setembro de 2026" com long). */
export function monthLabel(ym: string, long = false): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return long ? `${MONTHS_LONG[m - 1]} de ${y}` : `${MONTHS[m - 1]}/${String(y).slice(2)}`;
}

/** -3.2 → "−3,2%", 1.5 → "+1,5%". */
export function pct(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${num(Math.abs(value), 1)}%`;
}
