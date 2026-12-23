import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import { formatDate, formatINRDecimal } from '../lib/api';
import { resolveCompanyLogoUrl } from '../lib/branding';
import { downloadSavingReceiptPdf } from '../lib/pdfGenerator';

export interface PrintableReceiptPayload {
  company?: Record<string, any> | null;
  transaction: Record<string, any>;
  account: Record<string, any>;
  customer: Record<string, any>;
}

interface Props {
  payload: PrintableReceiptPayload;
  onClose: () => void;
}

export default function PrintableSavingReceiptModal({ payload, onClose }: Props) {
  const [paperSize, setPaperSize] = useState<'a4' | '80mm'>('a4');
  const { company, transaction, account, customer } = payload;
  const showName = company?.legal_name || company?.name || 'Bansi Jewellers';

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

  const sheetClass =
    paperSize === '80mm'
      ? 'jf-print-sheet jf-print-sheet-80mm max-w-[330px] text-[11px]'
      : 'jf-print-sheet max-w-2xl text-xs';

  return createPortal(
    <div className="jf-printable-modal-host fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center">
      <div className="no-print w-full max-w-2xl mb-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Receipt Format:</span>
          {(['a4', '80mm'] as const).map((sz) => (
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
              {sz === 'a4' ? 'A4 Receipt' : 'Thermal 80mm'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadSavingReceiptPdf(payload)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
          <button
            type="button"
            onClick={triggerPrint}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] cursor-pointer"
            aria-label="Close Receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className={`${sheetClass} w-full bg-white text-[#1C1917] rounded-xl border border-[#D8D1C5] shadow-xl p-6`}>
        <div className="flex items-start justify-between gap-3 pb-4 border-b-2 border-[#B68938]">
          <div className="flex items-start gap-2.5">
            <img
              src={resolveCompanyLogoUrl(company)}
              alt={`${showName} BJ Logo`}
              className="w-11 h-11 rounded-lg bg-white border border-[#C99E4C] object-contain p-0.5 shrink-0"
            />
            <div>
              <h3 className="font-display text-lg font-bold tracking-wide uppercase text-[#12141A]">{showName}</h3>
              <p className="text-[11px] text-[#57524A]">{company?.address || 'Old Chandi Bazar, Jamnagar 3610001'} · {company?.phone || '+91 97120 50447, +91 98252 43727'}</p>
              <p className="text-[10px] font-mono">
                GSTIN: {company?.gstin || '24ARPG6854G1ZD'} · HM Lic: {company?.hm_license_no || '799027908'}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${
              transaction.txn_type === 'Reversal' ? 'text-red-700' : 'text-[#8F6824]'
            }`}>
              {transaction.txn_type === 'Reversal'
                ? 'Saving Reversal Voucher'
                : String(transaction.receipt_no || '').startsWith('WDL-')
                ? 'Saving Withdrawal Receipt'
                : transaction.txn_type === 'Adjustment'
                ? 'Saving Adjustment Receipt'
                : 'Saving Scheme Receipt'}
            </p>
            <p className="font-mono font-bold text-sm">{transaction.receipt_no || transaction.txn_no}</p>
            <p className="text-[11px] text-[#57524A]">{formatDate(transaction.txn_date)} {transaction.txn_time || ''}</p>
          </div>
        </div>

        {(Number(transaction.is_reversed) === 1 || transaction.txn_type === 'Reversal') && (
          <div className="mt-3 rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-[11px] font-bold text-red-800">
            {transaction.txn_type === 'Reversal'
              ? 'IMMUTABLE REVERSAL ENTRY — Balance adjusted per showroom audit policy'
              : 'WARNING: THIS DEPOSIT ENTRY WAS SUBSEQUENTLY REVERSED'}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3 border-b border-[#E6E0D4]">
          <div>
            <p className="text-[10px] uppercase text-[#686259] font-semibold">Customer</p>
            <p className="font-semibold text-sm">{customer.full_name}</p>
            <p className="text-[11px] text-[#57524A]">{customer.customer_code} · {customer.mobile}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[10px] uppercase text-[#686259] font-semibold">Saving Account</p>
            <p className="font-mono font-semibold">{account.account_no}</p>
            <p className="text-[11px] text-[#57524A]">
              {account.scheme_name} · Month {transaction.deposit_month}/{transaction.deposit_year}
            </p>
          </div>
        </div>

        <div className="my-4 p-4 rounded-xl bg-[#FAF8F4] border border-[#E6E0D4] flex items-center justify-between jf-avoid-break">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#686259] font-semibold">
              {String(transaction.receipt_no || '').startsWith('WDL-') ? 'Withdrawal' : transaction.txn_type} Amount ({transaction.payment_mode})
            </p>
            {transaction.reference_no && <p className="text-[11px] font-mono text-[#57524A]">Ref: {transaction.reference_no}</p>}
            {transaction.remarks && <p className="text-[11px] text-[#57524A]">{transaction.remarks}</p>}
          </div>
          <p className="font-mono text-2xl font-bold text-[#8F6824] tabular-nums">{formatINRDecimal(transaction.amount)}</p>
        </div>

        <div className="space-y-1.5 text-xs border-t border-[#E6E0D4] pt-3 jf-avoid-break">
          <div className="flex justify-between">
            <span className="text-[#57524A]">Balance Before Entry</span>
            <span className="font-mono">{formatINRDecimal(transaction.balance_before)}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span>Balance After This Entry</span>
            <span className="font-mono">{formatINRDecimal(transaction.balance_after)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-dashed border-[#D8D1C5]">
            <span className="text-[#57524A]">Cumulative Deposited</span>
            <span className="font-mono">{formatINRDecimal(account.total_deposited)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#57524A]">Total Adjusted in Purchases</span>
            <span className="font-mono">{formatINRDecimal(account.total_adjusted)}</span>
          </div>
          {Number(account.total_reversed || 0) > 0 && (
            <div className="flex justify-between text-red-700">
              <span>Total Reversed</span>
              <span className="font-mono">{formatINRDecimal(account.total_reversed)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm text-emerald-800 pt-1">
            <span>Available Redeemable Balance</span>
            <span className="font-mono">{formatINRDecimal(account.available_balance)}</span>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E6E0D4] flex justify-between text-[10px] text-[#686259] jf-avoid-break">
          <span>Customer Signature</span>
          <span>Cashier / Authorised Signatory</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
