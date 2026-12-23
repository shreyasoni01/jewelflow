// Pure TypeScript %PDF-1.4 binary generator (Type1 Helvetica / Helvetica-Bold)
// Callable in both Browser & Node.js server exports.
// Features: A4 Portrait & Landscape, exact byte offsets, Page X of Y + timestamp footer on every page,
// automatic multi-page table pagination with repeated column headers, and full ERP document templates.

import { numberToIndianCurrencyWords } from './indianNumberWords';
import {
  BJ_LOGO_PDF_FLATE_HEX,
  BJ_LOGO_PDF_HEIGHT,
  BJ_LOGO_PDF_WIDTH,
} from './bjLogoPdfAsset';
import {
  buildOrnamentLabelQrPayload,
  buildQrMatrix,
  clampStripDimensionsMm,
  computeLoopTagGeometry,
  computeLoopTagVectorLayout,
  DEFAULT_BODY_HEIGHT_MM,
  DEFAULT_BODY_WIDTH_MM,
  DEFAULT_CORNER_RADIUS_MM,
  DEFAULT_LABEL_FIELDS,
  DEFAULT_PRINT_DENSITY,
  DEFAULT_PRINT_MARGIN_MM,
  DEFAULT_STRIP_LENGTH_MM,
  DEFAULT_STRIP_WIDTH_MM,
  encodeCode128,
  formatLabelPurity,
  formatShortOrnamentName,
  hasVerifiedHuid,
  MAX_CORNER_RADIUS_MM,
  MAX_PRINT_DENSITY,
  MAX_PRINT_MARGIN_MM,
  MIN_CORNER_RADIUS_MM,
  MIN_PRINT_DENSITY,
  MIN_PRINT_MARGIN_MM,
  OrnamentLabelLayout,
  OrnamentLabelSize,
  resolveLabelDimensionsMm,
} from './barcodeGenerator';
import type { LabelFieldConfig } from '../types/erp';

interface PdfLineOptions {
  text: string;
  x?: number;
  bold?: boolean;
  serif?: boolean;
  size?: number;
  align?: 'left' | 'right' | 'center';
  rightX?: number;
  centerX?: number;
  colorRgb?: [number, number, number];
}

export interface PdfReportColumn {
  key: string;
  header: string;
  align?: 'left' | 'right';
  widthWeight?: number;
  maxChars?: number;
  format?: (val: unknown, row: Record<string, any>) => string;
}

export interface PdfReportInput {
  company?: Record<string, any> | null;
  title: string;
  subtitle?: string;
  branchLabel?: string;
  filtersSummary?: string;
  orientation?: 'portrait' | 'landscape';
  kpis?: Array<{ label: string; value: string }>;
  columns: PdfReportColumn[];
  rows: Array<Record<string, any>>;
  totalsRow?: Record<string, string | number | null | undefined>;
  footerNote?: string;
  filename: string;
}

export interface PdfSlipInput {
  company?: Record<string, any> | null;
  docType: string;
  docNo: string;
  docDate?: string;
  status?: string;
  branchName?: string;
  partyTitle?: string;
  partyName?: string;
  partySub?: string;
  metaPairs?: Array<{ label: string; value: string }>;
  columns?: PdfReportColumn[];
  rows?: Array<Record<string, any>>;
  summaryRows?: Array<{ label: string; value: string; bold?: boolean }>;
  notes?: string;
  filename?: string;
}

function sanitizePdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/×/g, 'x')
    .replace(/–|—/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fmtRs(val: number | string | null | undefined): string {
  const num = Number(val || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${num < 0 ? '-' : ''}Rs.${formatted}`;
}

function approxTextWidth(text: string, size: number, bold = false): number {
  const factor = bold ? 0.55 : 0.51;
  return text.length * size * factor;
}

function formatGeneratedTimestamp(): string {
  const now = new Date();
  return now.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export class PdfDocBuilder {
  private pages: string[][] = [[]];
  private y = 800;
  public readonly pageWidth: number;
  public readonly pageHeight: number;
  public readonly margin: number;
  private footerLabel: string;
  private suppressFooter: boolean;
  private includeBjLogo = false;

  constructor(opts?: {
    landscape?: boolean;
    pageWidth?: number;
    pageHeight?: number;
    footerLabel?: string;
    margin?: number;
    suppressFooter?: boolean;
  }) {
    const landscape = Boolean(opts?.landscape);
    this.pageWidth = opts?.pageWidth ?? (landscape ? 841.89 : 595.28);
    this.pageHeight = opts?.pageHeight ?? (landscape ? 595.28 : 841.89);
    this.margin = opts?.margin ?? 36;
    this.y = this.pageHeight - this.margin;
    this.footerLabel = opts?.footerLabel || 'Bansi Jewellers ERP';
    this.suppressFooter = Boolean(opts?.suppressFooter);
  }

  private get currentPage(): string[] {
    return this.pages[this.pages.length - 1];
  }

  get usableWidth(): number {
    return this.pageWidth - this.margin * 2;
  }

  newPage() {
    this.pages.push([]);
    this.y = this.pageHeight - 42;
  }

  ensureSpace(neededPt: number): boolean {
    if (this.y - neededPt < 48) {
      this.newPage();
      return true;
    }
    return false;
  }

  getY(): number {
    return this.y;
  }

  advance(pt: number) {
    this.y -= pt;
  }

  drawRule(thickness = 0.6, gray = 0.82) {
    this.ensureSpace(10);
    this.currentPage.push(
      `q ${gray.toFixed(2)} G ${thickness.toFixed(2)} w ${this.margin} ${this.y.toFixed(2)} m ${(this.pageWidth - this.margin).toFixed(2)} ${this.y.toFixed(2)} l S Q`
    );
    this.y -= 8;
  }

  drawFillBand(heightPt: number, rgb: [number, number, number] = [0.97, 0.95, 0.91]) {
    this.ensureSpace(heightPt + 4);
    const bottom = this.y - heightPt + 4;
    this.currentPage.push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${this.margin} ${bottom.toFixed(2)} ${(this.pageWidth - this.margin * 2).toFixed(2)} ${heightPt.toFixed(2)} re f Q`
    );
  }

  pushRaw(cmd: string) {
    this.currentPage.push(cmd);
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness = 0.6,
    rgb: [number, number, number] = [0.84, 0.81, 0.76],
    dashed = false
  ) {
    const dashCmd = dashed ? '[2.5 2] 0 d ' : '';
    this.currentPage.push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${thickness.toFixed(2)} w ${dashCmd}${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`
    );
  }

  drawBox(x: number, bottomY: number, w: number, h: number, fillRgb: [number, number, number], strokeRgb?: [number, number, number], strokeW = 0.6) {
    const strokeCmd = strokeRgb
      ? `${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG ${strokeW.toFixed(2)} w ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`
      : `${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`;
    this.currentPage.push(
      `q ${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg ${strokeCmd} Q`
    );
  }

  /**
   * Draws ONE single continuous closed vector jewellery loop-tag silhouette in PDF bottom-up coordinates:
   * rounded horizontal main body on the left -> smooth tapered neck -> narrow extending right strip -> rounded tip.
   */
  drawLoopTagOutline(
    bodyW: number,
    bodyH: number,
    stripL: number,
    stripW: number,
    fillRgb: [number, number, number],
    strokeRgb: [number, number, number],
    strokeW = 0.45,
    cornerRadiusPt?: number
  ) {
    const inset = strokeW * 0.6;
    const x0 = inset;
    const y0 = inset;
    const xBody = bodyW;
    const yTop = bodyH - inset;
    const cy = bodyH / 2;
    const defaultCrPt = (DEFAULT_CORNER_RADIUS_MM * 72) / 25.4;
    const rawCrPt = cornerRadiusPt !== undefined && Number.isFinite(cornerRadiusPt) ? cornerRadiusPt : defaultCrPt;
    const r = Math.min(bodyH * 0.25, bodyW * 0.12, rawCrPt) - inset * 0.3;
    const cr = Math.max(0.4, r);
    const k = 0.55228475;
    const rk = cr * k;
    const stripHalfH = Math.min(Math.max(1.2, stripW / 2), bodyH * 0.28) - inset * 0.2;
    const sh = Math.max(0.8, stripHalfH);
    const nh = Math.min(bodyH * 0.36, sh * 1.75);
    const neckLen = Math.min(stripL * 0.22, Math.max(5.5, bodyH * 0.26));
    const neckEnd = xBody + neckLen;
    const tipEnd = bodyW + stripL - inset;
    const tr = Math.min(sh, stripL * 0.25);
    const tk = tr * k;
    const shk = sh * k;
    const f = (n: number) => n.toFixed(2);

    const cmds = [
      // Start at bottom-left edge after corner arc
      `${f(x0 + cr)} ${f(y0)} m`,
      // Bottom edge to bottom-right corner
      `${f(xBody - cr)} ${f(y0)} l`,
      `${f(xBody - cr + rk)} ${f(y0)} ${f(xBody)} ${f(y0 + cr - rk)} ${f(xBody)} ${f(y0 + cr)} c`,
      // Right lower wall of body up to lower neck
      `${f(xBody)} ${f(Math.max(y0 + cr, cy - nh))} l`,
      // Smooth tapered lower neck into lower strip edge
      `${f(xBody + neckLen * 0.15)} ${f(cy - sh * 1.15)} ${f(xBody + neckLen * 0.55)} ${f(cy - sh)} ${f(neckEnd)} ${f(cy - sh)} c`,
      // Lower strip edge to rounded tip
      `${f(tipEnd - tr)} ${f(cy - sh)} l`,
      // Semicircular rounded tip (lower -> tip -> upper)
      `${f(tipEnd - tr + tk)} ${f(cy - sh)} ${f(tipEnd)} ${f(cy - shk)} ${f(tipEnd)} ${f(cy)} c`,
      `${f(tipEnd)} ${f(cy + shk)} ${f(tipEnd - tr + tk)} ${f(cy + sh)} ${f(tipEnd - tr)} ${f(cy + sh)} c`,
      // Upper strip edge back to upper neck end
      `${f(neckEnd)} ${f(cy + sh)} l`,
      // Smooth tapered upper neck back into upper right wall of body
      `${f(xBody + neckLen * 0.55)} ${f(cy + sh)} ${f(xBody + neckLen * 0.15)} ${f(cy + sh * 1.15)} ${f(xBody)} ${f(Math.min(yTop - cr, cy + nh))} c`,
      // Right upper wall of body to top-right corner
      `${f(xBody)} ${f(yTop - cr)} l`,
      `${f(xBody)} ${f(yTop - cr + rk)} ${f(xBody - cr + rk)} ${f(yTop)} ${f(xBody - cr)} ${f(yTop)} c`,
      // Top edge to top-left corner
      `${f(x0 + cr)} ${f(yTop)} l`,
      `${f(x0 + cr - rk)} ${f(yTop)} ${f(x0)} ${f(yTop - cr + rk)} ${f(x0)} ${f(yTop - cr)} c`,
      // Left edge back to bottom-left corner
      `${f(x0)} ${f(y0 + cr)} l`,
      `${f(x0)} ${f(y0 + cr - rk)} ${f(x0 + cr - rk)} ${f(y0)} ${f(x0 + cr)} ${f(y0)} c`,
      'h',
    ].join(' ');

    this.currentPage.push(
      `q 1 J 1 j ${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg ${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG ${strokeW.toFixed(2)} w ${cmds} B Q`
    );
  }

  drawBjLogo(x: number, bottomY: number, sizePt: number) {
    this.includeBjLogo = true;
    this.drawBox(x, bottomY, sizePt, sizePt, [1, 1, 1], [0.788, 0.620, 0.298], 0.9);
    const pad = Math.max(1.5, sizePt * 0.06);
    const inner = Math.max(4, sizePt - pad * 2);
    const aspect = BJ_LOGO_PDF_WIDTH / BJ_LOGO_PDF_HEIGHT;
    const drawW = aspect >= 1 ? inner : inner * aspect;
    const drawH = aspect >= 1 ? inner / aspect : inner;
    const dx = x + (sizePt - drawW) / 2;
    const dy = bottomY + (sizePt - drawH) / 2;
    this.currentPage.push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${dx.toFixed(2)} ${dy.toFixed(2)} cm /ImBJ Do Q`);
  }

  drawVectorCode128(
    rawCode: string,
    x: number,
    bottomY: number,
    width: number,
    height: number,
    quietZoneModules = 8,
    inkRgb: [number, number, number] = [0.05, 0.05, 0.07]
  ) {
    const { bars, totalModules } = encodeCode128(rawCode);
    const quiet = Math.max(4, quietZoneModules);
    const totalWModules = totalModules + quiet * 2;
    const modW = width / Math.max(1, totalWModules);
    this.drawBox(x, bottomY, width, height, [1, 1, 1]);
    const rects = bars
      .map((b) => {
        const bx = x + (b.xModule + quiet) * modW;
        const bw = b.wModule * modW;
        return `${bx.toFixed(2)} ${bottomY.toFixed(2)} ${bw.toFixed(2)} ${height.toFixed(2)} re f`;
      })
      .join(' ');
    if (rects) {
      this.currentPage.push(
        `q ${inkRgb[0].toFixed(3)} ${inkRgb[1].toFixed(3)} ${inkRgb[2].toFixed(3)} rg ${rects} Q`
      );
    }
  }

  drawVectorQr(payload: string, x: number, bottomY: number, sizePt: number, quietModules = 2) {
    const qr = buildQrMatrix(payload);
    const quiet = Math.max(1, quietModules);
    const count = qr.size + quiet * 2;
    const cell = sizePt / Math.max(1, count);
    const bleed = Math.min(0.04, cell * 0.04);
    this.drawBox(x, bottomY, sizePt, sizePt, [1, 1, 1]);
    const rects: string[] = [];
    for (let r = 0; r < qr.size; r++) {
      let runStart = -1;
      for (let c = 0; c <= qr.size; c++) {
        const dark = c < qr.size && qr.isDark(r, c);
        if (dark && runStart === -1) {
          runStart = c;
        } else if (!dark && runStart !== -1) {
          const rx = x + (runStart + quiet) * cell;
          const ry = bottomY + (qr.size - 1 - r + quiet) * cell;
          const rw = (c - runStart) * cell + bleed;
          const rh = cell + bleed;
          rects.push(`${rx.toFixed(3)} ${ry.toFixed(3)} ${rw.toFixed(3)} ${rh.toFixed(3)} re f`);
          runStart = -1;
        }
      }
    }
    if (rects.length > 0) {
      this.currentPage.push(`q 0.067 0.094 0.153 rg ${rects.join(' ')} Q`);
    }
  }

  drawText(opts: PdfLineOptions & { serif?: boolean; align?: 'left' | 'right' | 'center'; centerX?: number }, yOverride?: number) {
    const clean = sanitizePdfText(opts.text);
    const size = opts.size ?? 9.5;
    const bold = Boolean(opts.bold);
    const font = opts.serif ? '/F3' : bold ? '/F2' : '/F1';
    const [r, g, b] = opts.colorRgb ?? [0.11, 0.1, 0.09];
    const targetY = yOverride ?? this.y;
    let x = opts.x ?? this.margin;
    if (opts.align === 'right') {
      const rx = opts.rightX ?? this.pageWidth - this.margin;
      x = Math.max(this.margin, rx - approxTextWidth(clean, size, bold));
    } else if (opts.align === 'center' && opts.centerX !== undefined) {
      x = Math.max(this.margin, opts.centerX - approxTextWidth(clean, size, bold) / 2);
    }
    this.currentPage.push(
      `BT ${font} ${size.toFixed(1)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(2)} ${targetY.toFixed(2)} Tm (${clean}) Tj ET`
    );
  }

  drawRow(
    cols: Array<{
      text: string;
      x?: number;
      bold?: boolean;
      size?: number;
      align?: 'left' | 'right';
      rightX?: number;
      maxChars?: number;
      colorRgb?: [number, number, number];
    }>,
    rowHeight = 14
  ) {
    this.ensureSpace(rowHeight + 4);
    for (const c of cols) {
      const raw = String(c.text ?? '');
      const txt = c.maxChars && raw.length > c.maxChars ? `${raw.slice(0, Math.max(1, c.maxChars - 2))}..` : raw;
      this.drawText({ ...c, text: txt }, this.y);
    }
    this.y -= rowHeight;
  }

  drawWrappedLine(text: string, size = 8.5, bold = false, maxChars = 95, colorRgb?: [number, number, number]) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (next.length > maxChars) {
        this.ensureSpace(12);
        this.drawText({ text: line, size, bold, colorRgb });
        this.y -= 11.5;
        line = w;
      } else {
        line = next;
      }
    }
    if (line) {
      this.ensureSpace(12);
      this.drawText({ text: line, size, bold, colorRgb });
      this.y -= 11.5;
    }
  }

  drawLetterhead(opts: {
    showName: string;
    docBadge: string;
    subline?: string;
  }) {
    const brandTitle = opts.showName.trim().toLowerCase() === 'bansi jewellers' ? 'BANSI JEWELLERS' : opts.showName;
    this.drawFillBand(44, [0.992, 0.988, 0.976]);
    const bandTop = this.y + 4;
    this.drawBjLogo(this.margin, bandTop - 36, 32);
    const textX = this.margin + 40;
    this.advance(13);
    this.drawText({ text: brandTitle, x: textX, serif: true, bold: true, size: 13.5, colorRgb: [0.071, 0.078, 0.102] });
    this.drawText({
      text: opts.docBadge,
      bold: true,
      size: 10.2,
      align: 'right',
      colorRgb: [0.561, 0.408, 0.141],
    });
    this.advance(14);
    if (opts.subline) {
      this.drawText({
        text: opts.subline,
        x: textX,
        size: 7.4,
        colorRgb: [0.341, 0.322, 0.290],
      });
    }
    this.advance(15);
    this.drawLine(this.margin, this.y + 3, this.pageWidth - this.margin, this.y + 3, 1.4, [0.714, 0.537, 0.220]);
    this.advance(10);
  }

  drawTable(opts: {
    columns: PdfReportColumn[];
    rows: Array<Record<string, any>>;
    totalsRow?: Record<string, string | number | null | undefined>;
    continuationTitle?: string;
    rowHeight?: number;
    fontSize?: number;
  }) {
    const { columns, rows, totalsRow, continuationTitle, rowHeight = 13.5, fontSize = 7.8 } = opts;
    if (columns.length === 0) return;

    const isDense = columns.length >= 12;
    const minWeight = isDense ? 0.3 : 0.5;
    const totalWeight = columns.reduce((s, c) => s + Math.max(minWeight, c.widthWeight ?? 1), 0);
    const pad = isDense ? 2 : 4;
    let cursorX = this.margin + 2;
    const computedCols = columns.map((c) => {
      const w = (Math.max(minWeight, c.widthWeight ?? 1) / totalWeight) * (this.usableWidth - 4);
      const startX = cursorX;
      const endX = cursorX + w;
      cursorX = endX;
      const approxChars = Math.max(isDense ? 3 : 6, Math.floor((w - pad * 2) / (fontSize * 0.52)));
      return {
        ...c,
        x: startX + pad,
        rightX: endX - pad,
        width: w,
        maxChars: c.maxChars ?? approxChars,
      };
    });

    const drawHeaderBand = (isContinuation: boolean) => {
      if (isContinuation && continuationTitle) {
        this.drawText(
          { text: `${continuationTitle} (continued)`, size: 8.5, bold: true, colorRgb: [0.45, 0.35, 0.15] },
          this.y
        );
        this.y -= 12;
      }
      this.drawFillBand(17, [0.95, 0.93, 0.87]);
      this.y -= 9;
      for (const col of computedCols) {
        const headerTxt = col.header.length > col.maxChars ? `${col.header.slice(0, col.maxChars - 1)}.` : col.header;
        this.drawText({
          text: headerTxt,
          x: col.x,
          rightX: col.rightX,
          align: col.align || 'left',
          bold: true,
          size: fontSize,
          colorRgb: [0.11, 0.1, 0.09],
        });
      }
      this.y -= 12;
    };

    if (this.ensureSpace(34)) {
      // already on fresh page
    }
    drawHeaderBand(false);

    if (rows.length === 0) {
      this.drawText({ text: 'No matching records in current filter.', size: 8.5, colorRgb: [0.45, 0.43, 0.4] });
      this.y -= 14;
    } else {
      rows.forEach((row, idx) => {
        if (this.y - (rowHeight + 4) < 48) {
          this.newPage();
          drawHeaderBand(true);
        }
        if (idx % 2 === 1) {
          const bandBottom = this.y - rowHeight + 9;
          this.currentPage.push(
            `q 0.985 0.980 0.968 rg ${this.margin} ${bandBottom.toFixed(2)} ${this.usableWidth.toFixed(2)} ${rowHeight.toFixed(2)} re f Q`
          );
        }
        for (const col of computedCols) {
          const raw = col.format ? col.format(row[col.key], row) : row[col.key];
          const str = raw === null || raw === undefined ? '-' : String(raw);
          const clipped = str.length > col.maxChars ? `${str.slice(0, Math.max(1, col.maxChars - 2))}..` : str;
          this.drawText(
            {
              text: clipped,
              x: col.x,
              rightX: col.rightX,
              align: col.align || 'left',
              size: fontSize,
              colorRgb: [0.14, 0.13, 0.12],
            },
            this.y
          );
        }
        this.y -= rowHeight;
      });
    }

    if (totalsRow) {
      if (this.y - 22 < 48) {
        this.newPage();
        drawHeaderBand(true);
      }
      this.drawFillBand(16, [0.96, 0.93, 0.85]);
      this.y -= 9;
      for (const col of computedCols) {
        const val = totalsRow[col.key];
        if (val !== undefined && val !== null && val !== '') {
          const str = String(val);
          const clipped = str.length > col.maxChars ? `${str.slice(0, Math.max(1, col.maxChars - 2))}..` : str;
          this.drawText(
            {
              text: clipped,
              x: col.x,
              rightX: col.rightX,
              align: col.align || 'left',
              bold: true,
              size: fontSize,
              colorRgb: [0.11, 0.1, 0.09],
            },
            this.y
          );
        }
      }
      this.y -= 14;
    }
  }

  buildBytes(): Uint8Array {
    // Stamp consistent company/timestamp + "Page X of Y" footer on EVERY page before serializing
    const totalPages = this.pages.length;
    const generatedAt = formatGeneratedTimestamp();
    const footerCommands = (pageIdx: number): string[] => {
      if (this.suppressFooter) return [];
      const leftText = sanitizePdfText(`${this.footerLabel} | Generated: ${generatedAt}`);
      const rightText = sanitizePdfText(`Page ${pageIdx + 1} of ${totalPages}`);
      const rightX = this.pageWidth - this.margin - approxTextWidth(rightText, 7.5, false);
      return [
        `q 0.84 G 0.50 w ${this.margin} 30.00 m ${(this.pageWidth - this.margin).toFixed(2)} 30.00 l S Q`,
        `BT /F1 7.5 Tf 0.420 0.400 0.370 rg 1 0 0 1 ${this.margin.toFixed(2)} 19.00 Tm (${leftText}) Tj ET`,
        `BT /F2 7.5 Tf 0.250 0.230 0.200 rg 1 0 0 1 ${rightX.toFixed(2)} 19.00 Tm (${rightText}) Tj ET`,
      ];
    };

    const objs: string[] = [];
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');

    const pageObjIds: number[] = [];
    const hasImg = this.includeBjLogo;
    const baseObjId = hasImg ? 7 : 6;
    for (let i = 0; i < totalPages; i++) {
      pageObjIds.push(baseObjId + i * 2);
    }
    objs.push(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>`);
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
    if (hasImg) {
      const imgStream = `${BJ_LOGO_PDF_FLATE_HEX}>`;
      objs.push(
        `<< /Type /XObject /Subtype /Image /Width ${BJ_LOGO_PDF_WIDTH} /Height ${BJ_LOGO_PDF_HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /FlateDecode] /Length ${imgStream.length} >>\nstream\n${imgStream}\nendstream`
      );
    }

    const xObjRes = hasImg ? ' /XObject << /ImBJ 6 0 R >>' : '';
    for (let i = 0; i < totalPages; i++) {
      const contentId = baseObjId + i * 2 + 1;
      const streamBody = [...this.pages[i], ...footerCommands(i)].join('\n');
      objs.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth.toFixed(2)} ${this.pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${xObjRes} >> /Contents ${contentId} 0 R >>`
      );
      objs.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`);
    }

    const headerBytes = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a];
    const stringChunks: string[] = [];
    const offsets: number[] = [0];
    let byteCursor = headerBytes.length;

    objs.forEach((body, idx) => {
      offsets.push(byteCursor);
      const entry = `${idx + 1} 0 obj\n${body}\nendobj\n`;
      stringChunks.push(entry);
      byteCursor += entry.length;
    });

    const xrefStart = byteCursor;
    stringChunks.push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= objs.length; i++) {
      stringChunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    stringChunks.push(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

    const tail = stringChunks.join('');
    const bytes = new Uint8Array(headerBytes.length + tail.length);
    bytes.set(headerBytes, 0);
    for (let i = 0; i < tail.length; i++) {
      bytes[headerBytes.length + i] = tail.charCodeAt(i) & 0xff;
    }
    return bytes;
  }
}

export function triggerPdfBlobDownload(bytes: Uint8Array, filename: string) {
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fmtPlainInr(val: unknown): string {
  const num = Number(val || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${num < 0 ? '-' : ''}${formatted}`;
}

function formatInvoiceDateLabel(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '-';
  const parsed = new Date(s.includes('T') ? s : `${s}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return s;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function resolveItemHsnCode(it: Record<string, any>): string {
  const raw = String(it.hsn_code || it.hsnCode || '').trim();
  if (raw) return raw;
  const metal = String(it.metal_name || '').toLowerCase();
  if (metal.includes('silver')) return '7114';
  return '7113';
}

function resolveItemHuid(it: Record<string, any>): string {
  return String(it.huid || it.ornament_huid || '').trim();
}

function clipText(val: unknown, maxChars: number): string {
  const s = String(val ?? '');
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 2))}..` : s;
}

function summarizeInvoicePaymentModes(
  payments: Array<Record<string, any>>,
  invoice: Record<string, any>
): string {
  const modes = Array.from(new Set(payments.map((p) => String(p.payment_mode || '').trim()).filter(Boolean)));
  if (Number(invoice.saving_adjustment || 0) > 0 && !modes.includes('Savings')) modes.push('Savings');
  if (Number(invoice.old_gold_adjustment || 0) > 0 && !modes.includes('Old Gold Exchange')) modes.push('Old Gold Exchange');
  if (Number(invoice.advance_adjustment || 0) > 0 && !modes.includes('Advance')) modes.push('Advance');
  if (modes.length > 0) return modes.join(', ');
  return Number(invoice.balance_amount || 0) > 0 ? 'Credit / Pending' : 'Cash';
}

export function buildInvoicePdfBytes(
  detail: {
    company?: Record<string, any> | null;
    invoice: Record<string, any>;
    items: Array<Record<string, any>>;
    payments?: Array<Record<string, any>>;
    oldGoldExchanges?: Array<Record<string, any>>;
    savingAdjustments?: Array<Record<string, any>>;
    isReprint?: boolean;
  },
  opts?: { orientation?: 'landscape' | 'portrait' }
): Uint8Array {
  const { company, invoice, items = [], payments = [], oldGoldExchanges = [], savingAdjustments = [] } = detail;
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const brandTitle = showName.trim().toLowerCase() === 'bansi jewellers' ? 'BANSI JEWELLERS' : showName;
  const isPortrait = opts?.orientation === 'portrait';
  const margin = isPortrait ? 14 : 16;
  const doc = new PdfDocBuilder({
    landscape: !isPortrait,
    margin,
    footerLabel: `${showName} | Tax Invoice ${invoice.invoice_no} (A4 ${isPortrait ? 'Portrait' : 'Landscape'})`,
  });
  const rightEdge = doc.pageWidth - margin;
  const usableW = doc.usableWidth;

  // Palette matching Showroom Design (white letterhead + warm gold & ivory accents)
  const INK: [number, number, number] = [0.071, 0.078, 0.102]; // #12141A
  const BODY: [number, number, number] = [0.239, 0.220, 0.188]; // #3D3830
  const MUTED: [number, number, number] = [0.341, 0.322, 0.290]; // #57524A
  const SOFT_MUTED: [number, number, number] = [0.408, 0.384, 0.349]; // #686259
  const GOLD: [number, number, number] = [0.714, 0.537, 0.220]; // #B68938
  const GOLD_DARK: [number, number, number] = [0.561, 0.408, 0.141]; // #8F6824
  const BORDER_OUTER: [number, number, number] = [0.847, 0.820, 0.773]; // #D8D1C5
  const BORDER_CELL: [number, number, number] = [0.902, 0.878, 0.831]; // #E6E0D4
  const HEADER_BG: [number, number, number] = [0.980, 0.961, 0.918]; // #FAF5EA
  const TOTAL_BG: [number, number, number] = [0.961, 0.937, 0.886]; // #F5EFE2
  const ZEBRA_BG: [number, number, number] = [0.988, 0.984, 0.973]; // #FCFBF8
  const CARD_BG: [number, number, number] = [0.980, 0.973, 0.957]; // #FAF8F4
  const EMERALD: [number, number, number] = [0.024, 0.471, 0.341]; // #067857
  const EMERALD_BG: [number, number, number] = [0.925, 0.992, 0.961]; // #ECFDF5
  const AMBER: [number, number, number] = [0.573, 0.251, 0.055]; // #92400E
  const AMBER_BG: [number, number, number] = [1.0, 0.984, 0.922]; // #FFFBEB

  // --- 1. WHITE SHOWROOM LETTERHEAD WITH ENLARGED BJ MONOGRAM LOGO ---
  const topY = doc.pageHeight - 18;
  const badgeSize = isPortrait ? 38 : 48;
  const badgeX = margin;
  const badgeBottom = topY - badgeSize;
  doc.drawBjLogo(badgeX, badgeBottom, badgeSize);

  const brandX = badgeX + badgeSize + 12;
  doc.drawText({ text: brandTitle, x: brandX, serif: true, bold: true, size: isPortrait ? 16.5 : 19.5, colorRgb: INK }, topY - 14);
  doc.drawText(
    { text: company?.address || 'Old Chandi Bazar, Jamnagar 3610001', x: brandX, size: isPortrait ? 8.0 : 8.8, colorRgb: MUTED },
    topY - 26
  );
  doc.drawText(
    {
      text: `Phone: ${company?.phone || invoice.branch_phone || '+91 97120 50447, +91 98252 43727'} - Email: ${company?.email || 'bansijewellers4@gmail.com'}`,
      x: brandX,
      size: isPortrait ? 7.8 : 8.6,
      colorRgb: MUTED,
    },
    topY - 36.5
  );
  doc.drawText(
    {
      text: `GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} - HM License No.: ${company?.hm_license_no || '799027908'}`,
      x: brandX,
      bold: true,
      size: isPortrait ? 7.8 : 8.6,
      colorRgb: INK,
    },
    topY - 47
  );

  // Right header: TAX INVOICE + Reprint badge + Invoice No / Date / Branch
  const reprintCount = Number(invoice.reprint_count || 0);
  if (reprintCount > 0) {
    const tagTxt = `REPRINT #${reprintCount}`;
    const tagW = approxTextWidth(tagTxt, 7.4, true) + 12;
    const tagX = rightEdge - tagW;
    doc.drawBox(tagX, topY - 15.5, tagW, 13.5, AMBER_BG, [0.96, 0.62, 0.04], 0.75);
    doc.drawText({ text: tagTxt, align: 'center', centerX: tagX + tagW / 2, bold: true, size: 7.4, colorRgb: AMBER }, topY - 11.5);
    doc.drawText({ text: 'TAX INVOICE', align: 'right', rightX: tagX - 8, bold: true, size: isPortrait ? 11.2 : 13.0, colorRgb: GOLD_DARK }, topY - 13);
  } else {
    doc.drawText({ text: 'TAX INVOICE', align: 'right', rightX: rightEdge, bold: true, size: isPortrait ? 11.2 : 13.0, colorRgb: GOLD_DARK }, topY - 13);
  }
  doc.drawText({ text: String(invoice.invoice_no || '-'), align: 'right', rightX: rightEdge, bold: true, size: isPortrait ? 10.6 : 12.2, colorRgb: INK }, topY - 26);
  const formattedDate = formatInvoiceDateLabel(invoice.invoice_date);
  doc.drawText(
    { text: `Date: ${formattedDate}${invoice.invoice_time ? ` ${invoice.invoice_time}` : ''}`, align: 'right', rightX: rightEdge, size: isPortrait ? 8.0 : 8.8, colorRgb: MUTED },
    topY - 36.5
  );
  doc.drawText(
    { text: `Branch: ${invoice.branch_name || 'Jamnagar Showroom'}`, align: 'right', rightX: rightEdge, size: isPortrait ? 8.0 : 8.8, colorRgb: MUTED },
    topY - 47
  );

  // Thick 2.0pt gold rule under letterhead
  const headerBottomY = topY - 56;
  doc.drawLine(margin, headerBottomY, rightEdge, headerBottomY, 2.0, GOLD);

  // --- 2. TWO-COLUMN CUSTOMER & BILLING META STRIP ---
  let leftY = headerBottomY - 13;
  doc.drawText({ text: 'BILLED TO', x: margin, bold: true, size: 7.4, colorRgb: SOFT_MUTED }, leftY);
  leftY -= 12.5;
  doc.drawText({ text: clipText(invoice.customer_name || '-', 54), x: margin, bold: true, size: isPortrait ? 10.2 : 11.6, colorRgb: INK }, leftY);
  leftY -= 11.5;
  doc.drawText({ text: `Mobile: ${invoice.customer_mobile || '-'}`, x: margin, size: isPortrait ? 8.0 : 8.8, colorRgb: MUTED }, leftY);
  const addrLine = [invoice.customer_address, invoice.customer_city, invoice.customer_state].filter(Boolean).join(', ');
  if (addrLine) {
    leftY -= 11;
    doc.drawText({ text: `Address: ${clipText(addrLine, 70)}`, x: margin, size: isPortrait ? 7.9 : 8.7, colorRgb: MUTED }, leftY);
  }
  const taxIds = [
    invoice.customer_pan ? `PAN: ${String(invoice.customer_pan).trim()}` : '',
    invoice.customer_aadhaar_masked ? `Aadhaar: ${String(invoice.customer_aadhaar_masked).trim()}` : '',
    invoice.customer_gstin ? `GSTIN: ${String(invoice.customer_gstin).trim()}` : '',
  ].filter(Boolean).join(' - ');
  if (taxIds) {
    leftY -= 10.5;
    doc.drawText({ text: taxIds, x: margin, size: isPortrait ? 7.7 : 8.5, colorRgb: BODY }, leftY);
  }

  let rightY = headerBottomY - 13;
  const regimeLabel = Number(invoice.is_interstate) === 1 ? 'Interstate (IGST)' : 'Intrastate (CGST + SGST)';
  const paymentModeSummary = summarizeInvoicePaymentModes(payments, invoice);
  doc.drawText({ text: 'INVOICE STATUS, TAX & PAYMENT', align: 'right', rightX: rightEdge, bold: true, size: 7.4, colorRgb: SOFT_MUTED }, rightY);
  rightY -= 12;
  doc.drawText(
    { text: `${String(invoice.status || 'Finalized')} | Payment Mode: ${clipText(paymentModeSummary, 34)}`, align: 'right', rightX: rightEdge, bold: true, size: isPortrait ? 8.4 : 9.2, colorRgb: INK },
    rightY
  );
  rightY -= 11.2;
  doc.drawText({ text: `GST Regime: ${regimeLabel}`, align: 'right', rightX: rightEdge, size: isPortrait ? 8.0 : 8.8, colorRgb: MUTED }, rightY);
  if (invoice.customer_gstin) {
    rightY -= 10.8;
    doc.drawText({ text: `Customer GSTIN: ${invoice.customer_gstin}`, align: 'right', rightX: rightEdge, size: isPortrait ? 7.7 : 8.5, colorRgb: BODY }, rightY);
  }
  if (invoice.salesperson_name) {
    rightY -= 10.8;
    doc.drawText(
      { text: `Sales Person: ${invoice.salesperson_name}`, align: 'right', rightX: rightEdge, size: isPortrait ? 7.8 : 8.6, colorRgb: SOFT_MUTED },
      rightY
    );
  }

  const stripBottomY = Math.min(leftY, rightY) - 8;
  doc.drawLine(margin, stripBottomY, rightEdge, stripBottomY, 0.8, BORDER_CELL);

  // Sync builder y cursor just below strip
  doc.advance(doc.getY() - (stripBottomY - 12));

  // Table caption strip
  doc.drawText(
    {
      text: `ITEMIZED JEWELLERY BILL PARTICULARS (${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'})`,
      x: margin,
      bold: true,
      size: 7.6,
      colorRgb: GOLD_DARK,
    },
    doc.getY()
  );
  doc.drawText(
    {
      text: 'Weights in grams (g) - Amounts in INR (Rs.)',
      align: 'right',
      rightX: rightEdge,
      size: 7.6,
      colorRgb: SOFT_MUTED,
    },
    doc.getY()
  );
  doc.advance(6);

  // --- 3. BORDERED 14-COLUMN TABLE (EXACT STANDARD ORDER, HUID + SIZE UNDER ITEM NAME, NO REMARKS, NO MTO BADGE) ---
  // 1. Item Name | 2. Category | 3. HSN Code | 4. Qty | 5. Metal Type | 6. Purity | 7. Gross Wt.
  // 8. Net Wt. | 9. Metal Rate | 10. Metal Rs. | 11. Stone Chg. | 12. Making Chg.
  // 13. Hallmark Chg. | 14. Extra Chg.  (GST, Discount & Amount appear in the totals/summary section below)
  const calcMetalRs = (it: Record<string, any>) => {
    const qty = Number(it.quantity || 1);
    const net = Number(it.net_weight || 0);
    const rate = Number(it.locked_rate_per_gm || 0);
    if (it.metal_value !== null && it.metal_value !== undefined && it.metal_value !== '') {
      const mv = Number(it.metal_value);
      if (Number.isFinite(mv) && (mv > 0 || rate === 0 || net === 0)) return mv;
    }
    return Math.round((net * qty * rate + Number.EPSILON) * 100) / 100;
  };

  interface InvCol {
    key: string;
    header: string;
    align: 'left' | 'right' | 'center';
    weight: number;
    maxChars: number;
  }

  const colDefs: InvCol[] = [
    { key: 'item', header: 'Item Name', align: 'left', weight: 2.95, maxChars: isPortrait ? 25 : 34 },
    { key: 'category', header: 'Category', align: 'left', weight: 1.25, maxChars: isPortrait ? 10 : 14 },
    { key: 'hsn', header: 'HSN Code', align: 'center', weight: 0.96, maxChars: 9 },
    { key: 'qty', header: 'Qty', align: 'right', weight: 0.56, maxChars: 5 },
    { key: 'metal', header: 'Metal Type', align: 'left', weight: 1.00, maxChars: isPortrait ? 9 : 11 },
    { key: 'purity', header: 'Purity', align: 'left', weight: 0.80, maxChars: 7 },
    { key: 'gross', header: 'Gross Wt.', align: 'right', weight: 1.04, maxChars: 10 },
    { key: 'net', header: 'Net Wt.', align: 'right', weight: 1.04, maxChars: 10 },
    { key: 'rate', header: 'Metal Rate', align: 'right', weight: 1.18, maxChars: 12 },
    { key: 'metalRs', header: 'Metal Rs.', align: 'right', weight: 1.38, maxChars: 14 },
    { key: 'stone', header: 'Stone Chg.', align: 'right', weight: 1.12, maxChars: 12 },
    { key: 'making', header: 'Making Chg.', align: 'right', weight: 1.28, maxChars: 14 },
    { key: 'hallmark', header: 'Hallmark Chg.', align: 'right', weight: 1.18, maxChars: 13 },
    { key: 'extra', header: 'Extra Chg.', align: 'right', weight: 1.04, maxChars: 12 },
  ];

  const totalW = colDefs.reduce((s, c) => s + c.weight, 0);
  let cx = margin;
  const cols = colDefs.map((c) => {
    const w = (c.weight / totalW) * usableW;
    const sx = cx;
    const ex = cx + w;
    cx = ex;
    return { ...c, sx, ex, w, pad: isPortrait ? 1.8 : 2.8 };
  });

  const headFontSize = isPortrait ? 5.0 : 6.3;
  const cellFontSize = isPortrait ? 5.8 : 7.3;
  const subFontSize = isPortrait ? 4.9 : 6.1;
  const headerH = isPortrait ? 20 : 23;

  const drawContinuationPageBanner = () => {
    const cTop = doc.pageHeight - 18;
    doc.drawBjLogo(margin, cTop - 26, 26);
    doc.drawText({ text: brandTitle, x: margin + 32, serif: true, bold: true, size: 13.0, colorRgb: INK }, cTop - 11);
    doc.drawText(
      { text: `Customer: ${clipText(invoice.customer_name || '-', 42)}`, x: margin + 32, size: 8.0, colorRgb: MUTED },
      cTop - 22
    );
    doc.drawText(
      { text: `TAX INVOICE (CONTINUED)`, align: 'right', rightX: rightEdge, bold: true, size: 9.2, colorRgb: GOLD_DARK },
      cTop - 11
    );
    doc.drawText(
      { text: `${invoice.invoice_no} | ${formattedDate}`, align: 'right', rightX: rightEdge, size: 8.2, colorRgb: INK },
      cTop - 22
    );
    doc.drawLine(margin, cTop - 31, rightEdge, cTop - 31, 1.4, GOLD);
    const targetY = cTop - 40;
    if (doc.getY() > targetY) {
      doc.advance(doc.getY() - targetY);
    }
  };

  const drawTableHeader = (isCont: boolean) => {
    if (isCont) {
      drawContinuationPageBanner();
    }
    const yTop = doc.getY();
    const yBot = yTop - headerH;
    doc.drawBox(margin, yBot, usableW, headerH, HEADER_BG);
    doc.drawLine(margin, yTop, rightEdge, yTop, 1.0, GOLD);
    doc.drawLine(margin, yBot, rightEdge, yBot, 1.0, GOLD);
    doc.drawLine(margin, yTop, margin, yBot, 0.7, BORDER_OUTER);
    doc.drawLine(rightEdge, yTop, rightEdge, yBot, 0.7, BORDER_OUTER);
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      if (i > 0) doc.drawLine(col.sx, yTop, col.sx, yBot, 0.45, BORDER_CELL);
      doc.drawText(
        {
          text: clipText(col.header, col.maxChars),
          x: col.sx + col.pad,
          rightX: col.ex - col.pad,
          centerX: (col.sx + col.ex) / 2,
          align: col.align,
          bold: true,
          size: headFontSize,
          colorRgb: BODY,
        },
        yBot + (headerH - headFontSize) / 2
      );
    }
    doc.advance(headerH);
  };

  let totQty = 0;
  let totGross = 0;
  let totNet = 0;
  let totMetalRs = 0;
  let totStone = 0;
  let totMaking = 0;
  let totWastage = 0;
  let totHallmark = 0;
  let totExtra = 0;
  let totDisc = 0;
  let totGst = 0;
  let totLine = 0;

  drawTableHeader(false);

  if (items.length === 0) {
    const yTop = doc.getY();
    const rowH = 22;
    const yBot = yTop - rowH;
    doc.drawBox(margin, yBot, usableW, rowH, [1, 1, 1], BORDER_OUTER, 0.6);
    doc.drawText({ text: 'No billed items recorded on this invoice.', x: margin + 8, size: 8.4, colorRgb: SOFT_MUTED }, yBot + 7.5);
    doc.advance(rowH);
  } else {
    items.forEach((it, idx) => {
      const qty = Number(it.quantity || 1);
      const gross = Number(it.gross_weight || 0);
      const net = Number(it.net_weight || 0);
      const rate = Number(it.locked_rate_per_gm || 0);
      const metalRs = calcMetalRs(it);
      const stone = Number(it.stone_value || 0);
      const making = Number(it.making_charge || 0);
      const makingPerGm = Number(it.making_per_gm || 0);
      const wastage = Number(it.wastage_charge || 0);
      const hallmark = Number(it.hallmark_charge || 0);
      const extra = Number(it.other_charges || 0);
      const disc = Number(it.discount_amount || 0);
      const gst = Number(it.gst_amount || 0);
      const gstRate = Number(it.gst_rate ?? 3);
      const total = Number(it.line_total || 0);
      const huid = resolveItemHuid(it);
      const hsn = resolveItemHsnCode(it);

      totQty += qty;
      totGross += gross;
      totNet += net;
      totMetalRs += metalRs;
      totStone += stone;
      totMaking += making;
      totWastage += wastage;
      totHallmark += hallmark;
      totExtra += extra;
      totDisc += disc;
      totGst += gst;
      totLine += total;

      const rowH = isPortrait ? 23.5 : 27.0;
      if (doc.getY() - rowH < 48) {
        doc.newPage();
        drawTableHeader(true);
      }

      const yTop = doc.getY();
      const yBot = yTop - rowH;
      doc.drawBox(margin, yBot, usableW, rowH, idx % 2 === 1 ? ZEBRA_BG : [1, 1, 1]);
      doc.drawLine(margin, yBot, rightEdge, yBot, 0.5, BORDER_CELL);
      doc.drawLine(margin, yTop, margin, yBot, 0.7, BORDER_OUTER);
      doc.drawLine(rightEdge, yTop, rightEdge, yBot, 0.7, BORDER_OUTER);
      for (let i = 1; i < cols.length; i++) {
        doc.drawLine(cols[i].sx, yTop, cols[i].sx, yBot, 0.38, [0.937, 0.918, 0.878]);
      }

      const line1Y = yTop - (isPortrait ? 9.8 : 11.2);
      const line2Y = yTop - (isPortrait ? 18.2 : 20.8);

      // Col 0: Item Name + HUID / Size underneath (no MTO label on customer invoice)
      const c0 = cols[0];
      const idxPrefix = `${idx + 1}. `;
      const nameSize = isPortrait ? 5.9 : 7.4;
      doc.drawText({ text: idxPrefix, x: c0.sx + c0.pad, bold: true, size: nameSize, colorRgb: GOLD_DARK }, line1Y);
      const nameOffset = approxTextWidth(idxPrefix, nameSize, true);
      doc.drawText(
        {
          text: clipText(it.ornament_name || '-', Math.max(10, c0.maxChars - idxPrefix.length)),
          x: c0.sx + c0.pad + nameOffset,
          bold: true,
          size: nameSize,
          colorRgb: INK,
        },
        line1Y
      );
      const itemSubMeta = [
        `HUID: ${huid || '-'}`,
        it.size ? `Size: ${String(it.size).trim()}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      doc.drawText(
        {
          text: clipText(itemSubMeta, isPortrait ? 24 : 30),
          x: c0.sx + c0.pad,
          size: subFontSize,
          colorRgb: SOFT_MUTED,
        },
        line2Y
      );

      const drawCell = (
        colIdx: number,
        text: string,
        cOpts?: { bold?: boolean; color?: [number, number, number]; sub?: string; subColor?: [number, number, number] }
      ) => {
        const c = cols[colIdx];
        doc.drawText(
          {
            text: clipText(text, c.maxChars),
            x: c.sx + c.pad,
            rightX: c.ex - c.pad,
            centerX: (c.sx + c.ex) / 2,
            align: c.align,
            bold: Boolean(cOpts?.bold),
            size: cellFontSize,
            colorRgb: cOpts?.color || BODY,
          },
          line1Y
        );
        if (cOpts?.sub) {
          doc.drawText(
            {
              text: clipText(cOpts.sub, c.maxChars + 2),
              x: c.sx + c.pad,
              rightX: c.ex - c.pad,
              centerX: (c.sx + c.ex) / 2,
              align: c.align,
              size: subFontSize,
              colorRgb: cOpts.subColor || SOFT_MUTED,
            },
            line2Y
          );
        }
      };

      drawCell(1, it.category_name || '-');
      drawCell(2, hsn);
      drawCell(3, String(qty));
      drawCell(4, it.metal_name || '-');
      drawCell(5, it.purity_name || '-', { bold: true, color: GOLD_DARK });
      drawCell(6, gross.toFixed(3));
      drawCell(7, net.toFixed(3), { bold: true, color: INK });
      drawCell(8, fmtPlainInr(rate));
      drawCell(9, fmtPlainInr(metalRs), { bold: true, color: INK });
      drawCell(10, fmtPlainInr(stone));
      const makingSub = makingPerGm > 0
        ? wastage > 0
          ? `${fmtPlainInr(makingPerGm)}/g +W${fmtPlainInr(wastage)}`
          : `(${fmtPlainInr(makingPerGm)}/g)`
        : wastage > 0
        ? `+Wst ${fmtPlainInr(wastage)}`
        : undefined;
      drawCell(11, fmtPlainInr(making), makingSub ? { sub: makingSub, subColor: wastage > 0 ? GOLD_DARK : SOFT_MUTED } : undefined);
      drawCell(12, fmtPlainInr(hallmark));
      drawCell(13, fmtPlainInr(extra));

      doc.advance(rowH);
    });
  }

  // Totals Footer Row (spans cols 0..2)
  const totRowH = totWastage > 0 ? 27 : 23;
  if (doc.getY() - totRowH < 48) {
    doc.newPage();
    drawTableHeader(true);
  }
  const tyTop = doc.getY();
  const tyBot = tyTop - totRowH;
  doc.drawBox(margin, tyBot, usableW, totRowH, TOTAL_BG);
  doc.drawLine(margin, tyTop, rightEdge, tyTop, 1.5, GOLD);
  doc.drawLine(margin, tyBot, rightEdge, tyBot, 0.9, BORDER_OUTER);
  doc.drawLine(margin, tyTop, margin, tyBot, 0.7, BORDER_OUTER);
  doc.drawLine(rightEdge, tyTop, rightEdge, tyBot, 0.7, BORDER_OUTER);
  for (let i = 3; i < cols.length; i++) {
    doc.drawLine(cols[i].sx, tyTop, cols[i].sx, tyBot, 0.45, BORDER_OUTER);
  }
  const tTextY = totWastage > 0 ? tyTop - 10.5 : tyBot + 7.5;
  doc.drawText(
    {
      text: `TOTALS (${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'})`,
      x: cols[0].sx + 4,
      bold: true,
      size: cellFontSize,
      colorRgb: INK,
    },
    tTextY
  );
  const drawTotCell = (colIdx: number, text: string, color: [number, number, number] = INK, sub?: string) => {
    const c = cols[colIdx];
    doc.drawText(
      {
        text: clipText(text, c.maxChars + 2),
        x: c.sx + c.pad,
        rightX: c.ex - c.pad,
        centerX: (c.sx + c.ex) / 2,
        align: c.align,
        bold: true,
        size: cellFontSize,
        colorRgb: color,
      },
      tTextY
    );
    if (sub) {
      doc.drawText(
        {
          text: sub,
          rightX: c.ex - c.pad,
          align: 'right',
          size: subFontSize,
          colorRgb: GOLD_DARK,
        },
        tyTop - 20.2
      );
    }
  };
  drawTotCell(3, String(totQty));
  drawTotCell(4, '-', SOFT_MUTED);
  drawTotCell(5, '-', SOFT_MUTED);
  drawTotCell(6, totGross.toFixed(3));
  drawTotCell(7, totNet.toFixed(3));
  drawTotCell(8, '-', SOFT_MUTED);
  drawTotCell(9, fmtPlainInr(totMetalRs));
  drawTotCell(10, fmtPlainInr(totStone));
  drawTotCell(11, fmtPlainInr(totMaking), INK, totWastage > 0 ? `+Wst ${fmtPlainInr(totWastage)}` : undefined);
  drawTotCell(12, fmtPlainInr(totHallmark));
  drawTotCell(13, fmtPlainInr(totExtra));
  doc.advance(totRowH);

  if (totWastage > 0) {
    doc.advance(9);
    doc.drawText(
      {
        text: `* Legacy wastage charge total of ${fmtRs(totWastage)} is shown inline (+Wst) under Making Chg. and included in Taxable Value.`,
        x: margin,
        size: 7.2,
        colorRgb: GOLD_DARK,
      },
      doc.getY()
    );
  }

  // --- 4. BOTTOM 2-COLUMN SETTLEMENT SECTION ---
  interface SumLine {
    label: string;
    value: string;
    bold?: boolean;
    size?: number;
    color?: [number, number, number];
    valColor?: [number, number, number];
    topRule?: 'solid' | 'dashed';
    bg?: [number, number, number];
  }
  const combinedMaking = Math.round((totMaking + totWastage + Number.EPSILON) * 100) / 100;
  const combinedDiscount = Math.round((totDisc + Number(invoice.discount_amount || 0) + Number.EPSILON) * 100) / 100;
  const advanceUsed = Number(invoice.advance_adjustment || 0);

  const summaryLines: SumLine[] = [
    { label: 'Total Metal Amount', value: fmtRs(totMetalRs), color: MUTED, valColor: INK },
    { label: 'Stone Charges', value: fmtRs(totStone), color: MUTED, valColor: INK },
    { label: 'Making Charges', value: fmtRs(combinedMaking), color: MUTED, valColor: INK },
    { label: 'Hallmark Charges', value: fmtRs(totHallmark), color: MUTED, valColor: INK },
    { label: 'Extra Charges', value: fmtRs(totExtra), color: MUTED, valColor: INK },
    {
      label: 'Discount',
      value: combinedDiscount > 0 ? `-${fmtRs(combinedDiscount)}` : fmtRs(0),
      color: combinedDiscount > 0 ? EMERALD : MUTED,
      valColor: combinedDiscount > 0 ? EMERALD : INK,
    },
    { label: 'Subtotal (Taxable Value)', value: fmtRs(invoice.taxable_amount), bold: true, size: 8.6, color: INK, valColor: INK, topRule: 'solid' },
  ];
  if (Number(invoice.is_interstate) === 1) {
    summaryLines.push({ label: 'GST (IGST)', value: fmtRs(invoice.igst_amount || invoice.gst_amount), color: MUTED, valColor: INK });
  } else {
    summaryLines.push({ label: 'CGST', value: fmtRs(invoice.cgst_amount), color: MUTED, valColor: INK });
    summaryLines.push({ label: 'SGST', value: fmtRs(invoice.sgst_amount), color: MUTED, valColor: INK });
  }
  summaryLines.push({
    label: 'Final Payable Amount',
    value: fmtRs(invoice.total_amount),
    bold: true,
    size: 10.8,
    color: INK,
    valColor: INK,
    topRule: 'solid',
    bg: TOTAL_BG,
  });
  if (Number(invoice.old_gold_adjustment || 0) > 0) {
    summaryLines.push({
      label: `Old Gold Exchange (${oldGoldExchanges[0]?.exchange_no || 'Applied'})`,
      value: `-${fmtRs(invoice.old_gold_adjustment)}`,
      bold: true,
      color: AMBER,
      valColor: AMBER,
    });
  }
  if (advanceUsed > 0) {
    summaryLines.push({
      label: 'Advance Payment Applied',
      value: `-${fmtRs(advanceUsed)}`,
      bold: true,
      color: INK,
      valColor: INK,
    });
  }
  if (Number(invoice.saving_adjustment || 0) > 0) {
    summaryLines.push({
      label: 'Savings Used (Monthly deposits adjusted)',
      value: `-${fmtRs(invoice.saving_adjustment)}`,
      bold: true,
      color: EMERALD,
      valColor: EMERALD,
      bg: EMERALD_BG,
    });
  }
  const paidCashBank = Math.max(0, Number(invoice.paid_amount || 0) - Number(invoice.saving_adjustment || 0) - advanceUsed);
  summaryLines.push({ label: 'Advance / Payment Received', value: fmtRs(paidCashBank), color: MUTED, valColor: INK });
  summaryLines.push({
    label: 'Balance Due',
    value: fmtRs(invoice.balance_amount),
    bold: true,
    size: 10.2,
    color: INK,
    valColor: GOLD_DARK,
    topRule: 'dashed',
  });

  const lineStep = 12.2;
  const cardH = summaryLines.reduce((h, sl) => h + (sl.topRule && sl.bg ? 16.0 : sl.topRule ? 14.5 : sl.bg ? 14.0 : lineStep), 14);
  const ogPerVoucherH = 56;
  const leftEstH =
    22 +
    Math.max(1, payments.length) * 14 +
    (oldGoldExchanges.length > 0 ? 22 + oldGoldExchanges.length * ogPerVoucherH : 0) +
    (savingAdjustments.length > 0 ? 18 + savingAdjustments.length * 11.0 : 0);
  const footerNeed = Math.max(cardH, leftEstH) + 78;

  if (doc.getY() - footerNeed < 38) {
    doc.newPage();
    drawContinuationPageBanner();
  }

  const splitTopRuleY = doc.getY() - 8;
  doc.drawLine(margin, splitTopRuleY, rightEdge, splitTopRuleY, 0.8, BORDER_OUTER);
  const blockTopY = splitTopRuleY - 8;

  // Left: PAYMENT DETAILS & SETTLEMENT NOTES (strictly NO internal invoice.notes / remarks printed)
  const leftColW = isPortrait ? 245 : 325;
  let ly = blockTopY - 7;
  doc.drawText({ text: 'PAYMENT DETAILS & SETTLEMENT NOTES', x: margin, bold: true, size: 8.2, colorRgb: INK }, ly);
  ly -= 14;
  if (payments.length > 0) {
    payments.forEach((p) => {
      const modeLbl = `${p.payment_mode || 'Payment'}${p.reference_no ? ` (${p.reference_no})` : ''}`;
      doc.drawText({ text: clipText(modeLbl, 38), x: margin, size: 8.6, colorRgb: MUTED }, ly);
      doc.drawText({ text: fmtRs(p.amount), align: 'right', rightX: margin + leftColW, bold: true, size: 8.6, colorRgb: INK }, ly);
      doc.drawLine(margin, ly - 3.5, margin + leftColW, ly - 3.5, 0.45, BORDER_CELL, true);
      ly -= 14;
    });
  } else {
    doc.drawText({ text: 'No direct cash/UPI/card receipt logged on invoice creation.', x: margin, size: 8.2, colorRgb: SOFT_MUTED }, ly);
    ly -= 13;
  }

  if (oldGoldExchanges.length > 0) {
    const ogBoxW = isPortrait ? 265 : Math.min(430, usableW * 0.53);
    const ogBoxH = 16 + oldGoldExchanges.length * ogPerVoucherH;
    const ogBot = ly - ogBoxH + 6;
    doc.drawBox(margin, ogBot, ogBoxW, ogBoxH, HEADER_BG, GOLD, 0.8);
    let ogy = ogBot + ogBoxH - 10.5;
    doc.drawText({ text: 'OLD GOLD EXCHANGE (SEPARATE FROM TAXABLE VALUE)', x: margin + 7, bold: true, size: 7.4, colorRgb: GOLD_DARK }, ogy);
    oldGoldExchanges.forEach((og, idx) => {
      if (idx > 0) {
        doc.drawLine(margin + 7, ogy - 3, margin + ogBoxW - 7, ogy - 3, 0.45, BORDER_CELL);
      }
      ogy -= 10.5;
      doc.drawText(
        {
          text: clipText(`${og.exchange_no || 'OGE'} | Item: ${og.item_description || 'Old Gold Item'}`, isPortrait ? 44 : 58),
          x: margin + 7,
          bold: true,
          size: 7.3,
          colorRgb: INK,
        },
        ogy
      );
      doc.drawText(
        {
          text: `Final Value: ${fmtRs(og.final_value)}`,
          align: 'right',
          rightX: margin + ogBoxW - 7,
          bold: true,
          size: 7.5,
          colorRgb: AMBER,
        },
        ogy
      );
      ogy -= 10.0;
      doc.drawText(
        {
          text: clipText(`Metal: ${og.metal_type || 'Gold'} | Purity: ${og.purity_label || '-'} (${Number(og.purity_percent || 0)}%)`, 60),
          x: margin + 7,
          size: 7.0,
          colorRgb: BODY,
        },
        ogy
      );
      ogy -= 10.0;
      doc.drawText(
        {
          text: clipText(`Gross Wt: ${Number(og.gross_weight || 0).toFixed(3)}g | Net Wt: ${Number(og.net_weight || 0).toFixed(3)}g | Rate: ${fmtRs(og.purchase_rate || 0)}/g`, 64),
          x: margin + 7,
          size: 7.0,
          colorRgb: BODY,
        },
        ogy
      );
      ogy -= 10.0;
      const testDed = Number(og.testing_deduction ?? og.deduction_amount ?? 0);
      doc.drawText(
        {
          text: clipText(`Deductions: Stone ${Number(og.stone_weight || 0).toFixed(3)}g | Melt ${Number(og.melting_loss_percent || 0)}% | Testing ${fmtRs(testDed)}`, 64),
          x: margin + 7,
          size: 6.8,
          colorRgb: MUTED,
        },
        ogy
      );
      ogy -= 10.5;
    });
    ly = ogBot - 8;
  }

  if (savingAdjustments.length > 0) {
    const saBoxW = isPortrait ? 265 : Math.min(395, usableW * 0.49);
    const saBoxH = 16 + savingAdjustments.length * 11.0;
    const saBot = ly - saBoxH + 6;
    doc.drawBox(margin, saBot, saBoxW, saBoxH, CARD_BG, BORDER_CELL, 0.7);
    let say = saBot + saBoxH - 10;
    doc.drawText({ text: 'Savings Used (Monthly Deposit Schemes):', x: margin + 7, bold: true, size: 7.6, colorRgb: GOLD_DARK }, say);
    savingAdjustments.forEach((sa) => {
      say -= 10.5;
      const line = `${sa.account_no} (${sa.scheme_name || 'Saving Plan'}): ${fmtRs(sa.adjusted_amount)} [${sa.status || 'Adjusted'}]`;
      doc.drawText({ text: clipText(line, isPortrait ? 52 : 66), x: margin + 7, size: 7.3, colorRgb: BODY }, say);
    });
    ly = saBot - 8;
  }

  // Right: Framed Summary Card (#FAF8F4 with #E6E0D4 border)
  const cardW = isPortrait ? 285 : 352;
  const cardX = rightEdge - cardW;
  const cardBottomY = blockTopY - cardH;
  doc.drawBox(cardX, cardBottomY, cardW, cardH, CARD_BG, BORDER_CELL, 0.85);

  let sy = blockTopY - 12.5;
  for (const sl of summaryLines) {
    if (sl.topRule === 'solid') {
      doc.drawLine(cardX + 10, sy + 8.0, rightEdge - 10, sy + 8.0, 0.8, BORDER_OUTER);
      sy -= 2.0;
    } else if (sl.topRule === 'dashed') {
      doc.drawLine(cardX + 10, sy + 8.0, rightEdge - 10, sy + 8.0, 0.85, GOLD, true);
      sy -= 2.0;
    }
    if (sl.bg) {
      doc.drawBox(cardX + 6, sy - 3.2, cardW - 12, sl.topRule ? 14.5 : 13.0, sl.bg);
    }
    const fSize = sl.size ?? 8.3;
    doc.drawText(
      { text: clipText(sl.label, 42), x: cardX + 12, bold: Boolean(sl.bold), size: fSize, colorRgb: sl.color || BODY },
      sy
    );
    doc.drawText(
      { text: sl.value, align: 'right', rightX: rightEdge - 12, bold: Boolean(sl.bold), size: fSize, colorRgb: sl.valColor || INK },
      sy
    );
    sy -= sl.bg ? 14.0 : lineStep;
  }

  // --- 5. AMOUNT IN WORDS + TERMS & CONDITIONS + SIGNATURES ---
  const wordsTopY = Math.min(ly, cardBottomY) - 10;
  doc.drawLine(margin, wordsTopY, rightEdge, wordsTopY, 0.7, BORDER_CELL);
  doc.advance(doc.getY() - (wordsTopY - 12));
  doc.drawWrappedLine(
    `Amount in Words: ${numberToIndianCurrencyWords(invoice.total_amount)}`,
    8.8,
    true,
    isPortrait ? 105 : 155,
    INK
  );
  const termsTopY = doc.getY() + 1;
  doc.drawLine(margin, termsTopY, rightEdge, termsTopY, 0.6, BORDER_CELL);
  doc.drawText({ text: 'Terms & Conditions:', x: margin, bold: true, size: 8.0, colorRgb: INK }, termsTopY - 11);
  doc.advance(doc.getY() - (termsTopY - 21.5));
  doc.drawWrappedLine(
    '1. Goods once sold may be exchanged/returned as per showroom buyback policy with original invoice. 2. Non-stock / Made-to-Order items will be linked to BIS Hallmarked stock upon readiness & delivery. 3. Subject to showroom jurisdiction.',
    7.6,
    false,
    isPortrait ? 115 : 170,
    SOFT_MUTED
  );

  const sigLineY = Math.max(46, Math.min(termsTopY - 44, doc.getY() - 12));
  doc.drawLine(margin, sigLineY, margin + 140, sigLineY, 0.7, [0.722, 0.690, 0.635]);
  doc.drawText({ text: 'Customer Signature', x: margin + 26, size: 8.2, colorRgb: SOFT_MUTED }, sigLineY - 10.5);

  const authLabel = `Authorised Signatory (${clipText(showName, 36)})`;
  const authW = Math.max(175, approxTextWidth(authLabel, 8.2, false) + 26);
  doc.drawLine(rightEdge - authW, sigLineY, rightEdge, sigLineY, 0.7, [0.722, 0.690, 0.635]);
  doc.drawText({ text: authLabel, align: 'center', centerX: rightEdge - authW / 2, size: 8.2, colorRgb: SOFT_MUTED }, sigLineY - 10.5);

  return doc.buildBytes();
}

export function downloadInvoicePdf(
  detail: Parameters<typeof buildInvoicePdfBytes>[0],
  opts?: { orientation?: 'landscape' | 'portrait' }
) {
  const bytes = buildInvoicePdfBytes(detail, opts);
  const no = String(detail.invoice?.invoice_no || 'INVOICE').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${no}${opts?.orientation === 'portrait' ? '_Portrait' : ''}.pdf`);
}

export function buildSavingReceiptPdfBytes(payload: {
  company?: Record<string, any> | null;
  transaction: Record<string, any>;
  account: Record<string, any>;
  customer: Record<string, any>;
}): Uint8Array {
  const { company, transaction, account, customer } = payload;
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const receiptNo = String(transaction.receipt_no || transaction.txn_no || 'SAVING');
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Saving Receipt ${receiptNo}` });

  const isReversal = transaction.txn_type === 'Reversal';
  const isAdjustment = transaction.txn_type === 'Adjustment';
  const isWithdrawal = receiptNo.startsWith('WDL-');
  const badge = isReversal
    ? 'SAVING REVERSAL VOUCHER'
    : isWithdrawal
    ? 'SAVING WITHDRAWAL RECEIPT'
    : isAdjustment
    ? 'SAVING ADJUSTMENT RECEIPT'
    : 'SAVING SCHEME RECEIPT';

  doc.drawLetterhead({
    showName,
    docBadge: badge,
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });

  doc.drawRow([
    { text: `Receipt No: ${receiptNo}`, x: 36, bold: true, size: 10.5 },
    { text: `Date & Time: ${transaction.txn_date} ${transaction.txn_time || ''}`, x: 330, size: 9 },
  ]);
  doc.drawRow([
    { text: `Saving Account: ${account.account_no} (${account.scheme_name})`, x: 36, bold: true, size: 9.5, maxChars: 48 },
    { text: `Period: Month ${transaction.deposit_month}/${transaction.deposit_year}`, x: 330, size: 9 },
  ]);
  doc.drawRow([
    { text: `Customer: ${customer.full_name} (${customer.customer_code || ''})`, x: 36, size: 9.2 },
    { text: `Mobile: ${customer.mobile || '-'}`, x: 330, size: 9.2 },
  ]);

  if (Number(transaction.is_reversed) === 1 || isReversal) {
    doc.drawFillBand(18, [0.99, 0.92, 0.92]);
    doc.advance(11);
    doc.drawRow([
      {
        text: isReversal
          ? 'IMMUTABLE REVERSAL ENTRY — Balance adjusted per audit policy'
          : 'NOTE: THIS DEPOSIT ENTRY WAS SUBSEQUENTLY REVERSED',
        x: 42,
        bold: true,
        size: 8.5,
        colorRgb: [0.65, 0.1, 0.1],
      },
    ]);
  }

  doc.drawRule(0.8, 0.75);
  doc.drawFillBand(28, [0.96, 0.94, 0.88]);
  doc.advance(16);
  doc.drawRow([
    { text: `${transaction.txn_type} Amount (${transaction.payment_mode})`, x: 44, bold: true, size: 11 },
    { text: fmtRs(transaction.amount), x: 380, bold: true, size: 12, align: 'right', rightX: 550 },
  ], 18);

  if (transaction.reference_no || transaction.remarks) {
    doc.drawWrappedLine(
      `Reference: ${transaction.reference_no || '-'} | Remarks: ${transaction.remarks || '-'}`,
      8.5,
      false,
      92
    );
  }

  doc.drawRule(0.6, 0.82);
  doc.drawRow([
    { text: 'Balance Before Transaction', x: 36, size: 9 },
    { text: fmtRs(transaction.balance_before), x: 380, size: 9, align: 'right', rightX: 557 },
  ]);
  doc.drawRow([
    { text: 'Balance After This Entry', x: 36, size: 9.5, bold: true },
    { text: fmtRs(transaction.balance_after), x: 380, size: 9.5, bold: true, align: 'right', rightX: 557 },
  ]);
  doc.drawRow([
    { text: 'Total Scheme Deposited To Date', x: 36, size: 9 },
    { text: fmtRs(account.total_deposited), x: 380, size: 9, align: 'right', rightX: 557 },
  ]);
  doc.drawRow([
    { text: 'Total Adjusted Against Invoices', x: 36, size: 9 },
    { text: fmtRs(account.total_adjusted), x: 380, size: 9, align: 'right', rightX: 557 },
  ]);
  doc.drawRow([
    { text: 'Total Reversed', x: 36, size: 9 },
    { text: fmtRs(account.total_reversed || 0), x: 380, size: 9, align: 'right', rightX: 557 },
  ]);
  doc.drawRow([
    { text: 'Current Available Redeemable Balance', x: 36, size: 10, bold: true },
    { text: fmtRs(account.available_balance), x: 380, size: 10, bold: true, align: 'right', rightX: 557 },
  ]);

  doc.advance(16);
  doc.drawWrappedLine(
    'This advance saving balance can be redeemed automatically against any future showroom jewellery purchase.',
    8,
    false,
    95,
    [0.42, 0.4, 0.37]
  );

  return doc.buildBytes();
}

export function downloadSavingReceiptPdf(payload: Parameters<typeof buildSavingReceiptPdfBytes>[0]) {
  const bytes = buildSavingReceiptPdfBytes(payload);
  const no = String(payload.transaction?.receipt_no || payload.transaction?.txn_no || 'RECEIPT').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${no}.pdf`);
}

export function buildSavingStatementPdfBytes(statement: {
  company?: Record<string, any> | null;
  customer: Record<string, any>;
  filters?: Record<string, any>;
  openingBalance: number;
  closingBalance: number;
  periodSummary: { deposited: number; adjusted: number; reversed: number };
  overallSummary: { totalDeposited: number; totalAdjusted: number; totalReversed: number; currentAvailableBalance: number };
  monthWiseSummary?: Array<Record<string, any>>;
  transactions: Array<Record<string, any>>;
}): Uint8Array {
  const {
    company,
    customer,
    filters = {},
    openingBalance,
    closingBalance,
    periodSummary,
    overallSummary,
    monthWiseSummary = [],
    transactions = [],
  } = statement;
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({
    footerLabel: `${showName} | Saving Statement (${customer.customer_code || customer.full_name})`,
  });

  doc.drawLetterhead({
    showName,
    docBadge: 'CUSTOMER SAVING STATEMENT',
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });

  doc.drawRow([
    { text: `Customer: ${customer.full_name} (${customer.customer_code || '-'})`, x: 36, bold: true, size: 9.5 },
    { text: `Mobile: ${customer.mobile || '-'}`, x: 350, size: 9 },
  ]);
  const filterTags = [
    filters.accountId ? `Account ID #${filters.accountId}` : 'All Saving Accounts',
    filters.dateFrom || filters.dateTo ? `Dates: ${filters.dateFrom || 'Start'} to ${filters.dateTo || 'Today'}` : null,
    filters.month ? `Month: ${filters.month}` : null,
    filters.year ? `Year: ${filters.year}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
  doc.drawRow([
    { text: `Filters: ${filterTags}`, x: 36, size: 8, colorRgb: [0.4, 0.38, 0.35], maxChars: 92 },
  ]);

  doc.drawRow([
    { text: `Opening Balance: ${fmtRs(openingBalance)} | Period Deposited: ${fmtRs(periodSummary.deposited)}`, x: 36, size: 8.5 },
    { text: `Current Available: ${fmtRs(overallSummary.currentAvailableBalance)}`, x: 350, bold: true, size: 9 },
  ]);
  doc.drawRow([
    { text: `Period Adjusted: ${fmtRs(periodSummary.adjusted)} | Closing Balance: ${fmtRs(closingBalance)}`, x: 36, size: 8.5 },
    { text: `Lifetime Deposited: ${fmtRs(overallSummary.totalDeposited)}`, x: 350, size: 8.5 },
  ]);
  doc.drawRule(0.7, 0.78);

  if (monthWiseSummary.length > 0) {
    doc.drawText({ text: 'Month-Wise Deposit & Redemption Summary', bold: true, size: 9, colorRgb: [0.3, 0.25, 0.15] });
    doc.advance(12);
    doc.drawTable({
      continuationTitle: 'Month-Wise Summary',
      rowHeight: 12.5,
      fontSize: 7.6,
      columns: [
        { key: 'period', header: 'Month / Year', widthWeight: 1.3 },
        { key: 'count', header: 'Entries', align: 'right', widthWeight: 0.7 },
        { key: 'deposited', header: 'Deposited', align: 'right', widthWeight: 1.2 },
        { key: 'adjusted', header: 'Adjusted', align: 'right', widthWeight: 1.2 },
        { key: 'reversed', header: 'Reversed', align: 'right', widthWeight: 1.2 },
      ],
      rows: monthWiseSummary.map((m) => ({
        period: `${String(m.month).padStart(2, '0')}/${m.year}`,
        count: String(m.count ?? m.payment_count ?? 0),
        deposited: fmtRs(m.deposited ?? m.deposited_amount ?? 0),
        adjusted: fmtRs(m.adjusted ?? m.adjusted_amount ?? 0),
        reversed: fmtRs(m.reversed ?? m.reversed_amount ?? 0),
      })),
    });
    doc.advance(8);
  }

  doc.drawText({ text: 'Detailed Statement Entries', bold: true, size: 9, colorRgb: [0.3, 0.25, 0.15] });
  doc.advance(12);
  doc.drawTable({
    continuationTitle: `Saving Statement (${customer.full_name})`,
    rowHeight: 13,
    fontSize: 7.6,
    columns: [
      { key: 'txn_date', header: 'Date', widthWeight: 1.0 },
      { key: 'receipt_no', header: 'Receipt / Ref', widthWeight: 1.4 },
      { key: 'account_no', header: 'Account', widthWeight: 1.25 },
      { key: 'txn_type', header: 'Type', widthWeight: 0.9 },
      { key: 'payment_mode', header: 'Mode', widthWeight: 1.0 },
      { key: 'amount_fmt', header: 'Signed Amount', align: 'right', widthWeight: 1.2 },
      { key: 'bal_fmt', header: 'Running Bal', align: 'right', widthWeight: 1.2 },
    ],
    rows: transactions.map((t) => ({
      ...t,
      receipt_no: t.receipt_no || t.txn_no || '-',
      amount_fmt: fmtRs(t.signed_amount ?? t.amount),
      bal_fmt: fmtRs(t.statement_running_balance ?? t.balance_after),
    })),
    totalsRow: {
      txn_date: 'TOTALS',
      receipt_no: `${transactions.length} entries`,
      amount_fmt: `Dep: ${fmtRs(periodSummary.deposited)}`,
      bal_fmt: `Close: ${fmtRs(closingBalance)}`,
    },
  });

  return doc.buildBytes();
}

export function downloadSavingStatementPdf(statement: Parameters<typeof buildSavingStatementPdfBytes>[0]) {
  const bytes = buildSavingStatementPdfBytes(statement);
  const code = String(statement.customer?.customer_code || statement.customer?.id || 'CUSTOMER').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `Saving_Statement_${code}.pdf`);
}

export function buildReportPdfBytes(input: PdfReportInput): Uint8Array {
  const {
    company,
    title,
    subtitle,
    branchLabel,
    filtersSummary,
    orientation = inputOrientation(input),
    kpis = [],
    columns,
    rows,
    totalsRow,
    footerNote,
  } = input;

  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({
    landscape: orientation === 'landscape',
    footerLabel: `${showName} | ${title}`,
  });

  doc.drawLetterhead({
    showName,
    docBadge: title.toUpperCase(),
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });

  if (subtitle || branchLabel) {
    doc.drawRow([
      { text: subtitle || title, x: 36, bold: true, size: 9.5, maxChars: 70 },
      { text: branchLabel ? `Branch: ${branchLabel}` : '', x: doc.pageWidth - 220, align: 'right', size: 8.8 },
    ]);
  }
  if (filtersSummary) {
    doc.drawWrappedLine(`Active Filters: ${filtersSummary}`, 8, false, orientation === 'landscape' ? 140 : 98, [0.4, 0.38, 0.35]);
  }

  if (kpis.length > 0) {
    const perRow = Math.min(4, kpis.length);
    const gap = 8;
    const cardW = (doc.usableWidth - gap * (perRow - 1)) / perRow;
    for (let i = 0; i < kpis.length; i += perRow) {
      doc.ensureSpace(34);
      const chunk = kpis.slice(i, i + perRow);
      const bottomY = doc.getY() - 26;
      chunk.forEach((k, idx) => {
        const x = doc.margin + idx * (cardW + gap);
        doc.drawBox(x, bottomY, cardW, 28, [0.97, 0.95, 0.91], [0.85, 0.81, 0.74]);
        doc.drawText({ text: k.label, x: x + 6, size: 7.2, colorRgb: [0.42, 0.4, 0.37] }, bottomY + 17);
        doc.drawText({ text: k.value, x: x + 6, bold: true, size: 9.2, colorRgb: [0.11, 0.1, 0.09] }, bottomY + 5);
      });
      doc.advance(34);
    }
  }

  doc.drawTable({
    columns,
    rows,
    totalsRow,
    continuationTitle: title,
    fontSize: orientation === 'landscape' ? 7.8 : 7.4,
    rowHeight: 13.5,
  });

  if (footerNote) {
    doc.advance(10);
    doc.drawWrappedLine(footerNote, 7.6, false, orientation === 'landscape' ? 135 : 95, [0.42, 0.4, 0.37]);
  }

  return doc.buildBytes();
}

function inputOrientation(input: PdfReportInput): 'portrait' | 'landscape' {
  if (input.orientation) return input.orientation;
  return input.columns.length > 6 ? 'landscape' : 'portrait';
}

export function downloadReportPdf(input: PdfReportInput) {
  const bytes = buildReportPdfBytes(input);
  const safeName = String(input.filename || input.title || 'Report').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${safeName}.pdf`);
}

export function buildCertificatePdfBytes(payload: {
  company?: Record<string, any> | null;
  certificate: Record<string, any>;
}): Uint8Array {
  const { company, certificate: cert } = payload;
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Certificate ${cert.certificate_no}` });

  doc.drawLetterhead({
    showName,
    docBadge: 'DIGITAL AUTHENTICITY CERTIFICATE',
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });

  doc.drawFillBand(28, [0.94, 0.98, 0.95]);
  doc.advance(15);
  doc.drawRow([
    { text: `VERIFIED AUTHENTIC JEWELLERY PIECE (${cert.status || 'Active'})`, x: 44, bold: true, size: 10.5, colorRgb: [0.06, 0.45, 0.25] },
    { text: cert.certificate_no || '', x: 360, bold: true, size: 10.5, align: 'right', rightX: 550, colorRgb: [0.06, 0.45, 0.25] },
  ], 18);

  doc.drawRule(0.7, 0.78);
  const fields: Array<[string, string]> = [
    ['Certificate No', String(cert.certificate_no || '-')],
    ['BIS HUID Code', String(cert.huid || 'Verified at Showroom')],
    ['Verification Hash', String(cert.verification_hash || '-')],
    ['Ornament Name', String(cert.ornament_name || cert.name || '-')],
    ['Ornament / Design Code', `${cert.ornament_code || '-'} ${cert.design_number ? `/ ${cert.design_number}` : ''}`],
    ['Metal & Purity', `${cert.metal_name || 'Gold'} ${cert.purity_code || ''} ${cert.purity_name ? `(${cert.purity_name})` : ''}`],
    ['Gross Weight', `${Number(cert.gross_weight || 0).toFixed(3)} gm`],
    ['Stone / Diamond Weight', `${Number(cert.stone_weight || 0).toFixed(3)} gm`],
    ['Net Metal Weight', `${Number(cert.net_weight || 0).toFixed(3)} gm`],
    ['Hallmark Centre', String(cert.bis_center || 'BIS Recognized Centre')],
    ['Invoice Reference', String(cert.invoice_no || 'Showroom Stock')],
    ['Issued Date', String(cert.issued_date || '-')],
  ];

  for (const [lbl, val] of fields) {
    doc.drawRow([
      { text: lbl, x: 40, bold: true, size: 9, colorRgb: [0.35, 0.33, 0.3] },
      { text: val, x: 220, size: 9.2, maxChars: 62 },
    ], 16);
  }

  doc.drawRule(0.6, 0.8);
  if (cert.qr_payload) {
    doc.drawWrappedLine(`QR Verification Payload: ${cert.qr_payload}`, 8, false, 92, [0.4, 0.38, 0.35]);
  }
  doc.advance(16);
  doc.drawRow([
    { text: `Issued By: ${showName}`, x: 40, size: 8.5 },
    { text: 'Chief Gemmologist & Quality Officer', x: 340, size: 8.5, align: 'right', rightX: 555 },
  ]);

  return doc.buildBytes();
}

export function downloadCertificatePdf(payload: Parameters<typeof buildCertificatePdfBytes>[0]) {
  const bytes = buildCertificatePdfBytes(payload);
  const no = String(payload.certificate?.certificate_no || 'CERTIFICATE').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${no}.pdf`);
}

function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function buildOrnamentLabelPdfBytes(payload: {
  company?: Record<string, any> | null;
  ornament: Record<string, any>;
  bom?: Array<Record<string, any>>;
  layout?: OrnamentLabelLayout;
  labelSize?: OrnamentLabelSize;
  customWidthMm?: number;
  customHeightMm?: number;
  stripLengthMm?: number;
  stripWidthMm?: number;
  cornerRadiusMm?: number;
  printMarginMm?: number;
  printDensity?: number;
  showroomName?: string;
  fieldsConfig?: LabelFieldConfig[];
}): Uint8Array {
  const {
    company,
    ornament,
    bom = [],
    layout = 'jewellery-tag',
    labelSize = '81x12mm',
    customWidthMm = DEFAULT_BODY_WIDTH_MM,
    customHeightMm = DEFAULT_BODY_HEIGHT_MM,
    stripLengthMm = DEFAULT_STRIP_LENGTH_MM,
    stripWidthMm = DEFAULT_STRIP_WIDTH_MM,
    cornerRadiusMm = DEFAULT_CORNER_RADIUS_MM,
    printMarginMm = DEFAULT_PRINT_MARGIN_MM,
    printDensity = DEFAULT_PRINT_DENSITY,
    showroomName,
    fieldsConfig,
  } = payload;
  const showName = showroomName?.trim() || company?.legal_name || company?.name || 'BANSI JEWELLERS';
  const realHuid = hasVerifiedHuid(ornament);
  if ((layout === 'huid' || layout === 'both') && !realHuid) {
    throw new Error('Verified BIS HUID is required before generating HUID label PDF.');
  }

  if (layout === 'spec' || labelSize === 'a4') {
    const doc = new PdfDocBuilder({ footerLabel: `${showName} | Ornament Tag ${ornament.ornament_code}` });
    doc.drawLetterhead({
      showName,
      docBadge: layout === 'huid' ? 'BIS HUID CERTIFICATE TAG' : layout === 'spec' ? 'ORNAMENT TAG & BOM SPEC' : 'ORNAMENT BARCODE & BOM SPEC',
      subline: `Branch: ${ornament.branch_name || 'Jamnagar Showroom'} | Status: ${ornament.status || 'Available'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
    });

    const barVal = String(ornament.barcode || ornament.ornament_code || ornament.sku || '001');
    const qrPayload = buildOrnamentLabelQrPayload(ornament);
    const headerTop = doc.getY();
    doc.drawRow([
      { text: `Code: ${ornament.ornament_code} | Barcode: ${barVal}`, x: 36, bold: true, size: 10.5 },
      { text: `HUID: ${realHuid ? ornament.huid : 'Not Hallmarked'}`, x: 340, bold: true, size: 10, align: 'right', rightX: 555 },
    ]);
    doc.drawRow([
      { text: `${ornament.name}`, x: 36, bold: true, size: 10.5, maxChars: 58 },
      { text: `Category: ${ornament.category_name || '-'}${ornament.size ? ` | Size: ${ornament.size}` : ''}`, x: 330, size: 8.8, align: 'right', rightX: 555 },
    ]);
    doc.drawText({ text: `Unique Ornament ID: ${barVal}   |   QR ID: ${qrPayload}`, x: 38, bold: true, size: 9.5, colorRgb: [0.122, 0.435, 0.659] }, doc.getY() - 16);
    doc.drawVectorQr(qrPayload, 488, headerTop - 52, 62, 2);
    doc.advance(46);
    doc.drawRule(0.7, 0.78);

    const specs: Array<[string, string]> = [
      ['Metal & Purity', `${ornament.metal_name || ''} ${ornament.purity_code || ''}`],
      ...(ornament.ornament_type ? [['Ornament Type', String(ornament.ornament_type)] as [string, string]] : []),
      ...(ornament.size ? [['Size / Spec', String(ornament.size)] as [string, string]] : []),
      ['Design Number', String(ornament.design_number || '-')],
      ['Gross Weight', `${Number(ornament.gross_weight || 0).toFixed(3)} gm`],
      ['Stone Weight', `${Number(ornament.stone_weight || 0).toFixed(3)} gm`],
      ['Net Weight', `${Number(ornament.net_weight || 0).toFixed(3)} gm`],
      ['Fine Weight', `${Number(ornament.fine_weight || 0).toFixed(3)} gm`],
      ['Wastage (%)', `${Number(ornament.wastage_percent || 0)}%`],
      ['Making Cost', fmtRs(ornament.making_cost)],
      ['Stone Cost', fmtRs(ornament.stone_cost)],
      ['Total Tag Cost', fmtRs(ornament.total_cost)],
      ['Showroom Selling Price', fmtRs(ornament.selling_price)],
    ];
    for (const [k, v] of specs) {
      doc.drawRow([
        { text: k, x: 40, size: 9, colorRgb: [0.38, 0.35, 0.32] },
        { text: v, x: 260, bold: k.includes('Price'), size: 9.2, align: 'right', rightX: 555 },
      ], 14);
    }

    if (bom.length > 0) {
      doc.advance(6);
      doc.drawText({ text: 'Bill of Materials (BOM) Components', bold: true, size: 9.5 });
      doc.advance(12);
      doc.drawTable({
        columns: [
          { key: 'component_type', header: 'Type', widthWeight: 1.1 },
          { key: 'description', header: 'Component', widthWeight: 2.2 },
          { key: 'quantity', header: 'Qty', align: 'right', widthWeight: 0.7 },
          { key: 'weight_gm', header: 'Wt (gm)', align: 'right', widthWeight: 0.9 },
          { key: 'cost_fmt', header: 'Cost', align: 'right', widthWeight: 1.1 },
        ],
        rows: bom.map((b) => ({
          ...b,
          component_type: b.component_type || b.material_type || '-',
          description: b.description || b.material_name || '-',
          weight_gm: b.weight_gm ?? b.weight ?? 0,
          cost_fmt: fmtRs(b.cost ?? b.amount),
        })),
      });
    }

    return doc.buildBytes();
  }

  const { widthMm, heightMm } = resolveLabelDimensionsMm(labelSize, customWidthMm, customHeightMm);
  const isLoopTag =
    layout === 'jewellery-tag' ||
    labelSize === '81x12mm' ||
    labelSize === '50x12mm' ||
    labelSize === '18x12mm' ||
    labelSize === '16x15mm' ||
    labelSize === 'custom';
  if (isLoopTag) {
    const clamped = clampStripDimensionsMm(stripLengthMm, stripWidthMm, heightMm);
    const geo = computeLoopTagGeometry(widthMm, heightMm, clamped.stripLengthMm, clamped.stripWidthMm, cornerRadiusMm);
    const totalW = mmToPt(geo.totalWidth);
    const bodyW = mmToPt(geo.bodyWidth);
    const bodyH = mmToPt(geo.bodyHeight);
    const stripL = mmToPt(geo.stripLength);
    const stripW = mmToPt(geo.stripWidth);
    const loopDoc = new PdfDocBuilder({ pageWidth: totalW, pageHeight: bodyH, margin: 0.8, suppressFooter: true });
    drawTwoSectionJewelleryTagOnDoc(loopDoc, bodyW, bodyH, stripL, stripW, ornament, {
      showName,
      fieldsConfig,
      cornerRadiusMm: geo.cornerRadius,
      printMarginMm,
      printDensity,
    });
    return loopDoc.buildBytes();
  }

  const pw = mmToPt(widthMm);
  const ph = mmToPt(heightMm);
  const doc = new PdfDocBuilder({ pageWidth: pw, pageHeight: ph, margin: 1.5, suppressFooter: true });
  const barVal = String(ornament.barcode || ornament.ornament_code || ornament.sku || '001');
  const qrPayload = buildOrnamentLabelQrPayload(ornament);
  const priceStr = fmtRs(ornament.selling_price);
  const wtStr = `G:${Number(ornament.gross_weight || 0).toFixed(2)}g N:${Number(ornament.net_weight || 0).toFixed(2)}g`;
  const metalPur = `${ornament.metal_name || 'Gold'} ${ornament.purity_code || ''}${ornament.size ? ` · Sz:${ornament.size}` : ''}`;

  if (labelSize === '75x15mm') {
    // Jewellery butterfly dumbbell label: left wing = name/purity/weight/price, right wing = barcode/HUID/QR
    doc.drawBox(2, 2, pw - 4, ph - 4, [1, 1, 1], [0.71, 0.54, 0.22], 0.5);
    const mid = pw / 2;
    doc.drawLine(mid, 3, mid, ph - 3, 0.4, [0.85, 0.81, 0.74], true);
    doc.drawText({ text: String(ornament.name || ornament.ornament_code).slice(0, 18), x: 5, bold: true, size: 5.5 }, ph - 9);
    doc.drawText({ text: metalPur.slice(0, 22), x: 5, size: 4.8, colorRgb: [0.35, 0.32, 0.28] }, ph - 16);
    doc.drawText({ text: wtStr, x: 5, size: 4.8 }, ph - 23);
    doc.drawText({ text: priceStr, x: 5, bold: true, size: 5.3, colorRgb: [0.56, 0.41, 0.14] }, 7);

    if (layout === 'huid') {
      doc.drawText({ text: 'BIS HUID', x: mid + 4, bold: true, size: 5.2, colorRgb: [0.56, 0.41, 0.14] }, ph - 10);
      doc.drawText({ text: String(ornament.huid || ''), x: mid + 4, bold: true, size: 7.5 }, ph - 20);
      doc.drawText({ text: `HM:${company?.hm_license_no || '799027908'}`, x: mid + 4, size: 4.6 }, 6);
    } else {
      doc.drawText({ text: `ID: ${barVal}`, x: mid + 4, bold: true, size: 5.8, colorRgb: [0.122, 0.435, 0.659] }, ph - 13);
      doc.drawText({ text: qrPayload, x: mid + 4, size: 4.2, colorRgb: [0.28, 0.33, 0.41] }, 10);
    }
    doc.drawVectorQr(qrPayload, pw - ph + 3, 4, ph - 8, 2);
    return doc.buildBytes();
  }

  doc.drawBox(3, 3, pw - 6, ph - 6, [1, 1, 1], [0.71, 0.54, 0.22], 0.65);

  doc.drawText({ text: String(showName).slice(0, 26), x: 7, bold: true, size: ph > 100 ? 7.2 : 5.8, colorRgb: [0.56, 0.41, 0.14] }, ph - 11);
  doc.drawText({ text: String(ornament.ornament_code || ''), rightX: pw - 7, align: 'right', bold: true, size: ph > 100 ? 6.8 : 5.5 }, ph - 11);
  doc.drawText({ text: String(ornament.name || '').slice(0, ph > 100 ? 34 : 26), x: 7, bold: true, size: ph > 100 ? 6.8 : 5.5 }, ph - 19);
  doc.drawText({ text: metalPur.slice(0, 32), x: 7, size: ph > 100 ? 6.0 : 4.9, colorRgb: [0.35, 0.32, 0.28] }, ph - 26);

  const cardQrSize = Math.min(34, Math.max(20, ph * 0.42));
  if (layout === 'huid') {
    doc.drawBox(7, ph - 43, pw - 14, 14, [0.97, 0.94, 0.87], [0.71, 0.54, 0.22], 0.5);
    doc.drawText({ text: `BIS HUID: ${ornament.huid}`, x: 10, bold: true, size: ph > 100 ? 8.0 : 6.8, colorRgb: [0.11, 0.1, 0.09] }, ph - 38.5);
    doc.drawText({ text: `HM Lic: ${company?.hm_license_no || '799027908'} | ${wtStr}`, x: 7, size: ph > 100 ? 5.6 : 4.6 }, 16);
    doc.drawText({ text: `Price: ${priceStr}`, x: 7, bold: true, size: ph > 100 ? 6.8 : 5.4, colorRgb: [0.56, 0.41, 0.14] }, 7);
    doc.drawVectorQr(qrPayload, pw - cardQrSize - 7, 6, cardQrSize, 2);
  } else {
    doc.drawText({ text: wtStr, x: 7, size: ph > 100 ? 5.8 : 4.7 }, ph - 33);
    doc.drawText({ text: `ID: ${barVal}`, x: 7, bold: true, size: ph > 100 ? 8.2 : 6.2, colorRgb: [0.122, 0.435, 0.659] }, ph - 43);
    doc.drawText({ text: `QR: ${qrPayload}`, x: 7, size: ph > 100 ? 5.4 : 4.4, colorRgb: [0.28, 0.33, 0.41] }, 16);
    doc.drawText({ text: `${priceStr}`, x: 7, bold: true, size: ph > 100 ? 6.4 : 5.0 }, 7);
    doc.drawVectorQr(qrPayload, pw - cardQrSize - 7, 6, cardQrSize, 2);
  }

  return doc.buildBytes();
}

export function downloadOrnamentLabelPdf(payload: Parameters<typeof buildOrnamentLabelPdfBytes>[0]) {
  const bytes = buildOrnamentLabelPdfBytes(payload);
  const code = String(payload.ornament?.ornament_code || 'ORNAMENT').replace(/[^A-Za-z0-9_-]/g, '_');
  const tag = payload.layout ? `${payload.layout}_${payload.labelSize || '81x12mm'}` : 'Tag';
  triggerPdfBlobDownload(bytes, `${tag}_${code}.pdf`);
}

function drawTwoSectionJewelleryTagOnDoc(
  doc: PdfDocBuilder,
  bodyW: number,
  bodyH: number,
  stripL: number,
  stripW: number,
  ornament: Record<string, any>,
  opts: {
    showName: string;
    fieldsConfig?: LabelFieldConfig[];
    cornerRadiusMm?: number;
    printMarginMm?: number;
    printDensity?: number;
  }
) {
  const barVal = String(ornament.barcode || ornament.ornament_code || ornament.sku || '').trim();
  const realHuid = hasVerifiedHuid(ornament);
  const activeFields = [...(opts.fieldsConfig && opts.fieldsConfig.length > 0 ? opts.fieldsConfig : DEFAULT_LABEL_FIELDS)]
    .filter((f) => f.enabled && f.key !== 'type')
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const getField = (key: LabelFieldConfig['key']) => activeFields.find((f) => f.key === key);

  const barField = getField('barcode');
  const nameField = getField('name');
  const purityField = getField('purity');
  const huidField = getField('huid');
  const shopField = getField('shop_name');
  const gwField = getField('gross_weight');
  const nwField = getField('net_weight');
  const chgField = getField('charge');
  const sizeField = getField('size');

  const totalChargesNum =
    Math.round(
      (Number(ornament.making_cost ?? ornament.making_charge ?? 0) +
        Number(ornament.stone_cost || 0) +
        Number(ornament.hallmark_charge || 0) +
        Number(ornament.other_cost || 0)) *
        100
    ) / 100;

  // Authentic saved values only — missing HUID and Size remain strictly blank.
  const rawPurity = (purityField?.customValue?.trim() || formatLabelPurity(ornament)).trim();
  const rawHuid = realHuid ? String(ornament.huid).trim().toUpperCase() : '';
  const rawShop = (shopField?.customValue?.trim() || opts.showName || 'BANSI JEWELLERS').toUpperCase();
  const rawGw = (gwField?.customValue?.trim() || `${Number(ornament.gross_weight || 0).toFixed(3)}`).trim();
  const rawNw = (nwField?.customValue?.trim() || `${Number(ornament.net_weight || 0).toFixed(3)}`).trim();
  const rawChg = (
    chgField?.customValue?.trim() ||
    (totalChargesNum > 0
      ? `Rs.${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(totalChargesNum)}`
      : '')
  )
    .replace(/₹/g, 'Rs.')
    .trim();
  const rawSizeCandidate = (sizeField?.customValue?.trim() || String(ornament.size || '')).trim();
  const rawSize =
    rawSizeCandidate &&
    rawSizeCandidate !== '-' &&
    rawSizeCandidate.toLowerCase() !== 'na' &&
    rawSizeCandidate.toLowerCase() !== 'n/a'
      ? rawSizeCandidate
      : '';

  // Reference image palette: Steel Blue, Crimson Red, Slate Grey adhesive tail, Crisp White, Deep Charcoal
  const safeDensity = Math.max(
    MIN_PRINT_DENSITY,
    Math.min(MAX_PRINT_DENSITY, Number(opts.printDensity ?? DEFAULT_PRINT_DENSITY) || DEFAULT_PRINT_DENSITY)
  );
  const densityScale = safeDensity >= 100 ? 1 : Math.max(0.75, safeDensity / 100);
  const STEEL_BLUE: [number, number, number] = [0.122 * densityScale, 0.435 * densityScale, 0.659 * densityScale];
  const BLUE_TINT: [number, number, number] = [0.933, 0.961, 0.984];
  const CRIMSON_RED: [number, number, number] = [0.725 * densityScale, 0.110 * densityScale, 0.110 * densityScale];
  const ADHESIVE_GREY: [number, number, number] = [0.776, 0.796, 0.824];
  const CHARCOAL: [number, number, number] = [0.118 * densityScale, 0.141 * densityScale, 0.188 * densityScale];
  const DIVIDER_GREY: [number, number, number] = [0.392, 0.455, 0.545];
  const WHITE: [number, number, number] = [1, 1, 1];

  const safeMarginMm = Math.max(
    MIN_PRINT_MARGIN_MM,
    Math.min(MAX_PRINT_MARGIN_MM, Number(opts.printMarginMm ?? DEFAULT_PRINT_MARGIN_MM))
  );
  const safeCornerMm = Math.max(
    MIN_CORNER_RADIUS_MM,
    Math.min(MAX_CORNER_RADIUS_MM, Number(opts.cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM))
  );

  // Build ordered right-section entries first so line spacing matches SVG preview 1:1
  const sec2OrderedLines: Array<{
    text: string;
    isShop?: boolean;
    bold?: boolean;
    serif?: boolean;
    color?: [number, number, number];
  }> = [];
  for (const fld of activeFields) {
    if (fld.key === 'shop_name') {
      sec2OrderedLines.push({ text: rawShop, isShop: true, bold: true, serif: true, color: STEEL_BLUE });
    } else if (fld.key === 'gross_weight') {
      sec2OrderedLines.push({ text: `${fld.label || 'G.W.'}: ${rawGw}`, bold: true, color: CHARCOAL });
    } else if (fld.key === 'net_weight') {
      sec2OrderedLines.push({ text: `${fld.label || 'N.W.'}: ${rawNw}`, bold: true, color: CHARCOAL });
    } else if (fld.key === 'charge') {
      sec2OrderedLines.push({ text: `${fld.label || 'L.'}: ${rawChg}`, bold: true, color: STEEL_BLUE });
    } else if (fld.key === 'size') {
      sec2OrderedLines.push({ text: `${fld.label || 'SIZE'}: ${rawSize}`, bold: Boolean(rawSize), color: rawSize ? CRIMSON_RED : DIVIDER_GREY });
    }
  }

  const bwMm = (bodyW * 25.4) / 72;
  const bhMm = (bodyH * 25.4) / 72;
  const slMm = (stripL * 25.4) / 72;
  const swMm = (stripW * 25.4) / 72;
  const vl = computeLoopTagVectorLayout(bwMm, bhMm, slMm, swMm, safeMarginMm, rawPurity, sec2OrderedLines.length);
  const toPdfY = (topDownMm: number) => bodyH - mmToPt(topDownMm);

  // 1. ONE continuous white loop-tag silhouette with Deep Charcoal outline
  doc.drawLoopTagOutline(bodyW, bodyH, stripL, stripW, WHITE, CHARCOAL, 0.5, mmToPt(safeCornerMm));

  // 2. Grey adhesive zone on right tail strip (leaving 5mm white non-adhesive tip on standard 27mm tail)
  const adhesivePt = mmToPt(vl.strip.adhesiveW);
  const stripHpt = mmToPt(vl.strip.h);
  const stripBottomY = toPdfY(vl.strip.y + vl.strip.h);
  doc.drawBox(mmToPt(vl.strip.x) - 0.15, stripBottomY, adhesivePt + 0.15, stripHpt, ADHESIVE_GREY);
  doc.drawLine(mmToPt(vl.strip.tipDividerX), stripBottomY, mmToPt(vl.strip.tipDividerX), stripBottomY + stripHpt, 0.35, CRIMSON_RED, false);

  // 3. Subtle steel-blue top tint, steel-blue top bar, crimson-red bottom bar
  const padInset = mmToPt(0.7);
  doc.drawBox(padInset, toPdfY(vl.tintBandH), bodyW - padInset * 2, mmToPt(vl.tintBandH - vl.topAccentH), BLUE_TINT);
  doc.drawBox(padInset, toPdfY(vl.topAccentH), bodyW - padInset * 2, mmToPt(vl.topAccentH), STEEL_BLUE);
  doc.drawBox(padInset, 0.3, bodyW - padInset * 2, mmToPt(vl.bottomAccentH), CRIMSON_RED);

  // 4. Vertical dashed divider at exact midpoint (27mm on 54mm body)
  const splitX = mmToPt(vl.splitX);
  doc.drawLine(splitX, toPdfY(vl.foldY2), splitX, toPdfY(vl.foldY1), 0.45, DIVIDER_GREY, true);

  // ----- LEFT SECTION (27×12 mm): High-contrast unique QR Code + ID, Crimson Purity Badge, Short Name, HUID -----
  const qrPayload = buildOrnamentLabelQrPayload(ornament);
  const qrXPt = mmToPt(vl.left.qr.x);
  const qrSizePt = mmToPt(vl.left.qr.size);
  const qrBottomPt = toPdfY(vl.left.qr.y + vl.left.qr.size);
  doc.drawBox(qrXPt, qrBottomPt, qrSizePt, qrSizePt, WHITE, DIVIDER_GREY, 0.18);
  doc.drawVectorQr(qrPayload, qrXPt + 0.12, qrBottomPt + 0.12, qrSizePt - 0.24, 2);

  if (barField && barVal) {
    const idFontPt = mmToPt(vl.left.idFont);
    const maxIdChars = Math.max(6, Math.floor((mmToPt(vl.splitX - vl.left.idX) - mmToPt(purityField && rawPurity ? vl.left.purityBadge.w + 0.85 : 0.85)) / (idFontPt * 0.54)));
    doc.drawText(
      { text: `${barField.label || 'ID'}: ${barVal}`.slice(0, maxIdChars), x: mmToPt(vl.left.idX), bold: true, size: idFontPt, colorRgb: STEEL_BLUE },
      toPdfY(vl.left.idY)
    );
  }
  if (purityField && rawPurity) {
    const bx = mmToPt(vl.left.purityBadge.x);
    const by = toPdfY(vl.left.purityBadge.y + vl.left.purityBadge.h);
    const bwPt = mmToPt(vl.left.purityBadge.w);
    const bhPt = mmToPt(vl.left.purityBadge.h);
    doc.drawBox(bx, by, bwPt, bhPt, CRIMSON_RED);
    doc.drawText(
      { text: rawPurity, align: 'center', centerX: mmToPt(vl.left.purityBadge.textX), bold: true, size: mmToPt(vl.left.purityBadge.font), colorRgb: WHITE },
      toPdfY(vl.left.purityBadge.textY)
    );
  }
  if (nameField) {
    const nameFontPt = mmToPt(vl.left.nameFont);
    const maxNameChars = Math.max(8, Math.floor(mmToPt(vl.left.maxW) / (nameFontPt * 0.52)));
    const cleanPdfName = String(nameField.customValue?.trim() || ornament.name || ornament.ornament_code || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, maxNameChars)
      .trimEnd();
    if (cleanPdfName) {
      doc.drawText({ text: cleanPdfName, x: mmToPt(vl.left.x), bold: true, size: nameFontPt, colorRgb: CHARCOAL }, toPdfY(vl.left.nameY));
    }
  }
  if (huidField) {
    const huidFontPt = mmToPt(vl.left.huidFont);
    const maxHuidChars = Math.max(10, Math.floor(mmToPt(vl.left.maxW) / (huidFontPt * 0.54)));
    doc.drawText(
      {
        text: `${huidField.label || 'HUID'}: ${rawHuid}`.slice(0, maxHuidChars),
        x: mmToPt(vl.left.x),
        bold: true,
        size: huidFontPt,
        colorRgb: rawHuid ? CRIMSON_RED : DIVIDER_GREY,
      },
      toPdfY(vl.left.huidY)
    );
  }

  // ----- RIGHT SECTION (27×12 mm): CENTER-ALIGNED BANSI JEWELLERS (Steel Blue), G.W., N.W., L., Editable SIZE -----
  const shopFontPt = mmToPt(vl.right.shopFont);
  const detailFontPt = mmToPt(vl.right.detailFont);
  const rightCenterPt = mmToPt(vl.right.centerX);
  const rightXPt = mmToPt(vl.right.x);
  for (let i = 0; i < sec2OrderedLines.length; i++) {
    const line = sec2OrderedLines[i];
    const lineFont = line.isShop ? shopFontPt : detailFontPt;
    const maxChars = Math.max(8, Math.floor(mmToPt(vl.right.maxW) / (lineFont * (line.isShop ? 0.54 : 0.52))));
    const displayTxt = line.text.slice(0, maxChars);
    const yPt = toPdfY(vl.right.lineYs[i] ?? vl.right.lineYs[vl.right.lineYs.length - 1]);
    if (line.isShop) {
      doc.drawText(
        { text: displayTxt, align: 'center', centerX: rightCenterPt, bold: true, serif: true, size: lineFont, colorRgb: line.color || STEEL_BLUE },
        yPt
      );
    } else {
      doc.drawText(
        { text: displayTxt, x: rightXPt, bold: Boolean(line.bold), serif: Boolean(line.serif), size: lineFont, colorRgb: line.color || CHARCOAL },
        yPt
      );
    }
  }
}

export function buildMultiOrnamentLabelsPdfBytes(payload: {
  company?: Record<string, any> | null;
  ornaments: Array<Record<string, any>>;
  labelSize?: OrnamentLabelSize;
  customWidthMm?: number;
  customHeightMm?: number;
  stripLengthMm?: number;
  stripWidthMm?: number;
  cornerRadiusMm?: number;
  printMarginMm?: number;
  printDensity?: number;
  showroomName?: string;
  fieldsConfig?: LabelFieldConfig[];
  copiesPerOrnament?: number;
}): Uint8Array {
  const {
    company,
    ornaments,
    labelSize = '81x12mm',
    customWidthMm = DEFAULT_BODY_WIDTH_MM,
    customHeightMm = DEFAULT_BODY_HEIGHT_MM,
    stripLengthMm = DEFAULT_STRIP_LENGTH_MM,
    stripWidthMm = DEFAULT_STRIP_WIDTH_MM,
    cornerRadiusMm = DEFAULT_CORNER_RADIUS_MM,
    printMarginMm = DEFAULT_PRINT_MARGIN_MM,
    printDensity = DEFAULT_PRINT_DENSITY,
    showroomName,
    fieldsConfig,
    copiesPerOrnament = 1,
  } = payload;
  const list = ornaments.length > 0 ? ornaments : [];
  if (list.length === 0) {
    throw new Error('Select at least one ornament to generate multi-label PDF.');
  }
  const copies = Math.max(1, Math.min(100, Math.round(copiesPerOrnament || 1)));
  const showName = showroomName?.trim() || company?.legal_name || company?.name || 'BANSI JEWELLERS';
  const { widthMm, heightMm } = resolveLabelDimensionsMm(labelSize, customWidthMm, customHeightMm);
  const clamped = clampStripDimensionsMm(stripLengthMm, stripWidthMm, heightMm);
  const geo = computeLoopTagGeometry(widthMm, heightMm, clamped.stripLengthMm, clamped.stripWidthMm, cornerRadiusMm);
  const totalW = mmToPt(geo.totalWidth);
  const bodyW = mmToPt(geo.bodyWidth);
  const bodyH = mmToPt(geo.bodyHeight);
  const stripL = mmToPt(geo.stripLength);
  const stripW = mmToPt(geo.stripWidth);
  const doc = new PdfDocBuilder({ pageWidth: totalW, pageHeight: bodyH, margin: 0.8, suppressFooter: true });

  let first = true;
  for (const orn of list) {
    for (let c = 0; c < copies; c++) {
      if (!first) doc.newPage();
      first = false;
      drawTwoSectionJewelleryTagOnDoc(doc, bodyW, bodyH, stripL, stripW, orn, {
        showName,
        fieldsConfig,
        cornerRadiusMm: geo.cornerRadius,
        printMarginMm,
        printDensity,
      });
    }
  }
  return doc.buildBytes();
}

export function downloadMultiOrnamentLabelsPdf(payload: Parameters<typeof buildMultiOrnamentLabelsPdfBytes>[0]) {
  const bytes = buildMultiOrnamentLabelsPdfBytes(payload);
  const count = payload.ornaments.length * Math.max(1, Math.round(payload.copiesPerOrnament || 1));
  triggerPdfBlobDownload(bytes, `Jewellery_Labels_${count}_${payload.labelSize || '81x12mm'}.pdf`);
}

export function buildOrnamentTagPdfBytes(payload: {
  company?: Record<string, any> | null;
  ornament: Record<string, any>;
  bom?: Array<Record<string, any>>;
}): Uint8Array {
  return buildOrnamentLabelPdfBytes({ ...payload, layout: 'spec', labelSize: 'a4' });
}

export function downloadOrnamentTagPdf(payload: Parameters<typeof buildOrnamentTagPdfBytes>[0]) {
  const bytes = buildOrnamentTagPdfBytes(payload);
  const code = String(payload.ornament?.ornament_code || 'ORNAMENT').replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `Tag_${code}.pdf`);
}

export function buildSlipPdfBytes(input: PdfSlipInput): Uint8Array {
  const showName = input.company?.legal_name || input.company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | ${input.docType} ${input.docNo}` });

  doc.drawLetterhead({
    showName,
    docBadge: input.docType.toUpperCase(),
    subline: `${input.company?.address || input.branchName || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${input.company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${input.company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${input.company?.hm_license_no || '799027908'}`,
  });

  doc.drawRow([
    { text: `Document No: ${input.docNo}`, x: 36, bold: true, size: 10 },
    { text: `Date: ${input.docDate || '-'} ${input.status ? `| Status: ${input.status}` : ''}`, x: 320, size: 9, align: 'right', rightX: 557 },
  ]);
  if (input.partyName) {
    doc.drawRow([
      { text: `${input.partyTitle || 'Party'}: ${input.partyName}`, x: 36, bold: true, size: 9.5, maxChars: 65 },
      { text: input.partySub || '', x: 320, size: 8.5, align: 'right', rightX: 557, maxChars: 40 },
    ]);
  }
  if (input.metaPairs && input.metaPairs.length > 0) {
    for (let i = 0; i < input.metaPairs.length; i += 2) {
      const a = input.metaPairs[i];
      const b = input.metaPairs[i + 1];
      doc.drawRow([
        { text: `${a.label}: ${a.value}`, x: 36, size: 8.5, maxChars: 48 },
        { text: b ? `${b.label}: ${b.value}` : '', x: 310, size: 8.5, maxChars: 45 },
      ]);
    }
  }
  doc.drawRule(0.7, 0.78);

  if (input.columns && input.columns.length > 0 && input.rows) {
    doc.drawTable({
      columns: input.columns,
      rows: input.rows,
      continuationTitle: `${input.docType} ${input.docNo}`,
    });
  }

  if (input.summaryRows && input.summaryRows.length > 0) {
    doc.ensureSpace(input.summaryRows.length * 16 + 30);
    doc.drawRule(0.6, 0.8);
    for (const s of input.summaryRows) {
      doc.drawRow([
        { text: s.label, x: 240, bold: Boolean(s.bold), size: s.bold ? 9.5 : 8.5, maxChars: 42 },
        { text: s.value, x: 430, bold: Boolean(s.bold), size: s.bold ? 9.5 : 8.5, align: 'right', rightX: 557 },
      ]);
    }
  }

  if (input.notes) {
    doc.advance(8);
    doc.drawWrappedLine(`Notes: ${input.notes}`, 8, false, 95, [0.4, 0.38, 0.35]);
  }

  doc.advance(16);
  doc.drawRow([
    { text: 'Customer / Party Signature', x: 38, size: 8, colorRgb: [0.4, 0.38, 0.35] },
    { text: `Authorised Signatory (${showName})`, x: 320, size: 8, align: 'right', rightX: 557, colorRgb: [0.4, 0.38, 0.35] },
  ]);

  return doc.buildBytes();
}

export function downloadSlipPdf(input: PdfSlipInput) {
  const bytes = buildSlipPdfBytes(input);
  const name = String(input.filename || input.docNo || input.docType).replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${name}.pdf`);
}

export function buildOrderPaymentReceiptPdfBytes(payload: {
  company?: Record<string, any> | null;
  payment: Record<string, any>;
  order: Record<string, any>;
  customer: Record<string, any>;
}): Uint8Array {
  const { company, payment, order, customer } = payload;
  const isSavingAdj = payment.payment_source === 'Savings';
  const receiptNo = String(payment.voucher_no || `ORD-PAY-${payment.id || '0'}`);
  return buildSlipPdfBytes({
    company,
    docType: isSavingAdj ? 'Order Savings Adjustment Receipt' : 'Order Advance Payment Receipt',
    docNo: receiptNo,
    docDate: String(payment.payment_date || '').slice(0, 10),
    status: String(order.status || 'Confirmed'),
    partyTitle: 'Customer',
    partyName: `${customer.full_name || '-'} (${customer.customer_code || '-'})`,
    partySub: `Mobile: ${customer.mobile || '-'}`,
    metaPairs: [
      { label: 'Jewellery Order No', value: String(order.order_no || '-') },
      { label: 'Ordered Item', value: `${order.item_name || '-'} (${order.metal_name || 'Gold'} ${order.purity_name || ''})` },
      { label: 'Payment Source', value: isSavingAdj ? `Monthly Savings (${payment.saving_account_no || '-'})` : 'Advance Receipt' },
      { label: 'Payment Mode', value: `${payment.payment_mode || '-'}${payment.reference_no ? ` (${payment.reference_no})` : ''}` },
      { label: 'Staff Recorded By', value: String(payment.created_by || 'Staff') },
      { label: 'Gross / Net Wt', value: `${Number(order.gross_weight || 0).toFixed(3)}g / ${Number(order.net_weight || 0).toFixed(3)}g` },
    ],
    summaryRows: [
      { label: 'Total Estimated Order Amount', value: fmtRs(order.total_amount) },
      { label: 'Receipt Amount Received / Adjusted Now', value: fmtRs(payment.amount), bold: true },
      { label: 'Total Old Gold Exchange Adjusted', value: `-${fmtRs(order.old_gold_adjusted || 0)}` },
      { label: 'Total Monthly Savings Adjusted', value: `-${fmtRs(order.saving_adjusted || 0)}` },
      { label: 'Total Advance Payments Received', value: `-${fmtRs(order.advance_paid || 0)}` },
      { label: 'Remaining Order Balance Due', value: fmtRs(order.remaining_balance || 0), bold: true },
    ],
    notes: payment.remarks || undefined,
    filename: receiptNo,
  });
}

export function downloadOrderPaymentReceiptPdf(payload: Parameters<typeof buildOrderPaymentReceiptPdfBytes>[0]) {
  const bytes = buildOrderPaymentReceiptPdfBytes(payload);
  const no = String(payload.payment?.voucher_no || `ORD_PAY_${payload.payment?.id || '0'}`).replace(/[^A-Za-z0-9_-]/g, '_');
  triggerPdfBlobDownload(bytes, `${no}.pdf`);
}
