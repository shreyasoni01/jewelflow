// Node-callable %PDF-1.4 binary generator for backend export endpoints

function sanitizePdfText(input) {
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

function fmtRs(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${num < 0 ? '-' : ''}Rs.${formatted}`;
}

function approxTextWidth(text, size, bold = false) {
  return text.length * size * (bold ? 0.55 : 0.51);
}

const ONES_WORDS = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS_WORDS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n) {
  if (n < 20) return ONES_WORDS[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS_WORDS[t]} ${ONES_WORDS[o]}` : TENS_WORDS[t];
}

function threeDigitsToWords(n) {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts = [];
  if (h > 0) parts.push(`${ONES_WORDS[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(num) {
  if (num === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(num / 10000000);
  const remAfterCrore = num % 10000000;
  const lakh = Math.floor(remAfterCrore / 100000);
  const remAfterLakh = remAfterCrore % 100000;
  const thousand = Math.floor(remAfterLakh / 1000);
  const hundreds = remAfterLakh % 1000;
  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundreds > 0) parts.push(threeDigitsToWords(hundreds));
  return parts.join(' ').trim();
}

export function numberToIndianCurrencyWords(amount) {
  const val = Number(amount || 0);
  if (!Number.isFinite(val)) return 'Rupees Zero Only';
  const absPaiseTotal = Math.round(Math.abs(val) * 100);
  const rupees = Math.floor(absPaiseTotal / 100);
  const paise = absPaiseTotal % 100;
  const prefix = val < 0 ? 'Minus ' : '';
  const rupeePart = `${integerToIndianWords(rupees)} ${rupees === 1 ? 'Rupee' : 'Rupees'}`;
  const paisePart = paise > 0 ? ` and ${twoDigitsToWords(paise)} Paise` : '';
  return `${prefix}${rupeePart}${paisePart} Only`;
}

class PdfDocBuilder {
  constructor(opts = {}) {
    const landscape = Boolean(opts?.landscape);
    this.pages = [[]];
    this.pageWidth = landscape ? 841.89 : 595.28;
    this.pageHeight = landscape ? 595.28 : 841.89;
    this.margin = opts?.margin ?? 36;
    this.y = this.pageHeight - 36;
    this.footerLabel = opts?.footerLabel || 'Bansi Jewellers ERP';
  }
  get currentPage() { return this.pages[this.pages.length - 1]; }
  get usableWidth() { return this.pageWidth - this.margin * 2; }
  newPage() { this.pages.push([]); this.y = this.pageHeight - 42; }
  ensureSpace(pt) { if (this.y - pt < 48) { this.newPage(); return true; } return false; }
  advance(pt) { this.y -= pt; }
  drawRule(t = 0.6, g = 0.82) {
    this.ensureSpace(10);
    this.currentPage.push(`q ${g.toFixed(2)} G ${t.toFixed(2)} w ${this.margin} ${this.y.toFixed(2)} m ${(this.pageWidth - this.margin).toFixed(2)} ${this.y.toFixed(2)} l S Q`);
    this.y -= 8;
  }
  drawFillBand(h, rgb = [0.97, 0.95, 0.91]) {
    this.ensureSpace(h + 4);
    const b = this.y - h + 4;
    this.currentPage.push(`q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${this.margin} ${b.toFixed(2)} ${this.usableWidth.toFixed(2)} ${h.toFixed(2)} re f Q`);
  }
  getY() { return this.y; }
  pushRaw(cmd) { this.currentPage.push(cmd); }
  drawLine(x1, y1, x2, y2, thickness = 0.6, rgb = [0.84, 0.81, 0.76], dashed = false) {
    const dashCmd = dashed ? '[2.5 2] 0 d ' : '';
    this.currentPage.push(`q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${thickness.toFixed(2)} w ${dashCmd}${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`);
  }
  drawBox(x, bottomY, w, h, fillRgb, strokeRgb, strokeW = 0.6) {
    const strokeCmd = strokeRgb
      ? `${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG ${strokeW.toFixed(2)} w ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`
      : `${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`;
    this.currentPage.push(`q ${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg ${strokeCmd} Q`);
  }
  drawText(opts, yOverride) {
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
    this.currentPage.push(`BT ${font} ${size.toFixed(1)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(2)} ${targetY.toFixed(2)} Tm (${clean}) Tj ET`);
  }
  drawRow(cols, h = 14) {
    this.ensureSpace(h + 4);
    for (const c of cols) {
      const raw = String(c.text ?? '');
      const txt = c.maxChars && raw.length > c.maxChars ? `${raw.slice(0, Math.max(1, c.maxChars - 2))}..` : raw;
      this.drawText({ ...c, text: txt }, this.y);
    }
    this.y -= h;
  }
  drawWrappedLine(text, size = 8.5, bold = false, maxChars = 95, colorRgb) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (next.length > maxChars) {
        this.ensureSpace(12);
        this.drawText({ text: line, size, bold, colorRgb });
        this.y -= 11.5;
        line = w;
      } else line = next;
    }
    if (line) {
      this.ensureSpace(12);
      this.drawText({ text: line, size, bold, colorRgb });
      this.y -= 11.5;
    }
  }
  drawLetterhead({ showName, docBadge, subline }) {
    this.drawFillBand(44, [0.07, 0.08, 0.1]);
    this.advance(13);
    this.drawText({ text: showName, bold: true, size: 13, colorRgb: [0.83, 0.66, 0.33] });
    this.drawText({ text: docBadge, bold: true, size: 10.5, align: 'right', colorRgb: [1, 1, 1] });
    this.advance(15);
    if (subline) this.drawText({ text: subline, size: 7.8, colorRgb: [0.85, 0.85, 0.85] });
    this.advance(20);
  }
  drawTable({ columns, rows, totalsRow, continuationTitle, rowHeight = 13.5, fontSize = 7.8 }) {
    const isDense = columns.length >= 12;
    const minWeight = isDense ? 0.3 : 0.5;
    const totalWeight = columns.reduce((s, c) => s + Math.max(minWeight, c.widthWeight ?? 1), 0);
    const pad = isDense ? 2 : 4;
    let cx = this.margin + 2;
    const cols = columns.map((c) => {
      const w = (Math.max(minWeight, c.widthWeight ?? 1) / totalWeight) * (this.usableWidth - 4);
      const sx = cx;
      const ex = cx + w;
      cx = ex;
      return {
        ...c,
        x: sx + pad,
        rightX: ex - pad,
        maxChars: c.maxChars ?? Math.max(isDense ? 3 : 6, Math.floor((w - pad * 2) / (fontSize * 0.52))),
      };
    });
    const header = (cont) => {
      if (cont && continuationTitle) {
        this.drawText({ text: `${continuationTitle} (continued)`, size: 8.5, bold: true, colorRgb: [0.45, 0.35, 0.15] }, this.y);
        this.y -= 12;
      }
      this.drawFillBand(17, [0.95, 0.93, 0.87]);
      this.y -= 9;
      for (const c of cols) {
        const hdr = c.header.length > c.maxChars ? `${c.header.slice(0, c.maxChars - 1)}.` : c.header;
        this.drawText({ text: hdr, x: c.x, rightX: c.rightX, align: c.align || 'left', bold: true, size: fontSize });
      }
      this.y -= 12;
    };
    this.ensureSpace(34);
    header(false);
    rows.forEach((r, idx) => {
      if (this.y - (rowHeight + 4) < 48) { this.newPage(); header(true); }
      if (idx % 2 === 1) {
        this.currentPage.push(`q 0.985 0.980 0.968 rg ${this.margin} ${(this.y - rowHeight + 9).toFixed(2)} ${this.usableWidth.toFixed(2)} ${rowHeight.toFixed(2)} re f Q`);
      }
      for (const c of cols) {
        const s = String(r[c.key] ?? '-');
        this.drawText({ text: s.length > c.maxChars ? `${s.slice(0, Math.max(1, c.maxChars - 2))}..` : s, x: c.x, rightX: c.rightX, align: c.align || 'left', size: fontSize });
      }
      this.y -= rowHeight;
    });
    if (totalsRow) {
      if (this.y - 22 < 48) { this.newPage(); header(true); }
      this.drawFillBand(16, [0.96, 0.93, 0.85]);
      this.y -= 9;
      for (const c of cols) {
        const raw = totalsRow[c.key];
        if (raw !== undefined && raw !== null && raw !== '') {
          const s = String(raw);
          this.drawText({
            text: s.length > c.maxChars ? `${s.slice(0, Math.max(1, c.maxChars - 2))}..` : s,
            x: c.x,
            rightX: c.rightX,
            align: c.align || 'left',
            bold: true,
            size: fontSize,
          });
        }
      }
      this.y -= 14;
    }
  }
  buildBytes() {
    const totalPages = this.pages.length;
    const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>'];
    const baseObjId = 6;
    const kids = Array.from({ length: totalPages }, (_, i) => `${baseObjId + i * 2} 0 R`).join(' ');
    objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${totalPages} >>`);
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
    for (let i = 0; i < totalPages; i++) {
      const contentId = baseObjId + i * 2 + 1;
      const leftTxt = sanitizePdfText(`${this.footerLabel} | Generated: ${generatedAt}`);
      const rightTxt = sanitizePdfText(`Page ${i + 1} of ${totalPages}`);
      const rx = this.pageWidth - this.margin - approxTextWidth(rightTxt, 7.5, false);
      const footer = [
        `q 0.84 G 0.50 w ${this.margin} 30.00 m ${(this.pageWidth - this.margin).toFixed(2)} 30.00 l S Q`,
        `BT /F1 7.5 Tf 0.420 0.400 0.370 rg 1 0 0 1 ${this.margin.toFixed(2)} 19.00 Tm (${leftTxt}) Tj ET`,
        `BT /F2 7.5 Tf 0.250 0.230 0.200 rg 1 0 0 1 ${rx.toFixed(2)} 19.00 Tm (${rightTxt}) Tj ET`,
      ];
      const streamBody = [...this.pages[i], ...footer].join('\n');
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth.toFixed(2)} ${this.pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`);
      objs.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`);
    }
    const headerBytes = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a];
    const chunks = [];
    const offsets = [0];
    let cursor = headerBytes.length;
    objs.forEach((b, idx) => {
      offsets.push(cursor);
      const entry = `${idx + 1} 0 obj\n${b}\nendobj\n`;
      chunks.push(entry);
      cursor += entry.length;
    });
    const xrefStart = cursor;
    chunks.push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= objs.length; i++) chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    chunks.push(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);
    const tail = chunks.join('');
    const out = new Uint8Array(headerBytes.length + tail.length);
    out.set(headerBytes, 0);
    for (let i = 0; i < tail.length; i++) out[headerBytes.length + i] = tail.charCodeAt(i) & 0xff;
    return out;
  }
}

function fmtPlainInr(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${num < 0 ? '-' : ''}${formatted}`;
}

function formatInvoiceDateLabel(raw) {
  const s = String(raw || '').trim();
  if (!s) return '-';
  const parsed = new Date(s.includes('T') ? s : `${s}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return s;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function resolveItemHsnCode(it) {
  const raw = String(it.hsn_code || it.hsnCode || '').trim();
  if (raw) return raw;
  const metal = String(it.metal_name || '').toLowerCase();
  if (metal.includes('silver')) return '7114';
  return '7113';
}

function resolveItemHuid(it) {
  return String(it.huid || it.ornament_huid || '').trim();
}

function clipText(val, maxChars) {
  const s = String(val ?? '');
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 2))}..` : s;
}

export function buildInvoicePdfBytes({ company, invoice, items = [], payments = [], oldGoldExchanges = [], savingAdjustments = [] }) {
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const margin = 16;
  const doc = new PdfDocBuilder({
    landscape: true,
    margin,
    footerLabel: `${showName} | Tax Invoice ${invoice.invoice_no} (A4 Landscape)`,
  });
  const rightEdge = doc.pageWidth - margin;
  const usableW = doc.usableWidth;

  const INK = [0.071, 0.078, 0.102];
  const BODY = [0.239, 0.220, 0.188];
  const MUTED = [0.341, 0.322, 0.290];
  const SOFT_MUTED = [0.408, 0.384, 0.349];
  const GOLD = [0.714, 0.537, 0.220];
  const GOLD_DARK = [0.561, 0.408, 0.141];
  const GOLD_BRIGHT = [0.788, 0.620, 0.298];
  const BORDER_OUTER = [0.847, 0.820, 0.773];
  const BORDER_CELL = [0.902, 0.878, 0.831];
  const HEADER_BG = [0.980, 0.961, 0.918];
  const TOTAL_BG = [0.961, 0.937, 0.886];
  const ZEBRA_BG = [0.988, 0.984, 0.973];
  const CARD_BG = [0.980, 0.973, 0.957];
  const EMERALD = [0.024, 0.471, 0.341];
  const EMERALD_BG = [0.925, 0.992, 0.961];
  const AMBER = [0.573, 0.251, 0.055];
  const AMBER_BG = [1.0, 0.984, 0.922];

  // 1. White Showroom Letterhead (Enlarged Logo & Typography)
  const topY = doc.pageHeight - 18;
  const badgeSize = 44;
  const badgeX = margin;
  const badgeBottom = topY - badgeSize;
  doc.drawBox(badgeX, badgeBottom, badgeSize, badgeSize, INK, GOLD_BRIGHT, 1.2);
  const gx = badgeX + badgeSize / 2;
  const gy = badgeBottom + badgeSize / 2;
  doc.pushRaw(
    `q ${GOLD_BRIGHT[0].toFixed(3)} ${GOLD_BRIGHT[1].toFixed(3)} ${GOLD_BRIGHT[2].toFixed(3)} RG 1.15 w ` +
      `${(gx - 7.4).toFixed(2)} ${(gy + 8.2).toFixed(2)} m ` +
      `${(gx + 7.4).toFixed(2)} ${(gy + 8.2).toFixed(2)} l ` +
      `${(gx + 12.2).toFixed(2)} ${(gy + 1.6).toFixed(2)} l ` +
      `${gx.toFixed(2)} ${(gy - 10.8).toFixed(2)} l ` +
      `${(gx - 12.2).toFixed(2)} ${(gy + 1.6).toFixed(2)} l h S ` +
      `${(gx - 12.2).toFixed(2)} ${(gy + 1.6).toFixed(2)} m ${(gx + 12.2).toFixed(2)} ${(gy + 1.6).toFixed(2)} l S ` +
      `${(gx - 7.4).toFixed(2)} ${(gy + 8.2).toFixed(2)} m ${(gx - 3.6).toFixed(2)} ${(gy + 1.6).toFixed(2)} l ${gx.toFixed(2)} ${(gy - 10.8).toFixed(2)} l S ` +
      `${(gx + 7.4).toFixed(2)} ${(gy + 8.2).toFixed(2)} m ${(gx + 3.6).toFixed(2)} ${(gy + 1.6).toFixed(2)} l ${gx.toFixed(2)} ${(gy - 10.8).toFixed(2)} l S Q`
  );

  const brandX = badgeX + badgeSize + 12;
  doc.drawText({ text: showName, x: brandX, serif: true, bold: true, size: 19.0, colorRgb: INK }, topY - 14);
  doc.drawText({ text: company?.address || 'Old Chandi Bazar, Jamnagar 3610001', x: brandX, size: 8.6, colorRgb: MUTED }, topY - 25.5);
  doc.drawText(
    { text: `Phone: ${company?.phone || invoice.branch_phone || '+91 97120 50447, +91 98252 43727'} - Email: ${company?.email || 'bansijewellers4@gmail.com'}`, x: brandX, size: 8.6, colorRgb: MUTED },
    topY - 36
  );
  doc.drawText(
    { text: `GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} - HM License No.: ${company?.hm_license_no || '799027908'}`, x: brandX, bold: true, size: 8.6, colorRgb: INK },
    topY - 46.5
  );

  const reprintCount = Number(invoice.reprint_count || 0);
  if (reprintCount > 0) {
    const tagTxt = `REPRINT #${reprintCount}`;
    const tagW = approxTextWidth(tagTxt, 7.4, true) + 12;
    const tagX = rightEdge - tagW;
    doc.drawBox(tagX, topY - 15.5, tagW, 13.5, AMBER_BG, [0.96, 0.62, 0.04], 0.75);
    doc.drawText({ text: tagTxt, align: 'center', centerX: tagX + tagW / 2, bold: true, size: 7.4, colorRgb: AMBER }, topY - 11.5);
    doc.drawText({ text: 'TAX INVOICE', align: 'right', rightX: tagX - 8, bold: true, size: 13.0, colorRgb: GOLD_DARK }, topY - 13);
  } else {
    doc.drawText({ text: 'TAX INVOICE', align: 'right', rightX: rightEdge, bold: true, size: 13.0, colorRgb: GOLD_DARK }, topY - 13);
  }
  doc.drawText({ text: String(invoice.invoice_no || '-'), align: 'right', rightX: rightEdge, bold: true, size: 12.2, colorRgb: INK }, topY - 26);
  doc.drawText(
    { text: `Date: ${formatInvoiceDateLabel(invoice.invoice_date)}${invoice.invoice_time ? ` ${invoice.invoice_time}` : ''}`, align: 'right', rightX: rightEdge, size: 8.6, colorRgb: MUTED },
    topY - 36.5
  );
  doc.drawText({ text: `Branch: ${invoice.branch_name || 'Jamnagar Showroom'}`, align: 'right', rightX: rightEdge, size: 8.6, colorRgb: MUTED }, topY - 46.5);

  const headerBottomY = topY - 56;
  doc.drawLine(margin, headerBottomY, rightEdge, headerBottomY, 2.0, GOLD);

  // 2. Customer & Status Strip
  let leftY = headerBottomY - 13;
  doc.drawText({ text: 'BILLED TO', x: margin, bold: true, size: 7.4, colorRgb: SOFT_MUTED }, leftY);
  leftY -= 12.5;
  doc.drawText({ text: clipText(invoice.customer_name || '-', 56), x: margin, bold: true, size: 11.5, colorRgb: INK }, leftY);
  leftY -= 11.5;
  doc.drawText({ text: `Contact: ${invoice.customer_mobile || '-'}`, x: margin, size: 8.7, colorRgb: MUTED }, leftY);
  const addrLine = [invoice.customer_address, invoice.customer_city, invoice.customer_state].filter(Boolean).join(', ');
  if (addrLine) {
    leftY -= 11;
    doc.drawText({ text: clipText(addrLine, 78), x: margin, size: 8.6, colorRgb: MUTED }, leftY);
  }
  const taxIds = [
    invoice.include_pan_on_invoice && invoice.customer_pan ? `PAN: ${invoice.customer_pan}` : '',
    invoice.customer_gstin ? `GSTIN: ${invoice.customer_gstin}` : '',
  ].filter(Boolean).join(' - ');
  if (taxIds) {
    leftY -= 10.5;
    doc.drawText({ text: taxIds, x: margin, size: 8.4, colorRgb: BODY }, leftY);
  }

  let rightY = headerBottomY - 13;
  const regimeLabel = Number(invoice.is_interstate) === 1 ? 'Interstate (IGST)' : 'Intrastate (CGST + SGST)';
  doc.drawText({ text: 'INVOICE STATUS & TAX', align: 'right', rightX: rightEdge, bold: true, size: 7.4, colorRgb: SOFT_MUTED }, rightY);
  rightY -= 12;
  doc.drawText({ text: String(invoice.status || 'Finalized'), align: 'right', rightX: rightEdge, bold: true, size: 9.6, colorRgb: INK }, rightY);
  rightY -= 11.2;
  doc.drawText({ text: `GST Regime: ${regimeLabel}`, align: 'right', rightX: rightEdge, size: 8.7, colorRgb: MUTED }, rightY);
  if (invoice.customer_gstin) {
    rightY -= 10.8;
    doc.drawText({ text: `Customer GSTIN: ${invoice.customer_gstin}`, align: 'right', rightX: rightEdge, size: 8.4, colorRgb: BODY }, rightY);
  }
  rightY -= 10.8;
  doc.drawText({ text: `Attended By: ${invoice.salesperson_name || 'Ankitbhai Soni'}`, align: 'right', rightX: rightEdge, size: 8.5, colorRgb: SOFT_MUTED }, rightY);

  const stripBottomY = Math.min(leftY, rightY) - 8;
  doc.drawLine(margin, stripBottomY, rightEdge, stripBottomY, 0.8, BORDER_CELL);
  doc.advance(doc.getY() - (stripBottomY - 12));

  doc.drawText(
    { text: `ITEMIZED JEWELLERY BILL PARTICULARS (${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'})`, x: margin, bold: true, size: 7.6, colorRgb: GOLD_DARK },
    doc.getY()
  );
  doc.drawText({ text: 'Weights in grams (g) - Amounts in INR (Rs.)', align: 'right', rightX: rightEdge, size: 7.6, colorRgb: SOFT_MUTED }, doc.getY());
  doc.advance(6);

  const calcMetalRs = (it) => {
    const qty = Number(it.quantity || 1);
    const net = Number(it.net_weight || 0);
    const rate = Number(it.locked_rate_per_gm || 0);
    if (it.metal_value !== null && it.metal_value !== undefined && it.metal_value !== '') {
      const mv = Number(it.metal_value);
      if (Number.isFinite(mv) && (mv > 0 || rate === 0 || net === 0)) return mv;
    }
    return Math.round((net * qty * rate + Number.EPSILON) * 100) / 100;
  };

  const colDefs = [
    { key: 'item', header: 'ITEM NAME', align: 'left', weight: 2.95, maxChars: 34 },
    { key: 'category', header: 'CATEGORY', align: 'left', weight: 1.25, maxChars: 14 },
    { key: 'metal', header: 'METAL TYPE', align: 'left', weight: 1.00, maxChars: 11 },
    { key: 'purity', header: 'PURITY', align: 'left', weight: 0.80, maxChars: 7 },
    { key: 'qty', header: 'QTY', align: 'right', weight: 0.56, maxChars: 5 },
    { key: 'gross', header: 'GROSS WT', align: 'right', weight: 1.04, maxChars: 10 },
    { key: 'net', header: 'NET WT', align: 'right', weight: 1.04, maxChars: 10 },
    { key: 'rate', header: 'METAL RATE', align: 'right', weight: 1.18, maxChars: 12 },
    { key: 'metalRs', header: 'METAL RS.', align: 'right', weight: 1.38, maxChars: 14 },
    { key: 'stone', header: 'STONE CHG', align: 'right', weight: 1.12, maxChars: 12 },
    { key: 'making', header: 'MAKING CHG', align: 'right', weight: 1.28, maxChars: 14 },
    { key: 'hallmark', header: 'HALLMARK', align: 'right', weight: 1.12, maxChars: 12 },
    { key: 'extra', header: 'EXTRA CHG', align: 'right', weight: 1.04, maxChars: 12 },
    { key: 'hsn', header: 'HSN CODE', align: 'center', weight: 0.96, maxChars: 9 },
  ];

  const totalW = colDefs.reduce((s, c) => s + c.weight, 0);
  let cx = margin;
  const cols = colDefs.map((c) => {
    const w = (c.weight / totalW) * usableW;
    const sx = cx;
    const ex = cx + w;
    cx = ex;
    return { ...c, sx, ex, w, pad: 2.8 };
  });

  const headFontSize = 6.2;
  const cellFontSize = 7.3;
  const subFontSize = 6.0;
  const headerH = 22;
  const drawTableHeader = (isCont) => {
    if (isCont) {
      doc.drawText({ text: `Tax Invoice ${invoice.invoice_no} - Itemized Particulars (continued)`, x: margin, bold: true, size: 8.6, colorRgb: GOLD_DARK }, doc.getY());
      doc.advance(7);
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
        { text: clipText(col.header, col.maxChars), x: col.sx + col.pad, rightX: col.ex - col.pad, centerX: (col.sx + col.ex) / 2, align: col.align, bold: true, size: headFontSize, colorRgb: BODY },
        yBot + (headerH - headFontSize) / 2
      );
    }
    doc.advance(headerH);
  };

  let totQty = 0, totGross = 0, totNet = 0, totMetalRs = 0, totStone = 0;
  let totMaking = 0, totWastage = 0, totHallmark = 0, totExtra = 0, totDisc = 0, totGst = 0, totLine = 0;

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

      totQty += qty; totGross += gross; totNet += net; totMetalRs += metalRs;
      totStone += stone; totMaking += making; totWastage += wastage;
      totHallmark += hallmark; totExtra += extra; totDisc += disc;
      totGst += gst; totLine += total;

      const rowH = 27.0;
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

      const line1Y = yTop - 11.2;
      const line2Y = yTop - 20.8;

      const c0 = cols[0];
      const idxPrefix = `${idx + 1}. `;
      doc.drawText({ text: idxPrefix, x: c0.sx + c0.pad, bold: true, size: 7.4, colorRgb: GOLD_DARK }, line1Y);
      const nameOffset = approxTextWidth(idxPrefix, 7.4, true);
      doc.drawText(
        { text: clipText(it.ornament_name || '-', Math.max(12, c0.maxChars - idxPrefix.length)), x: c0.sx + c0.pad + nameOffset, bold: true, size: 7.4, colorRgb: INK },
        line1Y
      );
      const itemSubMeta = [`HUID: ${huid || '-'}`, it.size ? `Size: ${String(it.size).trim()}` : ''].filter(Boolean).join(' | ');
      doc.drawText({ text: clipText(itemSubMeta, 30), x: c0.sx + c0.pad, size: subFontSize, colorRgb: SOFT_MUTED }, line2Y);

      const drawCell = (colIdx, text, opts) => {
        const c = cols[colIdx];
        doc.drawText(
          { text: clipText(text, c.maxChars), x: c.sx + c.pad, rightX: c.ex - c.pad, centerX: (c.sx + c.ex) / 2, align: c.align, bold: Boolean(opts?.bold), size: cellFontSize, colorRgb: opts?.color || BODY },
          line1Y
        );
        if (opts?.sub) {
          doc.drawText(
            { text: clipText(opts.sub, c.maxChars + 2), x: c.sx + c.pad, rightX: c.ex - c.pad, centerX: (c.sx + c.ex) / 2, align: c.align, size: subFontSize, colorRgb: opts.subColor || SOFT_MUTED },
            line2Y
          );
        }
      };

      drawCell(1, it.category_name || '-');
      drawCell(2, it.metal_name || '-');
      drawCell(3, it.purity_name || '-', { bold: true, color: GOLD_DARK });
      drawCell(4, String(qty));
      drawCell(5, gross.toFixed(3));
      drawCell(6, net.toFixed(3), { bold: true, color: INK });
      drawCell(7, fmtPlainInr(rate));
      drawCell(8, fmtPlainInr(metalRs), { bold: true, color: INK });
      drawCell(9, fmtPlainInr(stone));
      const makingSub = makingPerGm > 0
        ? wastage > 0
          ? `${fmtPlainInr(makingPerGm)}/g +W${fmtPlainInr(wastage)}`
          : `(${fmtPlainInr(makingPerGm)}/g)`
        : wastage > 0
        ? `+Wst ${fmtPlainInr(wastage)}`
        : undefined;
      drawCell(10, fmtPlainInr(making), makingSub ? { sub: makingSub, subColor: wastage > 0 ? GOLD_DARK : SOFT_MUTED } : undefined);
      drawCell(11, fmtPlainInr(hallmark));
      drawCell(12, fmtPlainInr(extra));
      drawCell(13, hsn);

      doc.advance(rowH);
    });
  }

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
  for (let i = 4; i < cols.length; i++) {
    doc.drawLine(cols[i].sx, tyTop, cols[i].sx, tyBot, 0.45, BORDER_OUTER);
  }
  const tTextY = totWastage > 0 ? tyTop - 10.5 : tyBot + 7.5;
  doc.drawText({ text: `TOTALS (${items.length} ${items.length === 1 ? 'ITEM' : 'ITEMS'})`, x: cols[0].sx + 4, bold: true, size: cellFontSize, colorRgb: INK }, tTextY);
  const drawTotCell = (colIdx, text, color = INK, sub) => {
    const c = cols[colIdx];
    doc.drawText({ text: clipText(text, c.maxChars + 2), x: c.sx + c.pad, rightX: c.ex - c.pad, centerX: (c.sx + c.ex) / 2, align: c.align, bold: true, size: cellFontSize, colorRgb: color }, tTextY);
    if (sub) {
      doc.drawText({ text: sub, rightX: c.ex - c.pad, align: 'right', size: subFontSize, colorRgb: GOLD_DARK }, tyTop - 20.2);
    }
  };
  drawTotCell(4, String(totQty));
  drawTotCell(5, totGross.toFixed(3));
  drawTotCell(6, totNet.toFixed(3));
  drawTotCell(7, '-', SOFT_MUTED);
  drawTotCell(8, fmtPlainInr(totMetalRs));
  drawTotCell(9, fmtPlainInr(totStone));
  drawTotCell(10, fmtPlainInr(totMaking), INK, totWastage > 0 ? `+Wst ${fmtPlainInr(totWastage)}` : undefined);
  drawTotCell(11, fmtPlainInr(totHallmark));
  drawTotCell(12, fmtPlainInr(totExtra));
  drawTotCell(13, '-', SOFT_MUTED);
  doc.advance(totRowH);

  if (totWastage > 0) {
    doc.advance(9);
    doc.drawText({ text: `* Legacy wastage charge total of ${fmtRs(totWastage)} is shown inline (+Wst) under Making Chg and included in Taxable Value.`, x: margin, size: 7.2, colorRgb: GOLD_DARK }, doc.getY());
  }

  // 4. Bottom 2-Column Settlement Section (NO internal invoice.notes / remarks printed)
  const summaryLines = [{ label: 'Subtotal (Taxable Value)', value: fmtRs(invoice.taxable_amount), color: MUTED, valColor: INK }];
  if (Number(invoice.discount_amount || 0) > 0) {
    summaryLines.push({ label: 'Invoice Discount', value: `-${fmtRs(invoice.discount_amount)}`, color: EMERALD, valColor: EMERALD });
  }
  if (Number(invoice.is_interstate) === 1) {
    summaryLines.push({ label: 'IGST', value: fmtRs(invoice.igst_amount || invoice.gst_amount), color: MUTED, valColor: INK });
  } else {
    summaryLines.push({ label: 'CGST', value: fmtRs(invoice.cgst_amount), color: MUTED, valColor: INK });
    summaryLines.push({ label: 'SGST', value: fmtRs(invoice.sgst_amount), color: MUTED, valColor: INK });
  }
  summaryLines.push({ label: 'Final Payable Amount', value: fmtRs(invoice.total_amount), bold: true, size: 10.6, color: INK, valColor: INK, topRule: 'solid', bg: TOTAL_BG });
  if (Number(invoice.old_gold_adjustment || 0) > 0) {
    summaryLines.push({ label: `Old Gold Exchange (${oldGoldExchanges[0]?.exchange_no || 'Applied'})`, value: `-${fmtRs(invoice.old_gold_adjustment)}`, bold: true, color: AMBER, valColor: AMBER });
  }
  if (Number(invoice.saving_adjustment || 0) > 0) {
    summaryLines.push({ label: 'Monthly deposits adjusted', value: `-${fmtRs(invoice.saving_adjustment)}`, bold: true, color: EMERALD, valColor: EMERALD, bg: EMERALD_BG });
  }
  const paidCashBank = Math.max(0, Number(invoice.paid_amount || 0) - Number(invoice.saving_adjustment || 0));
  summaryLines.push({ label: 'Advance / Payment Received', value: fmtRs(paidCashBank), color: MUTED, valColor: INK });
  summaryLines.push({ label: 'Balance Due', value: fmtRs(invoice.balance_amount), bold: true, size: 10.2, color: INK, valColor: GOLD_DARK, topRule: 'dashed' });

  const cardH = summaryLines.reduce((h, sl) => h + (sl.topRule && sl.bg ? 18 : sl.topRule ? 16 : sl.bg ? 15.5 : 14), 16);
  const leftEstH =
    24 +
    Math.max(1, payments.length) * 15 +
    (oldGoldExchanges.length > 0 ? 20 + oldGoldExchanges.length * 11 : 0) +
    (savingAdjustments.length > 0 ? 20 + savingAdjustments.length * 11 : 0);
  if (doc.getY() - (Math.max(cardH, leftEstH) + 108) < 42) {
    doc.newPage();
  }

  const splitTopRuleY = doc.getY() - 10;
  doc.drawLine(margin, splitTopRuleY, rightEdge, splitTopRuleY, 0.8, BORDER_OUTER);
  const blockTopY = splitTopRuleY - 10;

  const leftColW = 325;
  let ly = blockTopY - 7;
  doc.drawText({ text: 'PAYMENT MODES & SETTLEMENT NOTES', x: margin, bold: true, size: 8.2, colorRgb: INK }, ly);
  ly -= 15;
  if (payments.length > 0) {
    payments.forEach((p) => {
      const modeLbl = `${p.payment_mode || 'Payment'}${p.reference_no ? ` (${p.reference_no})` : ''}`;
      doc.drawText({ text: clipText(modeLbl, 42), x: margin, size: 8.6, colorRgb: MUTED }, ly);
      doc.drawText({ text: fmtRs(p.amount), align: 'right', rightX: margin + leftColW, bold: true, size: 8.6, colorRgb: INK }, ly);
      doc.drawLine(margin, ly - 3.5, margin + leftColW, ly - 3.5, 0.45, BORDER_CELL, true);
      ly -= 15;
    });
  } else {
    doc.drawText({ text: 'No direct cash/UPI/card receipt logged on invoice creation.', x: margin, size: 8.2, colorRgb: SOFT_MUTED }, ly);
    ly -= 14;
  }

  if (oldGoldExchanges.length > 0) {
    const ogBoxH = 16 + oldGoldExchanges.length * 11.5;
    const ogBot = ly - ogBoxH + 6;
    doc.drawBox(margin, ogBot, Math.min(395, usableW * 0.49), ogBoxH, HEADER_BG, BORDER_CELL, 0.7);
    let ogy = ogBot + ogBoxH - 10.5;
    doc.drawText({ text: 'Old Gold Exchange Adjusted:', x: margin + 7, bold: true, size: 7.8, colorRgb: GOLD_DARK }, ogy);
    oldGoldExchanges.forEach((og) => {
      ogy -= 11;
      doc.drawText({ text: clipText(`${og.exchange_no || 'OGE'} (${og.purity_label || 'Gold'} - ${Number(og.net_weight || 0).toFixed(3)}g): ${fmtRs(og.final_value)}`, 66), x: margin + 7, size: 7.5, colorRgb: BODY }, ogy);
    });
    ly = ogBot - 8;
  }

  if (savingAdjustments.length > 0) {
    const saBoxH = 16 + savingAdjustments.length * 11.5;
    const saBot = ly - saBoxH + 6;
    doc.drawBox(margin, saBot, Math.min(395, usableW * 0.49), saBoxH, CARD_BG, BORDER_CELL, 0.7);
    let say = saBot + saBoxH - 10.5;
    doc.drawText({ text: 'Saving Scheme Accounts Adjusted:', x: margin + 7, bold: true, size: 7.8, colorRgb: GOLD_DARK }, say);
    savingAdjustments.forEach((sa) => {
      say -= 11;
      doc.drawText({ text: clipText(`${sa.account_no} (${sa.scheme_name || 'Saving Plan'}): ${fmtRs(sa.adjusted_amount)} [${sa.status || 'Applied'}]`, 66), x: margin + 7, size: 7.5, colorRgb: BODY }, say);
    });
    ly = saBot - 8;
  }

  const cardW = 352;
  const cardX = rightEdge - cardW;
  const cardBottomY = blockTopY - cardH;
  doc.drawBox(cardX, cardBottomY, cardW, cardH, CARD_BG, BORDER_CELL, 0.85);

  let sy = blockTopY - 13;
  for (const sl of summaryLines) {
    if (sl.topRule === 'solid') {
      doc.drawLine(cardX + 10, sy + 8.5, rightEdge - 10, sy + 8.5, 0.8, BORDER_OUTER);
      sy -= 2.5;
    } else if (sl.topRule === 'dashed') {
      doc.drawLine(cardX + 10, sy + 8.5, rightEdge - 10, sy + 8.5, 0.85, GOLD, true);
      sy -= 2.5;
    }
    if (sl.bg) doc.drawBox(cardX + 6, sy - 3.6, cardW - 12, sl.topRule ? 15.5 : 13.5, sl.bg);
    const fSize = sl.size ?? 8.4;
    doc.drawText({ text: clipText(sl.label, 42), x: cardX + 12, bold: Boolean(sl.bold), size: fSize, colorRgb: sl.color || BODY }, sy);
    doc.drawText({ text: sl.value, align: 'right', rightX: rightEdge - 12, bold: Boolean(sl.bold), size: fSize, colorRgb: sl.valColor || INK }, sy);
    sy -= sl.bg ? 15.5 : 14;
  }

  // 5. Amount in Words + Terms & Signatures
  const wordsTopY = Math.min(ly, cardBottomY) - 10;
  doc.drawLine(margin, wordsTopY, rightEdge, wordsTopY, 0.7, BORDER_CELL);
  doc.advance(doc.getY() - (wordsTopY - 12));
  doc.drawWrappedLine(`Amount in Words: ${numberToIndianCurrencyWords(invoice.total_amount)}`, 8.8, true, 155, INK);

  const termsTopY = doc.getY() + 1;
  doc.drawLine(margin, termsTopY, rightEdge, termsTopY, 0.6, BORDER_CELL);
  doc.drawText({ text: 'Terms & Conditions:', x: margin, bold: true, size: 8.0, colorRgb: INK }, termsTopY - 11);
  doc.advance(doc.getY() - (termsTopY - 21.5));
  doc.drawWrappedLine(
    '1. Goods once sold may be exchanged/returned as per showroom buyback policy with original invoice. 2. Non-stock / Made-to-Order items will be linked to BIS Hallmarked stock upon readiness & delivery. 3. Subject to showroom jurisdiction.',
    7.6,
    false,
    170,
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

export function buildSavingReceiptPdfBytes({ company, transaction, account, customer }) {
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const rNo = String(transaction.receipt_no || transaction.txn_no || 'SAVING');
  const docBadge =
    transaction.txn_type === 'Reversal'
      ? 'SAVING REVERSAL VOUCHER'
      : transaction.txn_type === 'Adjustment'
      ? 'SAVING ADJUSTMENT RECEIPT'
      : 'SAVING SCHEME RECEIPT';
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Saving Receipt ${rNo}` });
  doc.drawLetterhead({
    showName,
    docBadge,
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });
  doc.drawRow([
    { text: `Receipt No: ${rNo}`, x: 36, bold: true, size: 10 },
    { text: `Date: ${transaction.txn_date} ${transaction.txn_time || ''}`, x: 330, size: 9 },
  ]);
  doc.drawRow([
    { text: `Account: ${account.account_no} (${account.scheme_name})`, x: 36, bold: true, size: 9.2 },
    { text: `Customer: ${customer.full_name} (${customer.mobile || '-'})`, x: 330, size: 9 },
  ]);
  doc.drawRule(0.7, 0.78);
  doc.drawRow([
    { text: `${transaction.txn_type} Amount (${transaction.payment_mode})`, x: 36, bold: true, size: 11 },
    { text: fmtRs(transaction.amount), x: 380, bold: true, size: 11, align: 'right', rightX: 555 },
  ]);
  doc.drawRow([{ text: 'Balance Before', x: 36, size: 9 }, { text: fmtRs(transaction.balance_before), x: 380, size: 9, align: 'right', rightX: 555 }]);
  doc.drawRow([{ text: 'Balance After', x: 36, bold: true, size: 9.5 }, { text: fmtRs(transaction.balance_after), x: 380, bold: true, size: 9.5, align: 'right', rightX: 555 }]);
  doc.drawRow([{ text: 'Available Balance', x: 36, bold: true, size: 10 }, { text: fmtRs(account.available_balance), x: 380, bold: true, size: 10, align: 'right', rightX: 555 }]);
  return doc.buildBytes();
}

export function buildSavingStatementPdfBytes({ company, customer, openingBalance, closingBalance, periodSummary, overallSummary, transactions = [] }) {
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Saving Statement (${customer.customer_code || customer.full_name})` });
  doc.drawLetterhead({ showName, docBadge: 'CUSTOMER SAVING STATEMENT', subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}` });
  doc.drawRow([
    { text: `Customer: ${customer.full_name} (${customer.customer_code || '-'})`, x: 36, bold: true, size: 9.5 },
    { text: `Available: ${fmtRs(overallSummary.currentAvailableBalance)}`, x: 350, bold: true, size: 9.5 },
  ]);
  doc.drawRow([
    { text: `Opening: ${fmtRs(openingBalance)} | Deposited: ${fmtRs(periodSummary.deposited)}`, x: 36, size: 8.5 },
    { text: `Adjusted: ${fmtRs(periodSummary.adjusted)} | Closing: ${fmtRs(closingBalance)}`, x: 350, size: 8.5 },
  ]);
  doc.drawRule(0.7, 0.78);
  doc.drawTable({
    continuationTitle: `Saving Statement (${customer.full_name})`,
    columns: [
      { key: 'txn_date', header: 'Date', widthWeight: 1.0 },
      { key: 'receipt_no', header: 'Receipt / Ref', widthWeight: 1.4 },
      { key: 'account_no', header: 'Account', widthWeight: 1.25 },
      { key: 'txn_type', header: 'Type', widthWeight: 0.9 },
      { key: 'payment_mode', header: 'Mode', widthWeight: 1.0 },
      { key: 'amount_fmt', header: 'Amount', align: 'right', widthWeight: 1.2 },
      { key: 'bal_fmt', header: 'Balance', align: 'right', widthWeight: 1.2 },
    ],
    rows: transactions.map((t) => ({
      ...t,
      receipt_no: t.receipt_no || t.txn_no || '-',
      amount_fmt: fmtRs(t.signed_amount ?? t.amount),
      bal_fmt: fmtRs(t.statement_running_balance ?? t.balance_after),
    })),
  });
  return doc.buildBytes();
}

export function buildCertificatePdfBytes({ company, certificate: cert }) {
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Certificate ${cert.certificate_no}` });
  doc.drawLetterhead({ showName, docBadge: 'DIGITAL AUTHENTICITY CERTIFICATE', subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}` });
  const rows = [
    ['Certificate No', String(cert.certificate_no || '-')],
    ['BIS HUID', String(cert.huid || 'Verified')],
    ['Verification Hash', String(cert.verification_hash || '-')],
    ['Ornament', String(cert.ornament_name || cert.name || '-')],
    ['Metal & Purity', `${cert.metal_name || 'Gold'} ${cert.purity_code || ''}`],
    ['Gross / Net Wt', `${Number(cert.gross_weight || 0).toFixed(3)}g / ${Number(cert.net_weight || 0).toFixed(3)}g`],
    ['Issued Date', String(cert.issued_date || '-')],
  ];
  for (const [k, v] of rows) doc.drawRow([{ text: k, x: 40, bold: true, size: 9 }, { text: v, x: 210, size: 9 }]);
  return doc.buildBytes();
}

export function buildOrderPaymentReceiptPdfBytes({ company, payment, order, customer }) {
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const isSavingAdj = payment.payment_source === 'Savings';
  const receiptNo = String(payment.voucher_no || `ORD-PAY-${payment.id || '0'}`);
  const doc = new PdfDocBuilder({ footerLabel: `${showName} | Order Receipt ${receiptNo}` });
  doc.drawLetterhead({
    showName,
    docBadge: isSavingAdj ? 'ORDER SAVINGS ADJUSTMENT RECEIPT' : 'ORDER ADVANCE PAYMENT RECEIPT',
    subline: `${company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} | Ph: ${company?.phone || '+91 97120 50447, +91 98252 43727'} | GSTIN: ${company?.gstin || '24ARPG6854G1ZD'} | HM Lic: ${company?.hm_license_no || '799027908'}`,
  });
  doc.drawRow([
    { text: `Receipt No: ${receiptNo}`, x: 36, bold: true, size: 10 },
    { text: `Date: ${String(payment.payment_date || '').slice(0, 10)}`, x: 330, size: 9, align: 'right', rightX: 555 },
  ]);
  doc.drawRow([
    { text: `Order No: ${order.order_no || '-'} (${order.item_name || '-'})`, x: 36, bold: true, size: 9.2 },
    { text: `Customer: ${customer.full_name || '-'} (${customer.mobile || '-'})`, x: 330, size: 9, align: 'right', rightX: 555 },
  ]);
  doc.drawRule(0.7, 0.78);
  const summaryRows = [
    ['Payment Source / Mode', `${isSavingAdj ? 'Monthly Savings' : 'Advance'} (${payment.payment_mode || '-'})`],
    ['Receipt Amount Received / Adjusted', fmtRs(payment.amount)],
    ['Order Estimated Total', fmtRs(order.total_amount)],
    ['Old Gold Adjusted', `-${fmtRs(order.old_gold_adjusted || 0)}`],
    ['Monthly Savings Adjusted', `-${fmtRs(order.saving_adjusted || 0)}`],
    ['Advance Payments Received', `-${fmtRs(order.advance_paid || 0)}`],
    ['Remaining Order Balance Due', fmtRs(order.remaining_balance || 0)],
  ];
  for (const [k, v] of summaryRows) {
    doc.drawRow([
      { text: k, x: 36, bold: k.includes('Receipt Amount') || k.includes('Remaining'), size: 9.5 },
      { text: v, x: 380, bold: k.includes('Receipt Amount') || k.includes('Remaining'), size: 9.5, align: 'right', rightX: 555 },
    ]);
  }
  return doc.buildBytes();
}
