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

/** Faixa de rotação: 5.500 rpm, ou 1.500–4.500 rpm. */
export function rpmRange(from: unknown, to: unknown): string | null {
  if (typeof from !== 'number') return null;
  return typeof to === 'number' && to !== from ? `${num(from)}–${num(to)}` : num(from);
}
