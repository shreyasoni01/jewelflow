import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Download,
  FileSpreadsheet,
  Printer,
  Tag,
  X,
  AlertTriangle,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINRDecimal } from '../lib/api';
import { resolveCompanyLogoUrl } from '../lib/branding';
import {
  downloadCertificatePdf,
  downloadMultiOrnamentLabelsPdf,
  downloadOrnamentLabelPdf,
  downloadSlipPdf,
  PdfSlipInput,
} from '../lib/pdfGenerator';
import { downloadReportExcel, ExcelColumn } from '../lib/excelGenerator';
import {
  buildLoopTagSvgPath,
  buildOrnamentLabelQrPayload,
  buildQrSvgPathData,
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
  formatLabelPurity,
  formatShortOrnamentName,
  hasVerifiedHuid,
  LABEL_REFERENCE_PALETTE,
  loadCachedLabelSettings,
  MAX_CORNER_RADIUS_MM,
  MAX_PRINT_DENSITY,
  MAX_PRINT_MARGIN_MM,
  MAX_STRIP_LENGTH_MM,
  MAX_STRIP_WIDTH_MM,
  MIN_CORNER_RADIUS_MM,
  MIN_PRINT_DENSITY,
  MIN_PRINT_MARGIN_MM,
  MIN_STRIP_LENGTH_MM,
  MIN_STRIP_WIDTH_MM,
  OrnamentLabelLayout,
  OrnamentLabelSize,
  PRIMARY_LABEL_SIZE_OPTIONS,
  resolveLabelDimensionsMm,
  saveCachedLabelSettings,
} from '../lib/barcodeGenerator';
import type { LabelFieldConfig, OrnamentLabelSettings } from '../types/erp';

function useModalPrintCleanup() {
  useEffect(() => {
    const cleanup = () => document.body.classList.remove('jf-printing-modal');
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  return () => {
    document.body.classList.add('jf-printing-modal');
    setTimeout(() => window.print(), 60);
  };
}

export interface PrintableSlipPayload extends PdfSlipInput {
  excelColumns?: ExcelColumn[];
}

export function PrintableSlipModal({
  slip,
  onClose,
}: {
  slip: PrintableSlipPayload;
  onClose: () => void;
}) {
  const triggerPrint = useModalPrintCleanup();
  const showName = slip.company?.legal_name || slip.company?.name || 'Bansi Jewellers';

  const handleExcel = () => {
    if (!slip.columns || !slip.rows) return;
    const cols: ExcelColumn[] =
      slip.excelColumns ||
      slip.columns.map((c) => ({
        key: c.key,
        header: c.header,
        align: c.align,
      }));
    downloadReportExcel(slip.filename || `${slip.docType}_${slip.docNo}`, [
      {
        name: slip.docType.slice(0, 28),
        title: `${showName} — ${slip.docType} (${slip.docNo})`,
        subtitle: [slip.partyName ? `${slip.partyTitle || 'Party'}: ${slip.partyName}` : '', slip.docDate ? `Date: ${slip.docDate}` : '']
          .filter(Boolean)
          .join(' | '),
        columns: cols,
        rows: slip.rows,
      },
    ]);
  };

  return createPortal(
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center">
      <div className="no-print w-full max-w-3xl mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-lg">
        <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
          {slip.docType} Preview · <span className="font-mono">{slip.docNo}</span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadSlipPdf(slip)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
          {slip.columns && slip.rows && slip.rows.length > 0 && (
            <button
              type="button"
              onClick={handleExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </button>
          )}
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] cursor-pointer"
            aria-label="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="jf-print-sheet max-w-3xl w-full bg-white text-[#1C1917] rounded-xl border border-[#D8D1C5] shadow-xl p-6 text-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-[#B68938]">
          <div className="flex items-start gap-2.5">
            <img
              src={resolveCompanyLogoUrl(slip.company)}
              alt={`${showName} BJ Logo`}
              className="w-11 h-11 rounded-lg bg-white border border-[#C99E4C] object-contain p-0.5 shrink-0"
            />
            <div>
              <h3 className="font-display text-lg font-bold tracking-wide text-[#12141A] uppercase">{showName}</h3>
              <p className="text-[11px] text-[#57524A]">
                {slip.company?.address || slip.branchName || 'Showroom'} {slip.company?.phone ? `· Ph: ${slip.company.phone}` : ''}
              </p>
              {slip.company?.gstin && <p className="text-[10px] font-mono">GSTIN: {slip.company.gstin}</p>}
              {(slip.company?.hm_license_no || '799027908') && (
                <p className="text-[10px] font-mono">HM License No.: {slip.company?.hm_license_no || '799027908'}</p>
              )}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-[#8F6824]">{slip.docType}</p>
            <p className="font-mono font-bold text-sm">{slip.docNo}</p>
            <p className="text-[11px] text-[#57524A]">
              {slip.docDate ? formatDate(slip.docDate) : ''} {slip.status ? `· ${slip.status}` : ''}
            </p>
          </div>
        </div>

        {(slip.partyName || (slip.metaPairs && slip.metaPairs.length > 0)) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3 border-b border-[#E6E0D4]">
            {slip.partyName && (
              <div>
                <p className="text-[10px] uppercase text-[#686259] font-semibold">{slip.partyTitle || 'Party'}</p>
                <p className="font-semibold text-sm">{slip.partyName}</p>
                {slip.partySub && <p className="text-[11px] text-[#57524A]">{slip.partySub}</p>}
              </div>
            )}
            {slip.metaPairs && slip.metaPairs.length > 0 && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                {slip.metaPairs.map((m, i) => (
                  <div key={i}>
                    <span className="text-[#686259]">{m.label}: </span>
                    <span className="font-semibold font-mono">{m.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {slip.columns && slip.rows && (
          <div className="overflow-x-auto mt-4">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#FAF8F4] border-y border-[#D8D1C5] text-[10px] uppercase tracking-wider text-[#57524A]">
                  {slip.columns.map((c) => (
                    <th key={c.key} className={`py-2 px-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {slip.rows.map((r, rIdx) => (
                  <tr key={rIdx}>
                    {slip.columns!.map((c) => (
                      <td
                        key={c.key}
                        className={`py-1.5 px-2 ${c.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'}`}
                      >
                        {c.format ? c.format(r[c.key], r) : String(r[c.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {slip.summaryRows && slip.summaryRows.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#D8D1C5] max-w-sm ml-auto space-y-1.5 jf-avoid-break">
            {slip.summaryRows.map((s, i) => (
              <div
                key={i}
                className={`flex justify-between ${s.bold ? 'font-bold text-sm pt-1 border-t border-dashed border-[#D8D1C5]' : ''}`}
              >
                <span className={s.bold ? 'text-[#1C1917]' : 'text-[#57524A]'}>{s.label}</span>
                <span className="font-mono tabular-nums">{s.value}</span>
              </div>
            ))}
          </div>
        )}

        {slip.notes && (
          <div className="mt-4 p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4] text-[11px] text-[#57524A]">
            <strong className="text-[#1C1917]">Notes:</strong> {slip.notes}
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-[#E6E0D4] flex justify-between text-[10px] text-[#686259] jf-avoid-break">
          <span>Customer / Party Signature</span>
          <span>Authorised Signatory ({showName})</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function PrintableCertificateModal({
  certificate,
  company,
  qrDataUrl,
  onClose,
}: {
  certificate: Record<string, any>;
  company?: Record<string, any> | null;
  qrDataUrl?: string;
  onClose: () => void;
}) {
  const triggerPrint = useModalPrintCleanup();
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';

  return createPortal(
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center">
      <div className="no-print w-full max-w-2xl mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-lg">
        <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
          Digital Authenticity Certificate · <span className="font-mono">{certificate.certificate_no}</span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCertificatePdf({ company, certificate })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Certificate
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] cursor-pointer"
            aria-label="Close Certificate"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="jf-print-sheet max-w-2xl w-full bg-white text-[#1C1917] rounded-2xl border-2 border-[#B68938] shadow-xl p-6 sm:p-8 text-xs">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6E0D4]">
          <div className="flex items-center gap-3">
            <img
              src={resolveCompanyLogoUrl(company)}
              alt={`${showName} BJ Logo`}
              className="w-12 h-12 rounded-xl bg-white border border-[#C99E4C] object-contain p-0.5 shrink-0"
            />
            <div>
              <h2 className="font-display text-xl font-bold text-[#12141A]">BIS Hallmark &amp; Authenticity Certificate</h2>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8F6824]">{showName}</p>
            </div>
          </div>
          {(qrDataUrl || certificate.qrDataUrl) && (
            <img
              src={qrDataUrl || certificate.qrDataUrl}
              alt="Certificate QR"
              className="w-20 h-20 rounded-lg border border-[#E6E0D4] p-1 bg-white shrink-0"
            />
          )}
        </div>

        <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between">
          <div>
            <p className="font-bold text-emerald-900">VERIFIED AUTHENTIC ({certificate.status || 'Active'})</p>
            <p className="font-mono text-[11px] text-emerald-800">{certificate.certificate_no}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase text-emerald-800">BIS HUID</p>
            <p className="font-mono font-bold text-sm text-emerald-950">{certificate.huid || 'Verified'}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Ornament</p>
            <p className="font-semibold mt-0.5">{certificate.ornament_name || certificate.name}</p>
            <p className="font-mono text-[10px] text-[#686259]">{certificate.ornament_code}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Metal &amp; Purity</p>
            <p className="font-semibold mt-0.5">{certificate.metal_name || 'Gold'} · {certificate.purity_code || '-'}</p>
            <p className="text-[10px] text-[#686259]">{certificate.category_name || ''}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Verified Weights</p>
            <p className="font-mono font-semibold mt-0.5">
              Gr {formatGm(certificate.gross_weight)} · Net {formatGm(certificate.net_weight)}
            </p>
            {Number(certificate.stone_weight || 0) > 0 && (
              <p className="font-mono text-[10px] text-[#686259]">Stone: {formatGm(certificate.stone_weight)}</p>
            )}
          </div>
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Hallmark Centre</p>
            <p className="font-semibold mt-0.5">{certificate.bis_center || 'BIS Recognized Centre'}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Invoice Reference</p>
            <p className="font-mono font-semibold mt-0.5">{certificate.invoice_no || 'Showroom Stock'}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
            <p className="text-[10px] text-[#686259]">Issued Date</p>
            <p className="font-semibold mt-0.5">{formatDate(certificate.issued_date)}</p>
          </div>
        </div>

        <div className="mt-5 pt-3 border-t border-[#E6E0D4] flex flex-wrap justify-between gap-2 text-[10px] text-[#686259]">
          <span className="inline-flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-[#B68938]" /> {showName} ({company?.gstin || 'BIS Registered'})
          </span>
          <span className="font-mono">Verification Hash: {certificate.verification_hash}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}


function buildTagPageCss(
  layout: OrnamentLabelLayout,
  labelSize: OrnamentLabelSize,
  widthMm: number,
  heightMm: number,
  isLoopTag = false,
  stripLengthMm = DEFAULT_STRIP_LENGTH_MM
): string {
  if (layout === 'spec' || labelSize === 'a4') {
    return '@media print { @page { size: A4 portrait; margin: 10mm; } }';
  }
  const pageWidthMm = isLoopTag ? Math.round((widthMm + stripLengthMm) * 10) / 10 : widthMm;
  return `@media print {
    @page { size: ${pageWidthMm}mm ${heightMm}mm; margin: 0mm; }
    .jf-label-batch-stack {
      display: block !important;
      gap: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .jf-print-sheet.jf-label-exact-mm {
      width: ${pageWidthMm}mm !important;
      max-width: ${pageWidthMm}mm !important;
      height: ${heightMm}mm !important;
      max-height: ${heightMm}mm !important;
      padding: ${isLoopTag ? '0' : '0.45mm'} !important;
      border: ${isLoopTag ? 'none' : '0.15mm solid #B68938'} !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      background: transparent !important;
      margin: 0 !important;
      overflow: hidden !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .jf-print-sheet.jf-label-exact-mm:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
  }`;
}

function mergeFieldsConfig(raw?: LabelFieldConfig[] | null): LabelFieldConfig[] {
  const byKey = new Map<string, LabelFieldConfig>();
  for (const def of DEFAULT_LABEL_FIELDS) {
    byKey.set(def.key, { ...def });
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || !byKey.has(item.key)) continue;
      const base = byKey.get(item.key)!;
      byKey.set(item.key, {
        ...base,
        label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : base.label,
        enabled: item.enabled !== false,
        displayOrder: Number(item.displayOrder || base.displayOrder),
        customValue: item.customValue || '',
      });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.displayOrder - b.displayOrder);
}

export function PrintableOrnamentTagModal({
  ornament,
  ornaments,
  bom = [],
  company,
  initialLayout = 'jewellery-tag',
  onPrinted,
  onClose,
}: {
  ornament: Record<string, any>;
  ornaments?: Array<Record<string, any>>;
  bom?: Array<Record<string, any>>;
  company?: Record<string, any> | null;
  initialLayout?: OrnamentLabelLayout;
  onPrinted?: () => void;
  onClose: () => void;
}) {
  const triggerPrint = useModalPrintCleanup();
  const cached = loadCachedLabelSettings();
  const batchList = ornaments && ornaments.length > 0 ? ornaments : [ornament];
  const isBatchMode = Boolean(ornaments && ornaments.length > 1);
  const normalizeLayout = (raw: OrnamentLabelLayout): OrnamentLabelLayout =>
    raw === 'huid' || raw === 'spec' ? raw : 'jewellery-tag';
  const [layout, setLayout] = useState<OrnamentLabelLayout>(() => normalizeLayout(initialLayout));
  const normalizePrimarySize = (raw?: string | null): OrnamentLabelSize =>
    raw === 'custom' ? 'custom' : '81x12mm';
  const [labelSize, setLabelSize] = useState<OrnamentLabelSize>(
    initialLayout === 'spec'
      ? 'a4'
      : normalizePrimarySize(cached?.selectedSize)
  );
  const [copies, setCopies] = useState<number>(1);
  const [customWidthMm, setCustomWidthMm] = useState<number>(
    Number(cached?.customWidthMm || DEFAULT_BODY_WIDTH_MM)
  );
  const [customHeightMm, setCustomHeightMm] = useState<number>(
    Number(cached?.customHeightMm || DEFAULT_BODY_HEIGHT_MM)
  );
  const [stripLengthMm, setStripLengthMm] = useState<number>(
    Number(cached?.stripLengthMm || DEFAULT_STRIP_LENGTH_MM)
  );
  const [stripWidthMm, setStripWidthMm] = useState<number>(
    Number(cached?.stripWidthMm || DEFAULT_STRIP_WIDTH_MM)
  );
  const [cornerRadiusMm, setCornerRadiusMm] = useState<number>(
    Number(cached?.cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM)
  );
  const [printMarginMm, setPrintMarginMm] = useState<number>(
    Number(cached?.printMarginMm ?? DEFAULT_PRINT_MARGIN_MM)
  );
  const [printDensity, setPrintDensity] = useState<number>(
    Number(cached?.printDensity ?? DEFAULT_PRINT_DENSITY)
  );
  const [showroomName, setShowroomName] = useState<string>(
    cached?.showroomName || String(company?.legal_name || company?.name || 'BANSI JEWELLERS').toUpperCase()
  );
  const [fieldsConfig, setFieldsConfig] = useState<LabelFieldConfig[]>(() =>
    mergeFieldsConfig(cached?.fieldsConfig)
  );
  const [editPanelOpen, setEditPanelOpen] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefNotice, setPrefNotice] = useState('');
  const [pdfError, setPdfError] = useState<string>('');

  const showName = showroomName.trim() || company?.legal_name || company?.name || 'BANSI JEWELLERS';
  const hmLic = company?.hm_license_no || '799027908';
  const barVal = String(ornament.barcode || ornament.ornament_code || ornament.sku || '001').trim();
  const realHuid = hasVerifiedHuid(ornament);
  const huidBlocked = layout === 'huid' && !realHuid;

  useEffect(() => {
    let active = true;
    apiFetch<OrnamentLabelSettings>('/api/ornaments/label-settings')
      .then((res) => {
        if (!active || !res) return;
        const nextSize = normalizePrimarySize(res.selectedSize);
        if (initialLayout !== 'spec') {
          setLabelSize(nextSize);
        }
        const nextW = Number(res.customWidthMm || DEFAULT_BODY_WIDTH_MM);
        const nextH = Number(res.customHeightMm || DEFAULT_BODY_HEIGHT_MM);
        const clampedStrip = clampStripDimensionsMm(res.stripLengthMm, res.stripWidthMm, nextH);
        const nextCorner = Number(res.cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM);
        const nextMargin = Number(res.printMarginMm ?? DEFAULT_PRINT_MARGIN_MM);
        const nextDensity = Number(res.printDensity ?? DEFAULT_PRINT_DENSITY);
        setCustomWidthMm(nextW);
        setCustomHeightMm(nextH);
        setStripLengthMm(clampedStrip.stripLengthMm);
        setStripWidthMm(clampedStrip.stripWidthMm);
        setCornerRadiusMm(nextCorner);
        setPrintMarginMm(nextMargin);
        setPrintDensity(nextDensity);
        setShowroomName(res.showroomName || 'BANSI JEWELLERS');
        setFieldsConfig(mergeFieldsConfig(res.fieldsConfig));
        saveCachedLabelSettings({
          selectedSize: nextSize,
          customWidthMm: nextW,
          customHeightMm: nextH,
          stripLengthMm: clampedStrip.stripLengthMm,
          stripWidthMm: clampedStrip.stripWidthMm,
          cornerRadiusMm: nextCorner,
          printMarginMm: nextMargin,
          printDensity: nextDensity,
          showroomName: res.showroomName || 'BANSI JEWELLERS',
          fieldsConfig: mergeFieldsConfig(res.fieldsConfig),
        });
      })
      .catch(() => {
        // Keep localStorage / default label preferences if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const persistSizeQuickly = (
    nextSize: OrnamentLabelSize,
    nextW = customWidthMm,
    nextH = customHeightMm,
    nextStripLen = stripLengthMm,
    nextStripWid = stripWidthMm,
    nextCorner = cornerRadiusMm,
    nextMargin = printMarginMm,
    nextDensity = printDensity
  ) => {
    const clampedStrip = clampStripDimensionsMm(nextStripLen, nextStripWid, nextH);
    const safeCorner = Math.max(MIN_CORNER_RADIUS_MM, Math.min(MAX_CORNER_RADIUS_MM, Number(nextCorner) || DEFAULT_CORNER_RADIUS_MM));
    const safeMargin = Math.max(MIN_PRINT_MARGIN_MM, Math.min(MAX_PRINT_MARGIN_MM, Number.isFinite(Number(nextMargin)) ? Number(nextMargin) : DEFAULT_PRINT_MARGIN_MM));
    const safeDensity = Math.max(MIN_PRINT_DENSITY, Math.min(MAX_PRINT_DENSITY, Math.round(Number(nextDensity) || DEFAULT_PRINT_DENSITY)));
    saveCachedLabelSettings({
      selectedSize: nextSize,
      customWidthMm: nextW,
      customHeightMm: nextH,
      stripLengthMm: clampedStrip.stripLengthMm,
      stripWidthMm: clampedStrip.stripWidthMm,
      cornerRadiusMm: safeCorner,
      printMarginMm: safeMargin,
      printDensity: safeDensity,
      showroomName,
      fieldsConfig,
    });
    apiFetch('/api/ornaments/label-settings', {
      method: 'PUT',
      body: JSON.stringify({
        selectedSize: nextSize,
        customWidthMm: nextW,
        customHeightMm: nextH,
        stripLengthMm: clampedStrip.stripLengthMm,
        stripWidthMm: clampedStrip.stripWidthMm,
        cornerRadiusMm: safeCorner,
        printMarginMm: safeMargin,
        printDensity: safeDensity,
        showroomName,
        fieldsConfig: fieldsConfig.map((f) => ({
          key: f.key,
          label: f.label,
          enabled: f.enabled,
          displayOrder: f.displayOrder,
        })),
      }),
    }).catch(() => {});
  };

  const handleLayoutChange = (next: OrnamentLabelLayout) => {
    setPdfError('');
    setLayout(next);
    if (next === 'spec') {
      setLabelSize('a4');
    } else if (labelSize === 'a4') {
      setLabelSize('81x12mm');
    }
  };

  const handleSizeSelect = (sz: OrnamentLabelSize) => {
    setPdfError('');
    setLabelSize(sz);
    if (sz === 'a4' && layout !== 'spec') {
      setLayout('spec');
    } else if (sz !== 'a4' && layout === 'spec') {
      setLayout('jewellery-tag');
    }
    if (sz !== 'a4') {
      persistSizeQuickly(sz);
    }
  };

  const moveFieldOrder = (key: LabelFieldConfig['key'], dir: -1 | 1) => {
    setFieldsConfig((prev) => {
      const sorted = [...prev].sort((a, b) => a.displayOrder - b.displayOrder);
      const idx = sorted.findIndex((f) => f.key === key);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= sorted.length) return prev;
      const swapped = [...sorted];
      const temp = swapped[idx];
      swapped[idx] = swapped[target];
      swapped[target] = temp;
      return swapped.map((f, i) => ({ ...f, displayOrder: i + 1 }));
    });
  };

  const updateField = (key: LabelFieldConfig['key'], patch: Partial<LabelFieldConfig>) => {
    setFieldsConfig((prev) =>
      prev.map((f) => (f.key === key ? { ...f, ...patch } : f))
    );
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    setPrefNotice('');
    try {
      const safeW = Math.max(10, Math.min(210, Number(customWidthMm) || DEFAULT_BODY_WIDTH_MM));
      const safeH = Math.max(8, Math.min(297, Number(customHeightMm) || DEFAULT_BODY_HEIGHT_MM));
      const clampedStrip = clampStripDimensionsMm(stripLengthMm, stripWidthMm, safeH);
      const safeCorner = Math.max(MIN_CORNER_RADIUS_MM, Math.min(MAX_CORNER_RADIUS_MM, Number(cornerRadiusMm) || DEFAULT_CORNER_RADIUS_MM));
      const safeMargin = Math.max(MIN_PRINT_MARGIN_MM, Math.min(MAX_PRINT_MARGIN_MM, Number.isFinite(Number(printMarginMm)) ? Number(printMarginMm) : DEFAULT_PRINT_MARGIN_MM));
      const safeDensity = Math.max(MIN_PRINT_DENSITY, Math.min(MAX_PRINT_DENSITY, Math.round(Number(printDensity) || DEFAULT_PRINT_DENSITY)));
      const payloadToSave = {
        selectedSize: labelSize === 'a4' ? '81x12mm' : labelSize,
        customWidthMm: safeW,
        customHeightMm: safeH,
        stripLengthMm: clampedStrip.stripLengthMm,
        stripWidthMm: clampedStrip.stripWidthMm,
        cornerRadiusMm: safeCorner,
        printMarginMm: safeMargin,
        printDensity: safeDensity,
        showroomName: showroomName.trim() || 'BANSI JEWELLERS',
        fieldsConfig: fieldsConfig.map((f, idx) => ({
          key: f.key,
          label: f.label,
          enabled: f.enabled,
          displayOrder: f.displayOrder || idx + 1,
        })),
      };
      const res = await apiFetch<OrnamentLabelSettings>('/api/ornaments/label-settings', {
        method: 'PUT',
        body: JSON.stringify(payloadToSave),
      });
      setStripLengthMm(Number(res.stripLengthMm || clampedStrip.stripLengthMm));
      setStripWidthMm(Number(res.stripWidthMm || clampedStrip.stripWidthMm));
      setCornerRadiusMm(Number(res.cornerRadiusMm ?? safeCorner));
      setPrintMarginMm(Number(res.printMarginMm ?? safeMargin));
      setPrintDensity(Number(res.printDensity ?? safeDensity));
      saveCachedLabelSettings({ ...res, fieldsConfig });
      setPrefNotice('Label preferences saved permanently.');
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to save label preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setSavingPrefs(true);
    setPrefNotice('');
    try {
      const res = await apiFetch<OrnamentLabelSettings>('/api/ornaments/label-settings/reset', {
        method: 'POST',
      });
      setLabelSize(res.selectedSize as OrnamentLabelSize);
      setCustomWidthMm(Number(res.customWidthMm || DEFAULT_BODY_WIDTH_MM));
      setCustomHeightMm(Number(res.customHeightMm || DEFAULT_BODY_HEIGHT_MM));
      setStripLengthMm(Number(res.stripLengthMm || DEFAULT_STRIP_LENGTH_MM));
      setStripWidthMm(Number(res.stripWidthMm || DEFAULT_STRIP_WIDTH_MM));
      setCornerRadiusMm(Number(res.cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM));
      setPrintMarginMm(Number(res.printMarginMm ?? DEFAULT_PRINT_MARGIN_MM));
      setPrintDensity(Number(res.printDensity ?? DEFAULT_PRINT_DENSITY));
      setShowroomName(res.showroomName || 'BANSI JEWELLERS');
      const resetFields = mergeFieldsConfig(res.fieldsConfig);
      setFieldsConfig(resetFields);
      saveCachedLabelSettings({
        selectedSize: res.selectedSize,
        customWidthMm: res.customWidthMm,
        customHeightMm: res.customHeightMm,
        stripLengthMm: res.stripLengthMm,
        stripWidthMm: res.stripWidthMm,
        cornerRadiusMm: res.cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM,
        printMarginMm: res.printMarginMm ?? DEFAULT_PRINT_MARGIN_MM,
        printDensity: res.printDensity ?? DEFAULT_PRINT_DENSITY,
        showroomName: res.showroomName,
        fieldsConfig: resetFields,
      });
      setPrefNotice('Default Standard Size 81 × 12 mm coloured loop tag (54 × 12 mm body + 27 × 3 mm strip) restored.');
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to restore label defaults');
    } finally {
      setSavingPrefs(false);
    }
  };

  const trackAndExecute = async (action: () => void) => {
    setPdfError('');
    if (huidBlocked) {
      setPdfError('Verified BIS HUID is required before printing or exporting an HUID label.');
      return;
    }
    try {
      for (const item of batchList) {
        await apiFetch(`/api/ornaments/${item.id}/barcode-print`, {
          method: 'POST',
          body: JSON.stringify({ labelType: layout, labelSize, copies }),
        });
      }
      onPrinted?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('huid')) {
        setPdfError(msg);
        return;
      }
    }
    try {
      action();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate label');
    }
  };

  const dims = resolveLabelDimensionsMm(labelSize, customWidthMm, customHeightMm);
  const clampedStrip = clampStripDimensionsMm(stripLengthMm, stripWidthMm, dims.heightMm);
  const safeCornerRadiusMm = Math.max(
    MIN_CORNER_RADIUS_MM,
    Math.min(MAX_CORNER_RADIUS_MM, Number(cornerRadiusMm ?? DEFAULT_CORNER_RADIUS_MM) || DEFAULT_CORNER_RADIUS_MM)
  );
  const safePrintMarginMm = Math.max(
    MIN_PRINT_MARGIN_MM,
    Math.min(MAX_PRINT_MARGIN_MM, Number.isFinite(Number(printMarginMm)) ? Number(printMarginMm) : DEFAULT_PRINT_MARGIN_MM)
  );
  const safePrintDensity = Math.max(
    MIN_PRINT_DENSITY,
    Math.min(MAX_PRINT_DENSITY, Math.round(Number(printDensity ?? DEFAULT_PRINT_DENSITY) || DEFAULT_PRINT_DENSITY))
  );
  const loopGeo = computeLoopTagGeometry(
    dims.widthMm,
    dims.heightMm,
    clampedStrip.stripLengthMm,
    clampedStrip.stripWidthMm,
    safeCornerRadiusMm
  );
  const loopTagSvgPath = buildLoopTagSvgPath(
    dims.widthMm,
    dims.heightMm,
    clampedStrip.stripLengthMm,
    clampedStrip.stripWidthMm,
    0.16,
    safeCornerRadiusMm
  );

  const activeFields = [...fieldsConfig]
    .filter((f) => f.enabled && f.key !== 'type')
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const fieldByKey = (k: LabelFieldConfig['key']) => activeFields.find((f) => f.key === k);

  const barField = fieldByKey('barcode');
  const nameField = fieldByKey('name');
  const purityField = fieldByKey('purity');
  const huidField = fieldByKey('huid');
  const shopField = fieldByKey('shop_name');
  const gwField = fieldByKey('gross_weight');
  const nwField = fieldByKey('net_weight');
  const chgField = fieldByKey('charge');
  const sizeField = fieldByKey('size');

  const dispHuid = realHuid ? String(ornament.huid).toUpperCase() : '';
  const dispShop = (shopField?.customValue?.trim() || showName || 'BANSI JEWELLERS').toUpperCase();

  const compactContainerWidth =
    labelSize === '75x15mm'
      ? 'max-w-[340px]'
      : labelSize === '50x25mm'
      ? 'max-w-[270px]'
      : labelSize === '58x40mm'
      ? 'max-w-[295px]'
      : labelSize === '80mm'
      ? 'max-w-[330px]'
      : labelSize === '16x15mm'
      ? 'max-w-[260px]'
      : labelSize === '18x12mm'
      ? 'max-w-[280px]'
      : labelSize === '50x12mm'
      ? 'max-w-[460px]'
      : 'max-w-[300px]';

  const isJewelleryTagView =
    layout === 'jewellery-tag' ||
    labelSize === '81x12mm' ||
    labelSize === '50x12mm' ||
    labelSize === '18x12mm' ||
    labelSize === '16x15mm' ||
    labelSize === 'custom';

  return createPortal(
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center">
      <style>{buildTagPageCss(layout, labelSize, dims.widthMm, dims.heightMm, isJewelleryTagView, clampedStrip.stripLengthMm)}</style>
      <div className="no-print w-full max-w-4xl mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 space-y-3 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag className="w-4 h-4 text-[#B68938] mr-1" />
            {(
              [
                { id: 'jewellery-tag', label: 'Jewellery Label' },
                { id: 'huid', label: 'HUID Label' },
                { id: 'spec', label: 'Full Spec & BOM' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleLayoutChange(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  layout === m.id
                    ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                    : 'border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {layout !== 'spec' && labelSize !== 'a4' && (
              <button
                type="button"
                onClick={() => setEditPanelOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  editPanelOpen
                    ? 'bg-[#FAF3E3] dark:bg-[#2A2314] border-[#B68938] text-[#8F6824] dark:text-[#E8C882]'
                    : 'border-[#E6E0D4] dark:border-[#282C38] text-[#1C1917] dark:text-[#F3EFE6]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Edit Label Details
              </button>
            )}
            <button
              type="button"
              disabled={huidBlocked}
              onClick={() =>
                trackAndExecute(() => {
                  if (layout !== 'spec' && (isBatchMode || copies > 1)) {
                    downloadMultiOrnamentLabelsPdf({
                      company,
                      ornaments: batchList,
                      labelSize: labelSize === 'a4' ? '81x12mm' : labelSize,
                      customWidthMm: dims.widthMm,
                      customHeightMm: dims.heightMm,
                      stripLengthMm: clampedStrip.stripLengthMm,
                      stripWidthMm: clampedStrip.stripWidthMm,
                      cornerRadiusMm: safeCornerRadiusMm,
                      printMarginMm: safePrintMarginMm,
                      printDensity: safePrintDensity,
                      showroomName: dispShop,
                      fieldsConfig,
                      copiesPerOrnament: copies,
                    });
                  } else {
                    downloadOrnamentLabelPdf({
                      company,
                      ornament,
                      bom,
                      layout,
                      labelSize: layout === 'spec' ? 'a4' : labelSize,
                      customWidthMm: dims.widthMm,
                      customHeightMm: dims.heightMm,
                      stripLengthMm: clampedStrip.stripLengthMm,
                      stripWidthMm: clampedStrip.stripWidthMm,
                      cornerRadiusMm: safeCornerRadiusMm,
                      printMarginMm: safePrintMarginMm,
                      printDensity: safePrintDensity,
                      showroomName: dispShop,
                      fieldsConfig,
                    });
                  }
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              {isBatchMode || copies > 1 ? `Download ${batchList.length * copies} Labels PDF` : 'Download PDF'}
            </button>
            <button
              type="button"
              disabled={huidBlocked}
              onClick={() => trackAndExecute(triggerPrint)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              {isBatchMode
                ? `Print ${batchList.length * copies} Labels`
                : copies > 1
                ? `Print ${copies} Labels`
                : Number(ornament.barcode_printed_count || 0) > 0
                ? 'Reprint Label'
                : 'Print Label'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] cursor-pointer"
              aria-label="Close Tag Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEAE0] dark:border-[#252A36] text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#686259] dark:text-[#A39B8F] font-semibold mr-1">Label Size:</span>
            {PRIMARY_LABEL_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.sz}
                type="button"
                onClick={() => handleSizeSelect(opt.sz)}
                className={`px-2.5 py-1 rounded border font-mono text-[10.5px] cursor-pointer ${
                  (layout === 'spec' ? 'a4' : labelSize) === opt.sz
                    ? 'bg-[#FAF3E3] dark:bg-[#2A2314] border-[#B68938] text-[#8F6824] dark:text-[#E8C882] font-bold'
                    : 'border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {layout !== 'spec' && (
              <label className="inline-flex items-center gap-1.5 ml-2 pl-2 border-l border-[#E6E0D4] dark:border-[#282C38]">
                <span className="text-[#686259] dark:text-[#A39B8F] font-semibold">Copies:</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))))}
                  className="w-14 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono text-[10.5px] text-center"
                />
              </label>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-[#686259] dark:text-[#A39B8F]">
            {isBatchMode && (
              <span className="font-semibold text-[#8F6824] dark:text-[#E8C882]">
                Batch: {batchList.length} ornaments
              </span>
            )}
            <span>
              {isJewelleryTagView
                ? `Body ${dims.widthMm}×${dims.heightMm} mm + Strip ${clampedStrip.stripLengthMm}×${clampedStrip.stripWidthMm} mm (Total ${loopGeo.totalWidth.toFixed(1)}×${dims.heightMm} mm)`
                : `Print Page: ${dims.widthMm} × ${dims.heightMm} mm`}
            </span>
            {!isBatchMode && Number(ornament.barcode_printed_count || 0) > 0 && (
              <span>Printed: {ornament.barcode_printed_count}×</span>
            )}
          </div>
        </div>

        {layout !== 'spec' && labelSize !== 'a4' && (
          <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-[#EFEAE0] dark:border-[#252A36] text-[11px]">
            {labelSize === 'custom' && (
              <>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Body W (mm):</span>
                  <input
                    type="number"
                    min={10}
                    max={210}
                    step={0.5}
                    value={customWidthMm}
                    onChange={(e) => {
                      const v = Number(e.target.value || 18);
                      setCustomWidthMm(v);
                      persistSizeQuickly('custom', v, customHeightMm, stripLengthMm, stripWidthMm);
                    }}
                    className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Body H (mm):</span>
                  <input
                    type="number"
                    min={8}
                    max={297}
                    step={0.5}
                    value={customHeightMm}
                    onChange={(e) => {
                      const v = Number(e.target.value || 12);
                      setCustomHeightMm(v);
                      persistSizeQuickly('custom', customWidthMm, v, stripLengthMm, stripWidthMm);
                    }}
                    className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
              </>
            )}
            {isJewelleryTagView && (
              <>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Strip Length (mm):</span>
                  <input
                    type="number"
                    min={MIN_STRIP_LENGTH_MM}
                    max={MAX_STRIP_LENGTH_MM}
                    step={1}
                    value={stripLengthMm}
                    onChange={(e) => {
                      const v = Math.max(MIN_STRIP_LENGTH_MM, Math.min(MAX_STRIP_LENGTH_MM, Number(e.target.value || DEFAULT_STRIP_LENGTH_MM)));
                      setStripLengthMm(v);
                      persistSizeQuickly(labelSize, customWidthMm, customHeightMm, v, stripWidthMm);
                    }}
                    className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Strip Width (mm):</span>
                  <input
                    type="number"
                    min={MIN_STRIP_WIDTH_MM}
                    max={MAX_STRIP_WIDTH_MM}
                    step={0.5}
                    value={stripWidthMm}
                    onChange={(e) => {
                      const v = Math.max(MIN_STRIP_WIDTH_MM, Math.min(MAX_STRIP_WIDTH_MM, Number(e.target.value || DEFAULT_STRIP_WIDTH_MM)));
                      setStripWidthMm(v);
                      persistSizeQuickly(labelSize, customWidthMm, customHeightMm, stripLengthMm, v);
                    }}
                    className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Corner Radius (mm):</span>
                  <input
                    type="number"
                    min={MIN_CORNER_RADIUS_MM}
                    max={MAX_CORNER_RADIUS_MM}
                    step={0.5}
                    value={cornerRadiusMm}
                    onChange={(e) => {
                      const v = Math.max(MIN_CORNER_RADIUS_MM, Math.min(MAX_CORNER_RADIUS_MM, Number(e.target.value || DEFAULT_CORNER_RADIUS_MM)));
                      setCornerRadiusMm(v);
                      persistSizeQuickly(labelSize, customWidthMm, customHeightMm, stripLengthMm, stripWidthMm, v, printMarginMm, printDensity);
                    }}
                    className="w-14 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Margin (mm):</span>
                  <input
                    type="number"
                    min={MIN_PRINT_MARGIN_MM}
                    max={MAX_PRINT_MARGIN_MM}
                    step={0.1}
                    value={printMarginMm}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const v = Math.max(MIN_PRINT_MARGIN_MM, Math.min(MAX_PRINT_MARGIN_MM, Number.isFinite(raw) ? raw : DEFAULT_PRINT_MARGIN_MM));
                      setPrintMarginMm(v);
                      persistSizeQuickly(labelSize, customWidthMm, customHeightMm, stripLengthMm, stripWidthMm, cornerRadiusMm, v, printDensity);
                    }}
                    className="w-14 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#686259] dark:text-[#A39B8F]">Density (%):</span>
                  <input
                    type="number"
                    min={MIN_PRINT_DENSITY}
                    max={MAX_PRINT_DENSITY}
                    step={5}
                    value={printDensity}
                    onChange={(e) => {
                      const v = Math.max(MIN_PRINT_DENSITY, Math.min(MAX_PRINT_DENSITY, Math.round(Number(e.target.value || DEFAULT_PRINT_DENSITY))));
                      setPrintDensity(v);
                      persistSizeQuickly(labelSize, customWidthMm, customHeightMm, stripLengthMm, stripWidthMm, cornerRadiusMm, printMarginMm, v);
                    }}
                    className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-1.5 py-0.5 font-mono"
                  />
                </label>
                <span className="text-[10.5px] text-[#686259] dark:text-[#A39B8F]">
                  Standard Size: 81 × 12 mm (54 × 12 mm body split 27 + 27 mm + 27 × 3 mm tail with 22 mm grey adhesive &amp; 5 mm white non-adhesive tip). No barcode is printed on the label; scan via Ornament Management or POS lookup.
                </span>
              </>
            )}
          </div>
        )}

        {editPanelOpen && layout !== 'spec' && labelSize !== 'a4' && (
          <div className="rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                  Customize Jewellery Label Content, Order &amp; Visibility
                </p>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                  3-digit internal Barcode ({barVal}) and BIS HUID ({realHuid ? ornament.huid : 'Not Set'}) remain strictly separate and authentic.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleRestoreDefaults}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[11px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Restore Default
                </button>
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={handleSavePreferences}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#B68938] text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Save className="w-3 h-3" /> {savingPrefs ? 'Saving...' : 'Save Layout Preferences'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F]">Shop Name on Tag</span>
                <input
                  type="text"
                  value={showroomName}
                  onChange={(e) => setShowroomName(e.target.value)}
                  className="mt-1 w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 text-xs font-semibold"
                />
              </label>
              <div className="flex items-end">
                {prefNotice && (
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">{prefNotice}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {[...fieldsConfig]
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map((fld, idx, arr) => {
                  const isLockedValue = fld.key === 'barcode' || fld.key === 'huid';
                  return (
                    <div
                      key={fld.key}
                      className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                    >
                      <label className="col-span-3 flex items-center gap-1.5 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fld.enabled}
                          onChange={(e) => updateField(fld.key, { enabled: e.target.checked })}
                          className="accent-[#B68938]"
                        />
                        <span className="truncate text-[11px] capitalize">{fld.key.replace('_', ' ')}</span>
                      </label>
                      <input
                        type="text"
                        value={fld.label}
                        onChange={(e) => updateField(fld.key, { label: e.target.value })}
                        placeholder="Field Label"
                        className="col-span-3 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-[11px] font-mono"
                      />
                      <input
                        type="text"
                        disabled={isLockedValue}
                        value={
                          isLockedValue
                            ? fld.key === 'barcode'
                              ? barVal
                              : dispHuid
                            : fld.customValue || ''
                        }
                        onChange={(e) => updateField(fld.key, { customValue: e.target.value })}
                        placeholder={isLockedValue ? 'Locked authentic value' : 'Override print text (optional)'}
                        className="col-span-4 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-[11px] disabled:opacity-60"
                      />
                      <div className="col-span-2 flex justify-end gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFieldOrder(fld.key, -1)}
                          className="p-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => moveFieldOrder(fld.key, 1)}
                          className="p-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-30 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {(huidBlocked || pdfError) && (
          <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {pdfError ||
                'Verified BIS HUID is not saved on this ornament. Enter and save the real HUID in Ornament Specs first — HUID labels cannot be fabricated or printed while Pending.'}
            </span>
          </div>
        )}
      </div>

      {layout !== 'spec' && labelSize !== 'a4' ? (
        isJewelleryTagView ? (
          <div className="jf-label-batch-stack flex flex-col items-center gap-4 w-full max-w-4xl">
            {batchList.flatMap((item, itemIdx) =>
              Array.from({ length: copies }).map((_, copyIdx) => {
                const iBar = String(item.barcode || item.ornament_code || item.sku || '001').trim();
                const iHasHuid = hasVerifiedHuid(item);
                const iHuid = iHasHuid ? String(item.huid).trim().toUpperCase() : '';
                const iName = formatShortOrnamentName(
                  nameField?.customValue?.trim() || item.name || item.ornament_code,
                  14
                );
                const iPurity = (purityField?.customValue?.trim() || formatLabelPurity(item)).trim();
                const iShop = (shopField?.customValue?.trim() || showName || 'BANSI JEWELLERS').toUpperCase();
                const iGw = gwField?.customValue?.trim() || `${Number(item.gross_weight || 0).toFixed(3)}`;
                const iNw = nwField?.customValue?.trim() || `${Number(item.net_weight || 0).toFixed(3)}`;
                const iChargeNum =
                  Math.round(
                    (Number(item.making_cost ?? item.making_charge ?? 0) +
                      Number(item.stone_cost || 0) +
                      Number(item.hallmark_charge || 0) +
                      Number(item.other_cost || 0)) *
                      100
                  ) / 100;
                const iChargeText =
                  chgField?.customValue?.trim() ||
                  (iChargeNum > 0
                    ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(iChargeNum)
                    : '');
                // Size is saved directly in DB — leave strictly blank when not entered (never invent a value).
                const iSizeRaw = (sizeField?.customValue?.trim() || String(item.size || '')).trim();
                const iSizeClean =
                  iSizeRaw && iSizeRaw !== '-' && iSizeRaw.toLowerCase() !== 'na' && iSizeRaw.toLowerCase() !== 'n/a'
                    ? iSizeRaw
                    : '';
                const rightEntries: Array<{ key: string; kind: 'shop' | 'detail'; label: string; value: string; valueColor: string }> = [];
                for (const fld of activeFields) {
                  if (fld.key === 'shop_name') {
                    rightEntries.push({ key: fld.key, kind: 'shop', label: '', value: iShop, valueColor: LABEL_REFERENCE_PALETTE.steelBlue });
                  } else if (fld.key === 'gross_weight') {
                    rightEntries.push({ key: fld.key, kind: 'detail', label: fld.label || 'G.W.', value: iGw, valueColor: LABEL_REFERENCE_PALETTE.charcoal });
                  } else if (fld.key === 'net_weight') {
                    rightEntries.push({ key: fld.key, kind: 'detail', label: fld.label || 'N.W.', value: iNw, valueColor: LABEL_REFERENCE_PALETTE.charcoal });
                  } else if (fld.key === 'charge') {
                    rightEntries.push({ key: fld.key, kind: 'detail', label: fld.label || 'L.', value: iChargeText ? `₹${iChargeText}` : '', valueColor: LABEL_REFERENCE_PALETTE.steelBlue });
                  } else if (fld.key === 'size') {
                    rightEntries.push({
                      key: fld.key,
                      kind: 'detail',
                      label: fld.label || 'SIZE',
                      value: iSizeClean,
                      valueColor: iSizeClean ? LABEL_REFERENCE_PALETTE.crimsonRed : LABEL_REFERENCE_PALETTE.dividerGrey,
                    });
                  }
                }
                const vl = computeLoopTagVectorLayout(
                  loopGeo.bodyWidth,
                  loopGeo.bodyHeight,
                  clampedStrip.stripLengthMm,
                  clampedStrip.stripWidthMm,
                  safePrintMarginMm,
                  iPurity,
                  rightEntries.length
                );
                const clipId = `jf-tag-clip-${item.id || itemIdx}-${copyIdx}`;
                const iQrPayload = buildOrnamentLabelQrPayload(item);
                const iQrSvg = buildQrSvgPathData(iQrPayload, vl.left.qr.x, vl.left.qr.y, vl.left.qr.size, 2);
                const idDisplay = `${barField?.label || 'ID'}: ${iBar}`;
                const idMaxW = Math.max(2, (purityField && iPurity ? vl.left.purityBadge.x - 0.45 : vl.splitX - 0.85) - vl.left.idX);
                const huidDisplay = `${huidField?.label || 'HUID'}: ${iHuid}`;

                return (
                  <div
                    key={`${item.id || itemIdx}-${copyIdx}`}
                    className="jf-print-sheet jf-label-exact-mm relative w-full max-w-[680px] select-none drop-shadow-md"
                    style={{
                      aspectRatio: `${loopGeo.totalWidth} / ${loopGeo.bodyHeight}`,
                      filter: safePrintDensity !== 100 ? `contrast(${safePrintDensity}%)` : undefined,
                    }}
                    aria-label={`Coloured jewellery loop tag ${iBar}`}
                  >
                    {/* Pure vector SVG loop tag in exact mm coordinates — matches PDF output 1:1 with zero overlap or clipping */}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox={`0 0 ${vl.totalWidth} ${vl.bodyHeight}`}
                      className="block w-full h-full"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label={`${iShop} loop tag ${iBar}`}
                    >
                      <defs>
                        <clipPath id={clipId}>
                          <path d={loopTagSvgPath} />
                        </clipPath>
                      </defs>
                      {/* Base crisp white fill */}
                      <path d={loopTagSvgPath} fill={LABEL_REFERENCE_PALETTE.white} />
                      {/* Clipped internal colour zones */}
                      <g clipPath={`url(#${clipId})`}>
                        {/* Subtle steel-blue top tint inside printable body */}
                        <rect x={0} y={0} width={vl.bodyWidth} height={vl.tintBandH} fill={LABEL_REFERENCE_PALETTE.steelBlueLight} />
                        {/* Steel-blue top accent bar */}
                        <rect x={0} y={0} width={vl.bodyWidth} height={vl.topAccentH} fill={LABEL_REFERENCE_PALETTE.steelBlue} />
                        {/* Crimson-red bottom accent bar */}
                        <rect x={0} y={vl.bodyHeight - vl.bottomAccentH} width={vl.bodyWidth} height={vl.bottomAccentH} fill={LABEL_REFERENCE_PALETTE.crimsonRed} />
                        {/* Grey adhesive zone on right tail strip (leaving 5mm white non-adhesive tip) */}
                        <rect x={vl.strip.x} y={vl.strip.y} width={vl.strip.adhesiveW} height={vl.strip.h} fill={LABEL_REFERENCE_PALETTE.adhesiveGrey} />
                        {/* Crimson marker line separating adhesive zone from white non-adhesive tip */}
                        <line
                          x1={vl.strip.tipDividerX}
                          y1={vl.strip.y}
                          x2={vl.strip.tipDividerX}
                          y2={vl.strip.y + vl.strip.h}
                          stroke={LABEL_REFERENCE_PALETTE.crimsonRed}
                          strokeWidth={0.22}
                        />
                      </g>
                      {/* Outer crisp charcoal contour */}
                      <path
                        d={loopTagSvgPath}
                        fill="none"
                        stroke={LABEL_REFERENCE_PALETTE.charcoal}
                        strokeWidth={Math.max(0.16, vl.bodyHeight * 0.015)}
                        strokeLinejoin="round"
                      />
                      {/* Vertical dashed fold line splitting 54×12mm body into exact 27×12mm + 27×12mm */}
                      <line
                        x1={vl.splitX}
                        y1={vl.foldY1}
                        x2={vl.splitX}
                        y2={vl.foldY2}
                        stroke={LABEL_REFERENCE_PALETTE.dividerGrey}
                        strokeWidth={0.18}
                        strokeDasharray="0.7 0.55"
                      />

                      {/* LEFT SECTION (27×12 mm): High-contrast unique QR Code + ID, Crimson Purity Pill, Short Name, HUID */}
                      <g aria-label={`Ornament QR Code ${iQrPayload}`}>
                        <rect
                          x={vl.left.qr.x}
                          y={vl.left.qr.y}
                          width={vl.left.qr.size}
                          height={vl.left.qr.size}
                          rx={0.2}
                          fill={LABEL_REFERENCE_PALETTE.white}
                          stroke={LABEL_REFERENCE_PALETTE.dividerGrey}
                          strokeWidth={0.12}
                        />
                        <path
                          d={iQrSvg.path}
                          fill="#111827"
                          shapeRendering="crispEdges"
                        />
                      </g>
                      {barField && (
                        <text
                          x={vl.left.idX}
                          y={vl.left.idY}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fontWeight="800"
                          fontSize={vl.left.idFont}
                          fill={LABEL_REFERENCE_PALETTE.steelBlue}
                          textLength={idDisplay.length * vl.left.idFont * 0.62 > idMaxW ? idMaxW : undefined}
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {idDisplay}
                        </text>
                      )}
                      {purityField && iPurity && (
                        <g aria-label="Purity badge">
                          <rect
                            x={vl.left.purityBadge.x}
                            y={vl.left.purityBadge.y}
                            width={vl.left.purityBadge.w}
                            height={vl.left.purityBadge.h}
                            rx={vl.left.purityBadge.rx}
                            fill={LABEL_REFERENCE_PALETTE.crimsonRed}
                          />
                          <text
                            x={vl.left.purityBadge.textX}
                            y={vl.left.purityBadge.textY}
                            textAnchor="middle"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            fontWeight="800"
                            fontSize={vl.left.purityBadge.font}
                            fill={LABEL_REFERENCE_PALETTE.white}
                          >
                            {iPurity}
                          </text>
                        </g>
                      )}
                      {nameField && (
                        <text
                          x={vl.left.x}
                          y={vl.left.nameY}
                          fontFamily="system-ui, -apple-system, sans-serif"
                          fontWeight="700"
                          fontSize={vl.left.nameFont}
                          fill={LABEL_REFERENCE_PALETTE.charcoal}
                          textLength={iName.length * vl.left.nameFont * 0.56 > vl.left.maxW ? vl.left.maxW : undefined}
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {iName}
                        </text>
                      )}
                      {huidField && (
                        <text
                          x={vl.left.x}
                          y={vl.left.huidY}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fontWeight="700"
                          fontSize={vl.left.huidFont}
                          fill={iHuid ? LABEL_REFERENCE_PALETTE.crimsonRed : LABEL_REFERENCE_PALETTE.dividerGrey}
                          textLength={huidDisplay.length * vl.left.huidFont * 0.6 > vl.left.maxW ? vl.left.maxW : undefined}
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {huidDisplay}
                        </text>
                      )}

                      {/* RIGHT SECTION (27×12 mm): CENTERED BANSI JEWELLERS (steel blue), G.W., N.W., L., Editable SIZE */}
                      {rightEntries.map((entry, idx) => {
                        const y = vl.right.lineYs[idx] ?? vl.right.lineYs[vl.right.lineYs.length - 1];
                        if (entry.kind === 'shop') {
                          return (
                            <text
                              key={entry.key}
                              x={vl.right.centerX}
                              y={y}
                              textAnchor="middle"
                              fontFamily="Georgia, Cambria, 'Times New Roman', serif"
                              fontWeight="700"
                              fontSize={vl.right.shopFont}
                              letterSpacing={0.04}
                              fill={LABEL_REFERENCE_PALETTE.steelBlue}
                              textLength={entry.value.length * vl.right.shopFont * 0.58 > vl.right.maxW ? vl.right.maxW : undefined}
                              lengthAdjust="spacingAndGlyphs"
                            >
                              {entry.value}
                            </text>
                          );
                        }
                        const combined = `${entry.label}: ${entry.value}`;
                        const estW = combined.length * vl.right.detailFont * 0.58;
                        return (
                          <text
                            key={entry.key}
                            x={vl.right.x}
                            y={y}
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            fontSize={vl.right.detailFont}
                            fontWeight="700"
                            textLength={estW > vl.right.maxW ? vl.right.maxW : undefined}
                            lengthAdjust="spacingAndGlyphs"
                          >
                            <tspan fill={LABEL_REFERENCE_PALETTE.mutedText}>{entry.label}: </tspan>
                            <tspan fill={entry.valueColor}>{entry.value}</tspan>
                          </text>
                        );
                      })}
                    </svg>
                  </div>
                );
              })
            )}
            <p className="no-print text-[11px] text-[#686259] dark:text-[#A39B8F] text-center max-w-2xl">
              Pure vector coloured loop-tag ({dims.widthMm} × {dims.heightMm} mm body split evenly + {clampedStrip.stripLengthMm} × {clampedStrip.stripWidthMm} mm tail strip with grey adhesive zone &amp; white non-adhesive tip; total {loopGeo.totalWidth.toFixed(1)} × {dims.heightMm} mm). Unique high-contrast scannable QR code on the left panel ({buildOrnamentLabelQrPayload(ornament)}) — matches PDF output 1:1.
            </p>
          </div>
        ) : labelSize === '75x15mm' ? (
          <div className={`jf-print-sheet jf-label-exact-mm jf-print-sheet-80mm ${compactContainerWidth} w-full bg-white text-[#1C1917] rounded-lg border-2 border-[#B68938] shadow-xl p-2 text-[10px]`}>
            <div className="grid grid-cols-2 gap-2 items-center">
              <div className="border-r border-dashed border-[#D8D1C5] pr-2 space-y-0.5">
                <p className="font-bold text-[10px] truncate text-[#12141A]">{ornament.name}</p>
                <p className="text-[9px] text-[#57524A]">
                  {ornament.metal_name} {ornament.purity_code}
                  {ornament.size ? ` · Sz ${ornament.size}` : ''}
                </p>
                <p className="font-mono text-[9px]">
                  G:{Number(ornament.gross_weight || 0).toFixed(2)}g N:{Number(ornament.net_weight || 0).toFixed(2)}g
                </p>
                <p className="font-mono font-bold text-[10px] text-[#8F6824]">
                  {formatINRDecimal(ornament.selling_price)}
                </p>
              </div>
              <div className="flex items-center justify-between gap-1.5 pl-1">
                <div className="min-w-0 flex-1">
                  {layout === 'huid' ? (
                    <>
                      <p className="text-[8px] uppercase font-bold text-[#8F6824]">BIS HUID</p>
                      <p className="font-mono font-bold text-xs tracking-wider text-[#12141A]">
                        {realHuid ? ornament.huid : 'NOT SET'}
                      </p>
                      <p className="text-[8px] text-[#57524A]">HM Lic: {hmLic}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-mono font-bold text-[9px] text-[#1F6FA8] truncate">ID: {barVal}</p>
                      <p className="font-mono text-[8px] text-[#475569] truncate">{buildOrnamentLabelQrPayload(ornament)}</p>
                    </>
                  )}
                </div>
                {(() => {
                  const p = buildOrnamentLabelQrPayload(ornament);
                  const svgQr = buildQrSvgPathData(p, 0, 0, 44, 2);
                  return (
                    <svg viewBox="0 0 44 44" className="w-11 h-11 shrink-0 bg-white border border-[#D8D1C5] rounded-sm" aria-label={`QR ${p}`}>
                      <rect width="44" height="44" fill="#FFFFFF" />
                      <path d={svgQr.path} fill="#111827" shapeRendering="crispEdges" />
                    </svg>
                  );
                })()}
              </div>
            </div>
          </div>
        ) : (
          <div className={`jf-print-sheet jf-label-exact-mm jf-print-sheet-80mm ${compactContainerWidth} w-full bg-white text-[#1C1917] rounded-xl border-2 border-[#B68938] shadow-xl p-3 text-xs`}>
            <div className="flex items-start justify-between gap-2 border-b border-[#E6E0D4] pb-1.5">
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-wider font-bold text-[#8F6824] truncate">{showName}</p>
                <p className="font-bold text-xs text-[#12141A] leading-tight truncate">{ornament.name}</p>
              </div>
              <span className="font-mono font-bold text-[10px] shrink-0 text-[#12141A]">{ornament.ornament_code}</span>
            </div>

            <div className="flex items-center justify-between gap-2 py-1.5 text-[10px] text-[#57524A]">
              <span>
                {ornament.metal_name} <strong className="text-[#12141A]">{ornament.purity_code}</strong>
                {ornament.size ? ` · Sz: ${ornament.size}` : ''}
              </span>
              <span className="font-mono text-[#12141A]">
                G:{Number(ornament.gross_weight || 0).toFixed(2)}g / N:{Number(ornament.net_weight || 0).toFixed(2)}g
              </span>
            </div>

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <div className="flex-1 min-w-0 space-y-1">
                {layout === 'huid' ? (
                  <div className="rounded border border-[#B68938]/50 bg-[#FAF6EC] px-2 py-1.5">
                    <p className="text-[8px] uppercase font-bold text-[#8F6824]">BIS Hallmarked HUID</p>
                    <p className="font-mono font-bold text-sm tracking-widest text-[#12141A]">
                      {realHuid ? ornament.huid : 'HUID REQUIRED'}
                    </p>
                    <p className="text-[9px] text-[#57524A]">HM License No: {hmLic}</p>
                  </div>
                ) : (
                  <>
                    <p className="font-mono text-[10px] font-bold text-[#1F6FA8] tracking-wider">ID: {barVal}</p>
                    <p className="font-mono text-[9px] text-[#475569]">QR: {buildOrnamentLabelQrPayload(ornament)}</p>
                  </>
                )}
              </div>
              {(() => {
                const p = buildOrnamentLabelQrPayload(ornament);
                const svgQr = buildQrSvgPathData(p, 0, 0, 56, 2);
                return (
                  <svg viewBox="0 0 56 56" className="w-14 h-14 shrink-0 bg-white border border-[#D8D1C5] rounded" aria-label={`QR ${p}`}>
                    <rect width="56" height="56" fill="#FFFFFF" />
                    <path d={svgQr.path} fill="#111827" shapeRendering="crispEdges" />
                  </svg>
                );
              })()}
            </div>

            <div className="mt-2 pt-1.5 border-t border-[#D8D1C5] flex justify-between items-center text-[10px] font-bold">
              <span className="text-[#57524A] font-medium">SKU: {ornament.sku || ornament.ornament_code}</span>
              <span className="font-mono text-xs text-[#8F6824]">{formatINRDecimal(ornament.selling_price)}</span>
            </div>
          </div>
        )
      ) : (
        <div className="jf-print-sheet max-w-2xl w-full bg-white text-[#1C1917] rounded-xl border border-[#D8D1C5] shadow-xl p-6 text-xs">
          <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-[#B68938]">
            <div className="flex items-start gap-3">
              <img
                src={resolveCompanyLogoUrl(company)}
                alt={`${showName} BJ Logo`}
                className="w-11 h-11 rounded-lg bg-white border border-[#C99E4C] object-contain p-0.5 shrink-0"
              />
              {ornament.primary_image && (
                <img
                  src={ornament.primary_image}
                  alt={ornament.name}
                  className="w-16 h-16 rounded-lg object-cover border border-[#E6E0D4] shrink-0"
                />
              )}
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8F6824] font-bold">
                  {showName} · Ornament Identity, HUID &amp; BOM Card
                </p>
                <h3 className="font-display text-xl font-bold text-[#12141A] mt-0.5">{ornament.name}</h3>
                <p className="font-mono text-xs text-[#57524A]">
                  {ornament.ornament_code} · ID: {barVal} · {ornament.metal_name} {ornament.purity_code}
                  {ornament.ornament_type ? ` · ${ornament.ornament_type}` : ''}
                  {ornament.size ? ` · Size ${ornament.size}` : ''} · HUID {realHuid ? ornament.huid : 'Not Hallmarked'}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="font-semibold">{ornament.status}</p>
              <p className="text-[11px] text-[#57524A]">{ornament.branch_name || 'Jamnagar Showroom'}</p>
            </div>
          </div>

          <div className="my-3 p-2.5 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {(() => {
                const p = buildOrnamentLabelQrPayload(ornament);
                const svgQr = buildQrSvgPathData(p, 0, 0, 64, 2);
                return (
                  <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0 bg-white border border-[#D8D1C5] rounded" aria-label={`QR ${p}`}>
                    <rect width="64" height="64" fill="#FFFFFF" />
                    <path d={svgQr.path} fill="#111827" shapeRendering="crispEdges" />
                  </svg>
                );
              })()}
              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-[#1F6FA8]">Ornament Identifier</p>
                <p className="font-mono text-sm font-bold text-[#1E2430] mt-0.5">{barVal}</p>
                <p className="font-mono text-[11px] text-[#475569]">QR ID: {buildOrnamentLabelQrPayload(ornament)}</p>
              </div>
            </div>
            <div className="text-right text-[11px] space-y-0.5">
              <p>
                <span className="text-[#686259]">BIS HUID: </span>
                <strong className="font-mono">{realHuid ? ornament.huid : 'Pending / Not Set'}</strong>
              </p>
              <p>
                <span className="text-[#686259]">HM License: </span>
                <strong className="font-mono">{hmLic}</strong>
              </p>
              {ornament.size && (
                <p>
                  <span className="text-[#686259]">Size: </span>
                  <strong>{ornament.size}</strong>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 my-4">
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
              <p className="text-[10px] text-[#686259]">Gross Wt</p>
              <p className="font-mono font-semibold">{formatGm(ornament.gross_weight)}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
              <p className="text-[10px] text-[#686259]">Stone Wt</p>
              <p className="font-mono font-semibold">{formatGm(ornament.stone_weight)}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
              <p className="text-[10px] text-[#686259]">Net / Fine Wt</p>
              <p className="font-mono font-semibold">{formatGm(ornament.net_weight)} / {formatGm(ornament.fine_weight)}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4]">
              <p className="text-[10px] text-[#686259]">Wastage</p>
              <p className="font-mono font-semibold">{Number(ornament.wastage_percent || 0)}%</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F5EFE2] border border-[#B68938]/40">
              <p className="text-[10px] text-[#8F6824] font-semibold">Selling Price</p>
              <p className="font-mono font-bold text-sm text-[#12141A]">{formatINRDecimal(ornament.selling_price)}</p>
            </div>
          </div>

          {bom.length > 0 && (
            <table className="w-full border-collapse text-[11px] mt-3">
              <thead>
                <tr className="bg-[#FAF8F4] border-y border-[#D8D1C5] text-[10px] uppercase text-[#57524A]">
                  <th className="text-left py-1.5 px-2">Type</th>
                  <th className="text-left py-1.5 px-2">Component</th>
                  <th className="text-right py-1.5 px-2">Qty</th>
                  <th className="text-right py-1.5 px-2">Weight</th>
                  <th className="text-right py-1.5 px-2">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {bom.map((b, i) => (
                  <tr key={b.id || i}>
                    <td className="py-1.5 px-2">{b.component_type || b.material_type}</td>
                    <td className="py-1.5 px-2">{b.description || b.material_name}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{b.quantity}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatGm(b.weight_gm ?? b.weight)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatINRDecimal(b.cost ?? b.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
