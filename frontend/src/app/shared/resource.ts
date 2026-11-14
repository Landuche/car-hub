/**
 * Valor de um resource ou undefined. No Angular 22, value() lança exceção quando o
 * resource está em erro (ex.: 404); dentro de computed/effect isso derruba a tela.
 */
export function ok<T>(r: { hasValue(): boolean; value(): T }): T | undefined {
  return r.hasValue() ? r.value() : undefined;
}
