// Currencies are stored in thousandths so a fraction of a second still earns income.
export const UNIT = 1000n;
export const whole = amount => BigInt(amount) * UNIT;

export function suffix(tier) {
  let letters = '';
  while (tier > 0) {
    tier--;
    letters = String.fromCharCode(97 + tier % 26) + letters;
    tier = Math.floor(tier / 26);
  }
  return letters;
}

export function formatAmount(amount, precision = 2) {
  const negative = amount < 0n ? '−' : '';
  const value = amount < 0n ? -amount : amount;
  const integer = (value / UNIT).toString();
  const tier = Math.floor((integer.length - 1) / 3);
  if (!tier) {
    if (value >= UNIT || !value) return negative + integer;
    return negative + `0.${(value % UNIT).toString().padStart(3, '0').slice(0, Math.max(1, precision)).replace(/0+$/, '') || '0'}`;
  }
  const head = integer.length - tier * 3;
  const decimals = integer.slice(head, head + precision).replace(/0+$/, '');
  return negative + integer.slice(0, head) + (decimals ? `.${decimals}` : '') + suffix(tier);
}

export function formatRate(rate) {
  if (rate < whole(1000)) {
    if (rate > 0n && rate < 10n) return '<0.01';
    const decimals = (rate % UNIT / 10n).toString().padStart(2, '0').replace(/0+$/, '');
    return (rate / UNIT).toString() + (decimals ? `.${decimals}` : '');
  }
  return formatAmount(rate);
}

export function percentOf(value, total) {
  if (total === 0n || value >= total) return 100;
  return Number(value * 1000n / total) / 10;
}
