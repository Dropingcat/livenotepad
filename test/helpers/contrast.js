export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(hex).trim());
  if (!m) throw new Error(`bad hex: ${hex}`);
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toLowerCase();
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgb(l) {
  const s = l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(1, s));
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function hexToOklch(hex) {
  const { r, g, b } = hexToRgb(hex);
  const L = Math.cbrt(0.4122214708 * srgbToLinear(r) + 0.5363325363 * srgbToLinear(g) + 0.0514459929 * srgbToLinear(b));
  const M = Math.cbrt(0.2119034982 * srgbToLinear(r) + 0.6806995451 * srgbToLinear(g) + 0.1073969566 * srgbToLinear(b));
  const S = Math.cbrt(0.0883024619 * srgbToLinear(r) + 0.2817188376 * srgbToLinear(g) + 0.6299787005 * srgbToLinear(b));
  const l = 0.2104542553 * L + 0.7936177850 * M - 0.0040720468 * S;
  const a = 1.9779984951 * L - 2.4285922050 * M + 0.4505937099 * S;
  const bb = 0.0259040371 * L + 0.7827717662 * M - 0.8086757660 * S;
  const c = Math.sqrt(a * a + bb * bb);
  const h = (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360;
  return { l, c, h };
}

export function oklchToRgb(l, c, h) {
  if (typeof l === 'object' && l !== null) {
    const o = l;
    return oklchToRgb(o.l ?? 0, o.c ?? 0, o.h ?? 0);
  }
  const rad = (h ?? 0) * (Math.PI / 180);
  const labL = l;
  const labA = (c ?? 0) * Math.cos(rad);
  const labB = (c ?? 0) * Math.sin(rad);
  const l_ = labL + 0.3963377774 * labA + 0.2158037573 * labB;
  const m_ = labL - 0.1055613458 * labA - 0.0638541728 * labB;
  const s_ = labL - 0.0894841775 * labA - 1.2914855480 * labB;
  const linR = 1.2268798733741557 * l_ ** 3 - 0.5578149965554813 * m_ ** 3 + 0.28139105017721583 * s_ ** 3;
  const linG = -0.04057576262431372 * l_ ** 3 + 1.1122868293970594 * m_ ** 3 - 0.07171106666151701 * s_ ** 3;
  const linB = -0.015381863354197305 * l_ ** 3 - 0.12460007731784041 * m_ ** 3 + 1.339981944413096 * s_ ** 3;
  return { r: linearToSrgb(linR), g: linearToSrgb(linG), b: linearToSrgb(linB) };
}

function oklchToHex(l, c, h) {
  const rgb = oklchToRgb(l, c, h);
  return rgbToHex(rgb.r * 255, rgb.g * 255, rgb.b * 255);
}

// color-mix(in oklch, hex (1-t), targetHex t) → hex
export function mixHex(hex, targetHex, t) {
  const tMix = Math.max(0, Math.min(1, Number(t) ?? 0));
  const a = hexToOklch(String(hex));
  const b = hexToOklch(String(targetHex));
  let dh = b.h - a.h;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const h = (a.h + dh * tMix + 360) % 360;
  return oklchToHex(a.l + (b.l - a.l) * tMix, a.c + (b.c - a.c) * tMix, h);
}