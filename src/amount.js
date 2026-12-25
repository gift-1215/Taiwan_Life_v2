// Currencies are stored in thousandths so a fraction of a second still earns income.
export const UNIT = 1000n;
export const whole = amount => BigInt(amount) * UNIT;

// Large amounts read the way they are spoken in Taiwan: 9,999, then 1.23萬, 45.6億, 7.89兆.
const units = ['', '萬', '億', '兆', '京', '垓'];
const grouped = digits => digits.replace(/\B(?=(\d{3})+$)/g, ',');

export function formatAmount(amount) {
  const negative = amount < 0n ? '−' : '';
  const value = amount < 0n ? -amount : amount;
  const integer = (value / UNIT).toString();
  if (integer.length <= 4) {
    if (value >= UNIT || !value) return negative + grouped(integer);
    return negative + `0.${(value % UNIT).toString().padStart(3, '0').slice(0, 2).replace(/0+$/, '') || '0'}`;
  }
  const tier = Math.min(units.length - 1, Math.floor((integer.length - 1) / 4));
  const head = integer.length - tier * 4;
  const decimals = integer.slice(head, head + Math.max(0, 3 - head)).replace(/0+$/, '');
  return negative + grouped(integer.slice(0, head)) + (decimals ? `.${decimals}` : '') + units[tier];
}

export function formatRate(rate) {
  if (rate < whole(100)) {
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
