// Generates Truveliq brand assets (SVG + PNG) into ./brand. Run: node scripts/generate-brand-assets.mjs
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "brand");
fs.mkdirSync(out, { recursive: true });

const C = { navy: "#0B1F3B", teal: "#00A88E", emerald: "#16A34A", white: "#FFFFFF", surface: "#F8FAFC", text: "#0F172A" };
const FONT = "'Inter','Helvetica Neue',Helvetica,Arial,sans-serif";

// Shield + verification check. 64x64 viewBox.
const shield = (id, from, to) => `
  <defs><linearGradient id="${id}" x1="10" y1="4" x2="54" y2="60" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
  <path d="M32 3.5 56.5 12v18.2c0 15-10 25.3-24.5 30.3C17.5 55.500 7.500 45.200 7.500 30.200V12Z" fill="url(#${id})"/>
  <path d="M32 3.5 56.5 12v18.2c0 15-10 25.3-24.5 30.3V3.5Z" fill="#fff" fill-opacity=".07"/>
  <path d="M19.500 32.500 28 41l16.500-18.500" fill="none" stroke="#fff" stroke-width="5.200" stroke-linecap="round" stroke-linejoin="round"/>`;

const iconSvg = (from = C.navy, to = C.teal) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Truveliq">${shield("g", from, to)}</svg>`;

const horizontal = (dark) => {
  const word = dark ? C.white : C.navy;
  const [a, b] = dark ? [C.teal, C.emerald] : [C.navy, C.teal];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 64" role="img" aria-label="Truveliq">
  ${shield("g", a, b)}
  <text x="76" y="44" font-family="${FONT}" font-size="36" font-weight="700" letter-spacing="-0.8" fill="${word}">Truveliq</text>
</svg>`;
};

fs.writeFileSync(path.join(out, "logo-icon.svg"), iconSvg());
fs.writeFileSync(path.join(out, "logo-icon-dark.svg"), iconSvg(C.teal, C.emerald));
fs.writeFileSync(path.join(out, "logo-horizontal-light.svg"), horizontal(false)); // for light backgrounds
fs.writeFileSync(path.join(out, "logo-horizontal-dark.svg"), horizontal(true)); // for dark backgrounds

const png = (svg, size, file, opts = {}) =>
  sharp(Buffer.from(svg), { density: 384 }).resize(size, opts.h ?? size, { fit: "contain", background: opts.bg ?? { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(path.join(out, file));

const flat = (hex) => ({ r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), alpha: 1 });

// Padded square icon on a solid background (no transparency: iOS requirement).
async function padded(file, size, bgHex, svg, scale) {
  const inner = Math.round(size * scale);
  const buf = await sharp(Buffer.from(svg), { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: flat(bgHex) } })
    .composite([{ input: buf, gravity: "center" }]).png().toFile(path.join(out, file));
}

const light = iconSvg();
const onNavy = iconSvg(C.teal, C.emerald);
await padded("app-icon-ios-1024.png", 1024, C.white, light, 0.74); // iOS: opaque, system rounds corners
await padded("app-icon-ios-dark-1024.png", 1024, C.navy, onNavy, 0.74);
// Android adaptive: foreground has transparency, keep within the 66% safe zone.
await png(light, 1024, "android-adaptive-foreground-432.png"); // placeholder size replaced below
{
  const inner = Math.round(1024 * 0.58);
  const buf = await sharp(Buffer.from(light), { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: buf, gravity: "center" }]).png().toFile(path.join(out, "android-adaptive-foreground.png"));
  fs.rmSync(path.join(out, "android-adaptive-foreground-432.png"));
  // monochrome (themed icons): single colour silhouette
  const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 3.5 56.500 12v18.200c0 15-10 25.300-24.500 30.300C17.500 55.500 7.500 45.200 7.500 30.200V12Z" fill="#000"/><path d="M19.500 32.500 28 41l16.500-18.500" fill="none" stroke="#fff" stroke-width="5.200" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const mbuf = await sharp(Buffer.from(mono), { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mbuf, gravity: "center" }]).png().toFile(path.join(out, "android-adaptive-monochrome.png"));
}
await padded("splash-icon-1024.png", 1024, C.white, light, 0.5);
await png(light, 512, "icon-512.png");
await png(light, 192, "icon-192.png");
await padded("apple-touch-icon-180.png", 180, C.white, light, 0.78);
for (const s of [16, 32, 48]) await png(light, s, `favicon-${s}.png`);
// favicon.ico (PNG-embedded, 16/32/48)
{
  const imgs = await Promise.all([16, 32, 48].map((s) => fs.promises.readFile(path.join(out, `favicon-${s}.png`))));
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
  let offset = 6 + 16 * imgs.length; const dirs = []; 
  imgs.forEach((b, i) => { const s = [16, 32, 48][i]; const d = Buffer.alloc(16); d[0] = s; d[1] = s; d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6); d.writeUInt32LE(b.length, 8); d.writeUInt32LE(offset, 12); offset += b.length; dirs.push(d); });
  fs.writeFileSync(path.join(out, "favicon.ico"), Buffer.concat([head, ...dirs, ...imgs]));
}

// Social share image 1200x630
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1200" y2="630" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.navy}"/><stop offset="1" stop-color="#0E3B4F"/></linearGradient>
  <radialGradient id="glow" cx="1000" cy="80" r="520" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.teal}" stop-opacity=".45"/><stop offset="1" stop-color="${C.teal}" stop-opacity="0"/></radialGradient></defs>
  <rect width="1200" height="630" fill="url(#bg)"/><rect width="1200" height="630" fill="url(#glow)"/>
  <g transform="translate(90 96) scale(2.4)">${shield("s", C.teal, C.emerald)}</g>
  <text x="270" y="206" font-family="${FONT}" font-size="92" font-weight="700" letter-spacing="-2" fill="#fff">Truveliq</text>
  <text x="90" y="372" font-family="${FONT}" font-size="64" font-weight="700" fill="#fff">Question the Claim.</text>
  <text x="90" y="448" font-family="${FONT}" font-size="64" font-weight="700" fill="#34D3B6">Trust the Evidence.</text>
  <text x="90" y="540" font-family="${FONT}" font-size="30" fill="#CBD5E1">AI-powered health claim verification &amp; evidence intelligence</text>
</svg>`;
fs.writeFileSync(path.join(out, "og-image.svg"), og);
await sharp(Buffer.from(og), { density: 144 }).resize(1200, 630).png().toFile(path.join(out, "og-image.png"));
console.log("brand assets written to", out);
