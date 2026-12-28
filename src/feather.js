// One feather of each bird, described once: the page draws it as a picture, the island as a small model.
// `long` and `wide` are its size, `tones` its colours from the quill (0) to the tip (1).
export const FEATHERS = {
  magpie: { long: 1.9, wide: .20, tones: [[0, '#3557a8'], [.45, '#3f6fcb'], [.74, '#3a63bd'], [.77, '#141a2c'], [.85, '#141a2c'], [.875, '#ffffff'], [1, '#ffffff']] },
  barbet: { long: 1.15, wide: .23, tones: [[0, '#d9e26a'], [.22, '#8fcf4a'], [.55, '#3fa548'], [.86, '#2f8f4c'], [1, '#2c7f86']] },
  eagle: { long: 1.7, wide: .27, tones: [[0, '#8a6a4c'], [.36, '#5b4030'], [.40, '#f4ead6'], [.56, '#f4ead6'], [.60, '#3c2a22'], [.93, '#33241d'], [1, '#cdb692']] },
  pheasant: { long: 2.1, wide: .17, tones: [[0, '#23263a'], [.20, '#23263a'], [.215, '#f3f1ea'], [.245, '#f3f1ea'], [.26, '#23263a'], [.38, '#23263a'], [.395, '#f3f1ea'], [.425, '#f3f1ea'], [.44, '#23263a'], [.56, '#23263a'], [.575, '#f3f1ea'], [.605, '#f3f1ea'], [.62, '#23263a'], [.74, '#23263a'], [.755, '#f3f1ea'], [.785, '#f3f1ea'], [.80, '#23263a'], [1, '#2d3150']] },
};
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
export function toneAt(bird, t) { const { tones } = FEATHERS[bird]; let i = 1; while (i < tones.length - 1 && tones[i][0] < t) i++; const [a, from] = tones[i - 1], [b, to] = tones[i], k = Math.min(1, Math.max(0, (t - a) / (b - a || 1))); return `#${[0, 1, 2].map(j => Math.round(part(from, j) + (part(to, j) - part(from, j)) * k).toString(16).padStart(2, '0')).join('')}`; }
// Half its width on either side of the shaft (-1 or 1) at `t`; the first part is bare quill.
export const spanAt = (bird, t, side) => { const { wide } = FEATHERS[bird], split = side > 0 && t > .505 && t < .53 ? .78 : side < 0 && t > .66 && t < .68 ? .84 : 1; return t < .13 ? 0 : wide * (side > 0 ? 1 : .74) * smooth(.13, .30, t) * Math.sqrt(1 - smooth(.62, 1.0, t) ** 2.2) * split; };
const bendAt = t => (t - .5) ** 2 * .34;
export function featherSvg(bird) {
  const n = 44, size = 220, { long } = FEATHERS[bird], scale = 200 / long, x = (t, side) => 40 + bendAt(t) * scale * .62 + spanAt(bird, t, side) * scale * side, y = t => 210 - t * 200, at = (t, side) => `${x(t, side).toFixed(1)} ${y(t).toFixed(1)}`;
  let body = ''; for (const side of [-1, 1]) for (let i = 5; i < n; i++) { const a = i / n, b = (i + 1.12) / n, up = .045; body += `<path d="M${at(a, 0)}L${at(Math.min(1, a + up), side)}L${at(Math.min(1, b + up), side)}L${at(Math.min(1, b), 0)}Z" fill="${toneAt(bird, a + (side > 0 ? 0 : .004))}" ${side < 0 ? 'opacity=".93"' : ''}/>`; if (i % 2) body += `<path d="M${at(a, 0)}L${at(Math.min(1, a + up), side)}" stroke="#ffffff" stroke-opacity=".16" stroke-width=".8"/>`; }
  const shaft = Array.from({ length: 21 }, (_, i) => at(i / 21, 0)).join('L'); return `<svg class="feather" viewBox="0 0 ${size * .55} ${size}" aria-hidden="true">${body}<path d="M${shaft}" fill="none" stroke="#f7efdc" stroke-width="2.6" stroke-linecap="round"/><path d="M${shaft}" fill="none" stroke="#8d7c62" stroke-opacity=".45" stroke-width=".7" transform="translate(1.2 0)"/></svg>`;
}
