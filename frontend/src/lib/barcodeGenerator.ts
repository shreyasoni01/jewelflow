import QRCode from 'qrcode';
import type { LabelFieldConfig, OrnamentLabelSettings } from '../types/erp';

export type OrnamentLabelLayout = 'jewellery-tag' | 'huid' | 'barcode' | 'both' | 'spec';
export type OrnamentLabelSize =
  | '81x12mm'
  | '50x12mm'
  | '18x12mm'
  | '16x15mm'
  | 'custom'
  | '50x25mm'
  | '58x40mm'
  | '75x15mm'
  | '80mm'
  | 'a4';

export const DEFAULT_BODY_WIDTH_MM = 54;
export const DEFAULT_BODY_HEIGHT_MM = 12;
export const DEFAULT_STRIP_LENGTH_MM = 27;
export const DEFAULT_STRIP_WIDTH_MM = 3;
export const DEFAULT_NO_ADHESIVE_TIP_MM = 5;
export const DEFAULT_TOTAL_WIDTH_MM = 81;
export const DEFAULT_CORNER_RADIUS_MM = 2.0;
export const DEFAULT_PRINT_MARGIN_MM = 0.7;
export const DEFAULT_PRINT_DENSITY = 100;
export const MIN_STRIP_LENGTH_MM = 10;
export const MAX_STRIP_LENGTH_MM = 80;
export const MIN_STRIP_WIDTH_MM = 1;
export const MAX_STRIP_WIDTH_MM = 8;
export const MIN_CORNER_RADIUS_MM = 0.5;
export const MAX_CORNER_RADIUS_MM = 4;
export const MIN_PRINT_MARGIN_MM = 0;
export const MAX_PRINT_MARGIN_MM = 3;
export const MIN_PRINT_DENSITY = 60;
export const MAX_PRINT_DENSITY = 140;

export const LABEL_REFERENCE_PALETTE = {
  steelBlue: '#1F6FA8',
  steelBlueLight: '#EEF5FB',
  crimsonRed: '#B91C1C',
  adhesiveGrey: '#C6CBD2',
  charcoal: '#1E2430',
  mutedText: '#475569',
  white: '#FFFFFF',
  dividerGrey: '#64748B',
} as const;

export const DEFAULT_LABEL_FIELDS: LabelFieldConfig[] = [
  { key: 'barcode', label: 'ID', enabled: true, displayOrder: 1 },
  { key: 'name', label: 'NAME', enabled: true, displayOrder: 2 },
  { key: 'purity', label: 'PURITY', enabled: true, displayOrder: 3 },
  { key: 'huid', label: 'HUID', enabled: true, displayOrder: 4 },
  { key: 'shop_name', label: 'SHOP', enabled: true, displayOrder: 5 },
  { key: 'gross_weight', label: 'G.W.', enabled: true, displayOrder: 6 },
  { key: 'net_weight', label: 'N.W.', enabled: true, displayOrder: 7 },
  { key: 'charge', label: 'L.', enabled: true, displayOrder: 8 },
  { key: 'size', label: 'SIZE', enabled: true, displayOrder: 9 },
];

export const PRIMARY_LABEL_SIZE_OPTIONS: ReadonlyArray<{
  sz: '81x12mm' | 'custom';
  label: string;
}> = [
  { sz: '81x12mm', label: 'Standard Size (81 × 12 mm)' },
  { sz: 'custom', label: 'Custom Size' },
];

export function computeAdhesiveStripSegments(stripLengthMm = DEFAULT_STRIP_LENGTH_MM): {
  adhesiveLengthMm: number;
  noAdhesiveTipMm: number;
} {
  const safeStrip = Math.max(MIN_STRIP_LENGTH_MM, Number(stripLengthMm) || DEFAULT_STRIP_LENGTH_MM);
  // Reference 81×12 mm tag: 27 mm strip = 22 mm grey adhesive zone + 5 mm white non-adhesive tip.
  const tipMm =
    Math.abs(safeStrip - DEFAULT_STRIP_LENGTH_MM) < 0.01
      ? DEFAULT_NO_ADHESIVE_TIP_MM
      : Math.round(Math.min(5, Math.max(2, safeStrip * (5 / 27))) * 10) / 10;
  const adhesiveMm = Math.round(Math.max(0, safeStrip - tipMm) * 10) / 10;
  return {
    adhesiveLengthMm: adhesiveMm,
    noAdhesiveTipMm: tipMm,
  };
}

export function formatShortOrnamentName(rawName: unknown, maxLen = 22): string {
  const cleaned = String(rawName || 'Ornament').trim().replace(/\s+/g, ' ');
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, Math.max(4, maxLen - 1)).trimEnd() + '…';
}

export function formatLabelPurity(ornament: Record<string, any> | null | undefined): string {
  if (!ornament) return '';
  const code = String(ornament.purity_code || '').trim().toUpperCase();
  const codeMap: Record<string, string> = {
    '24K': '999',
    '22K': '916',
    '20K': '833',
    '18K': '750',
    '14K': '585',
    '999S': '999',
    '925S': '925',
    '900S': '900',
    '950PT': '950',
  };
  if (code && codeMap[code]) return codeMap[code];
  const fineness = Number(ornament.fineness);
  if (Number.isFinite(fineness) && fineness > 0 && fineness <= 1) {
    return String(Math.round(fineness * 1000));
  }
  const nameMatch = String(ornament.purity_name || '').match(/\b(999|995|950|925|916|900|833|750|585)\b/);
  if (nameMatch?.[1]) return nameMatch[1];
  return code;
}

export function formatLabelItemType(ornament: Record<string, any>): string {
  const explicit = String(ornament.ornament_type || '').trim();
  const cat = String(ornament.category_name || '').trim();
  if (explicit) return explicit;
  if (/ring/i.test(cat)) return 'Ring';
  if (/chain/i.test(cat)) return 'Chain';
  return cat || 'Other';
}

export function shouldShowLabelSize(ornament: Record<string, any>): boolean {
  const rawSize = String(ornament.size || '').trim();
  return Boolean(rawSize && rawSize !== '-' && rawSize.toLowerCase() !== 'na' && rawSize.toLowerCase() !== 'n/a');
}

export function clampStripDimensionsMm(
  stripLengthMm?: number | null,
  stripWidthMm?: number | null,
  bodyHeightMm = 12
): { stripLengthMm: number; stripWidthMm: number } {
  const rawLen = Number(stripLengthMm ?? DEFAULT_STRIP_LENGTH_MM);
  const rawWid = Number(stripWidthMm ?? DEFAULT_STRIP_WIDTH_MM);
  const safeLen = Number.isFinite(rawLen)
    ? Math.max(MIN_STRIP_LENGTH_MM, Math.min(MAX_STRIP_LENGTH_MM, rawLen))
    : DEFAULT_STRIP_LENGTH_MM;
  const maxByBody = Math.max(MIN_STRIP_WIDTH_MM, Math.min(MAX_STRIP_WIDTH_MM, bodyHeightMm * 0.55));
  const safeWid = Number.isFinite(rawWid)
    ? Math.max(MIN_STRIP_WIDTH_MM, Math.min(maxByBody, rawWid))
    : Math.min(DEFAULT_STRIP_WIDTH_MM, maxByBody);
  return {
    stripLengthMm: Math.round(safeLen * 10) / 10,
    stripWidthMm: Math.round(safeWid * 10) / 10,
  };
}

export interface LoopTagGeometry {
  bodyWidth: number;
  bodyHeight: number;
  stripLength: number;
  stripWidth: number;
  totalWidth: number;
  cornerRadius: number;
  neckLength: number;
  neckHalfH: number;
  stripHalfH: number;
  tipRadius: number;
  centerY: number;
}

export function computeLoopTagGeometry(
  bodyWidth: number,
  bodyHeight: number,
  stripLength = DEFAULT_STRIP_LENGTH_MM,
  stripWidth = DEFAULT_STRIP_WIDTH_MM,
  cornerRadiusMm = DEFAULT_CORNER_RADIUS_MM
): LoopTagGeometry {
  const bw = Math.max(10, Number(bodyWidth) || DEFAULT_BODY_WIDTH_MM);
  const bh = Math.max(8, Number(bodyHeight) || DEFAULT_BODY_HEIGHT_MM);
  const clamped = clampStripDimensionsMm(stripLength, stripWidth, bh);
  const sl = clamped.stripLengthMm;
  const sw = clamped.stripWidthMm;
  const cy = bh / 2;
  const safeCrInput = Number.isFinite(Number(cornerRadiusMm))
    ? Math.max(MIN_CORNER_RADIUS_MM, Math.min(MAX_CORNER_RADIUS_MM, Number(cornerRadiusMm)))
    : DEFAULT_CORNER_RADIUS_MM;
  const cornerRadius = Math.min(bh * 0.25, bw * 0.12, safeCrInput);
  const stripHalfH = Math.min(sw / 2, bh * 0.28);
  const neckHalfH = Math.min(bh * 0.36, stripHalfH * 1.75);
  const neckLength = Math.min(sl * 0.22, Math.max(2.0, bh * 0.26));
  const tipRadius = Math.min(stripHalfH, sl * 0.25);
  return {
    bodyWidth: bw,
    bodyHeight: bh,
    stripLength: sl,
    stripWidth: sw,
    totalWidth: bw + sl,
    cornerRadius,
    neckLength,
    neckHalfH,
    stripHalfH,
    tipRadius,
    centerY: cy,
  };
}

/**
 * Generates ONE continuous closed SVG path representing a jewellery loop tag:
 * rounded-corner horizontal main body on the left (~2mm radius), smooth tapered neck at right-center,
 * and long narrow flexible rounded-tip extension strip extending horizontally to the right.
 * Coordinates are in SVG top-down space ([0..totalWidth] x [0..bodyHeight]).
 */
export function buildLoopTagSvgPath(
  bodyWidth: number,
  bodyHeight: number,
  stripLength = DEFAULT_STRIP_LENGTH_MM,
  stripWidth = DEFAULT_STRIP_WIDTH_MM,
  inset = 0,
  cornerRadiusMm = DEFAULT_CORNER_RADIUS_MM
): string {
  const g = computeLoopTagGeometry(bodyWidth, bodyHeight, stripLength, stripWidth, cornerRadiusMm);
  const x0 = inset;
  const y0 = inset;
  const xBody = g.bodyWidth;
  const yBot = g.bodyHeight - inset;
  const r = Math.max(0.2, g.cornerRadius - inset * 0.5);
  const cy = g.centerY;
  const nh = Math.max(0.6, g.neckHalfH - inset * 0.2);
  const sh = Math.max(0.4, g.stripHalfH - inset * 0.2);
  const neckEnd = xBody + g.neckLength;
  const tipEnd = g.totalWidth - inset;
  const tr = Math.min(sh, Math.max(0.3, g.tipRadius));
  const fmt = (n: number) => n.toFixed(3);

  return [
    // Start at top-left after corner arc
    `M ${fmt(x0 + r)} ${fmt(y0)}`,
    // Top edge to top-right corner of main body
    `L ${fmt(xBody - r)} ${fmt(y0)}`,
    `Q ${fmt(xBody)} ${fmt(y0)} ${fmt(xBody)} ${fmt(y0 + r)}`,
    // Right upper edge of main body down to upper neck start
    `L ${fmt(xBody)} ${fmt(Math.max(y0 + r, cy - nh))}`,
    // Smooth tapered upper neck into upper edge of thin right strip
    `C ${fmt(xBody + g.neckLength * 0.15)} ${fmt(cy - sh * 1.15)}, ${fmt(xBody + g.neckLength * 0.55)} ${fmt(cy - sh)}, ${fmt(neckEnd)} ${fmt(cy - sh)}`,
    // Upper edge of strip to rounded tip
    `L ${fmt(tipEnd - tr)} ${fmt(cy - sh)}`,
    // Semicircular rounded tip
    `A ${fmt(tr)} ${fmt(sh)} 0 0 1 ${fmt(tipEnd - tr)} ${fmt(cy + sh)}`,
    // Lower edge of strip back to lower neck end
    `L ${fmt(neckEnd)} ${fmt(cy + sh)}`,
    // Smooth tapered lower neck back into right edge of main body
    `C ${fmt(xBody + g.neckLength * 0.55)} ${fmt(cy + sh)}, ${fmt(xBody + g.neckLength * 0.15)} ${fmt(cy + sh * 1.15)}, ${fmt(xBody)} ${fmt(Math.min(yBot - r, cy + nh))}`,
    // Right lower edge of main body down to bottom-right corner
    `L ${fmt(xBody)} ${fmt(yBot - r)}`,
    `Q ${fmt(xBody)} ${fmt(yBot)} ${fmt(xBody - r)} ${fmt(yBot)}`,
    // Bottom edge to bottom-left corner
    `L ${fmt(x0 + r)} ${fmt(yBot)}`,
    `Q ${fmt(x0)} ${fmt(yBot)} ${fmt(x0)} ${fmt(yBot - r)}`,
    // Left edge back to top-left corner
    `L ${fmt(x0)} ${fmt(y0 + r)}`,
    `Q ${fmt(x0)} ${fmt(y0)} ${fmt(x0 + r)} ${fmt(y0)}`,
    'Z',
  ].join(' ');
}

export const LABEL_SETTINGS_STORAGE_KEY = 'jf_label_settings_v1';

export function resolveLabelDimensionsMm(
  size: OrnamentLabelSize,
  customWidthMm = DEFAULT_BODY_WIDTH_MM,
  customHeightMm = DEFAULT_BODY_HEIGHT_MM
): { widthMm: number; heightMm: number } {
  switch (size) {
    case '81x12mm':
      return { widthMm: 54, heightMm: 12 };
    case '50x12mm':
      return { widthMm: 50, heightMm: 12 };
    case '18x12mm':
      return { widthMm: 18, heightMm: 12 };
    case '16x15mm':
      return { widthMm: 16, heightMm: 15 };
    case 'custom': {
      const w = Math.max(10, Math.min(210, Number(customWidthMm) || DEFAULT_BODY_WIDTH_MM));
      const h = Math.max(8, Math.min(297, Number(customHeightMm) || DEFAULT_BODY_HEIGHT_MM));
      return { widthMm: Math.round(w * 10) / 10, heightMm: Math.round(h * 10) / 10 };
    }
    case '50x25mm':
      return { widthMm: 50, heightMm: 25 };
    case '58x40mm':
      return { widthMm: 58, heightMm: 40 };
    case '75x15mm':
      return { widthMm: 75, heightMm: 15 };
    case '80mm':
      return { widthMm: 80, heightMm: 50 };
    case 'a4':
    default:
      return { widthMm: 210, heightMm: 297 };
  }
}

export function loadCachedLabelSettings(): Partial<OrnamentLabelSettings> | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LABEL_SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<OrnamentLabelSettings>;
  } catch {
    return null;
  }
}

export function saveCachedLabelSettings(settings: Partial<OrnamentLabelSettings>) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LABEL_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Standard Code 128 pattern table (values 0..106)
 * Each entry has 6 bar/space widths (bar, space, bar, space, bar, space), summing to 11 modules;
 * Stop code (106) has 7 widths (bar, space, bar, space, bar, space, bar), summing to 13 modules.
 */
const CODE128_PATTERNS: number[][] = [
  [2, 1, 2, 2, 2, 2], [2, 2, 2, 1, 2, 2], [2, 2, 2, 2, 2, 1], [1, 2, 1, 2, 2, 3], [1, 2, 1, 3, 2, 2],
  [1, 3, 1, 2, 2, 2], [1, 2, 2, 2, 1, 3], [1, 2, 2, 3, 1, 2], [1, 3, 2, 2, 1, 2], [2, 2, 1, 2, 1, 3],
  [2, 2, 1, 3, 1, 2], [2, 3, 1, 2, 1, 2], [1, 1, 2, 2, 3, 2], [1, 2, 2, 1, 3, 2], [1, 2, 2, 2, 3, 1],
  [1, 1, 3, 2, 2, 2], [1, 2, 3, 1, 2, 2], [1, 2, 3, 2, 2, 1], [2, 2, 3, 2, 1, 1], [2, 2, 1, 1, 3, 2],
  [2, 2, 1, 2, 3, 1], [2, 1, 3, 2, 1, 2], [2, 2, 3, 1, 1, 2], [3, 1, 2, 1, 3, 1], [3, 1, 1, 2, 2, 2],
  [3, 2, 1, 1, 2, 2], [3, 2, 1, 2, 2, 1], [3, 1, 2, 2, 1, 2], [3, 2, 2, 1, 1, 2], [3, 2, 2, 2, 1, 1],
  [2, 1, 2, 1, 2, 3], [2, 1, 2, 3, 2, 1], [2, 3, 2, 1, 2, 1], [1, 1, 1, 3, 2, 3], [1, 3, 1, 1, 2, 3],
  [1, 3, 1, 3, 2, 1], [1, 1, 2, 3, 1, 3], [1, 3, 2, 1, 1, 3], [1, 3, 2, 3, 1, 1], [2, 1, 1, 3, 1, 3],
  [2, 3, 1, 1, 1, 3], [2, 3, 1, 3, 1, 1], [1, 1, 2, 1, 3, 3], [1, 1, 2, 3, 3, 1], [1, 3, 2, 1, 3, 1],
  [1, 1, 3, 1, 2, 3], [1, 1, 3, 3, 2, 1], [1, 3, 3, 1, 2, 1], [3, 1, 3, 1, 2, 1], [2, 1, 1, 3, 3, 1],
  [2, 3, 1, 1, 3, 1], [2, 1, 3, 1, 1, 3], [2, 1, 3, 3, 1, 1], [2, 1, 3, 1, 3, 1], [3, 1, 1, 1, 2, 3],
  [3, 1, 1, 3, 2, 1], [3, 3, 1, 1, 2, 1], [3, 1, 2, 1, 1, 3], [3, 1, 2, 3, 1, 1], [3, 3, 2, 1, 1, 1],
  [3, 1, 4, 1, 1, 1], [2, 2, 1, 4, 1, 1], [4, 3, 1, 1, 1, 1], [1, 1, 1, 2, 2, 4], [1, 1, 1, 4, 2, 2],
  [1, 2, 1, 1, 2, 4], [1, 2, 1, 4, 2, 1], [1, 4, 1, 1, 2, 2], [1, 4, 1, 2, 2, 1], [1, 1, 2, 2, 1, 4],
  [1, 1, 2, 4, 1, 2], [1, 2, 2, 1, 1, 4], [1, 2, 2, 4, 1, 1], [1, 4, 2, 1, 1, 2], [1, 4, 2, 2, 1, 1],
  [2, 4, 1, 2, 1, 1], [2, 2, 1, 1, 1, 4], [4, 1, 3, 1, 1, 1], [2, 4, 1, 1, 1, 2], [1, 3, 4, 1, 1, 1],
  [1, 1, 1, 2, 4, 2], [1, 2, 1, 1, 4, 2], [1, 2, 1, 2, 4, 1], [1, 1, 4, 2, 1, 2], [1, 2, 4, 1, 1, 2],
  [1, 2, 4, 2, 1, 1], [4, 1, 1, 2, 1, 2], [4, 2, 1, 1, 1, 2], [4, 2, 1, 2, 1, 1], [2, 1, 2, 1, 4, 1],
  [2, 1, 4, 1, 2, 1], [4, 1, 2, 1, 2, 1], [1, 1, 1, 1, 4, 3], [1, 1, 1, 3, 4, 1], [1, 3, 1, 1, 4, 1],
  [1, 1, 4, 1, 1, 3], [1, 1, 4, 3, 1, 1], [4, 1, 1, 1, 1, 3], [4, 1, 1, 3, 1, 1], [1, 1, 3, 1, 4, 1],
  [1, 1, 4, 1, 3, 1], [3, 1, 1, 1, 4, 1], [4, 1, 1, 1, 3, 1], [2, 1, 1, 4, 1, 2], [2, 1, 1, 2, 1, 4],
  [2, 1, 1, 2, 3, 2], [2, 3, 3, 1, 1, 1, 2],
];

const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const CODE_C = 99;
const STOP_CODE = 106;

function normalizeCode128Text(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^\x20-\x7E]/g, '');
  return cleaned || '000000';
}

export interface Code128Encoding {
  text: string;
  bars: Array<{ xModule: number; wModule: number }>;
  totalModules: number;
}

/**
 * Encodes ASCII strings cleanly using optimal Code 128 Subset B/C switching
 * so numeric ornament barcodes stay compact and ultra-scannable.
 */
export function encodeCode128(rawValue: string): Code128Encoding {
  const text = normalizeCode128Text(rawValue);
  const codes: number[] = [];

  const isDigitsAt = (idx: number, minLen: number) => {
    if (idx + minLen > text.length) return false;
    for (let k = 0; k < minLen; k++) {
      const ch = text.charCodeAt(idx + k);
      if (ch < 48 || ch > 57) return false;
    }
    return true;
  };

  let i = 0;
  let mode: 'B' | 'C' = isDigitsAt(0, 4) || (text.length >= 2 && text.length % 2 === 0 && isDigitsAt(0, text.length)) ? 'C' : 'B';
  codes.push(mode === 'C' ? START_C : START_B);

  while (i < text.length) {
    if (mode === 'C') {
      if (isDigitsAt(i, 2)) {
        codes.push(Number(text.slice(i, i + 2)));
        i += 2;
      } else {
        codes.push(CODE_B);
        mode = 'B';
      }
    } else {
      if (isDigitsAt(i, 4)) {
        codes.push(CODE_C);
        mode = 'C';
      } else {
        const ch = text.charCodeAt(i);
        const val = Math.max(0, Math.min(94, ch - 32));
        codes.push(val);
        i += 1;
      }
    }
  }

  let checksum = codes[0];
  for (let idx = 1; idx < codes.length; idx++) {
    checksum += codes[idx] * idx;
  }
  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const bars: Array<{ xModule: number; wModule: number }> = [];
  let cursor = 0;
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let p = 0; p < pattern.length; p++) {
      const w = pattern[p];
      if (p % 2 === 0) {
        bars.push({ xModule: cursor, wModule: w });
      }
      cursor += w;
    }
  }

  return { text, bars, totalModules: cursor };
}

export function buildCode128SvgMarkup(
  rawValue: string,
  opts?: { heightPx?: number; quietZoneModules?: number; foreground?: string }
): string {
  const { bars, totalModules } = encodeCode128(rawValue);
  const quiet = opts?.quietZoneModules ?? 8;
  const vbWidth = totalModules + quiet * 2;
  const h = opts?.heightPx ?? 48;
  const fill = opts?.foreground ?? '#12141A';
  const rects = bars
    .map((b) => `<rect x="${b.xModule + quiet}" y="0" width="${b.wModule}" height="${h}" fill="${fill}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbWidth} ${h}" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="${vbWidth}" height="${h}" fill="#FFFFFF"/>${rects}</svg>`;
}

export function buildQrMatrix(payload: string): { size: number; isDark: (r: number, c: number) => boolean } {
  const qr = QRCode.create(String(payload || 'JEWELFLOW'), { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  return {
    size,
    isDark: (r: number, c: number) => Boolean(data[r * size + c]),
  };
}

/**
 * Generates crisp single-path SVG data for a QR code inside [x..x+size] x [y..y+size]
 * with a clean white quiet zone on all four sides (default 2 modules).
 */
export function buildQrSvgPathData(
  payload: string,
  x: number,
  y: number,
  size: number,
  quietModules = 2
): { path: string; moduleCount: number; cellSize: number; moduleSizeMm: number } {
  const qr = buildQrMatrix(payload);
  const quiet = Math.max(1, quietModules);
  const totalModules = qr.size + quiet * 2;
  const cell = size / Math.max(1, totalModules);
  const bleed = cell * 0.04; // tiny sub-pixel overlap to prevent white hairline seams
  const parts: string[] = [];
  for (let r = 0; r < qr.size; r += 1) {
    let runStart = -1;
    for (let c = 0; c <= qr.size; c += 1) {
      const dark = c < qr.size && qr.isDark(r, c);
      if (dark && runStart === -1) {
        runStart = c;
      } else if (!dark && runStart !== -1) {
        const rx = x + (runStart + quiet) * cell;
        const ry = y + (r + quiet) * cell;
        const rw = (c - runStart) * cell + bleed;
        const rh = cell + bleed;
        parts.push(`M${rx.toFixed(3)} ${ry.toFixed(3)}h${rw.toFixed(3)}v${rh.toFixed(3)}h-${rw.toFixed(3)}Z`);
        runStart = -1;
      }
    }
  }
  return {
    path: parts.join(''),
    moduleCount: totalModules,
    cellSize: cell,
    moduleSizeMm: cell,
  };
}

export async function generateQrDataUrl(payload: string, width = 220): Promise<string> {
  return QRCode.toDataURL(String(payload || 'JEWELFLOW'), {
    errorCorrectionLevel: 'M',
    width,
    margin: 2,
    color: { dark: '#111827', light: '#FFFFFF' },
  });
}

/**
 * Returns the compact permanent opaque identifier encoded in ornament label QR codes.
 * Never encodes customer PII, Aadhaar, PAN, passwords, or external URLs.
 */
export function buildOrnamentLabelQrPayload(ornament: Record<string, any> | null | undefined): string {
  if (!ornament) return 'JF-UNKNOWN';
  const qrToken = String(ornament.qr_token || ornament.qrToken || '').trim().toUpperCase();
  if (qrToken) return qrToken;
  const fallbackCode = String(ornament.barcode || ornament.ornament_code || ornament.sku || '').trim();
  return fallbackCode || 'JF-UNKNOWN';
}

export function hasVerifiedHuid(ornament: Record<string, any> | null | undefined): boolean {
  if (!ornament) return false;
  const raw = String(ornament.huid || '').trim();
  return Boolean(raw && raw.toLowerCase() !== 'pending');
}

/**
 * Normalizes scanned camera/HID payloads back to the lookup qr_token/barcode/HUID/SKU/ornament_code.
 * Handles:
 *  - Permanent opaque QR token: "JF-A1B2C3D4E5"
 *  - Deep-link URL query parameter: "https://host/?qr=JF-A1B2C3D4E5" (never redirects externally)
 *  - Plain codes: "001", "ORN-2026-001", "XXXXXX"
 *  - JewelFlow structured QR: "JEWELFLOW:ORN:001:HUID:XXXXXX:22K:12.500"
 *  - JSON payloads: {"qr_token":"...", "barcode":"...", "ornament_code":"...", "huid":"..."}
 */
export function extractLookupCodeFromScan(rawScan: string): string {
  const trimmed = String(rawScan || '').trim();
  if (!trimmed) return '';

  // Safely extract ?qr= token without ever redirecting to an external host
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?qr=') || trimmed.includes('&qr=')) {
    try {
      const parsedUrl = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('?') ? `https://local.invalid/${trimmed}` : `https://local.invalid/?${trimmed}`);
      const qrParam = parsedUrl.searchParams.get('qr') || parsedUrl.searchParams.get('code');
      if (qrParam && /^[A-Za-z0-9_-]{3,40}$/.test(qrParam.trim())) {
        return qrParam.trim().toUpperCase();
      }
    } catch {
      // Fall through to plain parsing
    }
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate =
        parsed.qr_token || parsed.qrToken || parsed.barcode || parsed.ornament_code || parsed.sku || parsed.huid || parsed.code;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    } catch {
      // Fall through to structured / raw string parsing
    }
  }

  if (trimmed.toUpperCase().startsWith('JEWELFLOW:ORN:')) {
    const parts = trimmed.split(':');
    if (parts[2] && parts[2].trim()) {
      return parts[2].trim();
    }
  }

  const pipeHuid = trimmed.match(/HUID[:=]([A-Za-z0-9]{4,12})/i);
  if (pipeHuid?.[1]) {
    return pipeHuid[1].trim().toUpperCase();
  }

  const barPrefix = trimmed.match(/BARCODE[:=\s]+([A-Za-z0-9-]{3,24})/i);
  if (barPrefix?.[1]) {
    return barPrefix[1].trim();
  }

  return trimmed;
}

export interface LoopTagVectorLayout {
  totalWidth: number;
  bodyWidth: number;
  bodyHeight: number;
  splitX: number;
  topAccentH: number;
  tintBandH: number;
  bottomAccentH: number;
  foldY1: number;
  foldY2: number;
  left: {
    x: number;
    maxW: number;
    qr: { x: number; y: number; size: number };
    reticle: { x: number; y: number; size: number };
    idX: number;
    idY: number;
    idFont: number;
    purityBadge: { x: number; y: number; w: number; h: number; rx: number; textX: number; textY: number; font: number };
    nameY: number;
    nameFont: number;
    huidY: number;
    huidFont: number;
  };
  right: {
    x: number;
    maxW: number;
    centerX: number;
    lineYs: number[];
    shopFont: number;
    detailFont: number;
  };
  strip: {
    x: number;
    adhesiveW: number;
    tipDividerX: number;
    y: number;
    h: number;
  };
}

/**
 * Shared mm coordinate specification for the coloured two-section jewellery loop tag
 * (default 81×12 mm = 54×12 mm body split 27+27 mm + 27×3 mm tail with 22 mm grey adhesive
 * zone + 5 mm white non-adhesive tip). Left panel houses a high-contrast square QR code
 * (9.4×9.4 mm on standard tag) strictly separated from ID/purity/name/HUID text.
 */
export function computeLoopTagVectorLayout(
  bodyWidthMm: number,
  bodyHeightMm: number,
  stripLengthMm = DEFAULT_STRIP_LENGTH_MM,
  stripWidthMm = DEFAULT_STRIP_WIDTH_MM,
  printMarginMm = DEFAULT_PRINT_MARGIN_MM,
  purityText = '916',
  rightLineCount = 5
): LoopTagVectorLayout {
  const bw = Math.max(10, Number(bodyWidthMm) || DEFAULT_BODY_WIDTH_MM);
  const bh = Math.max(8, Number(bodyHeightMm) || DEFAULT_BODY_HEIGHT_MM);
  const clamped = clampStripDimensionsMm(stripLengthMm, stripWidthMm, bh);
  const { adhesiveLengthMm } = computeAdhesiveStripSegments(clamped.stripLengthMm);

  const safePad = Math.max(
    0.35,
    Math.min(Math.min(bw, bh) * 0.095, Number.isFinite(printMarginMm) ? printMarginMm : DEFAULT_PRINT_MARGIN_MM)
  );
  const splitX = bw / 2;
  const topAccentH = Math.max(0.38, bh * 0.044);
  const tintBandH = Math.max(1.6, bh * 0.23);
  const bottomAccentH = Math.max(0.38, bh * 0.044);
  const innerTop = Math.max(topAccentH + 0.35, safePad);
  const innerBottom = Math.min(bh - bottomAccentH - 0.35, bh - safePad);
  const innerH = Math.max(4, innerBottom - innerTop);

  // Uniform scaling factor relative to 54×12 mm standard body
  const sH = bh / DEFAULT_BODY_HEIGHT_MM;
  const sW = bw / DEFAULT_BODY_WIDTH_MM;
  const scale = Math.max(0.42, Math.min(2.6, Math.min(sW, sH)));

  // Left half (0..splitX): square scannable QR on left + non-overlapping detail column on right
  const qrMarginLeft = Math.max(0.45, Math.min(1.6, 0.85 * scale));
  const rightGapFromFold = Math.max(0.5, Math.min(1.3, 0.85 * scale));
  const availableVertForQr = Math.max(4, bh - topAccentH - bottomAccentH - 1.54 * scale);
  const maxQrByWidth = Math.max(4, splitX * 0.39);
  const qrSize = Math.round(Math.min(availableVertForQr, maxQrByWidth, 9.4 * Math.max(1, sH)) * 100) / 100;
  const qrX = qrMarginLeft;
  const qrY = Math.round(((bh - qrSize) / 2) * 1000) / 1000;
  const qrTextGap = Math.max(0.55, Math.min(1.4, 0.85 * scale));

  const leftX = Math.round((qrX + qrSize + qrTextGap) * 1000) / 1000;
  const leftMaxW = Math.max(4, Math.round((splitX - rightGapFromFold - leftX) * 1000) / 1000);

  const reticleSize = Math.max(1.0, Math.min(2.0, 1.45 * scale));
  const row1CenterY = innerTop + innerH * 0.21;
  const idFont = Math.max(1.05, Math.min(2.9, 1.68 * scale));
  const purityLen = Math.max(2, String(purityText || '').trim().length);
  const purityFont = Math.max(0.95, Math.min(2.3, 1.48 * scale));
  const badgeH = Math.max(1.4, Math.min(innerH * 0.28, purityFont * 1.38));
  const badgeW = Math.min(leftMaxW * 0.44, Math.max(3.4 * scale, purityLen * purityFont * 0.66 + 1.3 * scale));
  const badgeX = splitX - rightGapFromFold - badgeW;
  const badgeY = row1CenterY - badgeH / 2;

  const nameFont = Math.max(1.1, Math.min(3.1, 1.88 * scale));
  const nameY = innerTop + innerH * 0.59;

  const huidFont = Math.max(0.95, Math.min(2.4, 1.46 * scale));
  const huidY = innerTop + innerH * 0.90;

  // Right half (splitX..bw)
  const rPad = Math.max(0.55, Math.min(1.8, safePad + 0.45 * scale));
  const rStart = splitX + rightGapFromFold;
  const rEnd = bw - rPad;
  const rMaxW = Math.max(4, rEnd - rStart);
  const rCenterX = (rStart + rEnd) / 2;
  const count = Math.max(1, rightLineCount);
  const step = innerH / count;
  const lineYs: number[] = [];
  for (let i = 0; i < count; i++) {
    lineYs.push(Math.round((innerTop + step * (i + 0.72)) * 1000) / 1000);
  }
  const shopFont = Math.max(1.1, Math.min(2.8, Math.min(step * 0.88, 1.92 * scale)));
  const detailFont = Math.max(0.95, Math.min(2.4, Math.min(step * 0.78, 1.56 * scale)));

  // Tail strip
  const stripSafeH = Math.max(1.0, Math.min(clamped.stripWidthMm - 0.3, bh * 0.28));
  const stripY = bh / 2 - stripSafeH / 2;

  return {
    totalWidth: bw + clamped.stripLengthMm,
    bodyWidth: bw,
    bodyHeight: bh,
    splitX,
    topAccentH,
    tintBandH,
    bottomAccentH,
    foldY1: topAccentH + 0.25,
    foldY2: bh - bottomAccentH - 0.25,
    left: {
      x: leftX,
      maxW: leftMaxW,
      qr: { x: qrX, y: qrY, size: qrSize },
      reticle: { x: leftX, y: row1CenterY - reticleSize / 2, size: reticleSize },
      idX: leftX,
      idY: row1CenterY + idFont * 0.34,
      idFont,
      purityBadge: {
        x: badgeX,
        y: badgeY,
        w: badgeW,
        h: badgeH,
        rx: Math.min(0.55, badgeH * 0.25),
        textX: badgeX + badgeW / 2,
        textY: badgeY + badgeH * 0.5 + purityFont * 0.34,
        font: purityFont,
      },
      nameY,
      nameFont,
      huidY,
      huidFont,
    },
    right: {
      x: rStart + 0.3 * scale,
      maxW: Math.max(3, rMaxW - 0.3 * scale),
      centerX: rCenterX,
      lineYs,
      shopFont,
      detailFont,
    },
    strip: {
      x: bw,
      adhesiveW: adhesiveLengthMm,
      tipDividerX: bw + adhesiveLengthMm,
      y: stripY,
      h: stripSafeH,
    },
  };
}

