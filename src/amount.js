// Currencies are stored in thousandths so a fraction of a second still earns income.
export const UNIT = 1000n;
export const whole = amount => BigInt(amount) * UNIT;

// Large amounts count in letters: 1a is a thousand, 1b a thousand a, and after z comes aa, ab, ac…
export function letters(tier) {
  let name = '';
  while (tier > 0) { tier--; name = String.fromCharCode(97 + tier % 26) + name; tier = Math.floor(tier / 26); }
  name = name.replaceAll('l', 'ℓ'); // A plain l looks like the number 1.
  return name;
}
const grouped = digits => digits.replace(/\B(?=(\d{3})+$)/g, ',');

export function formatAmount(amount) {
  const sign = amount < 0n ? '−' : '', value = amount < 0n ? -amount : amount, integer = (value / UNIT).toString();
  if (integer.length <= 3) return sign + (value && value < UNIT ? `0.${(value % UNIT).toString().padStart(3, '0').slice(0, 2).replace(/0+$/, '') || '0'}` : integer);
  const tier = Math.floor((integer.length - 1) / 3), head = integer.length - tier * 3, decimals = integer.slice(head, 3);
  return `${sign}${grouped(integer.slice(0, head))}${decimals ? `.${decimals}` : ''}${letters(tier)}`;
}

export function formatRate(rate) {
  if (rate >= whole(100)) return formatAmount(rate);
  if (rate > 0n && rate < 10n) return '<0.01';
  const decimals = (rate % UNIT / 10n).toString().padStart(2, '0').replace(/0+$/, '');
  return (rate / UNIT).toString() + (decimals ? `.${decimals}` : '');
}

export function percentOf(value, total) {
  if (total === 0n || value >= total) return 100;
  return Number(value * 1000n / total) / 10;
}
// Prices keep three figures, so they read the same as they cost.
export function tidy(amount) {
  const integer = amount / UNIT, extra = integer.toString().length - 3;
  if (extra <= 0) return integer * UNIT;
  const step = 10n ** BigInt(extra);
  return (integer + step - 1n) / step * step * UNIT;
}
