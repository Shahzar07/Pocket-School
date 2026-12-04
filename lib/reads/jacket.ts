/**
 * Book-cloth jackets for the Reads shelf. Each book gets one cloth colour from
 * a small library palette, so a row of spines reads like a real school shelf.
 * Real cover art (an uploaded or generated image) is used when a book has it;
 * the procedural placeholder art is not.
 */

export interface Jacket {
  /** Spine and cover cloth. */
  cloth: string;
  /** Text and rules printed on the cloth. */
  print: string;
  /** Small foil detail: ornament and the boxed label border. */
  foil: string;
}

const CLOTH: Jacket[] = [
  { cloth: '#1f3a5c', print: '#f1ead9', foil: '#e2b65a' }, // harbour navy
  { cloth: '#2c4f9a', print: '#f3eee2', foil: '#f0d48a' }, // school blue
  { cloth: '#2f5b49', print: '#efe9d8', foil: '#d9c07a' }, // library green
  { cloth: '#7a2f2b', print: '#f3e7d6', foil: '#e6c27c' }, // oxblood
  { cloth: '#2a2a2e', print: '#eeeae2', foil: '#c9b27a' }, // charcoal
  { cloth: '#d9a530', print: '#1d1a14', foil: '#1d1a14' }, // ochre
  { cloth: '#245a5f', print: '#eee9da', foil: '#e0c47e' }, // sea green
  { cloth: '#5a3f6e', print: '#f1e9dc', foil: '#e3c27e' }, // plum
];

const BY_ID: Record<string, number> = {
  'harbour-light': 0,
  'blue-notebook': 1,
  'cells-to-systems': 2,
  malacca: 3,
  'plain-contract': 4,
  'yellow-window': 5,
  'monsoon-market': 6,
};

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export function jacketFor(id: string): Jacket {
  return CLOTH[BY_ID[id] ?? hash(id) % CLOTH.length];
}

/** True for an uploaded or generated picture, false for the placeholder SVG art. */
export function hasCoverArt(image?: string): image is string {
  return Boolean(image) && !image!.startsWith('data:image/svg');
}
