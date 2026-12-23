import React, { useEffect, useState } from 'react';
import {
  Check,
  X,
  Sparkles,
  ShieldAlert,
  Send,
  BookOpen,
  Download,
  Printer,
  Filter,
  Wallet,
  Building2,
} from 'lucide-react';
import { apiFetch, formatDate, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { PrintableSlipModal, PrintableSlipPayload } from '../components/PrintableDocumentModals';
import { downloadReportPdf, downloadSlipPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

export default function AccountingView() {
  const { masters, can, notify } = useAuth();
  const [tab, setTab] = useState<'statements' | 'daybook' | 'gst' | 'profit' | 'approvals' | 'audit' | 'ai'>('statements');

  // Filters
  const [filterBranchId, setFilterBranchId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const [statements, setStatements] = useState<any | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [gst, setGst] = useState<any | null>(null);
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [schemesReport, setSchemesReport] = useState<any | null>(null);
  const [schemeMonth, setSchemeMonth] = useState<string>('');
  const [schemeYear, setSchemeYear] = useState<string>(String(new Date().getFullYear()));
  const [approvals, setApprovals] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any[]>([]);

  // Daybook sub-view (vouchers vs COA)
  const [daybookSub, setDaybookSub] = useState<'vouchers' | 'coa'>('vouchers');

  // Account Ledger Drill-Down Modal
  const [ledgerModal, setLedgerModal] = useState<{
    account: any;
    openingBalance: number;
    closingBalance: number;
    totalDebit: number;
    totalCredit: number;
    entries: any[];
  } | null>(null);
  const [reportModal, setReportModal] = useState<PrintableReportPayload | null>(null);
  const [slipModal, setSlipModal] = useState<PrintableSlipPayload | null>(null);

  // Manual Journal Form
  const [jvType, setJvType] = useState<'Journal' | 'Contra' | 'Payment' | 'Receipt'>('Journal');
  const [jvDate, setJvDate] = useState(new Date().toISOString().slice(0, 10));
  const [jvNarration, setJvNarration] = useState('');
  const [jvDebitAcc, setJvDebitAcc] = useState('5004');
  const [jvCreditAcc, setJvCreditAcc] = useState('1002');
  const [jvAmount, setJvAmount] = useState('');

  // AI Assistant
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiResponse, setAiResponse] = useState<{ configured: boolean; answer: string | null; message?: string; modelUsed?: string; error?: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const buildFilterQuery = () => {
    const p = new URLSearchParams();
    if (filterBranchId) p.set('branchId', filterBranchId);
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  };

  const buildSchemeFilterQuery = (ovMonth = schemeMonth, ovYear = schemeYear) => {
    const p = new URLSearchParams();
    if (filterBranchId) p.set('branchId', filterBranchId);
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    if (ovMonth) p.set('month', ovMonth);
    if (ovYear) p.set('year', ovYear);
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  };

  const loadSchemesReport = async (ovMonth = schemeMonth, ovYear = schemeYear) => {
    const rep = await apiFetch<any>(`/api/accounting/reports/schemes-and-non-stock${buildSchemeFilterQuery(ovMonth, ovYear)}`);
    setSchemesReport(rep);
  };

  const loadAll = async () => {
    const fq = buildFilterQuery();
    const sq = buildSchemeFilterQuery();
    const [st, acc, jv, g, an, sr, ap, al, intg] = await Promise.all([
      apiFetch<any>('/api/accounting/statements'),
      apiFetch<{ accounts: any[] }>('/api/accounting/accounts'),
      apiFetch<{ journals: any[] }>(`/api/accounting/journals${fq}`),
      apiFetch<any>(`/api/accounting/gst-summary${fq}`),
      apiFetch<any>(`/api/accounting/reports/analytics${fq}`),
      apiFetch<any>(`/api/accounting/reports/schemes-and-non-stock${sq}`),
      apiFetch<{ approvals: any[] }>('/api/accounting/approvals'),
      apiFetch<{ logs: any[] }>('/api/accounting/audit-logs'),
      apiFetch<{ channels: any[] }>('/api/accounting/integrations-status'),
    ]);
    setStatements(st);
    setAccounts(acc.accounts);
    setJournals(jv.journals);
    setGst(g);
    setAnalytics(an);
    setSchemesReport(sr);
    setApprovals(ap.approvals);
    setAuditLogs(al.logs);
    setIntegrations(intg.channels);
  };

  useEffect(() => {
    loadAll().catch((e) => notify('error', 'Accounting Load Error', e.message));
  }, []);

  const openAccountLedger = async (code: string) => {
    try {
      const fq = buildFilterQuery();
      const res = await apiFetch<NonNullable<typeof ledgerModal>>(`/api/accounting/accounts/${encodeURIComponent(code)}/ledger${fq}`);
      setLedgerModal(res);
    } catch (err) {
      notify('error', 'Ledger Error', err instanceof Error ? err.message : 'Unable to load account ledger');
    }
  };

  const branchLabel = filterBranchId
    ? masters?.branches?.find((b) => String(b.id) === String(filterBranchId))?.name || `Branch #${filterBranchId}`
    : 'All Branches';

  const filtersSummary =
    [branchLabel, dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Today'}` : null]
      .filter(Boolean)
      .join(' | ');

  const buildActiveAccountingReport = (): PrintableReportPayload | null => {
    const company = masters?.company || null;

    if (tab === 'statements' && statements) {
      return {
        company,
        title: 'Trial Balance & Financial Statements',
        subtitle: 'Double-entry Trial Balance, Income & Expenses, and Balance Sheet Summary',
        branchLabel,
        filtersSummary,
        kpis: [
          { label: 'Total Debit (TB)', value: formatINRDecimal(statements.totals?.totalDebit || 0) },
          { label: 'Total Credit (TB)', value: formatINRDecimal(statements.totals?.totalCredit || 0) },
          { label: 'Operating Income', value: formatINRDecimal(statements.profitAndLoss?.totalIncome || 0) },
          { label: 'Net Accounting Profit', value: formatINRDecimal(statements.profitAndLoss?.netProfit || 0) },
        ],
        columns: [
          { key: 'code', header: 'Code', widthWeight: 0.8 },
          { key: 'name', header: 'Account Name', widthWeight: 1.9 },
          { key: 'group', header: 'Group', widthWeight: 1.2 },
          { key: 'debitBalance', header: 'Debit Balance', align: 'right', widthWeight: 1.2, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
          { key: 'creditBalance', header: 'Credit Balance', align: 'right', widthWeight: 1.2, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
        ],
        rows: statements.trialBalance || [],
        totalsRow: {
          code: 'TOTAL',
          name: `${(statements.trialBalance || []).length} accounts`,
          debitBalance: Number(statements.totals?.totalDebit || 0),
          creditBalance: Number(statements.totals?.totalCredit || 0),
        },
        filename: 'JewelFlow_Trial_Balance_Statements',
      };
    }

    if (tab === 'daybook') {
      if (daybookSub === 'coa') {
        return {
          company,
          title: 'Chart of Accounts (COA)',
          subtitle: 'All double-entry ledger heads with live net balances',
          branchLabel,
          filtersSummary,
          columns: [
            { key: 'code', header: 'Code', widthWeight: 0.8 },
            { key: 'name', header: 'Account Name', widthWeight: 2.0 },
            { key: 'account_group', header: 'Group', widthWeight: 1.3 },
            { key: 'net_balance', header: 'Net Balance', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          ],
          rows: accounts,
          filename: 'JewelFlow_Chart_of_Accounts',
        };
      }
      const voucherRows = journals.flatMap((je) =>
        (je.items || []).map((ln: any) => ({
          voucher_no: je.voucher_no,
          entry_date: je.entry_date,
          voucher_type: je.voucher_type,
          branch_name: je.branch_name || 'Main',
          account: `${ln.account_code} - ${ln.account_name}`,
          narration: je.narration,
          debit: Number(ln.debit || 0),
          credit: Number(ln.credit || 0),
        }))
      );
      return {
        company,
        title: 'Day Book Journal Vouchers',
        subtitle: 'Chronological double-entry voucher postings across branches',
        branchLabel,
        filtersSummary,
        orientation: 'landscape',
        columns: [
          { key: 'entry_date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'voucher_no', header: 'Voucher #', widthWeight: 1.1 },
          { key: 'voucher_type', header: 'Type', widthWeight: 0.8 },
          { key: 'account', header: 'Account Head', widthWeight: 1.8 },
          { key: 'narration', header: 'Narration', widthWeight: 2.0 },
          { key: 'debit', header: 'Debit', align: 'right', widthWeight: 1.0, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
          { key: 'credit', header: 'Credit', align: 'right', widthWeight: 1.0, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
        ],
        rows: voucherRows,
        filename: 'JewelFlow_Daybook_Vouchers',
      };
    }

    if (tab === 'gst' && gst) {
      return {
        company,
        title: 'GSTR-1 Sales & ITC Tax Register',
        subtitle: 'Output Sales GST, CGST/SGST/IGST split, and HSN summary',
        branchLabel,
        filtersSummary,
        orientation: 'landscape',
        kpis: [
          { label: 'Output GST (Sales)', value: formatINRDecimal(gst.summary?.outputTax || 0) },
          { label: 'Input ITC (Purchases)', value: formatINRDecimal(gst.summary?.inputTax || 0) },
          { label: 'Net GST Liability', value: formatINRDecimal(gst.summary?.netGstPayable || 0) },
        ],
        columns: [
          { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.1 },
          { key: 'invoice_date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
          { key: 'customer_gstin', header: 'GSTIN', widthWeight: 1.1, pdfFormat: (v) => String(v || 'URD'), excelFormat: (v) => String(v || 'URD') },
          { key: 'taxable_amount', header: 'Taxable', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'cgst_amount', header: 'CGST', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'sgst_amount', header: 'SGST', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'igst_amount', header: 'IGST', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'total_amount', header: 'Invoice Total', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows: gst.salesRegister || [],
        filename: 'JewelFlow_GST_Sales_Register',
      };
    }

    if (tab === 'profit' && analytics) {
      const orns = analytics.byOrnament || [];
      const totCost = orns.reduce((s: number, o: any) => s + Number(o.cost_price || 0), 0);
      const totSale = orns.reduce((s: number, o: any) => s + Number(o.selling_price || 0), 0);
      const totProfit = orns.reduce((s: number, o: any) => s + Number(o.gross_profit || 0), 0);
      return {
        company,
        title: 'Ornament Profitability & ERP Performance Report',
        subtitle: 'Item-wise gross margin, category revenue, and operational profitability',
        branchLabel,
        filtersSummary,
        kpis: [
          { label: 'Billed Pieces', value: String(orns.length) },
          { label: 'Total Cost', value: formatINRDecimal(totCost) },
          { label: 'Taxable Sale', value: formatINRDecimal(totSale) },
          { label: 'Gross Profit', value: formatINRDecimal(totProfit) },
        ],
        columns: [
          { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.1 },
          { key: 'ornament_code', header: 'Ornament Code', widthWeight: 1.0 },
          { key: 'ornament_name', header: 'Ornament', widthWeight: 1.8 },
          { key: 'cost_price', header: 'Cost Price', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'selling_price', header: 'Taxable Sale', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'gross_profit', header: 'Gross Profit', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows: orns,
        totalsRow: {
          invoice_no: 'TOTAL',
          ornament_name: `${orns.length} pieces`,
          cost_price: Number(totCost.toFixed(2)),
          selling_price: Number(totSale.toFixed(2)),
          gross_profit: Number(totProfit.toFixed(2)),
        },
        filename: 'JewelFlow_Profitability_Report',
      };
    }

    if (tab === 'approvals') {
      return {
        company,
        title: 'Governance & Approval Workflow Log',
        subtitle: 'Pending and decided manager approval requests',
        branchLabel,
        columns: [
          { key: 'module', header: 'Module', widthWeight: 1.0 },
          { key: 'request_title', header: 'Request Title', widthWeight: 2.2 },
          { key: 'requested_by', header: 'Requested By', widthWeight: 1.2 },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: approvals,
        filename: 'JewelFlow_Approvals_Register',
      };
    }

    if (tab === 'audit') {
      return {
        company,
        title: 'Immutable System Audit Trail',
        subtitle: 'Tamper-evident operational & financial change log',
        branchLabel,
        orientation: 'landscape',
        columns: [
          { key: 'created_at', header: 'Timestamp', widthWeight: 1.2 },
          { key: 'user_name', header: 'User', widthWeight: 1.1 },
          { key: 'module', header: 'Module', widthWeight: 1.0 },
          { key: 'action', header: 'Action', widthWeight: 1.1 },
          { key: 'reference_id', header: 'Ref ID', widthWeight: 1.0, pdfFormat: (v, r) => `${r.reference_type || ''} ${v || ''}`, excelFormat: (v, r) => `${r.reference_type || ''} ${v || ''}` },
          { key: 'new_value_json', header: 'Payload Summary', widthWeight: 2.0, pdfFormat: (v, r) => String(v || r.old_value_json || '—').slice(0, 90), excelFormat: (v, r) => String(v || r.old_value_json || '') },
        ],
        rows: auditLogs,
        filename: 'JewelFlow_Audit_Trail',
      };
    }

    return null;
  };

  const handleExportAccountingExcel = () => {
    const rep = buildActiveAccountingReport();
    if (!rep) return;

    if (tab === 'statements' && statements) {
      downloadReportExcel(rep.filename, [
        {
          name: 'Trial Balance',
          title: 'Trial Balance',
          subtitle: filtersSummary,
          columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
          rows: rep.rows,
          totalsRow: rep.totalsRow,
        },
        {
          name: 'Profit & Loss',
          title: 'Profit & Loss Statement',
          columns: [
            { key: 'section', header: 'Section' },
            { key: 'code', header: 'Code' },
            { key: 'name', header: 'Account' },
            { key: 'amount', header: 'Amount', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: [
            ...(statements.profitAndLoss?.incomeItems || []).map((x: any) => ({ section: 'Income', ...x })),
            ...(statements.profitAndLoss?.expenseItems || []).map((x: any) => ({ section: 'Expense', ...x })),
          ],
        },
        {
          name: 'Balance Sheet',
          title: 'Balance Sheet',
          columns: [
            { key: 'section', header: 'Section' },
            { key: 'code', header: 'Code' },
            { key: 'name', header: 'Account' },
            { key: 'amount', header: 'Amount', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: [
            ...(statements.balanceSheet?.assets || []).map((x: any) => ({ section: 'Asset', ...x })),
            ...(statements.balanceSheet?.liabilitiesAndEquity || []).map((x: any) => ({ section: 'Liability & Equity', ...x })),
          ],
        },
      ]);
      return;
    }

    if (tab === 'gst' && gst) {
      downloadReportExcel(rep.filename, [
        {
          name: 'Sales GST Register',
          title: 'Output Sales GST Register',
          subtitle: filtersSummary,
          columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
          rows: gst.salesRegister || [],
        },
        {
          name: 'HSN Summary',
          title: 'GSTR-1 HSN Summary',
          columns: [
            { key: 'hsn_code', header: 'HSN Code' },
            { key: 'qty', header: 'Qty', align: 'right', format: (v) => Number(v || 0) },
            { key: 'total_weight', header: 'Net Wt (g)', align: 'right', format: (v) => Number(v || 0) },
            { key: 'taxable_value', header: 'Taxable Value', align: 'right', format: (v) => Number(v || 0) },
            { key: 'gst_amount', header: 'GST Amount', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: gst.hsnSummary || [],
        },
        {
          name: 'Purchase ITC',
          title: 'Input Purchase ITC Register',
          columns: [
            { key: 'purchase_no', header: 'Purchase #' },
            { key: 'supplier_name', header: 'Supplier' },
            { key: 'taxable_amount', header: 'Taxable', align: 'right', format: (v) => Number(v || 0) },
            { key: 'gst_amount', header: 'ITC GST', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: gst.purchaseRegister || [],
        },
      ]);
      return;
    }

    if (tab === 'profit' && analytics) {
      downloadReportExcel(rep.filename, [
        {
          name: 'Ornament Profit',
          title: 'Ornament-Level Gross Profit',
          columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
          rows: rep.rows,
          totalsRow: rep.totalsRow,
        },
        {
          name: 'Category KPIs',
          title: 'Category Profitability',
          columns: [
            { key: 'category_name', header: 'Category' },
            { key: 'pieces_sold', header: 'Pieces Sold', align: 'right', format: (v) => Number(v || 0) },
            { key: 'revenue', header: 'Revenue', align: 'right', format: (v) => Number(v || 0) },
            { key: 'gross_profit', header: 'Gross Profit', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: analytics.byCategory || [],
        },
        {
          name: 'Salespersons',
          title: 'Salesperson Performance',
          columns: [
            { key: 'employee_name', header: 'Employee' },
            { key: 'bills', header: 'Bills', align: 'right', format: (v) => Number(v || 0) },
            { key: 'sales_total', header: 'Total Sales', align: 'right', format: (v) => Number(v || 0) },
            { key: 'avg_bill', header: 'Avg Bill', align: 'right', format: (v) => Number(v || 0) },
          ],
          rows: analytics.bySalesperson || [],
        },
      ]);
      return;
    }

    downloadReportExcel(rep.filename, [
      {
        name: rep.title.slice(0, 28),
        title: rep.title,
        subtitle: rep.filtersSummary,
        columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
        rows: rep.rows,
        totalsRow: rep.totalsRow,
      },
    ]);
  };

  const handleExportAccountingCsv = () => {
    const rep = buildActiveAccountingReport();
    if (!rep) return;
    downloadCsv(
      rep.filename,
      rep.columns.map((c) => c.header),
      rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
    );
  };

  const buildSchemesBalancesReport = (): PrintableReportPayload | null => {
    if (!schemesReport) return null;
    const custRows = schemesReport.customerWiseSavingBalances || [];
    return {
      company: masters?.company || null,
      title: 'Customer Saving Schemes & Non-Stock Report',
      subtitle: 'Customer-wise saving scheme balances, adjustments, and non-stock pipeline',
      branchLabel,
      filtersSummary: [schemeMonth ? `Month: ${schemeMonth}` : 'All Months', schemeYear ? `Year: ${schemeYear}` : 'All Years'].join(' | '),
      kpis: [
        { label: 'Scheme Collected', value: formatINRDecimal(schemesReport.summary?.totalCollected || 0) },
        { label: 'Adjusted in POS', value: formatINRDecimal(schemesReport.summary?.totalAdjusted || 0) },
        { label: 'Outstanding Liability', value: formatINRDecimal(schemesReport.summary?.outstandingSavingBalances || 0) },
        { label: 'Non-Stock Sales', value: formatINRDecimal(schemesReport.summary?.nonStockSalesTotal || 0) },
      ],
      columns: [
        { key: 'customer_code', header: 'Code', widthWeight: 0.9 },
        { key: 'customer_name', header: 'Customer', widthWeight: 1.6 },
        { key: 'customer_mobile', header: 'Mobile', widthWeight: 1.0 },
        { key: 'account_count', header: 'Accounts', align: 'right', widthWeight: 0.7, excelFormat: (v) => Number(v || 0) },
        { key: 'total_deposited', header: 'Deposited', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'total_adjusted', header: 'Adjusted', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'total_reversed', header: 'Reversed', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'available_balance', header: 'Available', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      ],
      rows: custRows,
      filename: 'JewelFlow_Schemes_And_NonStock_Report',
    };
  };

  const buildAccountLedgerSlip = (): PrintableSlipPayload | null => {
    if (!ledgerModal) return null;
    const acc = ledgerModal.account;
    return {
      company: masters?.company || null,
      docType: `${acc.name.toUpperCase()} LEDGER`,
      docNo: `GL-${acc.code}`,
      docDate: new Date().toISOString().slice(0, 10),
      branchName: branchLabel,
      metaPairs: [
        { label: 'Account Group', value: acc.account_group || 'Ledger' },
        { label: 'Period Filters', value: filtersSummary },
        { label: 'Opening Balance', value: formatINRDecimal(ledgerModal.openingBalance || 0) },
        { label: 'Closing Balance', value: formatINRDecimal(ledgerModal.closingBalance || 0) },
      ],
      columns: [
        { key: 'entry_date', header: 'Date', widthWeight: 1.0, format: (v) => formatDate(String(v || '')) },
        { key: 'voucher_no', header: 'Voucher #', widthWeight: 1.2 },
        { key: 'narration', header: 'Narration', widthWeight: 2.1 },
        { key: 'debit', header: 'Debit', align: 'right', widthWeight: 1.0, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'credit', header: 'Credit', align: 'right', widthWeight: 1.0, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'runningBalance', header: 'Balance', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: ledgerModal.entries || [],
      excelColumns: [
        { key: 'entry_date', header: 'Date' },
        { key: 'voucher_no', header: 'Voucher #' },
        { key: 'narration', header: 'Narration' },
        { key: 'debit', header: 'Debit', align: 'right', format: (v) => Number(v || 0) },
        { key: 'credit', header: 'Credit', align: 'right', format: (v) => Number(v || 0) },
        { key: 'runningBalance', header: 'Balance', align: 'right', format: (v) => Number(v || 0) },
      ],
      summaryRows: [
        { label: 'Opening Balance', value: formatINRDecimal(ledgerModal.openingBalance || 0) },
        { label: 'Total Debit', value: formatINRDecimal(ledgerModal.totalDebit || 0) },
        { label: 'Total Credit', value: formatINRDecimal(ledgerModal.totalCredit || 0) },
        { label: 'Closing Balance', value: formatINRDecimal(ledgerModal.closingBalance || 0), bold: true },
      ],
      filename: `Account_Ledger_${acc.code}`,
    };
  };

  const postManualJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(jvAmount);
    if (!jvNarration || amt <= 0) return;
    if (jvDebitAcc === jvCreditAcc) {
      notify('error', 'Invalid Voucher', 'Debit and Credit accounts must be different.');
      return;
    }
    try {
      await apiFetch('/api/accounting/journals', {
        method: 'POST',
        body: JSON.stringify({
          voucherType: jvType,
          entryDate: jvDate,
          branchId: filterBranchId ? Number(filterBranchId) : undefined,
          narration: jvNarration,
          lines: [
            { accountCode: jvDebitAcc, debit: amt },
            { accountCode: jvCreditAcc, credit: amt },
          ],
        }),
      });
      notify('success', `Balanced ${jvType} Voucher Posted`);
      setJvNarration('');
      setJvAmount('');
      await loadAll();
    } catch (err) {
      notify('error', 'Journal Rejected', err instanceof Error ? err.message : 'Error');
    }
  };

  const decideApproval = async (id: number, decision: 'Approved' | 'Rejected') => {
    try {
      await apiFetch(`/api/accounting/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason: `${decision} via Governance Desk` }),
      });
      notify('success', `Request ${decision}`);
      await loadAll();
    } catch (err) {
      notify('error', 'Approval Action Denied', err instanceof Error ? err.message : 'Error');
    }
  };

  const askAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    setAiLoading(true);
    setAiResponse(null);
    try {
      const res = await apiFetch<{ configured: boolean; answer: string | null; message?: string; modelUsed?: string }>('/api/accounting/ai-assistant', {
        method: 'POST',
        body: JSON.stringify({ question: aiQuestion }),
      });
      setAiResponse(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini AI service right now.';
      setAiResponse({ configured: false, answer: null, error: msg });
      notify('error', 'AI Query Error', msg);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Double-Entry Accounting, GST & Governance
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Trial Balance, P&L, Balance Sheet, Cash/Bank Books, HSN GST registers, profit reports, approvals, and audit trail.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          {tab !== 'ai' && (
            <ExportToolbar
              compact
              onPrint={() => {
                const rep = buildActiveAccountingReport();
                if (rep) setReportModal(rep);
              }}
              onPdf={() => {
                const rep = buildActiveAccountingReport();
                if (rep) downloadReportPdf(rep);
              }}
              onExcel={handleExportAccountingExcel}
              onCsv={handleExportAccountingCsv}
            />
          )}
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'statements', l: 'Financial Statements' },
              { k: 'daybook', l: 'Day Book & COA' },
              { k: 'gst', l: 'GST Registers' },
              { k: 'profit', l: 'ERP Reports' },
              { k: 'approvals', l: `Approvals (${approvals.filter((a) => a.status === 'Pending').length})` },
              { k: 'audit', l: 'Audit Trail' },
              { k: 'ai', l: 'AI & Channels' },
            ].map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k as typeof tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  tab === t.k ? 'bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm' : 'text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* GLOBAL FILTER & QUICK BOOK BAR */}
      {['statements', 'daybook', 'gst', 'profit'].includes(tab) && (
        <div className="no-print rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#686259] dark:text-[#A39B8F] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-[#B68938]" /> Filters:
            </span>
            <select
              value={filterBranchId}
              onChange={(e) => setFilterBranchId(e.target.value)}
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5"
            >
              <option value="">All Branches</option>
              {masters?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-1.5 font-mono"
            />
            <span className="text-[#686259] dark:text-[#A39B8F]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-1.5 font-mono"
            />
            <button
              type="button"
              onClick={() => loadAll()}
              className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 font-semibold cursor-pointer"
            >
              Apply
            </button>
            {(filterBranchId || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setFilterBranchId('');
                  setDateFrom('');
                  setDateTo('');
                  setTimeout(() => loadAll(), 0);
                }}
                className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer px-2"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAccountLedger('1001')}
              className="flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#B68938]" /> Cash Book (1001)
            </button>
            <button
              type="button"
              onClick={() => openAccountLedger('1002')}
              className="flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-[#B68938]" /> Bank Book (1002)
            </button>
            <button
              type="button"
              onClick={() => {
                const rep = buildActiveAccountingReport();
                if (rep) setReportModal(rep);
              }}
              className="flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#B68938]" /> Print View
            </button>
          </div>
        </div>
      )}

      {/* FINANCIAL STATEMENTS: TRIAL BALANCE, P&L & BALANCE SHEET */}
      {tab === 'statements' && statements && (
        <div className="space-y-6">
          {Number(statements.totals?.totalDebit || 0) === 0 &&
            Number(statements.totals?.totalCredit || 0) === 0 &&
            Number(statements.profitAndLoss?.totalIncome || 0) === 0 &&
            Number(statements.profitAndLoss?.totalExpenses || 0) === 0 &&
            Number(statements.balanceSheet?.totalAssets || 0) === 0 &&
            Number(statements.balanceSheet?.totalLiabilitiesAndEquity || 0) === 0 &&
            journals.length === 0 && (
              <div className="rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#151820] px-5 py-3.5 text-xs text-[#686259] dark:text-[#A39B8F]">
                <strong className="text-[#1C1917] dark:text-[#F3EFE6]">No accounting transactions posted yet.</strong>{' '}
                All balances are live from the database and currently stand at <span className="font-mono font-semibold">₹0.00</span>. The{' '}
                <span className="font-mono font-semibold">{statements.trialBalance.length}</span> master rows below are your Chart of Accounts structure, ready for genuine entries.
              </div>
            )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Trial Balance (Dr = Cr)</p>
              <p className="font-mono text-lg font-bold mt-1 tabular-nums">{formatINRDecimal(statements.totals.totalDebit)}</p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                Balanced: {formatINRDecimal(statements.totals.totalCredit)} Cr
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Operating Income</p>
              <p className="font-mono text-lg font-bold mt-1 tabular-nums">{formatINRDecimal(statements.profitAndLoss.totalIncome)}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Operating Expenses</p>
              <p className="font-mono text-lg font-bold mt-1 tabular-nums">{formatINRDecimal(statements.profitAndLoss.totalExpenses)}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Net Accounting Profit</p>
              <p className="font-mono text-lg font-bold text-[#8F6824] dark:text-[#E8C882] mt-1 tabular-nums">
                {formatINRDecimal(statements.profitAndLoss.netProfit)}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
              <span className="font-semibold text-sm">
                Trial Balance (Click any row to drill down into Account Ledger)
              </span>
              <ExportToolbar
                compact
                onPrint={() => {
                  const rep = buildActiveAccountingReport();
                  if (rep) setReportModal(rep);
                }}
                onPdf={() => {
                  const rep = buildActiveAccountingReport();
                  if (rep) downloadReportPdf(rep);
                }}
                onExcel={handleExportAccountingExcel}
                onCsv={() =>
                  downloadCsv(
                    'jewelflow-trial-balance',
                    ['Code', 'Account Name', 'Group', 'Debit Balance', 'Credit Balance'],
                    statements.trialBalance.map((t: any) => [t.code, t.name, t.group, t.debitBalance, t.creditBalance])
                  )
                }
              />
            </div>
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-2.5">Code</th>
                  <th className="text-left px-4 py-2.5">Account Name</th>
                  <th className="text-left px-4 py-2.5">Group</th>
                  <th className="text-right px-4 py-2.5">Debit Balance</th>
                  <th className="text-right px-4 py-2.5">Credit Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {statements.trialBalance.map((tb: any) => (
                  <tr
                    key={tb.code}
                    onClick={() => openAccountLedger(tb.code)}
                    className="hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-mono text-[#8F6824] dark:text-[#E8C882] font-semibold">{tb.code}</td>
                    <td className="px-4 py-2.5 font-medium">{tb.name}</td>
                    <td className="px-4 py-2.5 text-[#686259] dark:text-[#A39B8F]">{tb.group}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {tb.debitBalance > 0 ? formatINRDecimal(tb.debitBalance) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {tb.creditBalance > 0 ? formatINRDecimal(tb.creditBalance) : '—'}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#FAF8F4] dark:bg-[#1C2029] font-bold">
                  <td colSpan={3} className="px-4 py-2.5 text-right">Total</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINRDecimal(statements.totals.totalDebit)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINRDecimal(statements.totals.totalCredit)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* PROFIT & LOSS AND BALANCE SHEET */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm flex justify-between">
                <span>Profit & Loss Account</span>
                <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">Net Profit: {formatINRDecimal(statements.profitAndLoss.netProfit)}</span>
              </div>
              <div className="p-4 space-y-4 text-xs">
                <div>
                  <p className="font-semibold text-[#686259] dark:text-[#A39B8F] mb-1.5 uppercase tracking-wider text-[10px]">Income</p>
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {statements.profitAndLoss.incomeItems.map((it: any) => (
                      <div key={it.code} className="py-1.5 flex justify-between">
                        <span>{it.code} · {it.name}</span>
                        <span className="font-mono font-semibold tabular-nums">{formatINRDecimal(it.amount)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-1.5 mt-1 flex justify-between font-bold">
                    <span>Total Income</span>
                    <span className="font-mono">{formatINRDecimal(statements.profitAndLoss.totalIncome)}</span>
                  </div>
                </div>

                <div>
                  <p className="font-semibold text-[#686259] dark:text-[#A39B8F] mb-1.5 uppercase tracking-wider text-[10px]">Expenses</p>
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {statements.profitAndLoss.expenseItems.map((it: any) => (
                      <div key={it.code} className="py-1.5 flex justify-between">
                        <span>{it.code} · {it.name}</span>
                        <span className="font-mono tabular-nums">{formatINRDecimal(it.amount)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-1.5 mt-1 flex justify-between font-bold">
                    <span>Total Expenses</span>
                    <span className="font-mono">{formatINRDecimal(statements.profitAndLoss.totalExpenses)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm flex justify-between">
                <span>Balance Sheet</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  Assets = L&E ({formatINRDecimal(statements.balanceSheet.totalAssets)})
                </span>
              </div>
              <div className="p-4 space-y-4 text-xs">
                <div>
                  <p className="font-semibold text-[#686259] dark:text-[#A39B8F] mb-1.5 uppercase tracking-wider text-[10px]">Assets</p>
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {statements.balanceSheet.assets.map((it: any) => (
                      <div key={it.code} className="py-1.5 flex justify-between">
                        <span>{it.code} · {it.name}</span>
                        <span className="font-mono tabular-nums">{formatINRDecimal(it.amount)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-1.5 mt-1 flex justify-between font-bold">
                    <span>Total Assets</span>
                    <span className="font-mono">{formatINRDecimal(statements.balanceSheet.totalAssets)}</span>
                  </div>
                </div>

                <div>
                  <p className="font-semibold text-[#686259] dark:text-[#A39B8F] mb-1.5 uppercase tracking-wider text-[10px]">Liabilities & Proprietor Equity</p>
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {statements.balanceSheet.liabilitiesAndEquity.map((it: any) => (
                      <div key={it.code} className="py-1.5 flex justify-between">
                        <span>{it.code} · {it.name}</span>
                        <span className="font-mono tabular-nums">{formatINRDecimal(it.amount)}</span>
                      </div>
                    ))}
                    <div className="py-1.5 flex justify-between text-[#8F6824] dark:text-[#E8C882] font-semibold">
                      <span>Current Period Retained Net Profit</span>
                      <span className="font-mono tabular-nums">{formatINRDecimal(statements.profitAndLoss.netProfit)}</span>
                    </div>
                  </div>
                  <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-1.5 mt-1 flex justify-between font-bold">
                    <span>Total Liabilities & Equity</span>
                    <span className="font-mono">{formatINRDecimal(statements.balanceSheet.totalLiabilitiesAndEquity)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAY BOOK, VOUCHER ENTRY & CHART OF ACCOUNTS */}
      {tab === 'daybook' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 h-fit">
            <h2 className="text-sm font-semibold mb-4">Post Balanced Voucher</h2>
            <form onSubmit={postManualJournal} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Voucher Type</label>
                  <select
                    value={jvType}
                    onChange={(e) => setJvType(e.target.value as typeof jvType)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  >
                    <option value="Journal">Journal</option>
                    <option value="Contra">Contra (Cash/Bank)</option>
                    <option value="Payment">Payment</option>
                    <option value="Receipt">Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date</label>
                  <input
                    type="date"
                    value={jvDate}
                    onChange={(e) => setJvDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Debit Account</label>
                <select
                  value={jvDebitAcc}
                  onChange={(e) => setJvDebitAcc(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Credit Account</label>
                <select
                  value={jvCreditAcc}
                  onChange={(e) => setJvCreditAcc(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="number"
                required
                value={jvAmount}
                onChange={(e) => setJvAmount(e.target.value)}
                placeholder="Amount ₹ (Dr = Cr)"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2 font-mono"
              />
              <input
                type="text"
                required
                value={jvNarration}
                onChange={(e) => setJvNarration(e.target.value)}
                placeholder="Voucher narration"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2"
              />
              <button type="submit" className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer">
                Post {jvType} Entry
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDaybookSub('vouchers')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  daybookSub === 'vouchers' ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]' : 'bg-white dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                Day Book Vouchers ({journals.length})
              </button>
              <button
                type="button"
                onClick={() => setDaybookSub('coa')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  daybookSub === 'coa' ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]' : 'bg-white dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                Chart of Accounts ({accounts.length})
              </button>
            </div>

            {daybookSub === 'vouchers' && journals.length === 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-dashed border-[#E6E0D4] dark:border-[#282C38] p-8 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
                No journal vouchers or ledger transactions posted yet. Post a balanced voucher on the left or record a genuine invoice/payment to populate the Day Book.
              </div>
            )}

            {daybookSub === 'vouchers' &&
              journals.map((je) => (
                <div key={je.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 text-xs">
                  <div className="flex justify-between font-semibold mb-2">
                    <span>
                      <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">{je.voucher_no}</span> · {je.voucher_type} · {je.narration}
                    </span>
                    <span className="font-mono text-[#686259] dark:text-[#A39B8F]">
                      {je.branch_name ? `${je.branch_name} · ` : ''}{formatDate(je.entry_date)}
                    </span>
                  </div>
                  <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-2 space-y-1">
                    {(je.items || []).map((ln: any) => (
                      <div key={ln.id} className="flex justify-between font-mono text-[11px]">
                        <button
                          type="button"
                          onClick={() => openAccountLedger(ln.account_code)}
                          className="font-sans text-[#686259] dark:text-[#A39B8F] hover:text-[#8F6824] dark:hover:text-[#E8C882] hover:underline cursor-pointer text-left"
                        >
                          {ln.account_code} — {ln.account_name}
                        </button>
                        <span>
                          {ln.debit > 0 ? `Dr ${formatINRDecimal(ln.debit)}` : `Cr ${formatINRDecimal(ln.credit)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

            {daybookSub === 'coa' && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Code</th>
                      <th className="text-left px-4 py-2.5">Account Name</th>
                      <th className="text-left px-4 py-2.5">Group</th>
                      <th className="text-right px-4 py-2.5">Net Balance</th>
                      <th className="text-right px-4 py-2.5">Ledger</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {accounts.map((a) => (
                      <tr key={a.code}>
                        <td className="px-4 py-2.5 font-mono text-[#8F6824] dark:text-[#E8C882] font-semibold">{a.code}</td>
                        <td className="px-4 py-2.5 font-medium">{a.name}</td>
                        <td className="px-4 py-2.5 text-[#686259] dark:text-[#A39B8F]">{a.account_group}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                          {formatINRDecimal(a.net_balance)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openAccountLedger(a.code)}
                            className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-[11px] font-semibold hover:border-[#B68938] cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GST REGISTERS */}
      {tab === 'gst' && gst && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Output GST (Sales)</p>
              <p className="font-mono text-xl font-bold mt-1">{formatINRDecimal(gst.summary.outputTax)}</p>
              <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5 font-mono">
                CGST {formatINRDecimal(gst.summary.outputCgst || 0)} · SGST {formatINRDecimal(gst.summary.outputSgst || 0)} · IGST {formatINRDecimal(gst.summary.outputIgst || 0)}
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Input Tax Credit (Purchases)</p>
              <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">{formatINRDecimal(gst.summary.inputTax)}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Net GST Liability</p>
              <p className="font-mono text-xl font-bold text-[#8F6824] dark:text-[#E8C882] mt-1">{formatINRDecimal(gst.summary.netGstPayable)}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex items-center justify-center">
              <ExportToolbar
                compact
                onPrint={() => {
                  const rep = buildActiveAccountingReport();
                  if (rep) setReportModal(rep);
                }}
                onPdf={() => {
                  const rep = buildActiveAccountingReport();
                  if (rep) downloadReportPdf(rep);
                }}
                onExcel={handleExportAccountingExcel}
                onCsv={() =>
                  downloadCsv(
                    'jewelflow-gst-sales-register',
                    ['Invoice No', 'Date', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total GST', 'Total'],
                    gst.salesRegister.map((r: any) => [
                      r.invoice_no,
                      r.invoice_date,
                      r.customer_name,
                      r.customer_gstin || 'URD',
                      r.taxable_amount,
                      r.cgst_amount,
                      r.sgst_amount,
                      r.igst_amount,
                      r.gst_amount,
                      r.total_amount,
                    ])
                  )
                }
              />
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">HSN Tax Summary (GSTR-1 Ready)</div>
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-2.5">HSN Code</th>
                  <th className="text-right px-4 py-2.5">Items Billed</th>
                  <th className="text-right px-4 py-2.5">Net Weight</th>
                  <th className="text-right px-4 py-2.5">Taxable Value</th>
                  <th className="text-right px-4 py-2.5">Total GST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {gst.hsnSummary.map((h: any) => (
                  <tr key={h.hsn_code}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{h.hsn_code}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{h.qty}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{Number(h.total_weight).toFixed(3)} g</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(h.taxable_value)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINRDecimal(h.gst_amount)}</td>
                  </tr>
                ))}
                {gst.hsnSummary.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                      No HSN tax records found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Output Sales GST Register</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-3 py-2">Invoice</th>
                    <th className="text-left px-3 py-2">Customer</th>
                    <th className="text-right px-3 py-2">Taxable</th>
                    <th className="text-right px-3 py-2">GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {gst.salesRegister.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-mono">{s.invoice_no}</td>
                      <td className="px-3 py-2">{s.customer_name}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatINRDecimal(s.taxable_amount)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">{formatINRDecimal(s.gst_amount)}</td>
                    </tr>
                  ))}
                  {gst.salesRegister.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                        No sales GST entries recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Input Purchase ITC Register</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-3 py-2">Purchase #</th>
                    <th className="text-left px-3 py-2">Supplier</th>
                    <th className="text-right px-3 py-2">Taxable</th>
                    <th className="text-right px-3 py-2">ITC GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {gst.purchaseRegister.map((p: any) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-mono">{p.purchase_no}</td>
                      <td className="px-3 py-2">{p.supplier_name}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatINRDecimal(p.taxable_amount)}</td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-700 dark:text-emerald-400 font-semibold">{formatINRDecimal(p.gst_amount)}</td>
                    </tr>
                  ))}
                  {gst.purchaseRegister.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                        No purchase ITC entries recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* COMPREHENSIVE ERP PROFIT & OPERATIONAL REPORTS */}
      {tab === 'profit' && analytics && (
        <div className="space-y-6">
          <div className="flex justify-end no-print">
            <ExportToolbar
              compact
              onPrint={() => {
                const rep = buildActiveAccountingReport();
                if (rep) setReportModal(rep);
              }}
              onPdf={() => {
                const rep = buildActiveAccountingReport();
                if (rep) downloadReportPdf(rep);
              }}
              onExcel={handleExportAccountingExcel}
              onCsv={() =>
                downloadCsv(
                  'jewelflow-ornament-profit-report',
                  ['Invoice', 'Code', 'Ornament', 'Cost Price', 'Taxable Sale', 'Gross Profit'],
                  analytics.byOrnament.map((o: any) => [
                    o.invoice_no,
                    o.ornament_code,
                    o.ornament_name,
                    o.cost_price,
                    o.selling_price,
                    o.gross_profit,
                  ])
                )
              }
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Ornament-Level Gross Profit</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Ornament / Invoice</th>
                    <th className="text-right px-4 py-2.5">Cost</th>
                    <th className="text-right px-4 py-2.5">Taxable Sale</th>
                    <th className="text-right px-4 py-2.5">Gross Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {analytics.byOrnament.map((o: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold">{o.ornament_name}</div>
                        <div className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                          {o.invoice_no} · {o.ornament_code}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(o.cost_price)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(o.selling_price)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatINRDecimal(o.gross_profit)}
                      </td>
                    </tr>
                  ))}
                  {analytics.byOrnament.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                        No ornament sales recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Category Profitability & Salesperson KPIs</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Category</th>
                    <th className="text-right px-4 py-2.5">Pieces</th>
                    <th className="text-right px-4 py-2.5">Revenue</th>
                    <th className="text-right px-4 py-2.5">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {(analytics.byCategory || []).map((c: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-semibold">{c.category_name}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{c.pieces_sold}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(c.revenue)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatINRDecimal(c.gross_profit)}</td>
                    </tr>
                  ))}
                  {(analytics.byCategory || []).length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-5 text-center text-[#686259] dark:text-[#A39B8F]">
                        No category sales recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="px-5 py-2.5 bg-[#FAF8F4] dark:bg-[#1C2029] border-y border-[#E6E0D4] dark:border-[#282C38] font-semibold text-xs">Salesperson Performance</div>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {analytics.bySalesperson.map((e: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-semibold">{e.employee_name}</td>
                      <td className="px-4 py-2 text-right font-mono">{e.bills} bills</td>
                      <td className="px-4 py-2 text-right font-mono">{formatINRDecimal(e.sales_total)}</td>
                      <td className="px-4 py-2 text-right font-mono text-[#686259] dark:text-[#A39B8F]">Avg {formatINRDecimal(e.avg_bill)}</td>
                    </tr>
                  ))}
                  {analytics.bySalesperson.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-5 text-center text-[#686259] dark:text-[#A39B8F]">
                        No salesperson billing activity yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Customer Outstanding & Profitability</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Customer</th>
                    <th className="text-right px-4 py-2.5">Purchases</th>
                    <th className="text-right px-4 py-2.5">Due</th>
                    <th className="text-right px-4 py-2.5">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {(analytics.customerProfitability || []).map((c: any) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-medium">{c.full_name}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(c.total_purchases)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-red-700 dark:text-red-400">{formatINRDecimal(c.outstanding_balance)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400 font-semibold">{formatINRDecimal(c.gross_profit)}</td>
                    </tr>
                  ))}
                  {(analytics.customerProfitability || []).length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                        No customer records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Supplier Purchases, Expenses & Karigar Summary</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2">Supplier</th>
                    <th className="text-right px-4 py-2">Orders</th>
                    <th className="text-right px-4 py-2">Purchased</th>
                    <th className="text-right px-4 py-2">Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {(analytics.purchaseBySupplier || []).map((s: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-medium">{s.supplier_name}</td>
                      <td className="px-4 py-2 text-right font-mono">{s.orders}</td>
                      <td className="px-4 py-2 text-right font-mono">{formatINRDecimal(s.total_amount)}</td>
                      <td className="px-4 py-2 text-right font-mono text-amber-700 dark:text-amber-400">{formatINRDecimal(s.payable_balance)}</td>
                    </tr>
                  ))}
                  {(analytics.purchaseBySupplier || []).length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-5 text-center text-[#686259] dark:text-[#A39B8F]">
                        No supplier purchase records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="px-5 py-2 bg-[#FAF8F4] dark:bg-[#1C2029] border-y border-[#E6E0D4] dark:border-[#282C38] font-semibold text-xs">
                Expenses by Category & Karigar Melting Summary
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  {(analytics.expensesByCategory || []).map((e: any, i: number) => (
                    <div key={i} className="flex justify-between">
                      <span>{e.category_name} ({e.entries})</span>
                      <span className="font-mono font-semibold">{formatINRDecimal(e.total_amount)}</span>
                    </div>
                  ))}
                  {(analytics.expensesByCategory || []).length === 0 && (
                    <p className="text-[#686259] dark:text-[#A39B8F]">No expenses recorded.</p>
                  )}
                </div>
                <div className="space-y-1">
                  {(analytics.karigarSummary || []).map((k: any, i: number) => (
                    <div key={i} className="flex justify-between">
                      <span>{k.name} ({k.total_jobs} jobs)</span>
                      <span className="font-mono text-amber-700 dark:text-amber-400">
                        {k.metal_outstanding_gm}g · Loss {k.total_excess_loss_gm}g
                      </span>
                    </div>
                  ))}
                  {(analytics.karigarSummary || []).length === 0 && (
                    <p className="text-[#686259] dark:text-[#A39B8F]">No karigar records found.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CUSTOMER SAVING SCHEMES & NON-STOCK ORDERS REPORT */}
          {schemesReport && (
            <div className="space-y-4 pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                    Customer Saving Schemes &amp; Non-Stock Made-to-Order Report
                  </h3>
                  <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
                    Monthly scheme collections, customer-wise saving balances, and non-stock / made-to-order item pipeline.
                  </p>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={schemeMonth}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchemeMonth(val);
                      loadSchemesReport(val, schemeYear).catch(() => {});
                    }}
                    className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5"
                  >
                    <option value="">All Months</option>
                    {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, idx) => (
                      <option key={m} value={String(idx + 1)}>{m}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Year"
                    value={schemeYear}
                    onChange={(e) => setSchemeYear(e.target.value)}
                    className="w-24 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-1.5 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => loadSchemesReport(schemeMonth, schemeYear)}
                    className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
                  >
                    Filter Scheme Period
                  </button>
                  <ExportToolbar
                    compact
                    onPrint={() => {
                      const rep = buildSchemesBalancesReport();
                      if (rep) setReportModal(rep);
                    }}
                    onPdf={() => {
                      const rep = buildSchemesBalancesReport();
                      if (rep) downloadReportPdf(rep);
                    }}
                    onExcel={() => {
                      const rep = buildSchemesBalancesReport();
                      if (!rep) return;
                      downloadReportExcel(rep.filename, [
                        {
                          name: 'Customer Saving Balances',
                          title: rep.title,
                          subtitle: rep.filtersSummary,
                          columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                          rows: rep.rows,
                        },
                        {
                          name: 'Non-Stock Sales',
                          title: 'Non-Stock / Made-to-Order Sales',
                          columns: [
                            { key: 'invoice_no', header: 'Invoice #' },
                            { key: 'customer_name', header: 'Customer' },
                            { key: 'item_name', header: 'Item Name' },
                            { key: 'category_name', header: 'Category' },
                            { key: 'hsn_code', header: 'HSN Code' },
                            { key: 'metal_name', header: 'Metal' },
                            { key: 'purity_name', header: 'Purity' },
                            { key: 'size', header: 'Size' },
                            { key: 'gross_weight', header: 'Gross Wt (g)', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'net_weight', header: 'Net Wt (g)', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'quantity', header: 'Qty', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'locked_rate_per_gm', header: 'Metal Rate', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'metal_amount', header: 'Metal Amt', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'making_per_gm', header: 'Making/g (₹/g)', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'making_charge', header: 'Total Making', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'hallmark_charge', header: 'Hallmark', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'stone_value', header: 'Stone Chg', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'other_charges', header: 'Extra Chg', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'gst_rate', header: 'GST %', align: 'right', format: (v) => Number(v ?? 3) },
                            { key: 'gst_amount', header: 'GST Amt', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'discount_amount', header: 'Discount', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'line_total', header: 'Final Amount', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'order_status', header: 'Status' },
                            { key: 'remarks', header: 'Remarks' },
                          ],
                          rows: schemesReport.nonStockItemSales || [],
                        },
                      ]);
                    }}
                    onCsv={() =>
                      downloadCsv(
                        'jewelflow-customer-savings-balances',
                        ['Code', 'Customer', 'Mobile', 'Accounts', 'Deposited', 'Adjusted', 'Reversed', 'Available Balance'],
                        (schemesReport.customerWiseSavingBalances || []).map((c: any) => [
                          c.customer_code,
                          c.customer_name,
                          c.customer_mobile,
                          c.account_count,
                          c.total_deposited,
                          c.total_adjusted,
                          c.total_reversed,
                          c.available_balance,
                        ])
                      )
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Scheme Collected</p>
                  <p className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                    {formatINRDecimal(schemesReport.summary?.totalCollected || 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Adjusted in POS Bills</p>
                  <p className="font-mono text-base font-bold mt-1">{formatINRDecimal(schemesReport.summary?.totalAdjusted || 0)}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Reversed / Restored</p>
                  <p className="font-mono text-base font-bold text-amber-700 dark:text-amber-400 mt-1">
                    {formatINRDecimal(schemesReport.summary?.totalReversed || 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Outstanding Scheme Liability</p>
                  <p className="font-mono text-base font-bold text-[#8F6824] dark:text-[#E8C882] mt-1">
                    {formatINRDecimal(schemesReport.summary?.outstandingSavingBalances || 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                    Non-Stock Sales ({schemesReport.summary?.nonStockItemsCount || 0} items)
                  </p>
                  <p className="font-mono text-base font-bold mt-1">{formatINRDecimal(schemesReport.summary?.nonStockSalesTotal || 0)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
                    Monthly Customer Deposits &amp; Adjustments
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                      <tr>
                        <th className="text-left px-4 py-2">Month</th>
                        <th className="text-right px-4 py-2">Deposits</th>
                        <th className="text-right px-4 py-2">Collected</th>
                        <th className="text-right px-4 py-2">Adjusted</th>
                        <th className="text-right px-4 py-2">Reversed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {(schemesReport.monthlyCustomerDeposits || []).map((m: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-4 py-2 font-mono font-semibold">
                            {String(m.deposit_month).padStart(2, '0')}/{m.deposit_year}
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{m.deposit_count}</td>
                          <td className="px-4 py-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                            {formatINR(m.collected_amount)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{formatINR(m.adjusted_amount)}</td>
                          <td className="px-4 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                            {formatINR(Number(m.invoice_reversed_amount || 0) + Number(m.manual_reversed_amount || 0))}
                          </td>
                        </tr>
                      ))}
                      {(schemesReport.monthlyCustomerDeposits || []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-5 text-center text-[#686259]">No scheme transactions for filter.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
                    Customer-Wise Saving Balances
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                      <tr>
                        <th className="text-left px-4 py-2">Customer</th>
                        <th className="text-right px-4 py-2">Deposited</th>
                        <th className="text-right px-4 py-2">Adjusted</th>
                        <th className="text-right px-4 py-2">Available</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {(schemesReport.customerWiseSavingBalances || []).map((c: any) => (
                        <tr key={c.customer_id}>
                          <td className="px-4 py-2">
                            <div className="font-semibold">{c.customer_name}</div>
                            <div className="font-mono text-[10px] text-[#686259]">
                              {c.customer_code} · {c.account_count} acc
                            </div>
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{formatINR(c.total_deposited)}</td>
                          <td className="px-4 py-2 text-right font-mono">{formatINR(c.total_adjusted)}</td>
                          <td className="px-4 py-2 text-right font-mono font-bold text-[#8F6824] dark:text-[#E8C882]">
                            {formatINR(c.available_balance)}
                          </td>
                        </tr>
                      ))}
                      {(schemesReport.customerWiseSavingBalances || []).length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-5 text-center text-[#686259]">No customer saving balances found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
                    Made-to-Order Status Breakdown
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                      <tr>
                        <th className="text-left px-4 py-2">Supply Status</th>
                        <th className="text-right px-4 py-2">Orders</th>
                        <th className="text-right px-4 py-2">Total Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {(schemesReport.madeToOrderByStatus || []).map((s: any) => (
                        <tr key={s.status}>
                          <td className="px-4 py-2 font-semibold">{s.status}</td>
                          <td className="px-4 py-2 text-right font-mono">{s.order_count}</td>
                          <td className="px-4 py-2 text-right font-mono font-semibold">{formatINR(s.total_amount)}</td>
                        </tr>
                      ))}
                      {(schemesReport.madeToOrderByStatus || []).length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-4 py-5 text-center text-[#686259]">No non-stock orders found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
                    Non-Stock Item Sales Register
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                      <tr>
                        <th className="text-left px-3 py-2">Invoice / Item</th>
                        <th className="text-left px-3 py-2">Metal / HSN / Size</th>
                        <th className="text-right px-3 py-2">Gross / Net / Qty</th>
                        <th className="text-right px-3 py-2">Rate / Metal Amt</th>
                        <th className="text-right px-3 py-2">Making / Charges</th>
                        <th className="text-right px-3 py-2">GST / Disc</th>
                        <th className="text-left px-3 py-2">Status &amp; Remarks</th>
                        <th className="text-right px-3 py-2">Final Amt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {(schemesReport.nonStockItemSales || []).map((ns: any) => (
                        <tr key={ns.id}>
                          <td className="px-3 py-2">
                            <div className="font-semibold">{ns.item_name}</div>
                            <div className="font-mono text-[10px] text-[#686259]">
                              {ns.invoice_no} · {ns.customer_name}
                            </div>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div>
                              {ns.category_name || 'Custom'} · {ns.metal_name} {ns.purity_name}
                            </div>
                            <div className="font-mono text-[10px] text-[#686259]">
                              HSN {ns.hsn_code || '7113'}
                              {ns.size ? ` · Size ${ns.size}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                            <div>
                              Gr {Number(ns.gross_weight || ns.net_weight || 0).toFixed(3)}g · Net {Number(ns.net_weight || 0).toFixed(3)}g
                            </div>
                            <div className="text-[10px] text-[#686259]">Qty {ns.quantity || 1}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                            <div>₹{Number(ns.locked_rate_per_gm || 0).toFixed(2)}/g</div>
                            <div className="text-[10px] text-[#686259]">{formatINR(ns.metal_amount || ns.metal_value || 0)}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                            <div>
                              Mk {formatINR(ns.making_charge || 0)}
                              {Number(ns.making_per_gm || 0) > 0 ? ` (₹${Number(ns.making_per_gm).toFixed(2)}/g)` : ''}
                            </div>
                            <div className="text-[10px] text-[#686259]">
                              HM {formatINR(ns.hallmark_charge || 0)} · Stn {formatINR(ns.stone_value || 0)} · Ext {formatINR(ns.other_charges || 0)}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                            <div>
                              {formatINR(ns.gst_amount || 0)} ({Number(ns.gst_rate ?? 3)}%)
                            </div>
                            {Number(ns.discount_amount || 0) > 0 && (
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                                Disc -{formatINR(ns.discount_amount)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 max-w-[180px]">
                            <div className="font-semibold">{ns.order_status}</div>
                            {ns.remarks && (
                              <div className="text-[10px] text-[#686259] truncate" title={ns.remarks}>
                                {ns.remarks}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap">
                            {formatINR(ns.line_total)}
                          </td>
                        </tr>
                      ))}
                      {(schemesReport.nonStockItemSales || []).length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-5 text-center text-[#686259]">No non-stock item sales recorded.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* APPROVALS */}
      {tab === 'approvals' && (
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
          {approvals.length === 0 && (
            <div className="p-8 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
              No pending or historical approval requests found.
            </div>
          )}
          {approvals.map((ap) => (
            <div key={ap.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-sm text-[#1C1917] dark:text-[#F3EFE6] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#B68938]" />
                  {ap.request_title}
                </p>
                <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                  {ap.module} · Requested by {ap.requested_by} · Status: <strong>{ap.status}</strong>
                </p>
              </div>
              {ap.status === 'Pending' && can('approve') && (
                <div className="flex gap-2">
                  <button
                    onClick={() => decideApproval(ap.id, 'Approved')}
                    className="flex items-center gap-1 rounded-lg bg-emerald-700 text-white px-3.5 py-2 font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    onClick={() => decideApproval(ap.id, 'Rejected')}
                    className="flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 px-3.5 py-2 font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* IMMUTABLE AUDIT TRAIL */}
      {tab === 'audit' && (
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
              <tr>
                <th className="text-left px-4 py-3">Timestamp</th>
                <th className="text-left px-4 py-3">User</th>
                <th className="text-left px-4 py-3">Module / Action</th>
                <th className="text-left px-4 py-3">Reference</th>
                <th className="text-left px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#686259] dark:text-[#A39B8F]">
                    No audit trail entries recorded yet.
                  </td>
                </tr>
              )}
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">{log.created_at}</td>
                  <td className="px-4 py-3 font-medium">{log.user_name}</td>
                  <td className="px-4 py-3">
                    {log.module} · <span className="font-mono font-semibold">{log.action}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#8F6824] dark:text-[#E8C882]">
                    {log.reference_type} {log.reference_id}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#686259] dark:text-[#A39B8F] max-w-xs truncate">
                    {log.new_value_json || log.old_value_json || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* AI ASSISTANT & CHANNELS */}
      {tab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B68938]" />
              Authorized AI Jewellery Analyst
            </h2>
            <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
              Queries controlled, read-only ERP report aggregates (never executes raw SQL). Ask about sales, top categories, receivables, or branch performance.
            </p>
            <form onSubmit={askAI} className="flex gap-2">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="e.g. Which categories are selling best and who has overdue balances?"
                className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {aiLoading ? 'Analyzing...' : 'Ask'}
              </button>
            </form>

            {aiResponse && (
              <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-4 text-xs leading-relaxed space-y-2">
                {aiResponse.error ? (
                  <p className="text-red-700 dark:text-red-400">{aiResponse.error}</p>
                ) : !aiResponse.configured ? (
                  <p className="text-amber-800 dark:text-amber-400">{aiResponse.message}</p>
                ) : (
                  <>
                    {aiResponse.modelUsed && (
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#686259] dark:text-[#A39B8F]">
                        <span>Verified ERP Snapshot Analysis</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900">
                          {aiResponse.modelUsed}
                        </span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap text-[#1C1917] dark:text-[#F3EFE6]">{aiResponse.answer}</p>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-3">
            <h2 className="text-sm font-semibold">External Messaging & Gateway Readiness</h2>
            {integrations.map((ch) => (
              <div key={ch.id} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-3 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{ch.name}</span>
                  <span className={ch.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    {ch.configured ? 'Connected' : 'Not Connected'}
                  </span>
                </div>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-1">
                  Required env: <span className="font-mono">{ch.requiredVars.join(', ')}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACCOUNT LEDGER / CASH BOOK / BANK BOOK DRILL-DOWN MODAL */}
      {ledgerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#8F6824] dark:text-[#E8C882] font-semibold font-mono">
                  {ledgerModal.account.code} · {ledgerModal.account.account_group}
                </p>
                <h3 className="font-display text-2xl font-semibold">{ledgerModal.account.name} — Ledger</h3>
              </div>
              <div className="flex items-center gap-2">
                <ExportToolbar
                  compact
                  onPrint={() => {
                    const slip = buildAccountLedgerSlip();
                    if (slip) setSlipModal(slip);
                  }}
                  onPdf={() => {
                    const slip = buildAccountLedgerSlip();
                    if (slip) downloadSlipPdf(slip);
                  }}
                  onExcel={() => {
                    const slip = buildAccountLedgerSlip();
                    if (!slip) return;
                    downloadReportExcel(slip.filename || 'Account_Ledger', [
                      {
                        name: 'Account Ledger',
                        title: `${ledgerModal.account.code} - ${ledgerModal.account.name}`,
                        columns: slip.excelColumns || [],
                        rows: slip.rows || [],
                      },
                    ]);
                  }}
                  onCsv={() => {
                    downloadCsv(
                      `Account_Ledger_${ledgerModal.account.code}`,
                      ['Date', 'Voucher #', 'Narration', 'Debit', 'Credit', 'Balance'],
                      (ledgerModal.entries || []).map((e: any) => [e.entry_date, e.voucher_no, e.narration, e.debit || 0, e.credit || 0, e.runningBalance || 0])
                    );
                  }}
                />
                <button onClick={() => setLedgerModal(null)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="px-6 py-3 bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] grid grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[#686259] dark:text-[#A39B8F]">Opening</span>
                <p className="font-mono font-semibold">{formatINR(ledgerModal.openingBalance)}</p>
              </div>
              <div>
                <span className="text-[#686259] dark:text-[#A39B8F]">Total Debit</span>
                <p className="font-mono font-semibold">{formatINR(ledgerModal.totalDebit)}</p>
              </div>
              <div>
                <span className="text-[#686259] dark:text-[#A39B8F]">Total Credit</span>
                <p className="font-mono font-semibold">{formatINR(ledgerModal.totalCredit)}</p>
              </div>
              <div>
                <span className="text-[#686259] dark:text-[#A39B8F]">Closing Balance</span>
                <p className="font-mono font-bold text-[#8F6824] dark:text-[#E8C882]">{formatINR(ledgerModal.closingBalance)}</p>
              </div>
            </div>
            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F] sticky top-0">
                  <tr>
                    <th className="text-left px-4 py-2.5">Date</th>
                    <th className="text-left px-4 py-2.5">Voucher</th>
                    <th className="text-left px-4 py-2.5">Narration</th>
                    <th className="text-right px-4 py-2.5">Debit</th>
                    <th className="text-right px-4 py-2.5">Credit</th>
                    <th className="text-right px-4 py-2.5">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {ledgerModal.entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#686259] dark:text-[#A39B8F]">
                        No transactions posted for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    ledgerModal.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(e.entry_date)}</td>
                        <td className="px-4 py-2.5 font-mono text-[#8F6824] dark:text-[#E8C882]">{e.voucher_no}</td>
                        <td className="px-4 py-2.5">{e.narration}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {e.debit > 0 ? formatINR(e.debit) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {e.credit > 0 ? formatINR(e.credit) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                          {formatINR(e.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {reportModal && <PrintableReportModal report={reportModal} onClose={() => setReportModal(null)} />}
      {slipModal && <PrintableSlipModal slip={slipModal} onClose={() => setSlipModal(null)} />}
    </div>
  );
}
