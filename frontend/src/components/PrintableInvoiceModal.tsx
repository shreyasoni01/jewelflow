import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, HelpCircle, Loader2, Printer, RefreshCw, X } from 'lucide-react';
import { formatDate, formatINRDecimal } from '../lib/api';
import { resolveCompanyLogoUrl } from '../lib/branding';
import { numberToIndianCurrencyWords } from '../lib/indianNumberWords';
import {
  A4InvoicePagePlan,
  A4_LANDSCAPE_STAGE_WIDTH_PX,
  A4_MAX_BODY_HEIGHT_PX,
  A4_PORTRAIT_MAX_BODY_HEIGHT_PX,
  A4_PORTRAIT_STAGE_WIDTH_PX,
  InvoicePaperSize,
  MeasuredBlockHeights,
  THERMAL_STAGE_CONFIG,
  exportRenderedInvoicePagesToPdf,
  planA4LandscapePages,
  waitForFontsAndImages,
} from '../lib/invoiceDomPdf';

export interface PrintableInvoiceDetail {
  isReprint?: boolean;
  company?: Record<string, any> | null;
  invoice: Record<string, any>;
  items: Array<Record<string, any>>;
  payments?: Array<Record<string, any>>;
  oldGoldExchanges?: Array<Record<string, any>>;
  savingAdjustments?: Array<Record<string, any>>;
  nonStockOrders?: Array<Record<string, any>>;
}

interface Props {
  detail: PrintableInvoiceDetail;
  onClose: () => void;
  onReprint?: (invoiceId: number) => Promise<void>;
}

const fmtPlain = (val: unknown): string => {
  const num = Number(val || 0);
  const abs = Math.abs(num);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${num < 0 ? '-' : ''}${formatted}`;
};

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const getMetalRs = (it: Record<string, any>): number => {
  const qty = Number(it.quantity || 1);
  const net = Number(it.net_weight || 0);
  const rate = Number(it.locked_rate_per_gm || 0);
  if (it.metal_value !== null && it.metal_value !== undefined && it.metal_value !== '') {
    const mv = Number(it.metal_value);
    if (Number.isFinite(mv) && (mv > 0 || rate === 0 || net === 0)) {
      return round2(mv);
    }
  }
  return round2(net * qty * rate);
};

const getHsnCode = (it: Record<string, any>): string => {
  const raw = String(it.hsn_code || '').trim();
  if (raw) return raw;
  return String(it.metal_name || '').toLowerCase() === 'silver' ? '7114' : '7113';
};

const getHuidValue = (it: Record<string, any>): string => String(it.huid || '').trim();

function summarizePaymentModes(
  payments: Array<Record<string, any>>,
  invoice: Record<string, any>
): string {
  const modes = Array.from(
    new Set(payments.map((p) => String(p.payment_mode || '').trim()).filter(Boolean))
  );
  if (Number(invoice.saving_adjustment || 0) > 0 && !modes.includes('Savings')) {
    modes.push('Savings');
  }
  if (Number(invoice.old_gold_adjustment || 0) > 0 && !modes.includes('Old Gold Exchange')) {
    modes.push('Old Gold Exchange');
  }
  if (Number(invoice.advance_adjustment || 0) > 0 && !modes.includes('Advance')) {
    modes.push('Advance');
  }
  if (modes.length > 0) return modes.join(', ');
  return Number(invoice.balance_amount || 0) > 0 ? 'Credit / Pending' : 'Cash';
}

interface ColTotals {
  qty: number;
  grossWt: number;
  netWt: number;
  metalRs: number;
  stone: number;
  making: number;
  wastage: number;
  hallmark: number;
  extra: number;
  discount: number;
  gst: number;
  lineTotal: number;
}

// Exact 14 columns summing to 100.0% (GST, Discount & Amount shown in totals/summary section only)
// 1. Item Name | 2. Category | 3. HSN Code | 4. Qty | 5. Metal Type | 6. Purity | 7. Gross Wt.
// 8. Net Wt. | 9. Metal Rate | 10. Metal Rs. | 11. Stone Chg. | 12. Making Chg.
// 13. Hallmark Chg. | 14. Extra Chg.
const A4_LANDSCAPE_COL_WIDTHS = [
  '16.5%', // 1. Item Name
  '7.5%', // 2. Category
  '5.8%', // 3. HSN Code
  '3.8%', // 4. Qty
  '6.0%', // 5. Metal Type
  '5.0%', // 6. Purity
  '6.6%', // 7. Gross Wt.
  '6.6%', // 8. Net Wt.
  '7.4%', // 9. Metal Rate
  '8.6%', // 10. Metal Rs.
  '6.8%', // 11. Stone Chg.
  '8.2%', // 12. Making Chg.
  '5.9%', // 13. Hallmark Chg.
  '5.3%', // 14. Extra Chg.
];

const A4_PORTRAIT_COL_WIDTHS = [
  '16.0%', // 1. Item Name
  '7.2%', // 2. Category
  '5.8%', // 3. HSN Code
  '3.6%', // 4. Qty
  '5.8%', // 5. Metal Type
  '4.9%', // 6. Purity
  '6.6%', // 7. Gross Wt.
  '6.6%', // 8. Net Wt.
  '7.3%', // 9. Metal Rate
  '8.7%', // 10. Metal Rs.
  '7.0%', // 11. Stone Chg.
  '8.6%', // 12. Making Chg.
  '6.2%', // 13. Hallmark Chg.
  '5.7%', // 14. Extra Chg.
];

function InvoiceColGroup({ portrait = false }: { portrait?: boolean }) {
  const widths = portrait ? A4_PORTRAIT_COL_WIDTHS : A4_LANDSCAPE_COL_WIDTHS;
  return (
    <colgroup>
      {widths.map((w, i) => (
        <col key={i} style={{ width: w }} />
      ))}
    </colgroup>
  );
}

function ShowroomLogo({
  company,
  compact = false,
  isA4 = true,
}: {
  company?: Record<string, any> | null;
  compact?: boolean;
  isA4?: boolean;
}) {
  const logoSrc = resolveCompanyLogoUrl(company);
  const sizeCls = compact
    ? 'w-11 h-11 rounded-lg p-0.5'
    : isA4
    ? 'w-20 h-20 rounded-xl p-1'
    : 'w-12 h-12 rounded-lg p-0.5';
  return (
    <div className={`${sizeCls} bg-white border border-[#C99E4C] shadow-xs flex items-center justify-center shrink-0 overflow-hidden`}>
      <img
        src={logoSrc}
        alt={company?.name || 'Bansi Jewellers'}
        className="w-full h-full object-contain"
      />
    </div>
  );
}

function InvoiceFullHeader({
  company,
  invoice,
  payments,
  showName,
  reprintCount,
  isA4,
}: {
  company?: Record<string, any> | null;
  invoice: Record<string, any>;
  payments: Array<Record<string, any>>;
  showName: string;
  reprintCount: number;
  isA4: boolean;
}) {
  const brandTitle = showName.trim().toLowerCase() === 'bansi jewellers' ? 'BANSI JEWELLERS' : showName;
  const paymentModeSummary = summarizePaymentModes(payments, invoice);

  return (
    <>
      {/* Showroom Header */}
      <div className={`flex flex-wrap items-start justify-between gap-4 ${isA4 ? 'pb-4' : 'pb-3'} border-b-2 border-[#B68938]`}>
        <div className="flex items-start gap-3.5">
          <ShowroomLogo company={company} isA4={isA4} />
          <div>
            <h2 className={`font-display ${isA4 ? 'text-2xl sm:text-[28px]' : 'text-lg'} font-bold tracking-wide text-[#12141A] leading-tight`}>
              {brandTitle}
            </h2>
            <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] leading-snug mt-0.5`}>
              {company?.address || 'Old Chandi Bazar, Jamnagar 3610001'}
            </p>
            <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] leading-snug`}>
              Phone: {company?.phone || invoice.branch_phone || '+91 97120 50447, +91 98252 43727'} · Email: {company?.email || 'bansijewellers4@gmail.com'}
            </p>
            <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} font-mono font-bold text-[#12141A] mt-0.5`}>
              GSTIN: {company?.gstin || '24ARPG6854G1ZD'} · HM License No.: {company?.hm_license_no || '799027908'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="inline-flex items-center gap-2">
            <span className={`${isA4 ? 'text-[16px]' : 'text-xs'} font-bold tracking-widest uppercase text-[#8F6824]`}>Tax Invoice</span>
            {reprintCount > 0 && (
              <span className="px-2 py-0.5 rounded border border-amber-500 bg-amber-50 text-amber-800 text-[10.5px] font-bold">
                REPRINT #{reprintCount}
              </span>
            )}
          </div>
          <p className={`font-mono font-bold ${isA4 ? 'text-[17px]' : 'text-sm'} mt-1 text-[#12141A]`}>{invoice.invoice_no}</p>
          <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] mt-0.5`}>
            Date: {formatDate(invoice.invoice_date)} {invoice.invoice_time || ''}
          </p>
          <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830]`}>Branch: {invoice.branch_name || 'Jamnagar Showroom'}</p>
        </div>
      </div>

      {/* Customer & Billing Meta Info */}
      <div className={`grid grid-cols-1 ${isA4 ? 'sm:grid-cols-2 py-3' : 'py-2'} gap-4 border-b border-[#E6E0D4] jf-avoid-break`}>
        <div>
          <p className={`${isA4 ? 'text-[10px]' : 'text-[9px]'} uppercase tracking-wider text-[#686259] font-bold`}>Billed To</p>
          <p className={`font-bold ${isA4 ? 'text-[16px]' : 'text-[13px]'} text-[#12141A] leading-snug mt-0.5`}>{invoice.customer_name}</p>
          <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] mt-0.5`}>Mobile: {invoice.customer_mobile || '—'}</p>
          {[invoice.customer_address, invoice.customer_city, invoice.customer_state].filter(Boolean).length > 0 && (
            <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830]`}>
              Address: {[invoice.customer_address, invoice.customer_city, invoice.customer_state].filter(Boolean).join(', ')}
            </p>
          )}
          {(invoice.customer_pan || invoice.customer_aadhaar_masked || invoice.customer_gstin) && (
            <p className={`${isA4 ? 'text-[11.5px]' : 'text-[10px]'} font-mono text-[#3D3830] mt-0.5`}>
              {[
                invoice.customer_pan ? `PAN: ${String(invoice.customer_pan).trim()}` : '',
                invoice.customer_aadhaar_masked ? `Aadhaar: ${String(invoice.customer_aadhaar_masked).trim()}` : '',
                invoice.customer_gstin ? `GSTIN: ${String(invoice.customer_gstin).trim()}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
        <div className={isA4 ? 'sm:text-right' : ''}>
          <p className={`${isA4 ? 'text-[10px]' : 'text-[9px]'} uppercase tracking-wider text-[#686259] font-bold`}>Invoice Status, Tax &amp; Payment</p>
          <p className={`font-bold text-[#12141A] ${isA4 ? 'text-[13.5px]' : 'text-[12px]'} mt-0.5`}>
            {invoice.status} · <span className={`font-medium ${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830]`}>Mode: {paymentModeSummary}</span>
          </p>
          <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] mt-0.5`}>
            GST Regime: {Number(invoice.is_interstate) === 1 ? 'Interstate (IGST)' : 'Intrastate (CGST + SGST)'}
          </p>
          {invoice.customer_gstin && (
            <p className={`${isA4 ? 'text-[11.5px]' : 'text-[10px]'} font-mono text-[#3D3830]`}>Customer GSTIN: {invoice.customer_gstin}</p>
          )}
          {invoice.salesperson_name && (
            <p className={`${isA4 ? 'text-[12px]' : 'text-[10px]'} text-[#3D3830] mt-0.5`}>
              Sales Person: <strong className="text-[#12141A]">{invoice.salesperson_name}</strong>
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function InvoiceContinuationHeader({
  company,
  invoice,
  showName,
  pageNumber,
  totalPages,
}: {
  company?: Record<string, any> | null;
  invoice: Record<string, any>;
  showName: string;
  pageNumber: number;
  totalPages: number;
}) {
  const brandTitle = showName.trim().toLowerCase() === 'bansi jewellers' ? 'BANSI JEWELLERS' : showName;
  return (
    <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b-2 border-[#B68938]">
      <div className="flex items-center gap-3">
        <ShowroomLogo company={company} compact />
        <div>
          <p className="font-display text-lg font-bold tracking-wide text-[#12141A] leading-tight">{brandTitle}</p>
          <p className="text-[11px] text-[#3D3830]">
            Billed To: <strong className="text-[#12141A]">{invoice.customer_name}</strong> ({invoice.customer_mobile || '—'}) · Branch: {invoice.branch_name || 'Jamnagar Showroom'}
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-[11px] font-bold tracking-wider uppercase text-[#8F6824]">
          Tax Invoice (Continued · Page {pageNumber} of {totalPages})
        </p>
        <p className="font-mono font-bold text-sm text-[#12141A]">
          {invoice.invoice_no} · {formatDate(invoice.invoice_date)}
        </p>
      </div>
    </div>
  );
}

function InvoiceA4TableHead({ portrait = false, dataMeasure }: { portrait?: boolean; dataMeasure?: string }) {
  const txtCls = portrait ? 'text-[7.4px]' : 'text-[9px]';
  const cellPad = portrait ? 'py-2 px-0.5' : 'py-2.5 px-1.5';
  return (
    <thead data-measure={dataMeasure}>
      <tr className={`bg-[#FAF5EA] border-y-2 border-[#B68938] ${txtCls} uppercase tracking-tight text-[#1C1917] leading-tight`}>
        <th className={`text-left ${portrait ? 'py-2 px-1' : 'py-2.5 px-1.5'} border-r border-[#E6E0D4] font-bold`}>Item Name</th>
        <th className={`text-left ${cellPad} border-r border-[#E6E0D4] font-bold`}>Category</th>
        <th className={`text-center ${cellPad} border-r border-[#E6E0D4] font-bold`}>HSN Code</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Qty</th>
        <th className={`text-left ${cellPad} border-r border-[#E6E0D4] font-bold`}>Metal Type</th>
        <th className={`text-left ${cellPad} border-r border-[#E6E0D4] font-bold`}>Purity</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Gross Wt.</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Net Wt.</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Metal Rate</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Metal Rs.</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Stone Chg.</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Making Chg.</th>
        <th className={`text-right ${cellPad} border-r border-[#E6E0D4] font-bold`}>Hallmark Chg.</th>
        <th className={`text-right ${portrait ? 'py-2 px-1' : 'py-2.5 px-1.5'} font-bold`}>Extra Chg.</th>
      </tr>
    </thead>
  );
}

function InvoiceA4ItemRow({
  it,
  idx,
  portrait = false,
  dataMeasure,
}: {
  it: Record<string, any>;
  idx: number;
  portrait?: boolean;
  dataMeasure?: string;
}) {
  const qty = Number(it.quantity || 1);
  const metalRs = getMetalRs(it);
  const stone = Number(it.stone_value || 0);
  const making = Number(it.making_charge || 0);
  const makingPerGm = Number(it.making_per_gm || 0);
  const wastage = Number(it.wastage_charge || 0);
  const hallmark = Number(it.hallmark_charge || 0);
  const extra = Number(it.other_charges || 0);
  const huid = getHuidValue(it);
  const hsn = getHsnCode(it);

  const cellText = portrait ? 'text-[7.8px]' : 'text-[10.5px]';
  const nameText = portrait ? 'text-[8.2px]' : 'text-[11px]';
  const subText = portrait ? 'text-[6.8px]' : 'text-[9px]';
  const pad = portrait ? 'py-1.5 px-0.5' : 'py-2.5 px-1.5';

  return (
    <tr
      data-measure={dataMeasure}
      className={idx % 2 === 1 ? 'bg-[#FCFBF8]' : 'bg-white'}
    >
      <td className={`${portrait ? 'py-1.5 px-1' : 'py-2.5 px-1.5'} align-top border-r border-[#EFEAE0] break-words`}>
        <div className={`font-semibold text-[#12141A] leading-snug ${nameText}`}>
          <span className="text-[#8F6824] font-mono mr-1">{idx + 1}.</span>
          {it.ornament_name}
        </div>
        <div className={`${subText} font-mono text-[#57524A] mt-0.5 leading-tight`}>
          HUID: {huid || '—'}
          {it.size ? ` · Size: ${it.size}` : ''}
        </div>
      </td>
      <td className={`${pad} align-top border-r border-[#EFEAE0] text-[#3D3830] ${cellText} break-words leading-snug`}>
        {it.category_name || '—'}
      </td>
      <td className={`${pad} text-center font-mono tabular-nums align-top border-r border-[#EFEAE0] text-[#3D3830] ${cellText}`}>
        {hsn}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        {qty}
      </td>
      <td className={`${pad} align-top border-r border-[#EFEAE0] text-[#3D3830] ${cellText} leading-snug`}>
        {it.metal_name || '—'}
      </td>
      <td className={`${pad} align-top border-r border-[#EFEAE0] font-semibold text-[#8F6824] ${cellText}`}>
        {it.purity_name || '—'}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        {Number(it.gross_weight || 0).toFixed(3)}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums font-semibold align-top border-r border-[#EFEAE0] ${cellText}`}>
        {Number(it.net_weight || 0).toFixed(3)}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        {fmtPlain(it.locked_rate_per_gm)}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums font-semibold align-top border-r border-[#EFEAE0] ${cellText}`}>
        {fmtPlain(metalRs)}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        {fmtPlain(stone)}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        <div>{fmtPlain(making)}</div>
        {makingPerGm > 0 && <div className={`${subText} text-[#57524A] leading-tight`}>({fmtPlain(makingPerGm)}/g)</div>}
        {wastage > 0 && <div className={`${subText} text-[#8F6824] leading-tight`}>+Wst {fmtPlain(wastage)}</div>}
      </td>
      <td className={`${pad} text-right font-mono tabular-nums align-top border-r border-[#EFEAE0] ${cellText}`}>
        {fmtPlain(hallmark)}
      </td>
      <td className={`${portrait ? 'py-1.5 px-1' : 'py-2.5 px-1.5'} text-right font-mono tabular-nums align-top ${cellText}`}>
        {fmtPlain(extra)}
      </td>
    </tr>
  );
}

function InvoiceA4TotalsFoot({
  itemCount,
  colTotals,
  portrait = false,
}: {
  itemCount: number;
  colTotals: ColTotals;
  portrait?: boolean;
}) {
  const cellText = portrait ? 'text-[7.8px]' : 'text-[10.5px]';
  const pad = portrait ? 'py-2 px-0.5' : 'py-2.5 px-1.5';
  return (
    <tfoot>
      <tr className={`bg-[#F5EFE2] border-t-2 border-[#B68938] font-bold text-[#12141A] ${cellText}`}>
        <td colSpan={3} className={`${portrait ? 'py-2 px-1 text-[7.5px]' : 'py-2.5 px-1.5 text-[9.5px]'} text-left uppercase tracking-wider border-r border-[#D8D1C5]`}>
          Totals ({itemCount} {itemCount === 1 ? 'Item' : 'Items'})
        </td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{colTotals.qty}</td>
        <td className={`${pad} text-left border-r border-[#D8D1C5] text-[#686259]`}>—</td>
        <td className={`${pad} text-left border-r border-[#D8D1C5] text-[#686259]`}>—</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{colTotals.grossWt.toFixed(3)}</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{colTotals.netWt.toFixed(3)}</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5] text-[#686259]`}>—</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{fmtPlain(colTotals.metalRs)}</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{fmtPlain(colTotals.stone)}</td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>
          <div>{fmtPlain(colTotals.making)}</div>
          {colTotals.wastage > 0 && (
            <div className="text-[8px] text-[#8F6824] leading-tight">+Wst {fmtPlain(colTotals.wastage)}</div>
          )}
        </td>
        <td className={`${pad} text-right font-mono tabular-nums border-r border-[#D8D1C5]`}>{fmtPlain(colTotals.hallmark)}</td>
        <td className={`${portrait ? 'py-2 px-1' : 'py-2.5 px-1.5'} text-right font-mono tabular-nums`}>{fmtPlain(colTotals.extra)}</td>
      </tr>
    </tfoot>
  );
}

function InvoiceSettlementAndTerms({
  invoice,
  colTotals,
  payments,
  oldGoldExchanges,
  savingAdjustments,
  paidCashBank,
  showName,
  isA4,
}: {
  invoice: Record<string, any>;
  colTotals: ColTotals;
  payments: Array<Record<string, any>>;
  oldGoldExchanges: Array<Record<string, any>>;
  savingAdjustments: Array<Record<string, any>>;
  paidCashBank: number;
  showName: string;
  isA4: boolean;
}) {
  const totalMakingAndWastage = round2(colTotals.making + colTotals.wastage);
  const combinedDiscount = round2(colTotals.discount + Number(invoice.discount_amount || 0));
  const advanceUsed = Number(invoice.advance_adjustment || 0);

  return (
    <>
      {/* Totals & Saving / Payment Breakup (internal invoice remarks/notes strictly never printed) */}
      <div className={`mt-4 pt-3.5 border-t border-[#D8D1C5] grid grid-cols-1 ${isA4 ? 'sm:grid-cols-12' : ''} gap-5 jf-avoid-break`}>
        <div className={`${isA4 ? 'sm:col-span-7 text-[11.5px]' : 'text-[10px]'} space-y-2.5 text-[#3D3830]`}>
          <p className={`font-bold text-[#12141A] uppercase ${isA4 ? 'text-[11px]' : 'text-[9.5px]'} tracking-wider`}>
            Payment Details &amp; Settlement Notes
          </p>
          {payments.length > 0 ? (
            <ul className="space-y-1.5 max-w-md">
              {payments.map((p, i) => (
                <li key={p.id || i} className="flex justify-between border-b border-dashed border-[#E6E0D4] pb-1">
                  <span>
                    {p.payment_mode}
                    {p.reference_no ? ` (${p.reference_no})` : ''}
                  </span>
                  <span className="font-mono font-bold text-[#12141A]">{formatINRDecimal(p.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[#57524A]">No direct cash/UPI/card receipt logged on invoice creation.</p>
          )}
          {oldGoldExchanges.length > 0 && (
            <div className="p-3 rounded-lg bg-[#FAF5EA] border border-[#B68938]/70 max-w-xl space-y-2">
              <p className={`font-bold text-[#8F6824] uppercase tracking-wider ${isA4 ? 'text-[10.5px]' : 'text-[9px]'}`}>
                Old Gold Exchange (Separate from Taxable Value)
              </p>
              {oldGoldExchanges.map((og, idx) => {
                const testDed = Number(og.testing_deduction ?? og.deduction_amount ?? 0);
                return (
                  <div
                    key={og.id || idx}
                    className={`${idx > 0 ? 'pt-2 border-t border-[#E6D9BE]' : ''} ${isA4 ? 'text-[11px]' : 'text-[9.5px]'} leading-snug space-y-1`}
                  >
                    <div className="flex justify-between gap-2 font-semibold text-[#12141A]">
                      <span>
                        {og.exchange_no || 'OGE'} · Item: {og.item_description || 'Old Gold Exchange'}
                      </span>
                      <span className="font-mono text-amber-800 shrink-0">
                        Final Value: {formatINRDecimal(og.final_value)}
                      </span>
                    </div>
                    <div className={`grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-0.5 font-mono ${isA4 ? 'text-[10.5px]' : 'text-[9px]'} text-[#3D3830]`}>
                      <span>Metal: {og.metal_type || 'Gold'}</span>
                      <span>
                        Purity: {og.purity_label || '—'} ({Number(og.purity_percent || 0)}%)
                      </span>
                      <span>Rate: {formatINRDecimal(og.purchase_rate || 0)}/g</span>
                      <span>Gross Wt: {Number(og.gross_weight || 0).toFixed(3)}g</span>
                      <span>Net Wt: {Number(og.net_weight || 0).toFixed(3)}g</span>
                      <span>
                        Ded: Stn {Number(og.stone_weight || 0).toFixed(3)}g · Melt {Number(og.melting_loss_percent || 0)}% · Test {formatINRDecimal(testDed)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {savingAdjustments.length > 0 && (
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E6E0D4] max-w-md space-y-1">
              <p className="font-bold text-[#8F6824]">Savings Used (Monthly Deposit Schemes):</p>
              {savingAdjustments.map((sa, idx) => (
                <p key={sa.id || idx} className={`font-mono ${isA4 ? 'text-[11px]' : 'text-[10px]'}`}>
                  {sa.account_no} ({sa.scheme_name || 'Saving Plan'}): {formatINRDecimal(sa.adjusted_amount)} [{sa.status || 'Adjusted'}]
                </p>
              ))}
            </div>
          )}
        </div>

        <div className={`${isA4 ? 'sm:col-span-5 text-[11.5px] p-4 space-y-1.5' : 'text-[10px] p-3 space-y-1'} bg-[#FAF8F4] border border-[#D8D1C5] rounded-lg`}>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Total Metal Amount</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(colTotals.metalRs)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Stone Charges</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(colTotals.stone)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Making Charges</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(totalMakingAndWastage)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Hallmark Charges</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(colTotals.hallmark)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Extra Charges</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(colTotals.extra)}</span>
          </div>
          <div className={`flex justify-between ${combinedDiscount > 0 ? 'text-emerald-700 font-medium' : 'text-[#57524A]'}`}>
            <span>Discount</span>
            <span className="font-mono tabular-nums">
              {combinedDiscount > 0 ? `-${formatINRDecimal(combinedDiscount)}` : formatINRDecimal(0)}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#E6E0D4] font-semibold text-[#12141A]">
            <span>Subtotal (Taxable Value)</span>
            <span className="font-mono tabular-nums">{formatINRDecimal(invoice.taxable_amount)}</span>
          </div>
          {Number(invoice.is_interstate) === 1 ? (
            <div className="flex justify-between">
              <span className="text-[#57524A]">GST (IGST)</span>
              <span className="font-mono tabular-nums">{formatINRDecimal(invoice.igst_amount || invoice.gst_amount)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-[#57524A]">CGST</span>
                <span className="font-mono tabular-nums">{formatINRDecimal(invoice.cgst_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#57524A]">SGST</span>
                <span className="font-mono tabular-nums">{formatINRDecimal(invoice.sgst_amount)}</span>
              </div>
            </>
          )}
          <div className={`flex justify-between items-center font-bold ${isA4 ? 'text-[14.5px] py-1.5 px-2' : 'text-[12px] py-1 px-1.5'} rounded bg-[#FAF5EA] border-y border-[#B68938] text-[#12141A]`}>
            <span>Final Payable Amount</span>
            <span className="font-mono tabular-nums">{formatINRDecimal(invoice.total_amount)}</span>
          </div>
          <div className={`${isA4 ? 'text-[10.5px]' : 'text-[9.5px]'} leading-snug text-[#3D3830] bg-white border border-[#E6E0D4] rounded px-2.5 py-1.5`}>
            <span className="font-semibold text-[#12141A] not-italic">Amount in Words: </span>
            <span className="italic">{numberToIndianCurrencyWords(invoice.total_amount)}</span>
          </div>
          {Number(invoice.old_gold_adjustment || 0) > 0 && (
            <div className="flex justify-between text-amber-800 font-medium">
              <span>Old Gold Exchange ({oldGoldExchanges[0]?.exchange_no || 'Applied'})</span>
              <span className="font-mono tabular-nums">-{formatINRDecimal(invoice.old_gold_adjustment)}</span>
            </div>
          )}
          {advanceUsed > 0 && (
            <div className="flex justify-between text-indigo-800 font-medium">
              <span>Advance Payment Applied</span>
              <span className="font-mono tabular-nums">-{formatINRDecimal(advanceUsed)}</span>
            </div>
          )}
          {Number(invoice.saving_adjustment || 0) > 0 && (
            <div className="flex justify-between text-emerald-800 font-semibold bg-emerald-50 px-2 py-1 rounded">
              <span>Savings Used (Monthly deposits adjusted)</span>
              <span className="font-mono tabular-nums">-{formatINRDecimal(invoice.saving_adjustment)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#57524A]">Advance / Payment Received</span>
            <span className="font-mono tabular-nums font-medium">{formatINRDecimal(paidCashBank)}</span>
          </div>
          <div className={`flex justify-between font-bold ${isA4 ? 'text-[13.5px]' : 'text-[11.5px]'} pt-1.5 border-t border-dashed border-[#B68938]`}>
            <span>Balance Due</span>
            <span className="font-mono tabular-nums text-[#8F6824]">{formatINRDecimal(invoice.balance_amount)}</span>
          </div>
        </div>
      </div>

      {/* Terms & Signatures */}
      <div className={`mt-4 pt-3 border-t border-[#E6E0D4] ${isA4 ? 'text-[10.5px]' : 'text-[9.5px]'} text-[#57524A] space-y-3 jf-avoid-break`}>
        <div>
          <p className="font-semibold text-[#12141A] mb-0.5">Terms &amp; Conditions:</p>
          <p className="leading-relaxed">
            1. Goods once sold may be exchanged/returned as per showroom buyback policy with original invoice. 2. Non-stock / Made-to-Order items will be linked to BIS Hallmarked stock upon readiness &amp; delivery. 3. Subject to showroom jurisdiction.
          </p>
        </div>
        <div className={`flex flex-wrap justify-between gap-6 ${isA4 ? 'pt-7 text-[11px]' : 'pt-4 text-[9.5px]'} font-medium text-[#3D3830]`}>
          <span className="border-t border-[#A39B8F] pt-1.5 px-5">Customer Signature</span>
          <span className="border-t border-[#A39B8F] pt-1.5 px-5">Authorised Signatory ({showName})</span>
        </div>
      </div>
    </>
  );
}

function ThermalItemTable({ items }: { items: Array<Record<string, any>> }) {
  return (
    <div className="mt-3">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-[#FAF8F4] border-y border-[#D8D1C5] text-[8.5px] uppercase tracking-wider text-[#57524A]">
            <th className="text-left py-1.5 px-1">Item &amp; HUID</th>
            <th className="text-right py-1.5 px-1">Gr/Net</th>
            <th className="text-right py-1.5 px-1">GST</th>
            <th className="text-right py-1.5 px-1">Amt</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFEAE0]">
          {items.map((it, idx) => {
            const qty = Number(it.quantity || 1);
            const huid = getHuidValue(it);
            const hsn = getHsnCode(it);
            const extraParts: string[] = [];
            if (Number(it.making_charge || 0) > 0) {
              const mpText = Number(it.making_per_gm || 0) > 0 ? ` (${fmtPlain(it.making_per_gm)}/g)` : '';
              extraParts.push(`Mk ${fmtPlain(it.making_charge)}${mpText}`);
            }
            if (Number(it.stone_value || 0) > 0) extraParts.push(`Stn ${fmtPlain(it.stone_value)}`);
            if (Number(it.hallmark_charge || 0) > 0) extraParts.push(`HM ${fmtPlain(it.hallmark_charge)}`);
            if (Number(it.other_charges || 0) > 0) extraParts.push(`Ext ${fmtPlain(it.other_charges)}`);
            if (Number(it.discount_amount || 0) > 0) extraParts.push(`Disc -${fmtPlain(it.discount_amount)}`);
            return (
              <tr key={it.id || idx}>
                <td className="py-1.5 px-1 align-top">
                  <div className="font-semibold text-[#1C1917]">
                    {idx + 1}. {it.ornament_name}
                    {qty > 1 ? ` × ${qty}` : ''}
                  </div>
                  <div className="text-[8px] font-mono text-[#686259]">
                    HUID: {huid || '—'} · HSN: {hsn}
                    {it.size ? ` · Sz: ${it.size}` : ''}
                  </div>
                  <div className="text-[8px] text-[#686259]">
                    {it.metal_name} · {it.purity_name}
                    {it.category_name ? ` · ${it.category_name}` : ''}
                  </div>
                  <div className="text-[8px] font-mono text-[#686259]">
                    Rate {fmtPlain(it.locked_rate_per_gm)}/g · Metal ₹{fmtPlain(getMetalRs(it))}
                  </div>
                  {extraParts.length > 0 && <div className="text-[7.5px] font-mono text-[#57524A]">{extraParts.join(' · ')}</div>}
                </td>
                <td className="py-1.5 px-1 text-right font-mono tabular-nums align-top whitespace-nowrap">
                  <div>{Number(it.gross_weight || 0).toFixed(3)}g</div>
                  <div className="text-[8px] text-[#686259] font-semibold">{Number(it.net_weight || 0).toFixed(3)}g</div>
                </td>
                <td className="py-1.5 px-1 text-right font-mono tabular-nums align-top whitespace-nowrap">
                  <div>{fmtPlain(it.gst_amount)}</div>
                  <div className="text-[7.5px] text-[#686259]">{Number(it.gst_rate ?? 3)}%</div>
                </td>
                <td className="py-1.5 px-1 text-right font-mono tabular-nums font-semibold align-top whitespace-nowrap">
                  {formatINRDecimal(it.line_total)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function PrintableInvoiceModal({ detail, onClose, onReprint }: Props) {
  const [paperSize, setPaperSize] = useState<InvoicePaperSize>('a4');
  const [reprinting, setReprinting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [showPrinterHelp, setShowPrinterHelp] = useState(false);
  const [pdfStagePhase, setPdfStagePhase] = useState<'idle' | 'measure' | 'render'>('idle');
  const [pdfPagePlans, setPdfPagePlans] = useState<A4InvoicePagePlan[]>([]);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const pdfStageRef = useRef<HTMLDivElement | null>(null);

  const { company, invoice, items = [], payments = [], oldGoldExchanges = [], savingAdjustments = [] } = detail;
  const reprintCount = Number(invoice.reprint_count || 0);
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';
  const paidCashBank = Math.max(
    0,
    Number(invoice.paid_amount || 0) - Number(invoice.saving_adjustment || 0) - Number(invoice.advance_adjustment || 0)
  );

  const colTotals: ColTotals = items.reduce<ColTotals>(
    (acc, it) => {
      acc.qty += Number(it.quantity || 1);
      acc.grossWt += Number(it.gross_weight || 0);
      acc.netWt += Number(it.net_weight || 0);
      acc.metalRs += getMetalRs(it);
      acc.stone += Number(it.stone_value || 0);
      acc.making += Number(it.making_charge || 0);
      acc.wastage += Number(it.wastage_charge || 0);
      acc.hallmark += Number(it.hallmark_charge || 0);
      acc.extra += Number(it.other_charges || 0);
      acc.discount += Number(it.discount_amount || 0);
      acc.gst += Number(it.gst_amount || 0);
      acc.lineTotal += Number(it.line_total || 0);
      return acc;
    },
    {
      qty: 0,
      grossWt: 0,
      netWt: 0,
      metalRs: 0,
      stone: 0,
      making: 0,
      wastage: 0,
      hallmark: 0,
      extra: 0,
      discount: 0,
      gst: 0,
      lineTotal: 0,
    }
  );

  const printPageCss =
    paperSize === '80mm'
      ? '@page { size: 80mm auto; margin: 2mm; }'
      : paperSize === '58mm'
      ? '@page { size: 58mm auto; margin: 1.5mm; }'
      : paperSize === 'a4_portrait'
      ? '@page { size: A4 portrait; margin: 6mm; }'
      : '@page { size: A4 landscape; margin: 6mm; }';

  useEffect(() => {
    const styleId = 'jf-invoice-page-rule';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.media = 'print';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = printPageCss;
    return () => {
      const existing = document.getElementById(styleId);
      if (existing) existing.remove();
    };
  }, [printPageCss]);

  useEffect(() => {
    const prepare = () => document.body.classList.add('jf-printing-modal');
    const cleanup = () => document.body.classList.remove('jf-printing-modal');
    window.addEventListener('beforeprint', prepare);
    window.addEventListener('afterprint', cleanup);
    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
    const onPrintMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) prepare();
      else cleanup();
    };
    mql?.addEventListener?.('change', onPrintMediaChange);
    return () => {
      window.removeEventListener('beforeprint', prepare);
      window.removeEventListener('afterprint', cleanup);
      mql?.removeEventListener?.('change', onPrintMediaChange);
      cleanup();
    };
  }, []);

  const triggerPrint = async () => {
    setPrintError(null);
    if (typeof window === 'undefined' || typeof window.print !== 'function') {
      setPrintError(
        'Browser print dialog is not available in this window. Use Download PDF to save and print directly from your PDF viewer or Windows printer.'
      );
      return;
    }
    try {
      document.body.classList.add('jf-printing-modal');
      if (sheetRef.current) {
        await waitForFontsAndImages(sheetRef.current);
      }
      await new Promise<void>((resolve) => setTimeout(() => resolve(), 80));
      window.print();
    } catch (err) {
      document.body.classList.remove('jf-printing-modal');
      setPrintError(
        err instanceof Error
          ? `${err.message}. Check your printer connection or use Download PDF.`
          : 'Unable to open browser print dialog. Check your printer connection or use Download PDF.'
      );
    }
  };

  const handleReprintClick = async () => {
    if (onReprint) {
      setReprinting(true);
      try {
        await onReprint(Number(invoice.id));
      } catch (err) {
        setPrintError(err instanceof Error ? err.message : 'Unable to log reprint count');
      } finally {
        setReprinting(false);
      }
    }
    await triggerPrint();
  };

  const isA4 = paperSize === 'a4' || paperSize === 'a4_portrait';
  const isPortrait = paperSize === 'a4_portrait';
  const a4StageWidthPx = isPortrait ? A4_PORTRAIT_STAGE_WIDTH_PX : A4_LANDSCAPE_STAGE_WIDTH_PX;
  const a4MaxBodyHeightPx = isPortrait ? A4_PORTRAIT_MAX_BODY_HEIGHT_PX : A4_MAX_BODY_HEIGHT_PX;
  const a4MinPageHeightPx = isPortrait ? 1090 : 720;

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setPdfError(null);
    setDownloadingPdf(true);

    try {
      if (!isA4) {
        setPdfPagePlans([]);
        setPdfStagePhase('render');
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const stage = pdfStageRef.current;
        if (!stage) throw new Error('Unable to mount thermal invoice PDF staging element');
        const pageEls = Array.from(stage.querySelectorAll<HTMLElement>('[data-pdf-page]'));
        await exportRenderedInvoicePagesToPdf({
          pageElements: pageEls,
          paperSize,
          invoiceNo: String(invoice.invoice_no || 'INVOICE'),
        });
        return;
      }

      // Phase 1: Measure exact row & block heights using the common A4 Landscape / Portrait layout
      setPdfPagePlans([]);
      setPdfStagePhase('measure');
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

      const stage = pdfStageRef.current;
      if (!stage) throw new Error('Unable to measure invoice page blocks');
      await waitForFontsAndImages(stage);

      const getH = (selector: string, fallback = 0) => {
        const el = stage.querySelector<HTMLElement>(selector);
        return el ? el.getBoundingClientRect().height : fallback;
      };

      const heights: MeasuredBlockHeights = {
        p1HeaderH: getH('[data-measure="p1-header"]', 190),
        contHeaderH: getH('[data-measure="cont-header"]', 68),
        tableTitleH: getH('[data-measure="table-title"]', 24),
        theadH: getH('[data-measure="thead"]', 34),
        rowHeights: items.map((_, i) => getH(`[data-measure="row-${i}"]`, 42)),
        totalsH: getH('[data-measure="totals-block"]', 50),
        footerH: getH('[data-measure="footer-block"]', 290),
      };

      const plans = planA4LandscapePages(heights, a4MaxBodyHeightPx);
      setPdfPagePlans(plans);
      setPdfStagePhase('render');

      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const pageEls = Array.from(stage.querySelectorAll<HTMLElement>('[data-pdf-page]'));
      await exportRenderedInvoicePagesToPdf({
        pageElements: pageEls,
        paperSize,
        invoiceNo: String(invoice.invoice_no || 'INVOICE'),
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF generation failed');
    } finally {
      setPdfStagePhase('idle');
      setPdfPagePlans([]);
      setDownloadingPdf(false);
    }
  };

  const toolbarWidth = paperSize === 'a4' ? 'max-w-[1080px]' : paperSize === 'a4_portrait' ? 'max-w-[820px]' : 'max-w-4xl';
  const sheetClass =
    paperSize === '80mm'
      ? 'jf-print-sheet jf-print-sheet-80mm max-w-[320px] text-[10.5px] p-4'
      : paperSize === '58mm'
      ? 'jf-print-sheet jf-print-sheet-58mm max-w-[240px] text-[9.5px] p-3'
      : paperSize === 'a4_portrait'
      ? 'jf-print-sheet jf-print-sheet-portrait max-w-[794px] text-[10.5px] p-4 sm:p-5'
      : 'jf-print-sheet jf-print-sheet-landscape max-w-[1077px] text-[12px] p-5 sm:p-6';

  const modalContent = (
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-5 flex flex-col items-center">
      {/* Toolbar (Hidden on Print) */}
      <div className={`no-print w-full ${toolbarWidth} mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mr-1">Paper Format:</span>
          {(['a4', 'a4_portrait', '80mm', '58mm'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setPaperSize(sz)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                paperSize === sz
                  ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                  : 'border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]'
              }`}
            >
              {sz === 'a4'
                ? 'A4 Landscape'
                : sz === 'a4_portrait'
                ? 'A4 Portrait'
                : sz === '80mm'
                ? 'Thermal 80mm'
                : 'Thermal 58mm'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPrinterHelp((v) => !v)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F] text-xs font-medium cursor-pointer hover:border-[#B68938]"
            title="Printer settings & troubleshooting"
          >
            <HelpCircle className="w-3.5 h-3.5" /> Printer Help
          </button>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] disabled:opacity-50"
          >
            {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={() => void triggerPrint()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Bill
          </button>
          {onReprint && (
            <button
              type="button"
              disabled={reprinting}
              onClick={() => void handleReprintClick()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B68938] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reprinting ? 'animate-spin' : ''}`} />
              {reprinting ? 'Logging...' : 'Reprint Bill'}
            </button>
          )}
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

      {showPrinterHelp && (
        <div className={`no-print w-full ${toolbarWidth} mb-3 rounded-xl bg-[#FAF5EA] dark:bg-[#1C2029] border border-[#B68938]/60 text-[#3D3830] dark:text-[#E6E0D4] px-4 py-3 text-xs space-y-1`}>
          <p className="font-bold text-[#8F6824] dark:text-[#E8C882]">Printer Connection &amp; Full-Page A4 Tips</p>
          <p>
            1. Click <strong>Print Bill</strong> to open the system print dialog and select any installed Windows/OS printer (A4 Laser/Inkjet, Thermal 80mm/58mm POS printer, or Save as PDF).
          </p>
          <p>
            2. In the browser print settings, set <strong>Layout: {isPortrait ? 'Portrait' : isA4 ? 'Landscape' : 'Portrait'}</strong>, <strong>Paper Size: {isA4 ? 'A4' : paperSize}</strong>, <strong>Scale: Default (100%)</strong>, and enable <strong>Background graphics</strong>.
          </p>
          <p>
            3. If no physical printer is connected or detected (check USB/Wi-Fi cable, printer power, and Windows Printers &amp; Scanners online status), click <strong>Download PDF</strong> to save an offline copy without needing a printer.
          </p>
        </div>
      )}

      {printError && (
        <div className={`no-print w-full ${toolbarWidth} mb-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2 text-xs`}>
          Printer Notice: {printError}
        </div>
      )}

      {pdfError && (
        <div className={`no-print w-full ${toolbarWidth} mb-3 rounded-lg bg-red-50 border border-red-300 text-red-800 px-3 py-2 text-xs`}>
          Unable to export PDF: {pdfError}
        </div>
      )}

      {/* Common Printable Invoice Paper — shared by Preview, Browser Print & PDF */}
      <div ref={sheetRef} className={`${sheetClass} w-full bg-white text-[#1C1917] rounded-xl border border-[#D8D1C5] shadow-xl`}>
        <InvoiceFullHeader
          company={company}
          invoice={invoice}
          payments={payments}
          showName={showName}
          reprintCount={reprintCount}
          isA4={isA4}
        />

        {/* Itemized Table — 14 columns in exact order (GST, Discount & Amount shown in totals/summary section only) */}
        {isA4 ? (
          <div className="jf-invoice-table-wrap overflow-x-auto md:overflow-visible mt-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#57524A] mb-1.5">
              <span className="font-bold uppercase tracking-wider text-[#8F6824]">
                Itemized Jewellery Bill Particulars ({items.length} {items.length === 1 ? 'Item' : 'Items'})
              </span>
              <span>Weights in grams (g) · Amounts in INR (₹)</span>
            </div>
            <table className={`jf-invoice-table w-full ${isPortrait ? 'min-w-[720px] md:min-w-0' : 'min-w-[920px] md:min-w-0'} table-fixed border-collapse border border-[#D8D1C5]`}>
              <InvoiceColGroup portrait={isPortrait} />
              <InvoiceA4TableHead portrait={isPortrait} />
              <tbody className="divide-y divide-[#E6E0D4]">
                {items.map((it, idx) => (
                  <InvoiceA4ItemRow key={it.id || idx} it={it} idx={idx} portrait={isPortrait} />
                ))}
              </tbody>
              <InvoiceA4TotalsFoot itemCount={items.length} colTotals={colTotals} portrait={isPortrait} />
            </table>
            {colTotals.wastage > 0 && (
              <p className="text-[10px] text-[#8F6824] mt-1.5">
                * Legacy wastage charge total of {formatINRDecimal(colTotals.wastage)} is shown inline (+Wst) under Making Chg. and included in Taxable Value.
              </p>
            )}
          </div>
        ) : (
          <ThermalItemTable items={items} />
        )}

        <InvoiceSettlementAndTerms
          invoice={invoice}
          colTotals={colTotals}
          payments={payments}
          oldGoldExchanges={oldGoldExchanges}
          savingAdjustments={savingAdjustments}
          paidCashBank={paidCashBank}
          showName={showName}
          isA4={isA4}
        />
      </div>

      {/* Off-screen Light-Mode Staging Root for 1:1 Multi-Page PDF Export */}
      {pdfStagePhase !== 'idle' && (
        <div
          ref={pdfStageRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-20000px',
            top: 0,
            zIndex: -1,
            pointerEvents: 'none',
            colorScheme: 'light',
          }}
        >
          {pdfStagePhase === 'measure' && isA4 && (
            <div
              className="bg-white text-[#1C1917] p-4"
              style={{ width: `${a4StageWidthPx}px`, fontSize: isPortrait ? '10.5px' : '12px' }}
            >
              <div data-measure="p1-header">
                <InvoiceFullHeader
                  company={company}
                  invoice={invoice}
                  payments={payments}
                  showName={showName}
                  reprintCount={reprintCount}
                  isA4
                />
              </div>
              <div data-measure="cont-header">
                <InvoiceContinuationHeader
                  company={company}
                  invoice={invoice}
                  showName={showName}
                  pageNumber={2}
                  totalPages={2}
                />
              </div>
              <div data-measure="table-title" className="pt-3.5 pb-1.5 flex items-center justify-between text-[11px] text-[#57524A]">
                <span className="font-bold uppercase tracking-wider text-[#8F6824]">
                  Itemized Jewellery Bill Particulars ({items.length} {items.length === 1 ? 'Item' : 'Items'})
                </span>
                <span>Weights in grams (g) · Amounts in INR (₹)</span>
              </div>
              <table className="w-full table-fixed border-collapse border border-[#D8D1C5]">
                <InvoiceColGroup portrait={isPortrait} />
                <InvoiceA4TableHead portrait={isPortrait} dataMeasure="thead" />
                <tbody className="divide-y divide-[#E6E0D4]">
                  {items.map((it, idx) => (
                    <InvoiceA4ItemRow
                      key={it.id || idx}
                      it={it}
                      idx={idx}
                      portrait={isPortrait}
                      dataMeasure={`row-${idx}`}
                    />
                  ))}
                </tbody>
              </table>
              <div data-measure="totals-block">
                <table className="w-full table-fixed border-collapse border border-t-0 border-[#D8D1C5]">
                  <InvoiceColGroup portrait={isPortrait} />
                  <InvoiceA4TotalsFoot itemCount={items.length} colTotals={colTotals} portrait={isPortrait} />
                </table>
                {colTotals.wastage > 0 && (
                  <p className="text-[10px] text-[#8F6824] mt-1.5">
                    * Legacy wastage charge total of {formatINRDecimal(colTotals.wastage)} is shown inline (+Wst) under Making Chg. and included in Taxable Value.
                  </p>
                )}
              </div>
              <div data-measure="footer-block">
                <InvoiceSettlementAndTerms
                  invoice={invoice}
                  colTotals={colTotals}
                  payments={payments}
                  oldGoldExchanges={oldGoldExchanges}
                  savingAdjustments={savingAdjustments}
                  paidCashBank={paidCashBank}
                  showName={showName}
                  isA4
                />
              </div>
            </div>
          )}

          {pdfStagePhase === 'render' && isA4 &&
            pdfPagePlans.map((plan) => (
              <div
                key={plan.pageNumber}
                data-pdf-page={plan.pageNumber}
                className="bg-white text-[#1C1917] p-4 flex flex-col justify-between"
                style={{
                  width: `${a4StageWidthPx}px`,
                  minHeight: `${a4MinPageHeightPx}px`,
                  fontSize: isPortrait ? '10.5px' : '12px',
                }}
              >
                <div>
                  {plan.showFullHeader ? (
                    <InvoiceFullHeader
                      company={company}
                      invoice={invoice}
                      payments={payments}
                      showName={showName}
                      reprintCount={reprintCount}
                      isA4
                    />
                  ) : (
                    <InvoiceContinuationHeader
                      company={company}
                      invoice={invoice}
                      showName={showName}
                      pageNumber={plan.pageNumber}
                      totalPages={plan.totalPages}
                    />
                  )}

                  {(plan.showTableHeader || plan.itemIndices.length > 0 || plan.showTotals) && (
                    <div className={plan.showFullHeader ? 'mt-3.5' : 'mt-1.5'}>
                      {plan.showFullHeader && (
                        <div className="flex items-center justify-between text-[11px] text-[#57524A] mb-1.5">
                          <span className="font-bold uppercase tracking-wider text-[#8F6824]">
                            Itemized Jewellery Bill Particulars ({items.length} {items.length === 1 ? 'Item' : 'Items'})
                          </span>
                          <span>Weights in grams (g) · Amounts in INR (₹)</span>
                        </div>
                      )}
                      <table className="w-full table-fixed border-collapse border border-[#D8D1C5]">
                        <InvoiceColGroup portrait={isPortrait} />
                        {plan.showTableHeader && <InvoiceA4TableHead portrait={isPortrait} />}
                        {plan.itemIndices.length > 0 && (
                          <tbody className="divide-y divide-[#E6E0D4]">
                            {plan.itemIndices.map((idx) => (
                              <InvoiceA4ItemRow
                                key={items[idx].id || idx}
                                it={items[idx]}
                                idx={idx}
                                portrait={isPortrait}
                              />
                            ))}
                          </tbody>
                        )}
                        {plan.showTotals && (
                          <InvoiceA4TotalsFoot
                            itemCount={items.length}
                            colTotals={colTotals}
                            portrait={isPortrait}
                          />
                        )}
                      </table>
                      {plan.showTotals && colTotals.wastage > 0 && (
                        <p className="text-[10px] text-[#8F6824] mt-1.5">
                          * Legacy wastage charge total of {formatINRDecimal(colTotals.wastage)} is shown inline (+Wst) under Making Chg. and included in Taxable Value.
                        </p>
                      )}
                    </div>
                  )}

                  {plan.showSettlementAndTerms && (
                    <InvoiceSettlementAndTerms
                      invoice={invoice}
                      colTotals={colTotals}
                      payments={payments}
                      oldGoldExchanges={oldGoldExchanges}
                      savingAdjustments={savingAdjustments}
                      paidCashBank={paidCashBank}
                      showName={showName}
                      isA4
                    />
                  )}
                </div>

                <div className="mt-3 pt-1.5 border-t border-[#EFEAE0] flex items-center justify-between text-[9.5px] text-[#57524A] font-mono">
                  <span>
                    {showName} · {invoice.invoice_no}
                  </span>
                  <span>
                    Page {plan.pageNumber} of {plan.totalPages}
                  </span>
                </div>
              </div>
            ))}

          {pdfStagePhase === 'render' && !isA4 && (
            <div
              data-pdf-page={1}
              className="bg-white text-[#1C1917] p-3.5"
              style={{
                width: `${THERMAL_STAGE_CONFIG[paperSize].stageWidthPx}px`,
                fontSize: paperSize === '58mm' ? '9.5px' : '10.5px',
              }}
            >
              <InvoiceFullHeader
                company={company}
                invoice={invoice}
                payments={payments}
                showName={showName}
                reprintCount={reprintCount}
                isA4={false}
              />
              <ThermalItemTable items={items} />
              <InvoiceSettlementAndTerms
                invoice={invoice}
                colTotals={colTotals}
                payments={payments}
                oldGoldExchanges={oldGoldExchanges}
                savingAdjustments={savingAdjustments}
                paidCashBank={paidCashBank}
                showName={showName}
                isA4={false}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );

  return createPortal(modalContent, document.body);
}
