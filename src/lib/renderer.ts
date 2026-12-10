import type { CreatureTraits } from './types';
import { Ecosystem, Agent, Effect, Resource, Plant, ZONE_BANDS, hashString, lifeStageOf } from './simulation';

/* ------------------------------------------------------------------ */
/* Small colour helpers                                                */
/* ------------------------------------------------------------------ */

function hexToRgb(hex: string): [number, number, number] {
  let h = (hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function lerpRgb(a: [number, number, number], b: [number, number, number], t: number, alpha = 1) {
  return `rgba(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)},${alpha})`;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Bespoke AI SVG creatures (cached as images)                         */
/* ------------------------------------------------------------------ */

const svgCache = new Map<string, HTMLImageElement | null>();

export function getSvgImage(svg?: string | null): HTMLImageElement | null {
  if (!svg || typeof window === 'undefined') return null;
  let img = svgCache.get(svg);
  if (img === undefined) {
    let markup = svg.trim();
    if (!/^<svg[\s>]/i.test(markup)) {
      svgCache.set(svg, null);
      return null;
    }
    if (!/xmlns=/.test(markup)) markup = markup.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    if (!/<svg[^>]*\swidth=/i.test(markup)) markup = markup.replace(/<svg/i, '<svg width="200" height="200"');
    const el = new Image();
    el.decoding = 'async';
    el.onerror = () => svgCache.set(svg, null);
    el.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    svgCache.set(svg, el);
    img = el;
  }
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

function customSvgOf(t: CreatureTraits): string | undefined {
  const v = (t as CreatureTraits & { customSvg?: string }).customSvg;
  return typeof v === 'string' && v.length > 20 ? v : undefined;
}

/* ------------------------------------------------------------------ */
/* Procedural creature drawing (local coords, facing +x)               */
/* ------------------------------------------------------------------ */

export interface CreatureDrawOpts {
  r: number;
  phase: number;
  facing: 1 | -1;
  lookX: number;
  lookY: number;
  blink: number;
  seed: number;
  alpha?: number;
  aura?: boolean;
  moving?: number; // 0..1
  hue?: number; // hue-rotation for mutated offspring (bespoke SVGs)
  glow?: number; // bioluminescence multiplier (stronger at night)
}

function bodyPath(shape: CreatureTraits['bodyShape'], r: number, phase: number): Path2D {
  const p = new Path2D();
  switch (shape) {
    case 'jelly': {
      const rx = r * (1 + 0.07 * Math.sin(phase * 4));
      const ry = r * (0.92 - 0.06 * Math.sin(phase * 4));
      p.moveTo(-rx, r * 0.15);
      p.ellipse(0, r * 0.15, rx, ry, 0, Math.PI, 0);
      const scallops = 5;
      for (let i = scallops; i > 0; i--) {
        const x0 = -rx + ((i - 0.5) / scallops) * rx * 2;
        p.quadraticCurveTo(x0 + rx / scallops, r * 0.42, -rx + ((i - 1) / scallops) * rx * 2, r * 0.15);
      }
      p.closePath();
      break;
    }
    case 'crab':
      p.ellipse(0, 0, r * 1.12, r * 0.68, 0, 0, Math.PI * 2);
      break;
    case 'serpent': {
      const segs = 7;
      for (let i = segs; i >= 0; i--) {
        const sx = r * 0.45 - i * r * 0.5;
        const sy = Math.sin(phase * 5 - i * 0.8) * r * 0.32 * (i / segs + 0.2);
        const sr = r * (0.62 - i * 0.055);
        p.moveTo(sx + sr, sy);
        p.arc(sx, sy, Math.max(2, sr), 0, Math.PI * 2);
      }
      break;
    }
    case 'moth':
      p.ellipse(0, 0, r * 0.82, r * 0.42, 0, 0, Math.PI * 2);
      break;
    case 'orb':
      p.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      break;
    case 'beetle':
      p.ellipse(-r * 0.08, 0, r * 0.98, r * 0.74, 0, 0, Math.PI * 2);
      p.moveTo(r * 0.98, 0);
      p.arc(r * 0.82, 0, r * 0.36, 0, Math.PI * 2);
      break;
    case 'spiky': {
      const n = 11;
      const pulse = 1 + 0.12 * Math.sin(phase * 5);
      for (let i = 0; i <= n * 2; i++) {
        const ang = (i / (n * 2)) * Math.PI * 2;
        const rr = i % 2 === 0 ? r * 1.08 * pulse : r * 0.72;
        const x = Math.cos(ang) * rr;
        const y = Math.sin(ang) * rr;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'blob':
    default: {
      const n = 14;
      const pts: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const rr = r * (0.9 + 0.11 * Math.sin(phase * 3 + i * 1.7) + 0.05 * Math.sin(phase * 5.3 + i * 2.9));
        pts.push([Math.cos(ang) * rr * 1.08, Math.sin(ang) * rr * 0.88]);
      }
      const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const m0 = mid(pts[n - 1], pts[0]);
      p.moveTo(m0[0], m0[1]);
      for (let i = 0; i < n; i++) {
        const m = mid(pts[i], pts[(i + 1) % n]);
        p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
      }
      p.closePath();
    }
  }
  return p;
}

function drawAppendage(ctx: CanvasRenderingContext2D, t: CreatureTraits, r: number, phase: number, back: boolean) {
  const app = t.appendage;
  const shape = t.bodyShape;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Shape-intrinsic limbs first (crab legs/claws, moth wings, jelly tentacles, beetle legs)
  if (back) {
    if (shape === 'jelly' || app === 'tentacles') {
      const n = shape === 'jelly' ? 5 : 3;
      ctx.strokeStyle = rgba(t.secondaryColor, 0.85);
      ctx.lineWidth = Math.max(1.2, r * 0.13);
      for (let i = 0; i < n; i++) {
        const x0 = -r * 0.7 + (i / Math.max(1, n - 1)) * r * 1.4;
        const y0 = shape === 'jelly' ? r * 0.3 : r * 0.4;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        const len = r * (shape === 'jelly' ? 1.5 : 1.0);
        for (let k = 1; k <= 6; k++) {
          const yy = y0 + (k / 6) * len;
          const xx = x0 - (k / 6) * r * 0.25 + Math.sin(phase * 6 - k * 0.9 + i) * r * 0.16 * (k / 3);
          ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
    }
    if (shape === 'moth' || app === 'wings') {
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(phase * (shape === 'moth' ? 9 : 12)));
      const big = shape === 'moth' ? 1.25 : 0.8;
      ctx.fillStyle = rgba(t.secondaryColor, shape === 'moth' ? 0.85 : 0.55);
      ctx.strokeStyle = rgba(t.accentColor, 0.9);
      ctx.lineWidth = Math.max(1, r * 0.06);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(-r * 0.05, -r * 0.15);
        ctx.scale(1, flap * side * -1 || 0.01);
        ctx.beginPath();
        ctx.ellipse(-r * 0.15, r * 0.75 * big, r * 0.65 * big, r * 0.8 * big, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (shape === 'moth') {
          ctx.fillStyle = rgba(t.accentColor, 0.9);
          ctx.beginPath();
          ctx.arc(-r * 0.2, r * 0.85 * big, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rgba(t.secondaryColor, 0.85);
        }
        ctx.restore();
      }
    }
    if (shape === 'crab' || shape === 'beetle' || app === 'legs') {
      const pairs = 3;
      ctx.strokeStyle = rgba(t.secondaryColor, 0.95);
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      for (let i = 0; i < pairs; i++) {
        const x0 = -r * 0.55 + i * r * 0.45;
        const swing = Math.sin(phase * 10 + i * 2.1) * r * 0.22;
        ctx.beginPath();
        ctx.moveTo(x0, r * 0.35);
        ctx.lineTo(x0 + swing - r * 0.15, r * 0.8);
        ctx.lineTo(x0 + swing - r * 0.05, r * 1.05);
        ctx.stroke();
      }
    }
    if (app === 'fins' || (shape === 'serpent' && app === 'none')) {
      const wag = Math.sin(phase * 7) * 0.45;
      ctx.fillStyle = rgba(t.accentColor, 0.75);
      ctx.save();
      const tailX = shape === 'serpent' ? -r * 3.15 : -r * 0.95;
      ctx.translate(tailX, 0);
      ctx.rotate(wag);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-r * 0.6, -r * 0.7, -r * 0.85, -r * 0.6);
      ctx.quadraticCurveTo(-r * 0.5, 0, -r * 0.85, r * 0.6);
      ctx.quadraticCurveTo(-r * 0.6, r * 0.7, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // front layer
    if (shape === 'crab') {
      const open = 0.25 + 0.35 * Math.abs(Math.sin(phase * 5));
      ctx.strokeStyle = rgba(t.secondaryColor, 1);
      ctx.fillStyle = t.primaryColor;
      ctx.lineWidth = Math.max(1.4, r * 0.14);
      for (const side of [-1, 1]) {
        const ax = r * 0.7;
        const ay = side * r * 0.25 - r * 0.2;
        const cx = r * 1.35;
        const cy = ay - r * 0.45 + side * r * 0.1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(r * 1.1, ay - r * 0.1, cx, cy);
        ctx.stroke();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, -Math.PI / 2 - open, -Math.PI / 2 + Math.PI + open, false);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.34, -open - 0.3, open - 0.3);
        ctx.closePath();
        ctx.fillStyle = 'rgba(10,12,30,0.65)';
        ctx.fill();
        ctx.fillStyle = t.primaryColor;
        ctx.restore();
      }
    }
    if (app === 'spikes' && shape !== 'spiky') {
      ctx.fillStyle = rgba(t.accentColor, 0.95);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x = -r * 0.7 + (i / (n - 1)) * r * 1.2;
        const h = r * (0.35 + 0.12 * Math.sin(phase * 4 + i));
        ctx.beginPath();
        ctx.moveTo(x - r * 0.13, -r * 0.55);
        ctx.lineTo(x, -r * 0.55 - h);
        ctx.lineTo(x + r * 0.13, -r * 0.55);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (shape === 'moth') {
      ctx.strokeStyle = rgba(t.accentColor, 0.9);
      ctx.lineWidth = Math.max(1, r * 0.07);
      for (const k of [0, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.6, -r * 0.2);
        ctx.quadraticCurveTo(r * 1.0, -r * (0.8 + k * 0.2), r * (1.25 - k * 0.15), -r * (0.75 + k * 0.25));
        ctx.stroke();
      }
    }
    if (shape === 'orb') {
      ctx.fillStyle = t.accentColor;
      for (let i = 0; i < 2; i++) {
        const ang = phase * 2.2 + i * Math.PI;
        const ox = Math.cos(ang) * r * 1.35;
        const oy = Math.sin(ang) * r * 0.45;
        ctx.globalAlpha *= oy < 0 ? 0.7 : 1;
        ctx.beginPath();
        ctx.arc(ox, oy, Math.max(1.5, r * 0.16), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha /= oy < 0 ? 0.7 : 1;
      }
      ctx.strokeStyle = rgba(t.accentColor, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawPattern(ctx: CanvasRenderingContext2D, t: CreatureTraits, r: number, phase: number, seed: number) {
  const rnd = mulberry32(seed);
  switch (t.pattern) {
    case 'stripes': {
      ctx.fillStyle = rgba(t.accentColor, 0.55);
      const w = r * 0.2;
      for (let x = -r * 4; x < r * 1.6; x += r * 0.5) {
        ctx.beginPath();
        ctx.moveTo(x, -r * 1.3);
        ctx.lineTo(x + w, -r * 1.3);
        ctx.lineTo(x + w - r * 0.25, r * 1.3);
        ctx.lineTo(x - r * 0.25, r * 1.3);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'spots': {
      ctx.fillStyle = rgba(t.accentColor, 0.75);
      for (let i = 0; i < 7; i++) {
        const x = (rnd() - 0.6) * r * 1.8;
        const y = (rnd() - 0.5) * r * 1.2;
        ctx.beginPath();
        ctx.arc(x, y, r * (0.1 + rnd() * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'rings': {
      ctx.strokeStyle = rgba(t.accentColor, 0.6);
      ctx.lineWidth = Math.max(1, r * 0.1);
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.ellipse(-r * 0.1, 0, r * 0.32 * k, r * 0.24 * k, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'glow': {
      const pulse = 0.55 + 0.35 * Math.sin(phase * 3);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.1);
      g.addColorStop(0, rgba(t.accentColor, 0.9 * pulse));
      g.addColorStop(1, rgba(t.accentColor, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-r * 4, -r * 1.5, r * 5.5, r * 3);
      break;
    }
    default:
      break;
  }
}

/** Draws a creature centred at the current origin. Caller handles translation. */
export function drawCreature(ctx: CanvasRenderingContext2D, t: CreatureTraits, o: CreatureDrawOpts) {
  const r = o.r;
  const phase = o.phase;
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;

  // aura
  if (o.aura !== false) {
    const strength = (t.pattern === 'glow' ? 0.42 : 0.22) * (o.glow ?? 1);
    const ar = r * (t.bodyShape === 'serpent' ? 2.6 : 2.3);
    const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, ar);
    g.addColorStop(0, rgba(t.primaryColor, strength));
    g.addColorStop(1, rgba(t.primaryColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.bodyShape === 'serpent' ? -r * 1.2 : 0, 0, ar, 0, Math.PI * 2);
    ctx.fill();
  }

  const img = getSvgImage(customSvgOf(t));
  if (img) {
    ctx.scale(o.facing, 1);
    const br = 1 + 0.055 * Math.sin(phase * 3.2);
    const sz = Math.max(r * 3.6, 24);
    if (o.hue) ctx.filter = `hue-rotate(${Math.round(o.hue)}deg)`;
    ctx.drawImage(img, (-sz / 2) * br, (-sz / 2) / br, sz * br, sz / br);
    ctx.filter = 'none';
    // orbiting bioluminescent motes
    ctx.fillStyle = rgba(t.accentColor, 0.85);
    for (let i = 0; i < 2; i++) {
      const ang = phase * 1.7 + i * Math.PI;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 1.5, Math.sin(ang) * r * 0.6 - r * 0.2, Math.max(1.2, r * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.scale(o.facing, 1);

  drawAppendage(ctx, t, r, phase, true);

  const path = bodyPath(t.bodyShape, r, phase);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, t.primaryColor);
  grad.addColorStop(1, t.secondaryColor);
  ctx.fillStyle = grad;
  ctx.fill(path);

  ctx.save();
  ctx.clip(path);
  drawPattern(ctx, t, r, phase, o.seed);
  // shell split for beetles
  if (t.bodyShape === 'beetle') {
    ctx.strokeStyle = 'rgba(8,10,25,0.45)';
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(r * 0.5, 0);
    ctx.lineTo(-r * 1.1, 0);
    ctx.stroke();
  }
  // specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.15, -r * 0.42, r * 0.55, r * 0.2, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = rgba(t.accentColor, 0.55);
  ctx.lineWidth = Math.max(0.8, r * 0.06);
  ctx.stroke(path);

  drawAppendage(ctx, t, r, phase, false);

  // ---- face
  let ex = r * 0.42;
  let ey = -r * 0.22;
  if (t.bodyShape === 'serpent') {
    ex = r * 0.6;
    ey = Math.sin(phase * 5) * r * 0.06 - r * 0.15;
  } else if (t.bodyShape === 'beetle') {
    ex = r * 0.92;
    ey = -r * 0.12;
  } else if (t.bodyShape === 'jelly') {
    ex = r * 0.3;
    ey = -r * 0.1;
  } else if (t.bodyShape === 'crab') {
    ex = r * 0.45;
    ey = -r * 0.85;
    ctx.strokeStyle = rgba(t.secondaryColor, 1);
    ctx.lineWidth = Math.max(1, r * 0.09);
    for (const dx of [0, -r * 0.32]) {
      ctx.beginPath();
      ctx.moveTo(ex + dx, -r * 0.45);
      ctx.lineTo(ex + dx, ey);
      ctx.stroke();
    }
  }
  const eyeR = Math.max(2.2, r * 0.21);
  const lookLX = o.lookX * o.facing;
  const lookLY = o.lookY;
  for (const dx of [0, -r * 0.32]) {
    const cx = ex + dx;
    ctx.save();
    ctx.translate(cx, ey);
    ctx.scale(1, Math.max(0.08, 1 - o.blink));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, eyeR * (dx === 0 ? 1 : 0.86), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c0f24';
    ctx.beginPath();
    ctx.arc(lookLX * eyeR * 0.42, lookLY * eyeR * 0.42, eyeR * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(lookLX * eyeR * 0.42 - eyeR * 0.18, lookLY * eyeR * 0.42 - eyeR * 0.2, eyeR * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // expression: blush for shy, brows for fierce
  if (t.aggression <= 3) {
    ctx.fillStyle = 'rgba(255,120,170,0.45)';
    ctx.beginPath();
    ctx.ellipse(ex + eyeR * 0.3, ey + eyeR * 1.35, eyeR * 0.7, eyeR * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.aggression >= 7) {
    ctx.strokeStyle = 'rgba(12,14,30,0.9)';
    ctx.lineWidth = Math.max(1.2, r * 0.09);
    for (const dx of [0, -r * 0.32]) {
      ctx.beginPath();
      ctx.moveTo(ex + dx - eyeR * 0.9, ey - eyeR * 1.5);
      ctx.lineTo(ex + dx + eyeR * 0.8, ey - eyeR * 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* World renderer                                                      */
/* ------------------------------------------------------------------ */

interface Star {
  x: number;
  y: number;
  r: number;
  tw: number;
}
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  hue: number;
}

export interface RenderOpts {
  selectedId?: number | null;
  hoverId?: number | null;
  highlightSpecies?: string | null;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  W = 0;
  H = 0;
  dpr = 1;
  private bg: HTMLCanvasElement | null = null;
  private stars: Star[] = [];
  private motes: Mote[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
  }

  resize(W: number, H: number, dpr = 1) {
    this.W = W;
    this.H = H;
    this.dpr = Math.min(2, dpr || 1);
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    this.buildBackground();
    const rnd = mulberry32(42);
    this.stars = Array.from({ length: Math.round((W * H) / 9000) }, () => ({
      x: rnd() * W,
      y: rnd() * H * 0.36,
      r: rnd() * 1.3 + 0.3,
      tw: rnd() * 10,
    }));
    this.motes = Array.from({ length: Math.round(W / 40) }, () => ({
      x: rnd() * W,
      y: H * (0.25 + rnd() * 0.6),
      vx: (rnd() - 0.5) * 10,
      vy: (rnd() - 0.5) * 6,
      ph: rnd() * 10,
      hue: rnd() < 0.5 ? 165 : 290,
    }));
  }

  private buildBackground() {
    const W = this.W;
    const H = this.H;
    const c = document.createElement('canvas');
    c.width = Math.round(W * this.dpr);
    c.height = Math.round(H * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const rnd = mulberry32(7);

    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#060818');
    sky.addColorStop(0.18, '#0d0f2e');
    sky.addColorStop(0.36, '#24164a');
    sky.addColorStop(0.5, '#2a1f55');
    sky.addColorStop(0.58, '#132a35');
    sky.addColorStop(0.8, '#0c2420');
    sky.addColorStop(0.83, '#0a2c3a');
    sky.addColorStop(1, '#04131d');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // distant hills (two layers)
    const hill = (base: number, amp: number, color: string, freq: number, seed: number) => {
      const r2 = mulberry32(seed);
      const o1 = r2() * 10;
      const o2 = r2() * 10;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const y = base + Math.sin(x * freq + o1) * amp + Math.sin(x * freq * 2.7 + o2) * amp * 0.4;
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      g.fill();
    };
    hill(H * 0.44, H * 0.035, 'rgba(46,30,96,0.55)', 0.004, 3);
    hill(H * 0.5, H * 0.03, 'rgba(26,36,70,0.75)', 0.007, 9);

    // ground with mossy edge
    const gTop = H * ZONE_BANDS.ground[0] - 6;
    g.fillStyle = '#0d241f';
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) g.lineTo(x, gTop + Math.sin(x * 0.012) * 8 + Math.sin(x * 0.041) * 3);
    g.lineTo(W, H);
    g.closePath();
    const groundGrad = g.createLinearGradient(0, gTop, 0, H * 0.84);
    groundGrad.addColorStop(0, '#1b3d2c');
    groundGrad.addColorStop(1, '#0a1c18');
    g.fillStyle = groundGrad;
    g.fill();
    g.strokeStyle = 'rgba(120,255,170,0.25)';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= W; x += 6) {
      const y = gTop + Math.sin(x * 0.012) * 8 + Math.sin(x * 0.041) * 3;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    // grass tufts & pebbles
    for (let i = 0; i < W / 9; i++) {
      const x = rnd() * W;
      const y = gTop + Math.sin(x * 0.012) * 8 + 4 + rnd() * (H * 0.2);
      if (rnd() < 0.6) {
        g.strokeStyle = `rgba(90,220,140,${0.12 + rnd() * 0.2})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (rnd() - 0.5) * 5, y - 4 - rnd() * 6);
        g.stroke();
      } else {
        g.fillStyle = `rgba(40,70,60,${0.5 + rnd() * 0.4})`;
        g.beginPath();
        g.ellipse(x, y, 2 + rnd() * 3, 1 + rnd() * 2, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // water
    const wTop = H * 0.83;
    const water = g.createLinearGradient(0, wTop, 0, H);
    water.addColorStop(0, 'rgba(30,140,170,0.55)');
    water.addColorStop(0.3, 'rgba(10,70,100,0.75)');
    water.addColorStop(1, 'rgba(3,20,35,0.95)');
    g.fillStyle = water;
    g.fillRect(0, wTop, W, H - wTop);

    this.bg = c;
  }

  render(eco: Ecosystem, opts: RenderOpts = {}) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const time = eco.time;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.bg) ctx.drawImage(this.bg, 0, 0, W, H);
    else {
      ctx.fillStyle = '#070a1f';
      ctx.fillRect(0, 0, W, H);
    }

    const day = eco.daylight();
    const night = 1 - day;
    this.drawSky(eco, day, time);

    // twinkling stars
    for (const s of this.stars) {
      const a = (0.35 + 0.45 * Math.sin(time * 1.6 + s.tw)) * night;
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(230,225,255,${a})`;
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    // land plants behind creatures
    for (const p of eco.plants) if (p.kind !== 'kelp' && p.kind !== 'coral') this.drawPlant(eco, p, day, time);

    // water shimmer
    const wTop = H * 0.83;
    // caustics
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const cx = ((i * 211.7 + time * (8 + (i % 3) * 4)) % (W + 120)) - 60;
      const cy = wTop + 14 + ((i * 37.3) % (H - wTop - 20));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
      g.addColorStop(0, `rgba(140,240,255,${0.07 + 0.08 * day})`);
      g.addColorStop(1, 'rgba(140,240,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 34, cy - 34, 68, 68);
    }
    ctx.restore();
    for (const p of eco.plants) if (p.kind === 'kelp' || p.kind === 'coral') this.drawPlant(eco, p, day, time);
    // drifting bubbles
    ctx.strokeStyle = 'rgba(200,250,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
      const bx = (i * 97.3 + Math.sin(time + i) * 6) % W;
      const span = H - wTop;
      const by = H - ((time * (14 + (i % 4) * 5) + i * 31) % span);
      ctx.beginPath();
      ctx.arc(bx, by, 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(140,240,255,0.18)';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 5; k++) {
      const y0 = wTop + 6 + k * ((H - wTop) / 5);
      ctx.beginPath();
      for (let x = 0; x <= W; x += 10) {
        const y = y0 + Math.sin(x * 0.02 + time * (1.2 + k * 0.2) + k) * 2.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // ambient fireflies
    for (const m of this.motes) {
      m.x += Math.sin(time * 0.3 + m.ph) * 0.3 + m.vx * 0.016;
      m.y += Math.cos(time * 0.4 + m.ph) * 0.2 + m.vy * 0.016;
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
      if (m.y < H * 0.2) m.y = H * 0.8;
      if (m.y > H * 0.85) m.y = H * 0.25;
      const a = (0.25 + 0.45 * Math.sin(time * 2 + m.ph)) * (0.15 + 0.85 * night);
      if (a <= 0.02) continue;
      ctx.fillStyle = `hsla(${m.hue},90%,70%,${a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const r of eco.resources) this.drawResource(r, time, night);

    // ripples under creatures
    for (const e of eco.effects) if (e.kind === 'ripple') this.drawEffect(e);

    // creatures sorted by y for depth
    const sorted = [...eco.agents].sort((a, b) => a.y - b.y);
    for (const a of sorted) this.drawAgent(a, opts, night);

    for (const e of eco.effects) if (e.kind !== 'ripple') this.drawEffect(e);

    // selection overlay
    const sel = opts.selectedId != null ? eco.agentById(opts.selectedId) : null;
    if (sel) this.drawSelection(sel, time);
    const hov = opts.hoverId != null && opts.hoverId !== opts.selectedId ? eco.agentById(opts.hoverId) : null;
    if (hov) this.drawNameTag(hov, 0.85);

    this.drawWorld(eco, time);

    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,8,0.45)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  private drawSky(eco: Ecosystem, day: number, time: number) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const f = eco.dayFrac;
    const horizon = H * 0.56;
    if (day > 0.01) {
      const g = ctx.createLinearGradient(0, 0, 0, horizon);
      g.addColorStop(0, `rgba(84,150,230,${0.92 * day})`);
      g.addColorStop(0.6, `rgba(150,200,240,${0.88 * day})`);
      g.addColorStop(1, `rgba(255,214,170,${0.85 * day})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, horizon);
      // daylight on land and water
      ctx.fillStyle = `rgba(150,230,170,${0.16 * day})`;
      ctx.fillRect(0, horizon, W, H * 0.27);
      ctx.fillStyle = `rgba(120,220,255,${0.14 * day})`;
      ctx.fillRect(0, H * 0.83, W, H * 0.17);
    }
    // dawn / dusk warmth
    const warm = Math.max(0, 1 - Math.abs(day - 0.5) * 2.4);
    if (warm > 0.01) {
      const g = ctx.createLinearGradient(0, horizon * 0.3, 0, horizon + 40);
      g.addColorStop(0, 'rgba(255,120,90,0)');
      g.addColorStop(1, `rgba(255,140,90,${0.45 * warm})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, horizon + 40);
    }
    // sun travels f: 0..0.5, moon 0.5..1
    const arc = (u: number): [number, number] => [W * (0.05 + 0.9 * u), horizon - Math.sin(u * Math.PI) * H * 0.46];
    const sunU = (((f + 0.02) % 1) / 0.52);
    if (sunU >= 0 && sunU <= 1) {
      const [sx, sy] = arc(sunU);
      const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.22);
      g.addColorStop(0, 'rgba(255,248,220,0.95)');
      g.addColorStop(0.1, 'rgba(255,220,150,0.5)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - H * 0.22, sy - H * 0.22, H * 0.44, H * 0.44);
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(10, H * 0.024), 0, Math.PI * 2);
      ctx.fill();
    }
    const moonU = (((f - 0.5 + 1) % 1) / 0.5);
    if (moonU >= 0 && moonU <= 1) {
      const [mx, my] = arc(moonU);
      const g = ctx.createRadialGradient(mx, my, 3, mx, my, H * 0.15);
      g.addColorStop(0, 'rgba(255,240,230,0.7)');
      g.addColorStop(0.15, 'rgba(220,200,255,0.25)');
      g.addColorStop(1, 'rgba(160,120,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(mx - H * 0.15, my - H * 0.15, H * 0.3, H * 0.3);
      ctx.fillStyle = 'rgba(255,246,232,0.95)';
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(8, H * 0.019), 0, Math.PI * 2);
      ctx.fill();
    }
    void time;
  }

  private drawPlant(eco: Ecosystem, p: Plant, day: number, time: number) {
    const ctx = this.ctx;
    const [bx, by] = eco.plantBase(p);
    const h = p.h * eco.scale;
    const night = 1 - day;
    const sway = Math.sin(time * 1.1 + p.phase) * 0.06 + p.bend;
    const tx = bx + sway * h * 0.35;
    const ty = by - h;
    const glowK = 0.25 + 0.55 * night + p.bloom * 0.6;
    const dark: [number, number, number] = [16, 26, 46];
    ctx.save();
    ctx.lineCap = 'round';
    switch (p.kind) {
      case 'mushroom': {
        const capR = h * 0.36;
        ctx.strokeStyle = lerpRgb([24, 26, 58], [214, 200, 170], day * 0.8);
        ctx.lineWidth = Math.max(3, capR * 0.22);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + sway * h * 0.1, by - h * 0.5, tx, ty);
        ctx.stroke();
        const g = ctx.createRadialGradient(tx, ty, 2, tx, ty, capR * 2.6);
        g.addColorStop(0, `hsla(${p.hue},90%,65%,${0.32 * glowK})`);
        g.addColorStop(1, `hsla(${p.hue},90%,60%,0)`);
        ctx.fillStyle = g;
        ctx.fillRect(tx - capR * 2.6, ty - capR * 2.6, capR * 5.2, capR * 5.2);
        ctx.fillStyle = `hsla(${p.hue},${60 + 25 * night}%,${38 + 22 * day + 10 * p.bloom}%,0.92)`;
        ctx.beginPath();
        ctx.ellipse(tx, ty, capR * 1.35, capR * 0.75, sway * 0.6, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.4 * night})`;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(tx + (k - 1.5) * capR * 0.5, ty - capR * (0.25 + (k % 2) * 0.2), Math.max(1, capR * 0.09), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'tree': {
        ctx.strokeStyle = lerpRgb([20, 22, 44], [92, 70, 52], day);
        ctx.lineWidth = Math.max(4, h * 0.05);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx - sway * h * 0.15, by - h * 0.55, tx, ty + h * 0.12);
        ctx.stroke();
        const cr = h * 0.22;
        const blobs: [number, number, number][] = [
          [0, 0, 1],
          [-0.75, 0.25, 0.8],
          [0.75, 0.3, 0.78],
          [-0.2, -0.55, 0.75],
          [0.35, -0.45, 0.7],
        ];
        for (const [ox, oy, rs] of blobs) {
          const x = tx + ox * cr + Math.sin(time * 0.9 + p.phase + ox) * 2;
          const y = ty + oy * cr;
          ctx.fillStyle = `hsla(${p.hue},${45 + 20 * day}%,${14 + 22 * day + 6 * p.bloom}%,0.95)`;
          ctx.beginPath();
          ctx.arc(x, y, cr * rs, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = `hsla(${p.hue},90%,65%,${0.2 * glowK})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, cr * 1.05, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        break;
      }
      case 'fern': {
        ctx.strokeStyle = `hsla(${p.hue},${50 + 30 * night}%,${22 + 24 * day}%,0.95)`;
        ctx.lineWidth = 1.6;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + k * h * 0.18, by - h * 0.7, tx + k * h * 0.3, ty + Math.abs(k) * h * 0.22);
          ctx.stroke();
        }
        if (night > 0.3) {
          ctx.fillStyle = `hsla(${p.hue},100%,70%,${0.6 * night * glowK})`;
          ctx.beginPath();
          ctx.arc(tx, ty, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'flower': {
        ctx.strokeStyle = lerpRgb([30, 70, 50], [70, 150, 80], day);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx, by - h * 0.6, tx, ty);
        ctx.stroke();
        const pr = 2.4 + h * 0.06;
        ctx.fillStyle = `hsla(${p.hue},85%,${55 + 15 * day}%,${0.75 + 0.25 * day})`;
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 + p.phase;
          ctx.beginPath();
          ctx.arc(tx + Math.cos(ang) * pr, ty + Math.sin(ang) * pr, pr * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath();
        ctx.arc(tx, ty, pr * 0.55, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bush': {
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = `hsla(${p.hue},${40 + 20 * day}%,${13 + 20 * day + k * 3}%,0.95)`;
          ctx.beginPath();
          ctx.arc(bx + (k - 1) * h * 0.45 + sway * h * 0.2, by - h * 0.45 - (k === 1 ? h * 0.15 : 0), h * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(255,90,140,${0.6 + 0.3 * night})`;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(bx + (k - 1.5) * h * 0.35, by - h * (0.55 + (k % 2) * 0.25), 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'kelp': {
        ctx.strokeStyle = `hsla(${p.hue},60%,${26 + 14 * day}%,0.8)`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        for (let k = 1; k <= 8; k++) {
          const u = k / 8;
          ctx.lineTo(bx + Math.sin(time * 1.4 + p.phase + u * 3) * 6 * u + p.bend * h * 0.3 * u, by - h * u);
        }
        ctx.stroke();
        break;
      }
      case 'coral': {
        ctx.strokeStyle = `hsla(${p.hue},80%,${55 + 10 * day}%,${0.7 + 0.25 * night})`;
        ctx.lineWidth = 2.4;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + k * h * 0.3, by - h * 0.5, bx + k * h * 0.5 + p.bend * 4, by - h * (0.8 + 0.2 * (k === 0 ? 1 : 0)));
          ctx.stroke();
        }
        break;
      }
    }
    ctx.restore();
    void dark;
  }

  private drawWorld(eco: Ecosystem, time: number) {
    const k = eco.worldIntensity();
    const kind = eco.world?.kind;
    if (!kind || k <= 0) return;
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    ctx.save();
    if (kind === 'cloud-bloom') {
      ctx.fillStyle = `rgba(255,140,215,${0.1 * k})`;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 46; i++) {
        const sp = 18 + (i % 5) * 9;
        const x = (i * 197.3 + Math.sin(time * 0.8 + i) * 30 + time * sp * 0.6) % (W + 40) - 20;
        const y = (i * 83.7 + time * sp) % (H + 40) - 20;
        ctx.fillStyle = i % 3 ? `rgba(255,190,235,${0.7 * k})` : `rgba(190,240,255,${0.7 * k})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2, 1.8, time * 2 + i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'solar-flare') {
      const sx = W * 0.82;
      const sy = H * 0.11;
      const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, Math.max(W, H) * 0.9);
      g.addColorStop(0, `rgba(255,220,140,${0.55 * k})`);
      g.addColorStop(0.35, `rgba(255,140,60,${0.22 * k})`);
      g.addColorStop(1, `rgba(255,90,40,${0.08 * k})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + time * 0.15;
        const len = Math.max(W, H) * (0.5 + 0.2 * Math.sin(time * 2 + i));
        ctx.strokeStyle = `rgba(255,190,90,${0.12 * k})`;
        ctx.lineWidth = 18 + 10 * Math.sin(time * 3 + i);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();
      }
    } else if (kind === 'night-chill') {
      ctx.fillStyle = `rgba(110,170,255,${0.18 * k})`;
      ctx.fillRect(0, 0, W, H);
      const fr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      fr.addColorStop(0, 'rgba(220,240,255,0)');
      fr.addColorStop(1, `rgba(220,240,255,${0.35 * k})`);
      ctx.fillStyle = fr;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(240,250,255,${0.85 * k})`;
      for (let i = 0; i < 70; i++) {
        const sp = 20 + (i % 4) * 10;
        const x = (i * 151.7 + Math.sin(time + i) * 20) % W;
        const y = (i * 67.3 + time * sp) % (H + 20) - 10;
        ctx.beginPath();
        ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawResource(r: Resource, time: number, night = 1) {
    const ctx = this.ctx;
    const fadeIn = Math.min(1, r.age / 0.8);
    const fadeOut = r.kind === 'cloud' ? 1 : Math.min(1, (r.life - r.age) / 3);
    const a = fadeIn * fadeOut;
    if (a <= 0) return;
    if (r.kind === 'cloud') {
      ctx.save();
      ctx.globalAlpha = 0.5 * a;
      const g = ctx.createRadialGradient(r.x, r.y, 2, r.x, r.y, r.r * 2.4);
      g.addColorStop(0, `hsla(${r.hue},80%,85%,0.6)`);
      g.addColorStop(1, `hsla(${r.hue},80%,70%,0)`);
      ctx.fillStyle = g;
      ctx.fillRect(r.x - r.r * 2.4, r.y - r.r * 2.4, r.r * 4.8, r.r * 4.8);
      ctx.globalAlpha = 0.75 * a;
      ctx.fillStyle = `hsla(${r.hue},70%,92%,0.85)`;
      const bob = Math.sin(r.phase * 0.7) * 1.5;
      ctx.beginPath();
      ctx.arc(r.x - r.r * 0.6, r.y + bob + 2, r.r * 0.55, 0, Math.PI * 2);
      ctx.arc(r.x, r.y + bob - 2, r.r * 0.75, 0, Math.PI * 2);
      ctx.arc(r.x + r.r * 0.7, r.y + bob + 1, r.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (r.kind === 'flora') {
      const pulse = 0.7 + 0.3 * Math.sin(time * 3 + r.phase * 2);
      const g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.r * 3.2);
      g.addColorStop(0, `hsla(${r.hue},95%,72%,${(0.45 + 0.45 * night) * a * pulse})`);
      g.addColorStop(1, `hsla(${r.hue},95%,60%,0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `hsla(${r.hue},100%,88%,${a})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `hsla(${r.hue},70%,55%,${0.6 * a})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawAgent(a: Agent, opts: RenderOpts, night = 1) {
    const ctx = this.ctx;
    const t = a.traits;
    const pop = Math.min(1, a.spawnT / 0.6);
    const stage = lifeStageOf(a);
    const grow = stage === 'hatchling' ? 0.6 + 0.4 * Math.min(1, a.age / (a.lifespan * 0.2)) : 1;
    const ease = (1 - Math.pow(1 - pop, 3)) * grow;
    if (a.state === 'hunt' && Math.hypot(a.vx, a.vy) > 20) {
      const g = ctx.createLinearGradient(a.x, a.y, a.x - a.vx * 0.35, a.y - a.vy * 0.35);
      g.addColorStop(0, 'rgba(255,120,110,0.45)');
      g.addColorStop(1, 'rgba(255,120,110,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = a.r * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - a.vx * 0.35, a.y - a.vy * 0.35);
      ctx.stroke();
    }
    if (stage === 'elder') {
      ctx.strokeStyle = `rgba(255,226,150,${0.35 + 0.15 * Math.sin(a.phase * 3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r * 1.7, 0, Math.PI * 2);
      ctx.stroke();
    }
    const flying = t.zone === 'sky' || t.bodyShape === 'moth' || t.bodyShape === 'jelly' || t.appendage === 'wings';
    const bob = flying ? Math.sin(a.phase * 2.5) * a.r * 0.18 : 0;
    const dim = opts.highlightSpecies && opts.highlightSpecies !== a.speciesId ? 0.35 : 1;
    const lowEnergy = a.energy < 22;
    ctx.save();
    ctx.translate(a.x, a.y + bob);
    ctx.scale(ease, ease);
    const moveTilt = t.bodyShape === 'serpent' ? 0 : Math.max(-0.25, Math.min(0.25, a.vy / 220));
    ctx.rotate(moveTilt * a.facing);
    drawCreature(ctx, t, {
      r: a.r,
      phase: a.phase,
      facing: a.facing,
      lookX: a.lookX,
      lookY: a.lookY,
      blink: a.blink,
      seed: hashString(a.speciesId),
      alpha: dim * (lowEnergy ? 0.7 + 0.3 * Math.sin(a.phase * 6) : 1),
      hue: a.hue,
      glow: 0.7 + 1.1 * night,
    });
    ctx.restore();

    // eat / love flashes
    if (a.eatFlash > 0) {
      ctx.strokeStyle = rgba(t.accentColor, a.eatFlash * 0.4);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y + bob, a.r * (1.3 + (1 - a.eatFlash) * 0.8), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (a.state === 'hunt') {
      ctx.fillStyle = 'rgba(255,90,90,0.9)';
      ctx.beginPath();
      ctx.arc(a.x, a.y - a.r - 8 + bob, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // fresh species labels stay visible a few seconds via effects; low-energy ring
    if (lowEnergy) {
      ctx.strokeStyle = 'rgba(255,110,110,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(a.x, a.y + bob, a.r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * a.energy) / 100);
      ctx.stroke();
    }
  }

  private drawSelection(a: Agent, time: number) {
    const ctx = this.ctx;
    const rr = a.r + 10 + Math.sin(time * 4) * 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = -time * 20;
    ctx.beginPath();
    ctx.arc(a.x, a.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // energy ring
    ctx.strokeStyle = rgba(a.traits.accentColor, 0.95);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(a.x, a.y, rr + 5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0, a.energy)) / 100);
    ctx.stroke();
    ctx.restore();
    this.drawNameTag(a, 1, rr + 12);
  }

  private drawNameTag(a: Agent, alpha: number, offset = a.r + 14) {
    const ctx = this.ctx;
    const label = a.generation > 1 ? `${a.name} · gen ${a.generation}` : a.name;
    offset = Math.max(offset, 16);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '600 12px var(--font-geist-sans), ui-sans-serif, system-ui';
    const w = ctx.measureText(label).width + 16;
    const x = a.x - w / 2;
    const y = a.y - offset - 22;
    ctx.fillStyle = 'rgba(10,12,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 20, 10);
    ctx.fill();
    ctx.strokeStyle = rgba(a.traits.primaryColor, 0.6);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f3f1ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, a.x, y + 10.5);
    ctx.restore();
  }

  private drawEffect(e: Effect) {
    const ctx = this.ctx;
    const p = e.t / e.life;
    const inv = 1 - p;
    switch (e.kind) {
      case 'wisp': {
        const x2 = e.x2 ?? e.x;
        const y2 = e.y2 ?? e.y;
        for (let i = 0; i < 5; i++) {
          const u = Math.min(1, p * 1.3 + i * 0.08);
          const x = e.x + (x2 - e.x) * u + Math.sin(u * 9 + i) * 4;
          const y = e.y + (y2 - e.y) * u;
          ctx.fillStyle = rgba(e.color, inv * 0.8);
          ctx.beginPath();
          ctx.arc(x, y, 2.4 * inv + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'bubbles': {
        ctx.strokeStyle = rgba(e.color, inv * 0.8);
        ctx.lineWidth = 1;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          ctx.arc(e.x + Math.sin(i * 2.3 + p * 6) * 10 + (i - 3) * 4, e.y - p * (40 + i * 8), 1.5 + (i % 3), 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case 'spotlight': {
        const a = Math.min(1, p * 6) * inv;
        const g = ctx.createLinearGradient(e.x, e.y - e.size * 3, e.x, e.y + e.size * 0.4);
        g.addColorStop(0, rgba(e.color, 0));
        g.addColorStop(1, rgba(e.color, 0.22 * a));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(e.x - e.size * 0.25, e.y - e.size * 3);
        ctx.lineTo(e.x + e.size * 0.25, e.y - e.size * 3);
        ctx.lineTo(e.x + e.size * 0.7, e.y + e.size * 0.4);
        ctx.lineTo(e.x - e.size * 0.7, e.y + e.size * 0.4);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'ripple': {
        ctx.strokeStyle = rgba(e.color, inv * 0.8);
        ctx.lineWidth = 2 + inv * 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size * (1 - Math.pow(1 - p, 3)), 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'sparkle': {
        const n = 8;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + e.x * 0.01;
          const d = e.size * (0.2 + p * 0.8);
          const x = e.x + Math.cos(ang) * d;
          const y = e.y + Math.sin(ang) * d;
          ctx.fillStyle = rgba(i % 2 ? e.color : e.color2 ?? e.color, inv);
          const s = 2.2 * inv + 0.6;
          ctx.beginPath();
          ctx.moveTo(x, y - s * 2);
          ctx.lineTo(x + s * 0.6, y);
          ctx.lineTo(x, y + s * 2);
          ctx.lineTo(x - s * 0.6, y);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'burst': {
        const n = 12;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2;
          const d = e.size * p;
          ctx.fillStyle = rgba(i % 2 ? e.color : e.color2 ?? e.color, inv * 0.9);
          ctx.beginPath();
          ctx.arc(e.x + Math.cos(ang) * d, e.y + Math.sin(ang) * d, 3 * inv + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'heart': {
        const y = e.y - p * 40;
        const s = e.size * (0.6 + Math.min(1, p * 4) * 0.6);
        ctx.save();
        ctx.translate(e.x, y);
        ctx.globalAlpha = inv;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.5, -s, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.5, -s, s, -s * 0.3, 0, s * 0.35);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'ghost': {
        if (!e.agent) break;
        const a = e.agent;
        ctx.save();
        ctx.translate(e.x, e.y - p * 36);
        ctx.globalAlpha = inv * 0.55;
        drawCreature(ctx, a.traits, {
          r: a.r * (1 + p * 0.2),
          phase: a.phase,
          facing: a.facing,
          lookX: 0,
          lookY: -1,
          blink: 1,
          seed: hashString(a.speciesId),
          aura: false,
        });
        ctx.restore();
        break;
      }
      case 'label': {
        if (!e.text) break;
        const a = p < 0.1 ? p / 0.1 : p > 0.75 ? (1 - p) / 0.25 : 1;
        const y = e.y - p * 14;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        ctx.font = `600 ${Math.round(14 * e.size)}px var(--font-geist-sans), ui-sans-serif, system-ui`;
        const text = e.size >= 1 ? `✦ ${e.text}` : e.text;
        const w = ctx.measureText(text).width + 20;
        ctx.fillStyle = 'rgba(10,12,32,0.7)';
        ctx.beginPath();
        ctx.roundRect(e.x - w / 2, y - 13, w, 26, 13);
        ctx.fill();
        ctx.strokeStyle = rgba(e.color, 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, e.x, y + 0.5);
        ctx.restore();
        break;
      }
    }
  }
}

/** Renders a single creature portrait into a small canvas (used by the inspector). */
export function renderPortrait(canvas: HTMLCanvasElement, t: CreatureTraits, phase: number, seed: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 120;
  const h = canvas.clientHeight || 120;
  if (canvas.width !== Math.round(w * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const bespoke = typeof (t as CreatureTraits & { customSvg?: string }).customSvg === 'string';
  const serp = t.bodyShape === 'serpent' && !bespoke;
  const r = Math.min(w, h) * (serp ? 0.16 : 0.24);
  ctx.save();
  ctx.translate(w / 2 + (serp ? r * 1.6 : 0), h / 2 + (t.bodyShape === 'crab' && !bespoke ? r * 0.2 : 0));
  drawCreature(ctx, t, {
    r,
    phase,
    facing: 1,
    lookX: Math.cos(phase * 0.7) * 0.6,
    lookY: Math.sin(phase * 0.5) * 0.4,
    blink: (phase % 4) < 0.12 ? 1 : 0,
    seed,
  });
  ctx.restore();
}
