// Draws the "Idle to Established" mark and writes every icon the site needs.
// Run by hand after changing the design: `npm run icons`. The outputs are committed.
//
//   brand/logo.svg            the mark on a rounded tile, for docs and social use
//   public/logo.svg           the same, served for the header
//   public/icon.svg           favicon for desktop browsers
//   public/favicon.ico        16/32/48 px fallback for older browsers
//   public/apple-touch-icon.png  180 px, full-bleed: iOS and iPadOS round the corners themselves
//   public/icon-192.png       web app manifest, "any"
//   public/icon-512.png       web app manifest, "any"
//   public/icon-maskable-512.png  web app manifest, "maskable": the mark inside the 80% safe zone
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => path.join(siteDir, p);

export const COLORS = {
  bgTop: '#14201a',
  bgBottom: '#070a08',
  idle: '#7b8580',
  established: '#3ddc97',
};

/**
 * The mark on a 512 grid: an idle peer (hollow ring) and an established peer (solid, glowing),
 * joined by a link that starts dashed and ends solid.
 * @param {{ rounded: boolean, scale: number, small?: boolean }} o
 *   rounded: draw the tile with rounded corners (transparent outside), or full bleed;
 *   scale: size of the mark inside the tile (1 = default, smaller for maskable safe zones);
 *   small: thicker strokes and fewer dashes, for 16-48 px.
 */
function markSvg({ rounded, scale, small = false }) {
  const s = small ? 1.35 : 1;
  const idle = { x: 142, y: 370, r: 44 };
  const est = { x: 366, y: 146, r: 56 };
  const stroke = 22 * s;
  // the link runs from just outside the idle ring to just outside the established dot,
  // dashed for the first 55% (the session is still connecting), solid for the rest
  const k = Math.SQRT1_2;
  const gap = small ? 26 : 34;
  const start = { x: idle.x + (idle.r + gap) * k, y: idle.y - (idle.r + gap) * k };
  const end = { x: est.x - (est.r + gap) * k, y: est.y + (est.r + gap) * k };
  const split = 0.55;
  const mid = { x: start.x + (end.x - start.x) * split, y: start.y + (end.y - start.y) * split };
  const dash = `0.1 ${stroke * 1.9}`;

  const tile = rounded
    ? `<rect width="512" height="512" rx="116" fill="url(#bg)"/>`
    : `<rect width="512" height="512" fill="url(#bg)"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${COLORS.bgTop}"/>
      <stop offset="1" stop-color="${COLORS.bgBottom}"/>
    </linearGradient>
    <radialGradient id="glow">
      <stop offset="0" stop-color="${COLORS.established}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${COLORS.established}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="link" gradientUnits="userSpaceOnUse" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}">
      <stop offset="0" stop-color="${COLORS.idle}"/>
      <stop offset="1" stop-color="${COLORS.established}"/>
    </linearGradient>
  </defs>
  ${tile}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="${est.x}" cy="${est.y}" r="${est.r * 2.3}" fill="url(#glow)"/>
    ${
      small
        ? `<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="url(#link)" stroke-width="${stroke}" stroke-linecap="round"/>`
        : `<line x1="${start.x}" y1="${start.y}" x2="${mid.x}" y2="${mid.y}" stroke="${COLORS.idle}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash}"/>
    <line x1="${mid.x}" y1="${mid.y}" x2="${end.x}" y2="${end.y}" stroke="${COLORS.established}" stroke-width="${stroke}" stroke-linecap="round"/>`
    }
    <circle cx="${idle.x}" cy="${idle.y}" r="${idle.r}" fill="none" stroke="${COLORS.idle}" stroke-width="${stroke}"/>
    <circle cx="${est.x}" cy="${est.y}" r="${est.r}" fill="${COLORS.established}"/>
  </g>
</svg>
`;
}

const png = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();

/** A .ico with embedded PNGs (supported by every current browser). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

const rounded = markSvg({ rounded: true, scale: 0.94 });
const roundedSmall = markSvg({ rounded: true, scale: 1.02, small: true });
const square = markSvg({ rounded: false, scale: 0.88 });
const maskable = markSvg({ rounded: false, scale: 0.7 });

await mkdir(out('brand'), { recursive: true });
await writeFile(out('brand/logo.svg'), rounded);
await writeFile(out('public/logo.svg'), rounded);
await writeFile(out('public/icon.svg'), roundedSmall);
await writeFile(
  out('public/favicon.ico'),
  ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(roundedSmall, size) })))),
);
await writeFile(out('public/apple-touch-icon.png'), await png(square, 180));
await writeFile(out('public/icon-192.png'), await png(square, 192));
await writeFile(out('public/icon-512.png'), await png(square, 512));
await writeFile(out('public/icon-maskable-512.png'), await png(maskable, 512));

console.log('build-icons: wrote brand/logo.svg, public/logo.svg, public/icon.svg, public/favicon.ico, public/apple-touch-icon.png, public/icon-*.png');
