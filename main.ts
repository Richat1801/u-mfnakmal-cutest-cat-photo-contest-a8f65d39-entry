// Cutest Cat Photo Contest — u-mfnakmal-cutest-cat-photo-contest-a8f65d39
// Entry: "Mochi" — a fully procedural ginger kitten portrait.
// Everything is drawn by hand in code: signed-distance shapes, layered
// soft shading, a tiny bitmap font for the caption. No photo, no borrowed
// image, no network, no randomness — byte-identical across runs.
// Writes one 1024x1024 PNG to /output/entry.png (or $OUT_DIR/entry.png).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Small math helpers
// ---------------------------------------------------------------------------
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Deterministic 2D hash -> [0,1), for grain only.
const hash2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967295;
};

type RGB = [number, number, number];

// Framebuffer of floats in [0,1].
const buf = new Float32Array(W * H * 3);

function put(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3;
  const ia = 1 - a;
  buf[i] = buf[i] * ia + c[0] * a;
  buf[i + 1] = buf[i + 1] * ia + c[1] * a;
  buf[i + 2] = buf[i + 2] * ia + c[2] * a;
}

// ---------------------------------------------------------------------------
// Signed distance functions (distance in px, negative inside)
// ---------------------------------------------------------------------------
const sdCircle = (px: number, py: number, cx: number, cy: number, r: number): number =>
  Math.hypot(px - cx, py - cy) - r;
const sdEllipse = (px: number, py: number, cx: number, cy: number, rx: number, ry: number): number => {
  // Approximate ellipse SDF (good enough for soft rendering).
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const k = Math.hypot(dx, dy);
  return (k - 1) * Math.min(rx, ry);
};
const sdSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const t = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy), 0, 1);
  return Math.hypot(wx - vx * t, wy - vy * t);
};
// Triangle SDF via barycentric sign test + edge distances.
const sdTri = (px: number, py: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const inside = (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
  const e = Math.min(
    sdSeg(px, py, ax, ay, bx, by),
    sdSeg(px, py, bx, by, cx, cy),
    sdSeg(px, py, cx, cy, ax, ay),
  );
  return inside ? -e : e;
};

// Fill a shape given by an SDF over a bounding box, with soft edge `feather`.
function fillSdf(
  x0: number, y0: number, x1: number, y1: number,
  sdf: (x: number, y: number) => number,
  color: (x: number, y: number, d: number) => RGB,
  alpha: (x: number, y: number, d: number) => number,
  feather = 2.5,
): void {
  const ix0 = Math.max(0, Math.floor(x0));
  const iy0 = Math.max(0, Math.floor(y0));
  const ix1 = Math.min(W - 1, Math.ceil(x1));
  const iy1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = iy0; y <= iy1; y++) {
    for (let x = ix0; x <= ix1; x++) {
      const d = sdf(x + 0.5, y + 0.5);
      if (d > feather) continue;
      const a = alpha(x, y, d) * (1 - smoothstep(-feather, feather, d));
      if (a <= 0.001) continue;
      put(x, y, color(x, y, d), a);
    }
  }
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const CREAM_TOP: RGB = [0.984, 0.894, 0.749];
const CREAM_BOT: RGB = [0.965, 0.788, 0.573];
const GINGER: RGB = [0.898, 0.573, 0.306];
const GINGER_DARK: RGB = [0.784, 0.451, 0.208];
const GINGER_LIGHT: RGB = [0.965, 0.729, 0.451];
const MUZZLE: RGB = [0.988, 0.878, 0.694];
const PINK: RGB = [0.949, 0.573, 0.612];
const PINK_DARK: RGB = [0.855, 0.384, 0.439];
const AMBER: RGB = [0.851, 0.541, 0.149];
const AMBER_DARK: RGB = [0.612, 0.349, 0.086];
const INK: RGB = [0.16, 0.11, 0.09];
const WHITE: RGB = [1, 1, 1];
const BLUSH: RGB = [0.961, 0.612, 0.553];
const BROWN: RGB = [0.42, 0.27, 0.18];

// ---------------------------------------------------------------------------
// 1. Warm background: vertical gradient + soft bokeh + vignette
// ---------------------------------------------------------------------------
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const r = lerp(CREAM_TOP[0], CREAM_BOT[0], t);
  const g = lerp(CREAM_TOP[1], CREAM_BOT[1], t);
  const b = lerp(CREAM_TOP[2], CREAM_BOT[2], t);
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
  }
}
// Soft sun glow, upper left (per-pixel radial falloff — no box seam).
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const gd = Math.hypot(x - 250, y - 180);
    const glow = 0.5 * (1 - smoothstep(180, 560, gd));
    const i = (y * W + x) * 3;
    buf[i] = lerp(buf[i], 1, glow * 0.55);
    buf[i + 1] = lerp(buf[i + 1], 0.96, glow * 0.55);
    buf[i + 2] = lerp(buf[i + 2], 0.85, glow * 0.55);
  }
}
// Bokeh circles.
const bokeh: Array<[number, number, number, number]> = [
  [150, 820, 46, 0.20], [880, 180, 60, 0.16], [905, 760, 38, 0.20],
  [90, 300, 30, 0.16], [820, 420, 24, 0.14], [210, 130, 26, 0.14],
];
for (const [cx, cy, r, a] of bokeh) {
  fillSdf(cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4,
    (x, y) => sdCircle(x, y, cx, cy, r), () => [1, 0.97, 0.88], () => a, 14);
}

// ---------------------------------------------------------------------------
// 2. Tail — one tail, curling up on the right, behind the body
// ---------------------------------------------------------------------------
fillSdf(700, 700, 1010, 1010, (x, y) => {
  // Curved tail as a thick arc: distance to a quadratic bezier.
  const ax = 760, ay = 980, bx = 940, by = 880, cx = 950, cy = 700;
  let best = 1e9;
  for (let s = 0; s <= 1.0001; s += 0.02) {
    const qx = (1 - s) * (1 - s) * ax + 2 * (1 - s) * s * bx + s * s * cx;
    const qy = (1 - s) * (1 - s) * ay + 2 * (1 - s) * s * by + s * s * cy;
    best = Math.min(best, Math.hypot(x - qx, y - qy));
  }
  return best - 34;
}, () => GINGER, () => 1, 3);
// Tail stripes.
fillSdf(700, 700, 1010, 1010, (x, y) => {
  const ax = 760, ay = 980, bx = 940, by = 880, cx = 950, cy = 700;
  let best = 1e9; let bs = 0;
  for (let s = 0; s <= 1.0001; s += 0.02) {
    const qx = (1 - s) * (1 - s) * ax + 2 * (1 - s) * s * bx + s * s * cx;
    const qy = (1 - s) * (1 - s) * ay + 2 * (1 - s) * s * by + s * s * cy;
    const d = Math.hypot(x - qx, y - qy);
    if (d < best) { best = d; bs = s; }
  }
  const band = Math.sin(bs * Math.PI * 7);
  return band > 0.55 ? best - 34 : 1e9;
}, () => GINGER_DARK, () => 0.55, 2);

// ---------------------------------------------------------------------------
// 3. Ears (behind the head)
// ---------------------------------------------------------------------------
const earL: [number, number, number, number, number, number] = [238, 372, 168, 208, 330, 330];
const earR: [number, number, number, number, number, number] = [786, 372, 694, 330, 856, 208];
for (const [ax, ay, bx, by, cx, cy] of [earL, earR]) {
  fillSdf(Math.min(ax, bx, cx) - 6, Math.min(ay, by, cy) - 6, Math.max(ax, bx, cx) + 6, Math.max(ay, by, cy) + 6,
    (x, y) => sdTri(x, y, ax, ay, bx, by, cx, cy), () => GINGER, () => 1, 3);
  // Inner ear, smaller triangle, pink.
  const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3;
  const ix = (v: number): number => mx + (v - mx) * 0.58;
  const iy = (v: number): number => my + (v - my) * 0.58;
  fillSdf(Math.min(ax, bx, cx) - 4, Math.min(ay, by, cy) - 4, Math.max(ax, bx, cx) + 4, Math.max(ay, by, cy) + 4,
    (x, y) => sdTri(x, y, ix(ax), iy(ay), ix(bx), iy(by), ix(cx), iy(cy)), () => PINK, () => 0.95, 3);
  // Round the ear tip: a soft ginger cap over the sharp apex.
  fillSdf(ax - 16, ay - 16, ax + 16, ay + 16, (x, y) => sdCircle(x, y, ax, ay, 13), () => GINGER, () => 1, 4);
}

// ---------------------------------------------------------------------------
// 4. Head — big round ginger face
// ---------------------------------------------------------------------------
const HEAD = { cx: 512, cy: 545, rx: 330, ry: 305 };
fillSdf(HEAD.cx - HEAD.rx - 6, HEAD.cy - HEAD.ry - 6, HEAD.cx + HEAD.rx + 6, HEAD.cy + HEAD.ry + 6,
  (x, y) => sdEllipse(x, y, HEAD.cx, HEAD.cy, HEAD.rx, HEAD.ry),
  (x, y) => {
    // Soft radial shading: lighter on the forehead, warmer at the edges.
    const d = sdEllipse(x, y, HEAD.cx, HEAD.cy, HEAD.rx, HEAD.ry);
    const t = clamp(1 + d / 330, 0, 1);
    const warm = clamp((y - 300) / 500, 0, 1);
    return [
      lerp(GINGER_LIGHT[0], GINGER[0], t * 0.7 + warm * 0.3),
      lerp(GINGER_LIGHT[1], GINGER[1], t * 0.7 + warm * 0.3),
      lerp(GINGER_LIGHT[2], GINGER[2], t * 0.7 + warm * 0.3),
    ];
  },
  () => 1, 3);
// Forehead tabby stripes: five short soft vertical strokes on the forehead.
for (const [sx, len, tilt] of [[-88, 66, -0.18], [-44, 84, -0.09], [0, 92, 0], [44, 84, 0.09], [88, 66, 0.18]] as const) {
  const cx = 512 + sx;
  const cy = 330 + (92 - len) / 2;
  fillSdf(cx - 26, cy - len / 2 - 8, cx + 26, cy + len / 2 + 8,
    (x, y) => {
      const dx = x - cx - (y - cy) * tilt;
      const dy = y - cy;
      return Math.max(Math.abs(dx) - 9, Math.abs(dy) - len / 2);
    }, () => GINGER_DARK, () => 0.22, 6);
}

// ---------------------------------------------------------------------------
// 5. Muzzle — pale patch with nose, mouth, tongue
// ---------------------------------------------------------------------------
fillSdf(380, 600, 644, 800, (x, y) => sdEllipse(x, y, 512, 700, 128, 92),
  () => MUZZLE, () => 1, 4);
// Nose: rounded triangle, soft pink.
fillSdf(462, 610, 562, 668, (x, y) => sdTri(x, y, 470, 622, 554, 622, 512, 662),
  () => PINK, () => 1, 3);
fillSdf(462, 610, 562, 668, (x, y) => sdTri(x, y, 470, 622, 554, 622, 512, 662),
  (x, y) => [0, 0, 0], (x, y, d) => (d > -3 ? 0.12 : 0), 2);
// Philtrum + mouth: two small arcs below the nose.
for (const sx of [-1, 1]) {
  fillSdf(470, 660, 554, 716, (x, y) => {
    const cx = 512 + sx * 24;
    const d = sdCircle(x, y, cx, 668, 26);
    // Keep only the lower arc of the circle.
    return y < 668 ? 1e9 : Math.abs(d) - 2.5;
  }, () => INK, () => 0.85, 2);
}
// Tiny tongue peeking out, slightly off-centre — the personality touch.
fillSdf(492, 700, 540, 756, (x, y) => sdEllipse(x, y, 514, 724, 17, 26),
  () => PINK_DARK, () => 1, 3);
fillSdf(500, 704, 530, 730, (x, y) => sdEllipse(x, y, 514, 716, 9, 8),
  () => [0.98, 0.62, 0.66], () => 0.8, 2);

// ---------------------------------------------------------------------------
// 6. Eyes — big round amber eyes, looking slightly up at the viewer
// ---------------------------------------------------------------------------
function eye(cx: number, cy: number): void {
  // Eye white (cats show little — a thin bright rim only).
  fillSdf(cx - 64, cy - 72, cx + 64, cy + 72,
    (x, y) => sdEllipse(x, y, cx, cy, 60, 68), () => [0.99, 0.96, 0.92], () => 1, 3);
  // Amber iris with radial falloff — fills almost the whole eye.
  fillSdf(cx - 60, cy - 68, cx + 60, cy + 68,
    (x, y) => sdEllipse(x, y, cx, cy - 2, 56, 64),
    (x, y) => {
      const r = Math.hypot((x - cx) / 56, (y - cy + 2) / 64);
      const t = clamp(r, 0, 1);
      return [
        lerp(AMBER[0], AMBER_DARK[0], t * t),
        lerp(AMBER[1], AMBER_DARK[1], t * t),
        lerp(AMBER[2], AMBER_DARK[2], t * t),
      ];
    }, () => 1, 2);
  // Iris rim.
  fillSdf(cx - 60, cy - 68, cx + 60, cy + 68,
    (x, y) => Math.abs(sdEllipse(x, y, cx, cy - 2, 56, 64)) - 2,
    () => [0.45, 0.24, 0.06], () => 0.7, 2);
  // Vertical slit pupil.
  fillSdf(cx - 14, cy - 50, cx + 14, cy + 50,
    (x, y) => sdEllipse(x, y, cx, cy - 2, 8.5, 46), () => [0.07, 0.05, 0.04], () => 1, 2);
  // Catchlights: one big, one small — the sparkle that sells "cute".
  fillSdf(cx - 32, cy - 50, cx - 4, cy - 22,
    (x, y) => sdCircle(x, y, cx - 18, cy - 36, 11), () => WHITE, () => 0.98, 2);
  fillSdf(cx + 12, cy + 8, cx + 38, cy + 34,
    (x, y) => sdCircle(x, y, cx + 25, cy + 21, 6), () => WHITE, () => 0.9, 2);
  // Upper lid: a soft ginger arc shading the top of the iris.
  fillSdf(cx - 64, cy - 76, cx + 64, cy - 30, (x, y) => {
    const d = sdEllipse(x, y, cx, cy - 2, 56, 64);
    return y > cy - 46 ? 1e9 : d;
  }, () => GINGER, () => 0.55, 4);
}
eye(392, 498);
eye(632, 498);
// Upper eyelid line: a soft dark arc above each eye.
for (const cx of [392, 632]) {
  fillSdf(cx - 70, 420, cx + 70, 470, (x, y) => {
    const d = sdEllipse(x, y, cx, 500, 66, 62);
    return y > 452 ? 1e9 : Math.abs(d) - 2;
  }, () => INK, () => 0.35, 2);
}

// ---------------------------------------------------------------------------
// 7. Blush + whiskers
// ---------------------------------------------------------------------------
for (const cx of [330, 694]) {
  fillSdf(cx - 52, 596, cx + 52, 668, (x, y) => sdEllipse(x, y, cx, 632, 46, 30),
    () => BLUSH, () => 0.5, 12);
}
// Whiskers: three per side, thin, slightly curved (two segments each).
function whisker(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): void {
  fillSdf(Math.min(x0, x1, x2) - 4, Math.min(y0, y1, y2) - 4, Math.max(x0, x1, x2) + 4, Math.max(y0, y1, y2) + 4,
    (x, y) => Math.min(sdSeg(x, y, x0, y0, x1, y1), sdSeg(x, y, x1, y1, x2, y2)) - 1.6,
    () => [0.98, 0.95, 0.9], () => 0.9, 1.5);
}
whisker(398, 648, 300, 622, 196, 606);
whisker(402, 676, 306, 668, 202, 664);
whisker(398, 704, 306, 716, 206, 730);
whisker(626, 648, 724, 622, 828, 606);
whisker(622, 676, 718, 668, 822, 664);
whisker(626, 704, 718, 716, 818, 730);

// ---------------------------------------------------------------------------
// 8. Front paws peeking in at the bottom + a tiny red bow on the left ear
// ---------------------------------------------------------------------------
for (const cx of [420, 604]) {
  fillSdf(cx - 72, 830, cx + 72, 940, (x, y) => sdEllipse(x, y, cx, 884, 68, 56),
    () => GINGER, () => 1, 3);
  // Toe beans: three small pink ovals.
  for (const [tx, ty] of [[cx - 26, 876], [cx, 870], [cx + 26, 876]] as const) {
    fillSdf(tx - 13, ty - 11, tx + 13, ty + 11, (x, y) => sdEllipse(x, y, tx, ty, 11, 9),
      () => PINK, () => 0.9, 2);
  }
}
// Bow: two triangles + knot, sitting on the base of the left ear.
fillSdf(214, 292, 302, 352, (x, y) => sdTri(x, y, 258, 324, 218, 298, 218, 350),
  () => [0.85, 0.25, 0.3], () => 1, 3);
fillSdf(214, 292, 302, 352, (x, y) => sdTri(x, y, 258, 324, 298, 298, 298, 350),
  () => [0.85, 0.25, 0.3], () => 1, 3);
fillSdf(248, 314, 268, 334, (x, y) => sdCircle(x, y, 258, 324, 9),
  () => [0.72, 0.16, 0.22], () => 1, 2);

// ---------------------------------------------------------------------------
// 9. Caption — hand-laid 5x7 bitmap font, addressed to the viewer
// ---------------------------------------------------------------------------
const FONT: Record<string, string[]> = {
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
  c: ["00000", "00000", "01110", "10000", "10000", "10001", "01110"],
  h: ["00000", "10000", "10000", "11110", "10001", "10001", "10001"],
  i: ["00000", "00100", "00000", "01100", "00100", "00100", "01110"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
  a: ["00000", "00000", "01110", "00001", "01111", "10001", "01111"],
  y: ["00000", "00000", "10001", "10001", "01111", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "'": ["00100", "00100", "00000", "00000", "00000", "00000", "00000"],
  t: ["00000", "00100", "01110", "00100", "00100", "00100", "01110"],
  r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
  e: ["00000", "00000", "01110", "10001", "11111", "10000", "01110"],
};
function drawText(text: string, cx: number, y: number, scale: number, color: RGB, alpha: number): void {
  const widths = [...text].map((ch) => (FONT[ch] ? 5 : 5));
  const total = widths.reduce((a, b) => a + b, 0) + (text.length - 1) * 1;
  let x = cx - (total * scale) / 2;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (glyph) {
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === "1") {
            const px0 = Math.round(x + col * scale);
            const py0 = Math.round(y + row * scale);
            for (let dy = 0; dy < scale; dy++) {
              for (let dx = 0; dx < scale; dx++) put(px0 + dx, py0 + dy, color, alpha);
            }
          }
        }
      }
    }
    x += 6 * scale;
  }
}
drawText("Mochi says hi!", 512, 966, 3, BROWN, 0.9);

// ---------------------------------------------------------------------------
// 10. Grain + vignette, then PNG encode
// ---------------------------------------------------------------------------
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const n = (hash2(x, y) - 0.5) * 0.012;
    const i = (y * W + x) * 3;
    buf[i] = clamp(buf[i] + n, 0, 1);
    buf[i + 1] = clamp(buf[i + 1] + n, 0, 1);
    buf[i + 2] = clamp(buf[i + 2] + n, 0, 1);
    // Vignette.
    const dx = (x - 512) / 512;
    const dy = (y - 512) / 512;
    const v = 1 - 0.06 * Math.max(0, Math.hypot(dx, dy) - 0.75) * 4;
    buf[i] *= v;
    buf[i + 1] *= v;
    buf[i + 2] *= v;
  }
}

// CRC32 (IEEE) for PNG chunks.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}
function encodePng(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 3;
      const di = y * (1 + W * 3) + 1 + x * 3;
      raw[di] = Math.round(clamp(buf[si], 0, 1) * 255);
      raw[di + 1] = Math.round(clamp(buf[si + 1], 0, 1) * 255);
      raw[di + 2] = Math.round(clamp(buf[si + 2], 0, 1) * 255);
    }
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

const outDir = process.env.OUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const png = encodePng();
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} ${png.length} bytes`);
