/**
 * Deterministic course cover images.
 *
 * Generated as inline SVG data URIs rather than fetched from a stock-photo
 * host: covers then never 404, never need a licence, cost no extra request,
 * and render identically offline. The same title always produces the same
 * cover, so a course's artwork doesn't change between page loads.
 */

/**
 * Exercise-book cover colours. Each is one flat, muted cloth tone with a
 * slightly darker spine, so a shelf of courses reads as books, not banners.
 * White text on every base clears 4.5:1.
 */
const GRADIENTS: [string, string][] = [
  ['#24405f', '#1b3149'], // ink navy
  ['#2c4a3e', '#213830'], // bottle green
  ['#5c2f2f', '#472424'], // oxblood
  ['#3a4150', '#2d323e'], // slate
  ['#6b5326', '#55411d'], // ochre
  ['#45344f', '#36283e'], // plum
  ['#1f4a50', '#18393e'], // deep teal
  ['#2b2d33', '#202226'], // graphite
];

/**
 * Stable hash — same input, same cover, every time.
 *
 * FNV-1a alone clumps badly on similar strings (course titles share long
 * prefixes), which put adjacent catalogue entries on the same gradient. The
 * final avalanche mixes the low bits so neighbouring titles spread out.
 */
function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return Math.abs(h);
}

/** XML-escape text going into the SVG so a quote in a title can't break it. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Up to two initials from the subject, e.g. "Additional Mathematics" → "AM". */
function initials(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'PS';
  return words.slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

export interface CourseCoverOptions {
  width?: number;
  height?: number;
  /**
   * Force a specific palette instead of deriving one from the title. Used by
   * the shipped catalogue so its five covers are guaranteed distinct — with
   * eight palettes, hashing five titles collides more often than not, and two
   * adjacent cards in the same colour reads as a bug rather than a choice.
   */
  paletteIndex?: number;
}

export const COVER_PALETTE_COUNT = GRADIENTS.length;

/**
 * A cover image for a course, as a `data:image/svg+xml` URI usable directly in
 * an <img src> or a CSS background.
 */
export function courseCover(
  title: string,
  subject = '',
  { width = 800, height = 450, paletteIndex }: CourseCoverOptions = {},
): string {
  const key = `${title}|${subject}`;
  const slot = paletteIndex === undefined
    ? hash(key) % GRADIENTS.length
    // Modulo keeps an out-of-range index safe rather than yielding undefined.
    : ((paletteIndex % GRADIENTS.length) + GRADIENTS.length) % GRADIENTS.length;
  const [from, to] = GRADIENTS[slot];
  const label = initials(subject || title);
  // Offset the decorative circles per course so no two covers look alike.
  const cx = 60 + (hash(key + 'x') % 30);
  const cy = 20 + (hash(key + 'y') % 40);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 800 450" role="img" aria-label="${esc(title)}">
  <rect width="800" height="450" fill="${from}"/>
  <rect width="56" height="450" fill="${to}"/>
  <rect x="56" width="2" height="450" fill="#000000" opacity="0.18"/>
  <rect x="${120 + (cx % 8)}" y="${132 + (cy % 8)}" width="440" height="186" rx="10" fill="#f6f4ef"/>
  <rect x="${144 + (cx % 8)}" y="${248 + (cy % 8)}" width="392" height="2" fill="${from}" opacity="0.25"/>
  <rect x="${144 + (cx % 8)}" y="${278 + (cy % 8)}" width="392" height="2" fill="${from}" opacity="0.25"/>
  <text x="${144 + (cx % 8)}" y="${222 + (cy % 8)}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif"
        font-size="56" font-weight="500" letter-spacing="-1" fill="#15171b">${esc(label)}</text>
  <text x="${144 + (cx % 8)}" y="${270 + (cy % 8)}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif"
        font-size="22" font-weight="400" fill="#4a4f59">${esc((subject || 'Course').slice(0, 34))}</text>
</svg>`;

  // encodeURIComponent rather than base64 — smaller, and readable in devtools.
  return `data:image/svg+xml,${encodeURIComponent(svg.replace(/\n\s*/g, ' '))}`;
}

/**
 * The cover to show for a course. Courses seeded before the book covers kept
 * the old gradient artwork in their stored thumbnail, so a stored generated
 * cover is redrawn; an uploaded image is kept as it is.
 */
export function displayCover(thumbnailUrl: string | null | undefined, title: string, subject = ''): string {
  if (thumbnailUrl && !(thumbnailUrl.startsWith('data:image/svg+xml') && thumbnailUrl.includes('linearGradient'))) return thumbnailUrl;
  return courseCover(title, subject);
}
