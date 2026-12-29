const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  timeZone: 'UTC',
});
const monthOnly = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

/** Nota com uma casa: 7,4. O dez perfeito dispensa a vírgula. */
export const fmtRating = (v: number) => (v >= 9.95 ? '10' : decimal.format(v));
export const fmtInt = (v: number) => integer.format(v);

/** Valores em reais, abreviados como a imprensa esportiva faz. */
export function fmtMoney(value: number): string {
  if (value >= 1_000_000) return `R$ ${compact.format(value / 1_000_000)} mi`;
  if (value >= 1_000) return `R$ ${compact.format(value / 1_000)} mil`;
  return `R$ ${integer.format(value)}`;
}

export const fmtDay = (iso: string) => dayMonth.format(new Date(iso)).replace('.', '');
export const fmtFullDate = (iso: string) => {
  const text = fullDate.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
export const fmtMonth = (iso: string) => {
  const text = monthOnly.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const fmtOrdinal = (n: number) => `${n}º`;
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
