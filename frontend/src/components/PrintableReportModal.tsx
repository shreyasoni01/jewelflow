import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import { resolveCompanyLogoUrl } from '../lib/branding';
import { downloadReportPdf, PdfReportColumn } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel, ExcelColumn } from '../lib/excelGenerator';

export interface PrintableReportColumn {
  key: string;
  header: string;
  align?: 'left' | 'right';
  widthWeight?: number;
  pdfFormat?: (val: unknown, row: Record<string, any>) => string;
  excelFormat?: (val: unknown, row: Record<string, any>) => string | number | null | undefined;
  render?: (val: unknown, row: Record<string, any>) => React.ReactNode;
}

export interface PrintableReportPayload {
  company?: Record<string, any> | null;
  title: string;
  subtitle?: string;
  branchLabel?: string;
  filtersSummary?: string;
  orientation?: 'portrait' | 'landscape';
  kpis?: Array<{ label: string; value: string }>;
  columns: PrintableReportColumn[];
  rows: Array<Record<string, any>>;
  totalsRow?: Record<string, string | number | null | undefined>;
  footerNote?: string;
  filename: string;
}

interface Props {
  report: PrintableReportPayload;
  onClose: () => void;
}

export default function PrintableReportModal({ report, onClose }: Props) {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(
    report.orientation || (report.columns.length > 6 ? 'landscape' : 'portrait')
  );

  useEffect(() => {
    const cleanup = () => document.body.classList.remove('jf-printing-modal');
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  const triggerPrint = () => {
    document.body.classList.add('jf-printing-modal');
    setTimeout(() => window.print(), 60);
  };

  const showName = report.company?.legal_name || report.company?.name || 'Bansi Jewellers';
  const generatedStr = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const handleDownloadPdf = () => {
    const pdfCols: PdfReportColumn[] = report.columns.map((c) => ({
      key: c.key,
      header: c.header,
      align: c.align,
      widthWeight: c.widthWeight,
      format: c.pdfFormat || (c.excelFormat ? (v, r) => String(c.excelFormat!(v, r) ?? '-') : undefined),
    }));
    downloadReportPdf({
      company: report.company,
      title: report.title,
      subtitle: report.subtitle,
      branchLabel: report.branchLabel,
      filtersSummary: report.filtersSummary,
      orientation,
      kpis: report.kpis,
      columns: pdfCols,
      rows: report.rows,
      totalsRow: report.totalsRow,
      footerNote: report.footerNote,
      filename: report.filename,
    });
  };

  const handleDownloadExcel = () => {
    const exCols: ExcelColumn[] = report.columns.map((c) => ({
      key: c.key,
      header: c.header,
      align: c.align,
      format: c.excelFormat,
    }));
    downloadReportExcel(report.filename, [
      {
        name: report.title.slice(0, 28) || 'Report',
        title: `${showName} — ${report.title}`,
        subtitle: [report.subtitle, report.filtersSummary ? `Filters: ${report.filtersSummary}` : '', `Generated: ${generatedStr}`]
          .filter(Boolean)
          .join(' | '),
        columns: exCols,
        rows: report.rows,
        totalsRow: report.totalsRow,
      },
    ]);
  };

  const handleDownloadCsv = () => {
    const headers = report.columns.map((c) => c.header);
    const dataRows = report.rows.map((r) =>
      report.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : r[c.key] ?? ''))
    );
    if (report.totalsRow) {
      dataRows.push(report.columns.map((c) => report.totalsRow?.[c.key] ?? ''));
    }
    downloadCsv(report.filename, headers, dataRows);
  };

  const sheetWidthClass =
    orientation === 'landscape' ? 'jf-print-sheet jf-print-sheet-landscape max-w-6xl' : 'jf-print-sheet max-w-4xl';

  return createPortal(
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center">
      {/* Toolbar */}
      <div className="no-print w-full max-w-6xl mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Page Layout:</span>
          {(['portrait', 'landscape'] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOrientation(o)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border capitalize cursor-pointer ${
                orientation === o
                  ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                  : 'border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]'
              }`}
            >
              A4 {o}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029]"
          >
            <FileText className="w-3.5 h-3.5" /> Download PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#D7CFC2] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Report
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F] cursor-pointer"
            aria-label="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Print Paper Sheet */}
      <div className={`${sheetWidthClass} w-full bg-white text-[#1C1917] rounded-xl border border-[#D8D1C5] shadow-xl p-5 sm:p-8 text-xs`}>
        {/* Company Letterhead */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-[#B68938]">
          <div className="flex items-start gap-3">
            <img
              src={resolveCompanyLogoUrl(report.company)}
              alt={`${showName} BJ Logo`}
              className="w-11 h-11 rounded-xl bg-white border border-[#C99E4C] object-contain p-0.5 shrink-0"
            />
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#12141A]">{showName}</h2>
              <p className="text-[11px] text-[#57524A]">
                {report.company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} · Ph: {report.company?.phone || '+91 97120 50447, +91 98252 43727'}
              </p>
              <p className="text-[11px] font-mono font-semibold text-[#1C1917]">
                GSTIN: {report.company?.gstin || '24ARPG6854G1ZD'} · HM Lic: {report.company?.hm_license_no || '799027908'}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-wider text-[#8F6824]">{report.title}</p>
            {report.subtitle && <p className="text-[11px] text-[#57524A] mt-0.5">{report.subtitle}</p>}
            {report.branchLabel && <p className="text-[11px] font-semibold">Branch: {report.branchLabel}</p>}
            <p className="text-[10px] text-[#686259] mt-0.5">Generated: {generatedStr}</p>
          </div>
        </div>

        {report.filtersSummary && (
          <div className="mt-3 px-3 py-1.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4] text-[11px] text-[#57524A]">
            <strong className="text-[#1C1917]">Active Filters:</strong> {report.filtersSummary}
          </div>
        )}

        {report.kpis && report.kpis.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 jf-avoid-break">
            {report.kpis.map((k, idx) => (
              <div key={idx} className="rounded-lg bg-[#FAF8F4] border border-[#E6E0D4] px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-[#686259]">{k.label}</p>
                <p className="font-mono font-bold text-sm text-[#1C1917] mt-0.5 tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#FAF8F4] border-y border-[#D8D1C5] text-[10px] uppercase tracking-wider text-[#57524A]">
                {report.columns.map((c) => (
                  <th
                    key={c.key}
                    className={`py-2 px-2 font-semibold ${c.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {report.rows.length === 0 ? (
                <tr>
                  <td colSpan={report.columns.length} className="py-6 text-center text-[#686259]">
                    No records match the selected filters.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, rIdx) => (
                  <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-[#FAF8F4]/50' : ''}>
                    {report.columns.map((c) => {
                      const content = c.render
                        ? c.render(row[c.key], row)
                        : c.pdfFormat
                        ? c.pdfFormat(row[c.key], row)
                        : String(row[c.key] ?? '—');
                      return (
                        <td
                          key={c.key}
                          className={`py-1.5 px-2 align-top ${
                            c.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'
                          }`}
                        >
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
            {report.totalsRow && (
              <tfoot>
                <tr className="bg-[#F5EFE2] border-y border-[#B68938]/50 font-bold text-[#1C1917]">
                  {report.columns.map((c) => (
                    <td
                      key={c.key}
                      className={`py-2 px-2 ${c.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'}`}
                    >
                      {report.totalsRow?.[c.key] ?? ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-3 border-t border-[#E6E0D4] flex flex-wrap justify-between gap-2 text-[10px] text-[#686259] jf-avoid-break">
          <span>{report.footerNote || `System-generated report · ${showName} · ${report.rows.length} rows`}</span>
          <span>Prepared / Verified By: ______________________</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
