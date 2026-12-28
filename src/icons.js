const paths = {
  flag: '<path d="M5 21V4m0 1c5-3 8 3 14 0v9c-6 3-9-3-14 0"/>',
  leaf: '<path d="M20 4C11 2 3 7 5 14c2 7 12 6 15-10Z"/><path d="m4 21 11-11M8 14v-4m4 0h4"/>',
  island: '<path d="m3 18 4-7 4 3 4-9 6 13Z"/><path d="M2 21h20M13 9l2 2 2-1"/>',
  tree: '<path d="m12 2 7 8h-3l5 6H3l5-6H5Z"/><path d="M12 16v6m-4 0h8"/>',
  book: '<path d="M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15"/>',
  journal: '<rect x="5" y="3" width="15" height="19" rx="2"/><path d="M9 3v19M3 7h4m-4 5h4m-4 5h4m6-9h4m-4 4h4"/>',
  camera: '<path d="M8 5 9 3h6l1 2h4a2 2 0 0 1 2 2v12H2V7a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="4"/>',
  letter: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="m3.5 7.5 8.5 6 8.5-6m-17 9 5-4m12 4-5-4"/>',
  bird: '<path d="M3 14c3-1 5-3 8-3 0-4 2-6 5-6 2 0 3 1 3 3h2c2 0 2 2 0 2h-4c0 4-2 7-6 7H4l2-2-3-1Zm7 3-1 4m4-4 1 4"/>',
  butterfly: '<path d="M12 10C7 3 2 3 3 9c0 4 4 4 5 4-4 2-3 6 0 6 2 0 3-3 4-5 1 2 2 5 4 5 3 0 4-4 0-6 1 0 5 0 5-4 1-6-4-6-9 1Zm0 0v5m0-6L9 5m3 4 3-4"/>',
  heart: '<path d="M20 4c-3-2-6 0-8 2-2-2-5-4-8-2-5 4 1 10 8 16 7-6 13-12 8-16Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  sunset: '<path d="M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0m-5-7V3M5.5 9l-2-2m15 2 2-2"/>',
  moon: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z"/><path d="m18 2 .5 2L21 5l-2.5 1-.5 2-.5-2L15 5l2.5-1Z"/>',
  sound: '<path d="m4 9 5-4v14l-5-4H1V9Zm9-2a7 7 0 0 1 0 10m3-13a11 11 0 0 1 0 16"/>',
  mute: '<path d="m4 9 5-4v14l-5-4H1V9Zm10 0 7 7m0-7-7 7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  sparkle: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',
  settings: '<path d="m10 2-1 3-3 1-3-1-2 4 2 2v3l-2 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 1 2-4-2-2v-3l2-2-2-4-3 1-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
  reset: '<path d="M3 9a9 9 0 1 1 0 7m0-13v6h6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  cloud: '<path d="M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9Z"/>',
  move: '<path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10v.1"/>',
  mountain: '<path d="m2 19 7-11 3 4 4-7 6 14H2Zm5-8 2 2 2-2m3-2 2 2 2-2"/>',
  waves: '<path d="M2 6c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2M2 12c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2M2 18c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2"/>',
  images: '<rect x="5" y="3" width="16" height="15" rx="2"/><path d="M15 21H5a3 3 0 0 1-3-3V8m4 7 4-4 3 2 3-4 4 4"/><circle cx="10" cy="7" r="1"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2 5.6-5.6 2 2-5.6 5.6-2Z"/>',
  focus: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="3"/>',
  bag: '<path d="M6 8h12l2 12H4L6 8Zm2 0V6a2 2 0 0 1 4 0v2m0 0V6a2 2 0 0 1 4 0v2m-7 3v6m3-6v6m3-6v6"/>',
  paw: '<ellipse cx="6.5" cy="9" rx="2" ry="2.8"/><ellipse cx="11" cy="6" rx="2" ry="2.8"/><ellipse cx="16" cy="6.4" rx="2" ry="2.8"/><ellipse cx="20" cy="10" rx="2" ry="2.8"/><path d="M12 12c3 0 6 4 5.7 6.2-.5 2.4-3.3 1.9-5.7 1-2.4.9-5.2 1.4-5.7-1C6 16 9 12 12 12Z"/>',
  star: '<path d="m12 2 2.8 6.1 6.7.8-4.9 4.7 1.3 6.7-5.9-3.1-5.9 3.1 1.3-6.7-4.9-4.7 6.7-.8L12 2Z"/>',
  hourglass: '<path d="M6 3h12v3l-4 6 4 6v3H6v-3l4-6-4-6V3Zm0 17h12"/>',
};
export const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.leaf}</svg>`;

// Filled "sticker" icons for everything drawn over the island: each part has its own colour and a
// dark outline, and the whole shape gets a white halo, so it reads on any background without a box.
const ink = '#2c463c';
const stickers = {
  feather: [
    ['path', 'd="M19.6 3.2c-6.8.4-11.6 4-12.6 9.4-.3 1.7-.2 3.2.2 4.8 1.6.4 3.3.4 5-.1 4.9-1.4 7.6-6.4 7.4-14.1Z"', '#4f86dc'],
    ['path', 'd="M19.6 3.2c-1.8.1-3.4.4-4.9.9 1 1.6 2.6 2.9 4.5 3.6.3-1.4.5-2.9.4-4.5Z"', '#ffffff', 0],
    ['path', 'd="M4 21C7.4 15.4 11.600 10.6 16.400 6.800"', 'none', '#fff4da'],
  ],
  flag: [
    ['rect', 'x="4.4" y="2.8" width="2" height="19" rx="1"', '#a9785a'],
    ['path', 'd="M6.4 4.4c4.6-2.4 7.6 2.2 13.4-.2v9.4c-5.8 2.4-8.8-2.2-13.4.2Z"', '#f4b04f'],
    ['path', 'd="M9.6 9.4l2 2 3.6-3.8"', 'none', '#fff8ea'],
  ],
  island: [
    ['path', 'd="M2 18.4c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0 2 .9 2 .9V21.6H2Z"', '#7fd0d6'],
    ['path', 'd="M3.6 18.2c.9-4.1 4.2-7.1 8.4-7.1s7.5 3 8.4 7.1Z"', '#8fd06a'],
    ['path', 'd="M3.6 18.2c2.6.9 14.2.9 16.8 0"', 'none', '#f6dca6'],
    ['rect', 'x="8.9" y="8.8" width="1.3" height="4" rx=".6"', '#9b6b45', 0],
    ['circle', 'cx="9.5" cy="8.2" r="2.4"', '#5bb36a'],
    ['rect', 'x="14.1" y="7.4" width="1.4" height="5" rx=".6"', '#9b6b45', 0],
    ['circle', 'cx="14.8" cy="6.6" r="3"', '#4aa760'],
  ],
  mountain: [
    ['path', 'd="M9.2 20.2 15.6 6.2l6.4 14Z"', '#5bb17b'],
    ['path', 'd="M2 20.2 9 8.4l7 11.8Z"', '#8fd06a'],
    ['path', 'd="M9 8.4l2.2 3.7-1.5-.6-1.4 1.1-1.2-.9Z"', '#d7f2ae', 0],
    ['path', 'd="M15.6 6.2l1.9 4.1-1.3-.5-1.2.9-1-.8Z"', '#c3e8a4', 0],
  ],
  paw: [
    ['ellipse', 'cx="5.8" cy="10.2" rx="2.1" ry="2.7"', '#d39467'],
    ['ellipse', 'cx="9.9" cy="6.2" rx="2.1" ry="2.8"', '#d39467'],
    ['ellipse', 'cx="14.6" cy="6.3" rx="2.1" ry="2.8"', '#d39467'],
    ['ellipse', 'cx="18.6" cy="10.4" rx="2.1" ry="2.7"', '#d39467'],
    ['path', 'd="M12.2 11.6c3.2 0 6.3 4.2 5.9 6.6-.5 2.6-3.4 2-5.9 1.1-2.5.9-5.4 1.5-5.9-1.1-.4-2.4 2.7-6.6 5.9-6.6Z"', '#b8744b'],
  ],
  camera: [
    ['path', 'd="M8 7.2 9.5 4.6h5L16 7.2Z"', '#4a8f9b'],
    ['rect', 'x="2.4" y="7" width="19.2" height="13" rx="3.2"', '#5aaab6'],
    ['circle', 'cx="12" cy="13.5" r="4.4"', '#fff8ea'],
    ['circle', 'cx="12" cy="13.5" r="2.5"', '#2e4b53', 0],
    ['circle', 'cx="11.1" cy="12.6" r=".8"', '#ffffff', 0],
    ['circle', 'cx="18.3" cy="10" r="1"', '#ffe28a', 0],
  ],
  images: [
    ['rect', 'x="7" y="3.4" width="14.2" height="12.2" rx="2"', '#f4c773'],
    ['rect', 'x="2.8" y="7.8" width="14.4" height="12.8" rx="2"', '#fff8ea'],
    ['rect', 'x="4.6" y="9.6" width="10.8" height="7.6" rx="1"', '#a6dce4', 0],
    ['path', 'd="M4.6 17.2 8.5 12.9l2.6 2.6 1.8-1.8 2.5 3.5Z"', '#7cc46a', 0],
    ['circle', 'cx="13.1" cy="11.7" r="1.1"', '#ffd86b', 0],
  ],
  book: [
    ['path', 'd="M12 6.3C9.2 4.5 5.6 4.1 2.4 5.1v14.6c3.2-1 6.8-.6 9.6 1.2 2.8-1.8 6.4-2.2 9.6-1.2V5.1C18.4 4.1 14.8 4.5 12 6.3Z"', '#5fb27f'],
    ['path', 'd="M12 7.3C9.6 5.9 6.6 5.6 4 6.3v11.7c2.6-.6 5.6-.3 8 1.1Z"', '#fff8ea', 0],
    ['path', 'd="M12 7.3c2.4-1.4 5.4-1.7 8-1v11.7c-2.6-.6-5.6-.3-8 1.1Z"', '#fff3dc', 0],
    ['path', 'd="M7.4 10.6c1.4-1.6 3.1-1.6 3.4-.4-.9 1.5-2.4 1.7-3.4.4Z"', '#8fd06a', 0],
    ['path', 'd="M13.6 10.4h4.2M13.6 12.6h4.2M13.6 14.8h3"', 'none', '#c9b48e'],
  ],
  compass: [
    ['circle', 'cx="12" cy="12" r="9.4"', '#fff8ea'],
    ['path', 'd="M12 4.6 14.3 12H9.7Z"', '#ef6f6c', 0],
    ['path', 'd="M12 19.4 9.7 12h4.6Z"', '#5aaab6', 0],
    ['circle', 'cx="12" cy="12" r="1.3"', ink, 0],
  ],
  settings: [
    ['path', 'd="m10 2-1 3-3 1-3-1-2 4 2 2v3l-2 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 1 2-4-2-2v-3l2-2-2-4-3 1-3-1-1-3Z"', '#a9c4b3'],
    ['circle', 'cx="12" cy="12" r="3.3"', '#fff8ea'],
  ],
  focus: [
    ['path', 'd="M12 22.2s-7.2-6.6-7.2-12.2a7.2 7.2 0 0 1 14.4 0c0 5.6-7.2 12.2-7.2 12.2Z"', '#79c46b'],
    ['circle', 'cx="12" cy="10" r="3.4"', '#fff8ea'],
    ['path', 'd="M10.6 11.4c.1-1.9 1.1-3 3-3.1-.1 1.9-1.1 3-3 3.1Z"', '#5bb17b', 0],
  ],
  letter: [
    ['rect', 'x="10" y="2.6" width="4" height="4.6" rx="1"', '#c4925f'],
    ['path', 'd="M9.2 7.4h5.6l1.6 2.6v10a2.2 2.2 0 0 1-2.2 2.2h-4.4A2.2 2.2 0 0 1 7.6 20V10Z"', '#a8e0db'],
    ['rect', 'x="10.2" y="11.2" width="3.6" height="7.6" rx="1.2"', '#fff3d6'],
    ['path', 'd="M9.4 10.6c0 2.6 0 6.6.2 8.6"', 'none', '#ffffff'],
  ],
  bird: [
    ['path', 'd="M2.6 15.4c1.6-4.4 5.2-6.4 9-5.8 2.4.4 3.4 2.4 3 4.4-.6 3.4-4.2 5-8.2 4.4Z"', '#ffffff'],
    ['circle', 'cx="15.4" cy="8.4" r="2.6"', '#ffffff'],
    ['path', 'd="M16.6 7.2 20.4 9.6c1.2-.2 2.2.4 2 1.4-.2 1-1.4 1.2-2.4.6L16.4 9.8Z"', '#2f2d2b'],
    ['circle', 'cx="15.9" cy="7.9" r=".85"', '#ffffff', 0],
    ['path', 'd="M8.4 18.4v3.2M11 18.2v3.4"', 'none', '#34322f'],
  ],
  sun: [
    ['path', 'd="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2 2M17.2 17.2l2 2M4.8 19.2l2-2M17.2 6.8l2-2"', 'none', '#f5a73f'],
    ['circle', 'cx="12" cy="12" r="5"', '#ffd35e'],
  ],
  sunset: [
    ['path', 'd="M4.6 16.4a7.4 7.4 0 0 1 14.8 0Z"', '#ff9e5e'],
    ['path', 'd="M12 2.6v3M5.4 6.4l1.8 1.8M18.6 6.4l-1.8 1.8"', 'none', '#f58d4e'],
    ['rect', 'x="2.6" y="16.4" width="18.8" height="2.6" rx="1.3"', '#7fc7d6'],
  ],
  moon: [
    ['path', 'd="M19.6 14.4A8 8 0 0 1 9.6 4.4a8 8 0 1 0 10 10Z"', '#ffe07a'],
    ['path', 'd="m18 2.4.5 2 2.1.6-2.1.7-.5 2-.5-2-2.1-.7 2.1-.6Z"', '#fff3b0', 0],
  ],
  bag: [
    ['path', 'd="M6.4 10.4c-1.6 2-2.4 4.4-2.1 7 .3 2.6 2.4 4.2 7.7 4.2s7.4-1.6 7.7-4.2c.3-2.6-.5-5-2.1-7Z"', '#93a9b2'],
    ['path', 'd="M8.4 10.6c1-1.5 2.1-2.4 3.6-2.4s2.6.9 3.6 2.4Z"', '#7f959e'],
    ['path', 'd="M12 8 9.3 4.6c-.4-.6.1-1.3.8-1.1L12 5l1.9-1.5c.7-.2 1.2.5.8 1.1Z"', '#f4c35f'],
    ['path', 'd="M8.2 14.6c.6-1.4 1.6-2.2 2.8-2.6"', 'none', '#c3d3d9'],
  ],
  heart: [
    ['path', 'd="M12 20.6C5.2 15.2 2.2 11.8 2.2 8.4c0-2.9 2.2-5 4.9-5 2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 2.7 0 4.9 2.1 4.9 5 0 3.4-3 6.8-9.8 12.2Z"', '#ef6f6c'],
    ['path', 'd="M5.6 8.2c.2-1.3 1-2.1 2.1-2.3"', 'none', '#ffd2cc'],
  ],
  sparkle: [
    ['path', 'd="m12 2 2.6 6.5 6.9 2.9-6.9 2.9L12 21l-2.6-6.7-6.9-2.9 6.9-2.9Z"', '#ffd35e'],
  ],
  leaf: [
    ['path', 'd="M4.4 19.6C3.6 11.4 8.4 4.6 20.2 3.8c.6 10.6-5.2 16.4-15.8 15.8Z"', '#79c46b'],
    ['path', 'd="M5.2 18.8c3.2-4.4 6.6-7.6 10.6-10"', 'none', '#e9f7d6'],
  ],
};
const shape = ([tag, attributes, fill, line], halo) => halo
  ? `<${tag} ${attributes} fill="${fill === 'none' ? 'none' : '#fffdf4'}" stroke="#fffdf4" stroke-width="${fill === 'none' ? 4.2 : 3.6}"/>`
  : `<${tag} ${attributes} fill="${fill}" ${fill === 'none' ? `stroke="${line}" stroke-width="1.6"` : line === 0 ? 'stroke="none"' : `stroke="${ink}" stroke-width="1.15"`}/>`;
export const sticker = (name, cls = '') => stickers[name]
  ? `<svg class="icon sticker ${cls}" viewBox="-1 -1 26 26" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g>${stickers[name].map(part => shape(part, true)).join('')}</g><g>${stickers[name].map(part => shape(part, false)).join('')}</g></svg>`
  : icon(name, cls);
