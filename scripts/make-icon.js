'use strict';

/* Generates build/icon.png (512x512) and build/icon.ico (256px PNG-compressed)
 * with no external dependencies. */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BRAND_LIGHT = [0x8b, 0x80, 0xff];
const BRAND_DARK = [0x4a, 0x28, 0xad];
const MINT = [0x34, 0xd3, 0x99];
const WHITE = [0xff, 0xff, 0xff];

function lerp(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function inCircle(x, y, cx, cy, r) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

// Sample the design at normalized coords (0..1). Returns [r,g,b,a] with a in 0/1.
function sample(u, v) {
  // Background rounded square
  if (inRoundRect(u, v, 0.02, 0.02, 0.98, 0.98, 0.23)) {
    // Chat bubble
    const inBubble = inRoundRect(u, v, 0.18, 0.2, 0.8, 0.62, 0.15);
    const inTail =
      inTriangle(u, v, 0.29, 0.56, 0.29, 0.79, 0.47, 0.6) &&
      inRoundRect(u, v, 0.28, 0.55, 0.47, 0.8, 0.05);
    if (inBubble || inTail) {
      // Dots inside bubble
      if (
        inCircle(u, v, 0.37, 0.41, 0.034) ||
        inCircle(u, v, 0.49, 0.41, 0.034) ||
        inCircle(u, v, 0.61, 0.41, 0.034)
      ) {
        return [...lerp(BRAND_LIGHT, BRAND_DARK, 0.25), 1];
      }
      return [...WHITE, 1];
    }
    // Online dot (mint with white ring)
    if (inCircle(u, v, 0.82, 0.2, 0.072)) {
      if (inCircle(u, v, 0.82, 0.2, 0.052)) return [...MINT, 1];
      return [...WHITE, 1];
    }
    // Gradient background
    const t = Math.min(1, Math.max(0, (u * 0.65 + v * 0.35)));
    return [...lerp(BRAND_LIGHT, BRAND_DARK, t), 1];
  }
  return [0, 0, 0, 0];
}

function render(size) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3;
  const n = SS * SS;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (px + (sx + 0.5) / SS) / size;
          const v = (py + (sy + 0.5) / SS) / size;
          const c = sample(u, v);
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      }
      const idx = (py * size + px) * 4;
      if (a > 0) {
        buf[idx] = Math.round(r / a);
        buf[idx + 1] = Math.round(g / a);
        buf[idx + 2] = Math.round(b / a);
        buf[idx + 3] = Math.round((a / n) * 255);
      }
    }
  }
  return buf;
}

/* ---------- PNG encoding ---------- */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(rgba, size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(6 + 16, 12);
  return Buffer.concat([header, entry, png]);
}

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });

const png512 = encodePng(render(512), 512);
fs.writeFileSync(path.join(outDir, 'icon.png'), png512);

const png256 = encodePng(render(256), 256);
fs.writeFileSync(path.join(outDir, 'icon.ico'), encodeIco(png256, 256));

console.log('Wrote build/icon.png and build/icon.ico');
