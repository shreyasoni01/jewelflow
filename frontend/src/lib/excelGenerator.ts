// Zero-dependency OpenXML (.xlsx) SpreadsheetML + UTF-8 BOM CSV generator
// Produces real multi-sheet OOXML .xlsx ZIP files (PK\x03\x04) with CRC-32 checksums,
// bold styled dark/gold headers, numeric vs string cell types, auto-fit column widths, and totals rows.

export interface ExcelColumn {
  key: string;
  header: string;
  align?: 'left' | 'right';
  isNumeric?: boolean;
  width?: number;
  format?: (val: unknown, row: Record<string, any>) => string | number | null | undefined;
}

export interface ExcelSheetInput {
  name: string;
  title?: string;
  subtitle?: string;
  columns: ExcelColumn[];
  rows: Array<Record<string, any>>;
  totalsRow?: Record<string, string | number | null | undefined>;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const textEncoder = new TextEncoder();

function sanitizeXmlText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string, index: number): string {
  const cleaned = String(name || `Sheet${index + 1}`)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Sheet${index + 1}`;
}

function colLetter(colIdxZeroBased: number): string {
  let n = colIdxZeroBased + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function buildWorksheetXml(sheet: ExcelSheetInput): string {
  const cols = sheet.columns;
  const rows = sheet.rows || [];
  const colWidths = cols.map((c) => Math.max(10, Math.min(48, c.width || String(c.header).length + 4)));

  const xmlRows: string[] = [];
  let rowNum = 1;

  if (sheet.title) {
    xmlRows.push(
      `<row r="${rowNum}" ht="24" customHeight="1"><c r="A${rowNum}" s="1" t="inlineStr"><is><t xml:space="preserve">${sanitizeXmlText(sheet.title)}</t></is></c></row>`
    );
    rowNum += 1;
  }
  if (sheet.subtitle) {
    xmlRows.push(
      `<row r="${rowNum}" ht="18" customHeight="1"><c r="A${rowNum}" s="2" t="inlineStr"><is><t xml:space="preserve">${sanitizeXmlText(sheet.subtitle)}</t></is></c></row>`
    );
    rowNum += 1;
  }

  // Header row
  const headerCells = cols
    .map((c, idx) => `<c r="${colLetter(idx)}${rowNum}" s="3" t="inlineStr"><is><t xml:space="preserve">${sanitizeXmlText(c.header)}</t></is></c>`)
    .join('');
  xmlRows.push(`<row r="${rowNum}" ht="20" customHeight="1">${headerCells}</row>`);
  rowNum += 1;

  // Data rows
  for (const r of rows) {
    const cells: string[] = [];
    for (let idx = 0; idx < cols.length; idx++) {
      const col = cols[idx];
      const rawVal = col.format ? col.format(r[col.key], r) : r[col.key];
      const ref = `${colLetter(idx)}${rowNum}`;
      const isNum = typeof rawVal === 'number' && Number.isFinite(rawVal);

      if (isNum) {
        colWidths[idx] = Math.min(48, Math.max(colWidths[idx], String(rawVal).length + 4));
        cells.push(`<c r="${ref}" s="5" t="n"><v>${rawVal}</v></c>`);
      } else {
        const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
        colWidths[idx] = Math.min(48, Math.max(colWidths[idx], strVal.length + 3));
        cells.push(`<c r="${ref}" s="4" t="inlineStr"><is><t xml:space="preserve">${sanitizeXmlText(strVal)}</t></is></c>`);
      }
    }
    xmlRows.push(`<row r="${rowNum}">${cells.join('')}</row>`);
    rowNum += 1;
  }

  // Optional totals row
  if (sheet.totalsRow) {
    const cells: string[] = [];
    for (let idx = 0; idx < cols.length; idx++) {
      const col = cols[idx];
      const val = sheet.totalsRow[col.key];
      const ref = `${colLetter(idx)}${rowNum}`;
      if (typeof val === 'number' && Number.isFinite(val)) {
        cells.push(`<c r="${ref}" s="7" t="n"><v>${val}</v></c>`);
      } else {
        const strVal = val === null || val === undefined ? '' : String(val);
        cells.push(`<c r="${ref}" s="6" t="inlineStr"><is><t xml:space="preserve">${sanitizeXmlText(strVal)}</t></is></c>`);
      }
    }
    xmlRows.push(`<row r="${rowNum}" ht="20" customHeight="1">${cells.join('')}</row>`);
  }

  const colsXml = `<cols>${colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w.toFixed(1)}" customWidth="1"/>`)
    .join('')}</cols>`;

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `${colsXml}` +
    `<sheetData>${xmlRows.join('')}</sheetData>` +
    `</worksheet>`
  );
}

function buildStylesXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="5">` +
    `<font><sz val="10"/><color rgb="FF1C1917"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="13"/><color rgb="FF12141A"/><name val="Calibri"/></font>` +
    `<font><i/><sz val="9"/><color rgb="FF57524A"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="10"/><color rgb="FF1C1917"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="5">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFAF8F4"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF12141A"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF5EFE2"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="2">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left style="thin"><color rgb="FFD8D1C5"/></left><right style="thin"><color rgb="FFD8D1C5"/></right><top style="thin"><color rgb="FFD8D1C5"/></top><bottom style="thin"><color rgb="FFD8D1C5"/></bottom><diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="8">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
    `<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="4" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`
  );
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function createStoreZip(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name);
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + name + data)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // Store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

export function buildXlsxBytes(sheetsInput: ExcelSheetInput[]): Uint8Array {
  const sheets = sheetsInput.length > 0 ? sheetsInput : [{ name: 'Report', columns: [], rows: [] }];
  const usedNames = new Set<string>();
  const sheetMeta = sheets.map((s, idx) => {
    let base = sanitizeSheetName(s.name, idx);
    let candidate = base;
    let c = 2;
    while (usedNames.has(candidate)) {
      candidate = `${base.slice(0, 27)} (${c})`;
      c += 1;
    }
    usedNames.add(candidate);
    return {
      name: candidate,
      sheetId: idx + 1,
      rId: `rId${idx + 1}`,
      path: `xl/worksheets/sheet${idx + 1}.xml`,
      relTarget: `worksheets/sheet${idx + 1}.xml`,
      xml: buildWorksheetXml(s),
    };
  });

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheetMeta
      .map(
        (m) =>
          `<Override PartName="/${m.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${sheetMeta
      .map((m) => `<sheet name="${sanitizeXmlText(m.name)}" sheetId="${m.sheetId}" r:id="${m.rId}"/>`)
      .join('')}</sheets>` +
    `</workbook>`;

  const workbookRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    sheetMeta
      .map(
        (m) =>
          `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${m.relTarget}"/>`
      )
      .join('') +
    `<Relationship Id="rId${sheetMeta.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const zipEntries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: textEncoder.encode(contentTypes) },
    { name: '_rels/.rels', data: textEncoder.encode(rootRels) },
    { name: 'xl/workbook.xml', data: textEncoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: textEncoder.encode(workbookRels) },
    { name: 'xl/styles.xml', data: textEncoder.encode(buildStylesXml()) },
    ...sheetMeta.map((m) => ({ name: m.path, data: textEncoder.encode(m.xml) })),
  ];

  return createStoreZip(zipEntries);
}

export function triggerExcelBlobDownload(bytes: Uint8Array, filename: string) {
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadReportExcel(filename: string, sheets: ExcelSheetInput[]) {
  const bytes = buildXlsxBytes(sheets);
  triggerExcelBlobDownload(bytes, filename);
}

export function buildCsvString(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const escapeCell = (val: unknown) => {
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    let s = String(val ?? '');
    // Prevent CSV spreadsheet formula injection while keeping valid negative numbers intact
    if (/^[=@\t\r]|^[+-][A-Za-z(]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const body = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\r\n');
  return `\uFEFF${body}`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const csv = buildCsvString(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
