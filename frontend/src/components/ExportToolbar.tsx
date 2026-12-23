import React from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';

interface ExportToolbarProps {
  onPrint?: () => void;
  onPdf?: () => void;
  onExcel?: () => void;
  onCsv?: () => void;
  disabled?: boolean;
  compact?: boolean;
  labelPrefix?: string;
}

export default function ExportToolbar({
  onPrint,
  onPdf,
  onExcel,
  onCsv,
  disabled = false,
  compact = false,
  labelPrefix,
}: ExportToolbarProps) {
  const pad = compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs';
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 no-print">
      {labelPrefix && (
        <span className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F] mr-0.5">{labelPrefix}</span>
      )}
      {onPrint && (
        <button
          type="button"
          disabled={disabled}
          onClick={onPrint}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] hover:border-[#B68938] text-[#1C1917] dark:text-[#F3EFE6] font-semibold cursor-pointer disabled:opacity-50 ${pad}`}
          title="Open clean Print Preview & Print"
        >
          <Printer className="w-3.5 h-3.5 text-[#8F6824] dark:text-[#E8C882]" />
          <span>Print</span>
        </button>
      )}
      {onPdf && (
        <button
          type="button"
          disabled={disabled}
          onClick={onPdf}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[#B68938]/50 bg-[#F5EFE2]/60 dark:bg-[#C99E4C]/15 hover:border-[#B68938] text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer disabled:opacity-50 ${pad}`}
          title="Download Vector PDF"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>PDF</span>
        </button>
      )}
      {onExcel && (
        <button
          type="button"
          disabled={disabled}
          onClick={onExcel}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:border-emerald-500 text-emerald-800 dark:text-emerald-300 font-semibold cursor-pointer disabled:opacity-50 ${pad}`}
          title="Download Excel (.xlsx)"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Excel</span>
        </button>
      )}
      {onCsv && (
        <button
          type="button"
          disabled={disabled}
          onClick={onCsv}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] hover:border-[#B68938] text-[#686259] dark:text-[#D7CFC2] font-semibold cursor-pointer disabled:opacity-50 ${pad}`}
          title="Download UTF-8 CSV"
        >
          <Download className="w-3.5 h-3.5" />
          <span>CSV</span>
        </button>
      )}
    </div>
  );
}
