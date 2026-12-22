/**
 * National flags drawn as inline SVG (3:2 viewBox 30×20). National flags are public-domain symbols;
 * these drawings are our own simplified renderings (complex coats of arms are stylised).
 * Used by hover cards, quiz photo questions, the collection and the 2D map.
 */
const STAR = (cx: number, cy: number, r: number, fill: string, rot = -90) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.4;
    const a = ((rot + i * 36) * Math.PI) / 180;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
};

const tri = (a: string, b: string, c: string, vertical = true) =>
  vertical
    ? `<rect width="10" height="20" fill="${a}"/><rect x="10" width="10" height="20" fill="${b}"/><rect x="20" width="10" height="20" fill="${c}"/>`
    : `<rect width="30" height="6.67" fill="${a}"/><rect y="6.67" width="30" height="6.67" fill="${b}"/><rect y="13.33" width="30" height="6.67" fill="${c}"/>`;

const chakra = () => {
  let s = '<circle cx="15" cy="10" r="2.6" fill="none" stroke="#06038D" stroke-width="0.35"/>';
  for (let i = 0; i < 24; i++) {
    const a = (i * 15 * Math.PI) / 180;
    s += `<line x1="15" y1="10" x2="${(15 + 2.6 * Math.cos(a)).toFixed(2)}" y2="${(10 + 2.6 * Math.sin(a)).toFixed(2)}" stroke="#06038D" stroke-width="0.15"/>`;
  }
  return s + '<circle cx="15" cy="10" r="0.5" fill="#06038D"/>';
};

const sun = (cx: number, cy: number) => {
  let s = '';
  for (let i = 0; i < 16; i++) {
    const a = (i * 22.5 * Math.PI) / 180;
    s += `<line x1="${cx}" y1="${cy}" x2="${(cx + 2.6 * Math.cos(a)).toFixed(2)}" y2="${(cy + 2.6 * Math.sin(a)).toFixed(2)}" stroke="#F6B40E" stroke-width="0.45"/>`;
  }
  return s + `<circle cx="${cx}" cy="${cy}" r="1.4" fill="#F6B40E" stroke="#85340A" stroke-width="0.15"/>`;
};

const FLAGS: Record<string, string> = {
  TUN: `<rect width="30" height="20" fill="#E70013"/><circle cx="15" cy="10" r="5" fill="#fff"/><circle cx="15" cy="10" r="3.75" fill="#E70013"/><circle cx="16" cy="10" r="3" fill="#fff"/>${STAR(16.3, 10, 2.2, '#E70013', -90 + 18 + 72 * 3)}`,
  ITA: tri('#009246', '#fff', '#CE2B37'),
  FRA: tri('#0055A4', '#fff', '#EF4135'),
  ESP: '<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>',
  EGY: `${tri('#CE1126', '#fff', '#000', false)}<path d="M15 7.4l1.2 1v2.6l-1.2 1.2-1.2-1.2V8.4z" fill="#C09300"/><path d="M13.8 9l-1.8-.6 1.8 2.2M16.2 9l1.8-.6-1.8 2.2" fill="#C09300"/>`,
  JPN: '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/>',
  RUS: tri('#fff', '#0039A6', '#D52B1E', false),
  BRA: '<rect width="30" height="20" fill="#009C3B"/><polygon points="15,2 28,10 15,18 2,10" fill="#FFDF00"/><circle cx="15" cy="10" r="4.4" fill="#002776"/><path d="M10.7 9.2q4.5-1.4 8.6 1.6" stroke="#fff" stroke-width="0.7" fill="none"/>',
  IND: `${tri('#FF9933', '#fff', '#138808', false)}${chakra()}`,
  MEX: `${tri('#006847', '#fff', '#CE1126')}<ellipse cx="15" cy="10.3" rx="2.4" ry="2.6" fill="#8C5B2A"/><path d="M12.4 12.6q2.6 1.6 5.2 0" stroke="#006847" stroke-width="0.6" fill="none"/>`,
  ARG: `<rect width="30" height="20" fill="#74ACDF"/><rect y="6.67" width="30" height="6.67" fill="#fff"/>${sun(15, 10)}`,
  MAR: '<rect width="30" height="20" fill="#C1272D"/><polygon points="15,5.2 16.4,9.4 20.8,9.4 17.2,12 18.6,16.2 15,13.6 11.4,16.2 12.8,12 9.2,9.4 13.6,9.4" fill="none" stroke="#006233" stroke-width="0.8" stroke-linejoin="round"/>',
};

export function flagSvg(id: string, width = 30): string {
  const body = FLAGS[id] ?? '<rect width="30" height="20" fill="#2a3441"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="${width}" height="${(width * 2) / 3}" class="flag">${body}</svg>`;
}

export function hasFlag(id: string): boolean {
  return id in FLAGS;
}

/** Flag as an image URL for Three.js textures and canvases. */
export function flagDataUrl(id: string, width = 120): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(flagSvg(id, width))}`;
}
