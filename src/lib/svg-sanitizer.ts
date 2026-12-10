const MAX_SVG_LENGTH = 4500;

const ALLOWED_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'polygon',
  'polyline',
  'line',
  'defs',
  'radialgradient',
  'lineargradient',
  'stop',
]);

const CANONICAL_TAG_NAME: Record<string, string> = {
  svg: 'svg',
  g: 'g',
  path: 'path',
  circle: 'circle',
  ellipse: 'ellipse',
  rect: 'rect',
  polygon: 'polygon',
  polyline: 'polyline',
  line: 'line',
  defs: 'defs',
  radialgradient: 'radialGradient',
  lineargradient: 'linearGradient',
  stop: 'stop',
};

const ALLOWED_ATTRS = new Set([
  'viewbox',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'width',
  'height',
  'points',
  'x1',
  'y1',
  'x2',
  'y2',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'transform',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
]);

const CANONICAL_ATTR_NAME: Record<string, string> = {
  viewbox: 'viewBox',
  d: 'd',
  cx: 'cx',
  cy: 'cy',
  r: 'r',
  rx: 'rx',
  ry: 'ry',
  x: 'x',
  y: 'y',
  width: 'width',
  height: 'height',
  points: 'points',
  x1: 'x1',
  y1: 'y1',
  x2: 'x2',
  y2: 'y2',
  fill: 'fill',
  stroke: 'stroke',
  'stroke-width': 'stroke-width',
  'stroke-linecap': 'stroke-linecap',
  'stroke-linejoin': 'stroke-linejoin',
  opacity: 'opacity',
  'fill-opacity': 'fill-opacity',
  'stroke-opacity': 'stroke-opacity',
  transform: 'transform',
  id: 'id',
  offset: 'offset',
  'stop-color': 'stop-color',
  'stop-opacity': 'stop-opacity',
};

const DRAWING_PRIMITIVE_RE = /<(path|circle|ellipse|rect|polygon|polyline|line)\b/i;

function isSafeAttrValue(attrLower: string, rawVal: string): boolean {
  const val = rawVal.trim();
  if (!val || val.length > 1500) return false;

  const lower = val.toLowerCase();
  if (
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    lower.includes('data:') ||
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('//') ||
    lower.includes('expression(') ||
    lower.includes('@import') ||
    lower.includes('<') ||
    lower.includes('>')
  ) {
    return false;
  }

  // Only allow url(#localId) inside fill/stroke
  if (lower.includes('url(')) {
    if (attrLower !== 'fill' && attrLower !== 'stroke') return false;
    return /^url\(\s*#[a-zA-Z0-9_-]{1,48}\s*\)$/.test(val);
  }

  if (attrLower === 'id') {
    return /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(val);
  }

  return true;
}

function sanitizeAttributes(attrSource: string, isRootSvg: boolean): string {
  const out: string[] = [];
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;

  while ((match = attrRe.exec(attrSource)) !== null) {
    const rawName = match[1];
    const attrLower = rawName.toLowerCase();
    const rawVal = match[2] ?? match[3] ?? '';

    if (attrLower.startsWith('on')) continue;
    if (!ALLOWED_ATTRS.has(attrLower)) continue;
    if (isRootSvg && (attrLower === 'viewbox' || attrLower === 'width' || attrLower === 'height')) {
      continue;
    }
    if (!isSafeAttrValue(attrLower, rawVal)) continue;

    const canonicalName = CANONICAL_ATTR_NAME[attrLower] ?? attrLower;
    const escaped = rawVal.replace(/"/g, '&quot;');
    out.push(`${canonicalName}="${escaped}"`);
  }

  return out.length > 0 ? ' ' + out.join(' ') : '';
}

/**
 * Strictly sanitizes an AI-generated vector SVG so it can be safely embedded
 * in a data:image/svg+xml URL and drawn onto Canvas 2D.
 * Returns undefined if the SVG is invalid, unsafe, or lacks vector shapes.
 */
export function sanitizeCreatureSvg(
  input: unknown,
  viewBox = '-50 -50 100 100'
): string | undefined {
  if (typeof input !== 'string') return undefined;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_SVG_LENGTH * 2) return undefined;

  // Reject outright if dangerous containers/directives appear
  if (
    /<(script|style|foreignobject|iframe|object|embed|image|use|a|audio|video|animate|set)\b/i.test(
      trimmed
    ) ||
    /<!(doctype|entity)/i.test(trimmed) ||
    /<\?xml/i.test(trimmed)
  ) {
    // Strip XML declaration/comments first? Safer to strip dangerous blocks or reject.
    // Let's reject script/foreignObject/entity outright; strip harmless comments/xml decl.
    if (
      /<(script|foreignobject|iframe|object|embed)\b/i.test(trimmed) ||
      /<!entity/i.test(trimmed)
    ) {
      return undefined;
    }
  }

  // Extract the <svg ...>...</svg> block
  const svgStart = trimmed.search(/<svg\b/i);
  const svgEnd = trimmed.toLowerCase().lastIndexOf('</svg>');
  if (svgStart === -1 || svgEnd === -1 || svgEnd <= svgStart) return undefined;

  const rawSvg = trimmed
    .slice(svgStart, svgEnd + 6)
    .replace(/<!--[\s\S]*?-->/g, '');

  // Tokenize tags and discard any text nodes or disallowed tags
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)(\/?)\s*>/g;
  const stack: string[] = [];
  const parts: string[] = [];
  let seenRoot = false;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(rawSvg)) !== null) {
    const isClosing = match[1] === '/';
    const rawTag = match[2].toLowerCase();
    const rawAttrs = match[3] ?? '';
    const isSelfClosing = match[4] === '/';

    if (!ALLOWED_TAGS.has(rawTag)) {
      return undefined;
    }

    const canonicalTag = CANONICAL_TAG_NAME[rawTag];

    if (isClosing) {
      const top = stack.pop();
      if (top !== canonicalTag) {
        return undefined;
      }
      parts.push(`</${canonicalTag}>`);
      continue;
    }

    if (rawTag === 'svg') {
      if (seenRoot) return undefined; // disallow nested <svg>
      seenRoot = true;
      const extraAttrs = sanitizeAttributes(rawAttrs, true);
      parts.push(
        `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="${viewBox}"${extraAttrs}>`
      );
      if (!isSelfClosing) {
        stack.push('svg');
      }
      continue;
    }

    if (!seenRoot) return undefined;

    const cleanAttrs = sanitizeAttributes(rawAttrs, false);
    if (isSelfClosing) {
      parts.push(`<${canonicalTag}${cleanAttrs}/>`);
    } else {
      parts.push(`<${canonicalTag}${cleanAttrs}>`);
      stack.push(canonicalTag);
    }
  }

  if (!seenRoot || stack.length !== 0) return undefined;

  const result = parts.join('');
  if (result.length > MAX_SVG_LENGTH || result.length < 70) return undefined;
  if (!DRAWING_PRIMITIVE_RE.test(result)) return undefined;

  return result;
}

export function sanitizeFloraSvg(input: unknown): string | undefined {
  return sanitizeCreatureSvg(input, '-50 -90 100 100');
}
