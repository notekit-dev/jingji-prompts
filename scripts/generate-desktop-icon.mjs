import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ICONS_DIR = path.join(ROOT, "desktop-tauri", "src-tauri", "icons");

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderBrandIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const r = size * 0.23;
  const pad = size * 0.04;
  const minX = pad;
  const maxX = size - pad;
  const minY = pad;
  const maxY = size - pad;

  // Rounded-rect SDF
  function roundedRectAlpha(x, y, x0, y0, x1, y1, rad) {
    const cx = Math.max(x0 + rad, Math.min(x, x1 - rad));
    const cy = Math.max(y0 + rad, Math.min(y, y1 - rad));
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy) - rad;
    return Math.max(0, Math.min(1, 0.5 - dist));
  }

  // Three sleek vertical frame bars matching JingJi's brand mark
  const bars = [
    { x0: size * 0.25, y0: size * 0.30, x1: size * 0.38, y1: size * 0.72, rad: size * 0.055, alpha: 0.96 },
    { x0: size * 0.435, y0: size * 0.22, x1: size * 0.565, y1: size * 0.78, rad: size * 0.055, alpha: 1.0 },
    { x0: size * 0.62, y0: size * 0.36, x1: size * 0.75, y1: size * 0.72, rad: size * 0.055, alpha: 0.86 },
  ];

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = px + 0.5;
      const y = py + 0.5;
      const bgA = roundedRectAlpha(x, y, minX, minY, maxX, maxY, r);
      const off = (py * size + px) * 4;
      if (bgA <= 0) {
        buf[off] = 0;
        buf[off + 1] = 0;
        buf[off + 2] = 0;
        buf[off + 3] = 0;
        continue;
      }

      // Rich violet-indigo gradient (#7c5cf6 -> #4934a8)
      const t = (px + py) / (2 * size);
      let rr = Math.round(124 + (73 - 124) * t);
      let gg = Math.round(92 + (52 - 92) * t);
      let bb = Math.round(246 + (168 - 246) * t);

      // Subtle top-left gloss highlight
      const hl = Math.max(0, 1 - Math.hypot((px - size * 0.28) / (size * 0.55), (py - size * 0.22) / (size * 0.55)));
      rr = Math.min(255, Math.round(rr + hl * 28));
      gg = Math.min(255, Math.round(gg + hl * 24));
      bb = Math.min(255, Math.round(bb + hl * 16));

      // Blend white brand bars
      let barMask = 0;
      for (const b of bars) {
        const a = roundedRectAlpha(x, y, b.x0, b.y0, b.x1, b.y1, b.rad) * b.alpha;
        if (a > barMask) barMask = a;
      }
      if (barMask > 0) {
        rr = Math.round(rr * (1 - barMask) + 255 * barMask);
        gg = Math.round(gg * (1 - barMask) + 255 * barMask);
        bb = Math.round(bb * (1 - barMask) + 255 * barMask);
      }

      buf[off] = rr;
      buf[off + 1] = gg;
      buf[off + 2] = bb;
      buf[off + 3] = Math.round(bgA * 255);
    }
  }
  return encodePngRgba(size, size, buf);
}

function encodeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICON
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of pngEntries) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e[2] = 0;
    e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    dirEntries.push(e);
    offset += png.length;
  }
  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((x) => x.png)]);
}

fs.mkdirSync(ICONS_DIR, { recursive: true });
const sizes = [16, 32, 48, 64, 128, 256];
const rendered = sizes.map((size) => ({ size, png: renderBrandIcon(size) }));
const png256 = rendered.find((x) => x.size === 256).png;
const png128 = rendered.find((x) => x.size === 128).png;
const png32 = rendered.find((x) => x.size === 32).png;

fs.writeFileSync(path.join(ICONS_DIR, "icon.png"), png256);
fs.writeFileSync(path.join(ICONS_DIR, "128x128.png"), png128);
fs.writeFileSync(path.join(ICONS_DIR, "32x32.png"), png32);
fs.writeFileSync(path.join(ICONS_DIR, "icon.ico"), encodeIco(rendered));

console.log(`✓ Generated desktop brand icons in ${ICONS_DIR}`);
