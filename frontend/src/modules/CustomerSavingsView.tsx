import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileText,
  IndianRupee,
  PiggyBank,
  Plus,
  Printer,
  RotateCcw,
  Search,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { apiFetch, formatDate, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import PrintableSavingReceiptModal, { PrintableReceiptPayload } from '../components/PrintableSavingReceiptModal';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { downloadReportPdf, downloadSavingStatementPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';
import SavingsJewelleryOrdersTab from '../components/SavingsJewelleryOrdersTab';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CustomerSavingsView() {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [tab, setTab] = useState<'accounts' | 'orders' | 'statement'>('accounts');

  const [customers, setCustomers] = useState<Array<Record<string, any>>>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, any>>>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [accountDetail, setAccountDetail] = useState<{
    company?: Record<string, any>;
    account: Record<string, any>;
    transactions: Array<Record<string, any>>;
    monthSummary: Array<Record<string, any>>;
  } | null>(null);

  // Create New Saving Account Form
  const [showNewAcc, setShowNewAcc] = useState(false);
  const [custMode, setCustMode] = useState<'existing' | 'new'>('existing');
  const [newCustId, setNewCustId] = useState('');
  const [qcName, setQcName] = useState('');
  const [qcMobile, setQcMobile] = useState('');
  const [qcCity, setQcCity] = useState('Jamnagar');
  const [schemeName, setSchemeName] = useState('Swarna Monthly Jewellery Saving Scheme');
  const [targetMonthly, setTargetMonthly] = useState('5000');
  const [durationMonths, setDurationMonths] = useState('11');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [accNotes, setAccNotes] = useState('');
  const [creatingAcc, setCreatingAcc] = useState(false);

  // Record Deposit Form (Flexible partial / multiple / any amount)
  const now = new Date();
  const [depAmount, setDepAmount] = useState('5000');
  const [depMode, setDepMode] = useState('UPI');
  const [depDate, setDepDate] = useState(now.toISOString().slice(0, 10));
  const [depTime, setDepTime] = useState(now.toTimeString().slice(0, 5));
  const [depMonth, setDepMonth] = useState(String(now.getMonth() + 1));
  const [depYear, setDepYear] = useState(String(now.getFullYear()));
  const [depRef, setDepRef] = useState('');
  const [depRemarks, setDepRemarks] = useState('');
  const [submittingDeposit, setSubmittingDeposit] = useState(false);
  const idempotencyKeyRef = useRef<string>(createUuid());

  // Reversal & Receipt Preview Modals
  const [receiptModal, setReceiptModal] = useState<PrintableReceiptPayload | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Record<string, any> | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  // Withdrawal / Manual Adjustment Modal
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [wdAmount, setWdAmount] = useState('');
  const [wdMode, setWdMode] = useState('Cash');
  const [wdDate, setWdDate] = useState(now.toISOString().slice(0, 10));
  const [wdRef, setWdRef] = useState('');
  const [wdRemarks, setWdRemarks] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const withdrawIdemRef = useRef<string>(createUuid());

  // Statement Filters & Data
  const [stmtCustomerId, setStmtCustomerId] = useState('');
  const [stmtAccountId, setStmtAccountId] = useState('');
  const [stmtDateFrom, setStmtDateFrom] = useState('');
  const [stmtDateTo, setStmtDateTo] = useState('');
  const [stmtMonth, setStmtMonth] = useState('');
  const [stmtYear, setStmtYear] = useState('');
  const [statementData, setStatementData] = useState<any | null>(null);
  const [loadingStmt, setLoadingStmt] = useState(false);
  const [reportModal, setReportModal] = useState<PrintableReportPayload | null>(null);

  const loadAccounts = async (keepSelection = true) => {
    const p = new URLSearchParams();
    if (selectedBranchId) p.set('branchId', String(selectedBranchId));
    if (searchText.trim()) p.set('search', searchText.trim());
    const [custRes, accRes] = await Promise.all([
      apiFetch<{ customers: Array<Record<string, any>> }>('/api/crm/customers'),
      apiFetch<{ accounts: Array<Record<string, any>> }>(`/api/savings/accounts${p.toString() ? `?${p.toString()}` : ''}`),
    ]);
    const custList = custRes.customers || [];
    const accList = accRes.accounts || [];
    setCustomers(custList);
    setAccounts(accList);
    if (!newCustId && custList.length) setNewCustId(String(custList[0].id));
    if (!stmtCustomerId && custList.length) setStmtCustomerId(String(custList[0].id));

    if (accList.length) {
      const targetId = keepSelection && selectedAccountId && accList.some((a) => a.id === selectedAccountId)
        ? selectedAccountId
        : accList[0].id;
      setSelectedAccountId(targetId);
    } else {
      setSelectedAccountId(null);
      setAccountDetail(null);
    }
  };

  const loadAccountDetail = async (id: number) => {
    const res = await apiFetch<NonNullable<typeof accountDetail>>(`/api/savings/accounts/${id}`);
    setAccountDetail(res);
    if (res.account?.target_monthly_amount && Number(res.account.target_monthly_amount) > 0) {
      setDepAmount(String(res.account.target_monthly_amount));
    }
  };

  const loadStatement = async (overrideCustId?: string) => {
    const cid = overrideCustId ?? stmtCustomerId;
    if (!cid) return;
    setLoadingStmt(true);
    try {
      const p = new URLSearchParams();
      if (stmtAccountId) p.set('accountId', stmtAccountId);
      if (stmtDateFrom) p.set('dateFrom', stmtDateFrom);
      if (stmtDateTo) p.set('dateTo', stmtDateTo);
      if (stmtMonth) p.set('month', stmtMonth);
      if (stmtYear) p.set('year', stmtYear);
      const qs = p.toString();
      const res = await apiFetch<any>(`/api/savings/customers/${cid}/statement${qs ? `?${qs}` : ''}`);
      setStatementData(res);
    } catch (err) {
      notify('error', 'Statement Error', err instanceof Error ? err.message : 'Unable to load statement');
    } finally {
      setLoadingStmt(false);
    }
  };

  useEffect(() => {
    loadAccounts(true).catch((e) => notify('error', 'Savings Load Error', e.message));
  }, [selectedBranchId]);

  useEffect(() => {
    if (selectedAccountId) {
      loadAccountDetail(selectedAccountId).catch((e) => notify('error', 'Account Detail Error', e.message));
    }
  }, [selectedAccountId]);

  useEffect(() => {
    if (tab === 'statement' && stmtCustomerId) {
      loadStatement(stmtCustomerId);
    }
  }, [tab, stmtCustomerId]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAcc(true);
    try {
      const payload: Record<string, any> = {
        branchId: selectedBranchId ? Number(selectedBranchId) : 1,
        schemeName: schemeName.trim(),
        targetMonthlyAmount: Number(targetMonthly || 0),
        durationMonths: Number(durationMonths || 11),
        startDate,
        notes: accNotes,
      };
      if (custMode === 'existing') {
        if (!newCustId) throw new Error('Please select a customer');
        payload.customerId = Number(newCustId);
      } else {
        if (!qcName.trim() || !qcMobile.trim()) throw new Error('Customer name and mobile are required');
        payload.newCustomer = { fullName: qcName.trim(), mobile: qcMobile.trim(), city: qcCity.trim() || 'Jamnagar' };
      }
      const res = await apiFetch<{ account: Record<string, any> }>('/api/savings/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      notify('success', 'Saving Account Created', `${res.account.account_no} opened for ${res.account.customer_name}.`);
      setShowNewAcc(false);
      setQcName('');
      setQcMobile('');
      setAccNotes('');
      await loadAccounts(false);
      setSelectedAccountId(res.account.id);
    } catch (err) {
      notify('error', 'Create Failed', err instanceof Error ? err.message : 'Unable to create saving account');
    } finally {
      setCreatingAcc(false);
    }
  };

  const handleRecordDeposit = async (e: React.FormEvent, openReceiptAfter = false) => {
    e.preventDefault();
    if (!selectedAccountId || submittingDeposit) return;
    const amt = Number(depAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('error', 'Invalid Amount', 'Enter a positive saving deposit amount.');
      return;
    }

    setSubmittingDeposit(true);
    try {
      const res = await apiFetch<{
        deduplicated?: boolean;
        account: Record<string, any>;
        transaction: Record<string, any>;
        receipt: PrintableReceiptPayload;
      }>(`/api/savings/accounts/${selectedAccountId}/deposits`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          paymentMode: depMode,
          paymentDate: depDate,
          paymentTime: depTime.length === 5 ? `${depTime}:00` : depTime,
          depositMonth: Number(depMonth),
          depositYear: Number(depYear),
          referenceNo: depRef.trim(),
          remarks: depRemarks.trim(),
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });

      idempotencyKeyRef.current = createUuid();
      setDepRef('');
      setDepRemarks('');
      notify(
        'success',
        res.deduplicated ? 'Duplicate Prevented' : 'Monthly Deposit Recorded',
        `${res.transaction?.receipt_no || ''} · Available balance: ${formatINRDecimal(res.account.available_balance)}`
      );
      await Promise.all([loadAccounts(true), loadAccountDetail(selectedAccountId)]);
      if (openReceiptAfter && res.receipt) {
        setReceiptModal(res.receipt);
      }
    } catch (err) {
      notify('error', 'Deposit Failed', err instanceof Error ? err.message : 'Unable to record deposit');
    } finally {
      setSubmittingDeposit(false);
    }
  };

  const handleOpenReceipt = async (receiptNo: string) => {
    try {
      const res = await apiFetch<PrintableReceiptPayload>(`/api/savings/receipts/${encodeURIComponent(receiptNo)}`);
      setReceiptModal(res);
    } catch (err) {
      notify('error', 'Receipt Error', err instanceof Error ? err.message : 'Unable to load receipt');
    }
  };

  const handleReverseTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setReversing(true);
    try {
      await apiFetch(`/api/savings/transactions/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason.trim() || 'Manager reversal of erroneous deposit' }),
      });
      notify('success', 'Immutable Reversal Posted', `Reversed ${reverseTarget.receipt_no || reverseTarget.txn_no}.`);
      setReverseTarget(null);
      setReverseReason('');
      if (selectedAccountId) {
        await Promise.all([loadAccounts(true), loadAccountDetail(selectedAccountId)]);
      }
    } catch (err) {
      notify('error', 'Reversal Failed', err instanceof Error ? err.message : 'Unable to reverse entry');
    } finally {
      setReversing(false);
    }
  };

  const handleRecordWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || withdrawing) return;
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('error', 'Invalid Amount', 'Enter a positive withdrawal / adjustment amount.');
      return;
    }
    setWithdrawing(true);
    try {
      const res = await apiFetch<{ deduplicated?: boolean; account: Record<string, any>; transaction: Record<string, any> }>(
        `/api/savings/accounts/${selectedAccountId}/withdrawals`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: amt,
            paymentMode: wdMode,
            paymentDate: wdDate,
            referenceNo: wdRef.trim(),
            remarks: wdRemarks.trim() || 'Manual savings withdrawal / adjustment',
            idempotencyKey: withdrawIdemRef.current,
          }),
        }
      );
      withdrawIdemRef.current = createUuid();
      notify(
        'success',
        res.deduplicated ? 'Duplicate Prevented' : 'Withdrawal / Adjustment Recorded',
        `${res.transaction?.receipt_no || ''} · Available balance: ${formatINRDecimal(res.account.available_balance)}`
      );
      setShowWithdrawModal(false);
      setWdAmount('');
      setWdRef('');
      setWdRemarks('');
      await Promise.all([loadAccounts(true), loadAccountDetail(selectedAccountId)]);
    } catch (err) {
      notify('error', 'Withdrawal Failed', err instanceof Error ? err.message : 'Unable to record withdrawal');
    } finally {
      setWithdrawing(false);
    }
  };

  const totalDepositedPool = accounts.reduce((s, a) => s + Number(a.total_deposited || 0), 0);
  const totalAdjustedPool = accounts.reduce((s, a) => s + Number(a.total_adjusted || 0), 0);
  const totalAvailablePool = accounts.reduce((s, a) => s + Number(a.available_balance || 0), 0);

  const branchLabel = selectedBranchId
    ? masters?.branches?.find((b) => String(b.id) === String(selectedBranchId))?.name || `Branch #${selectedBranchId}`
    : 'All Branches';

  const buildAccountsDirectoryReport = (): PrintableReportPayload => ({
    company: masters?.company || null,
    title: 'Customer Monthly Saving Scheme Accounts',
    subtitle: 'Active scheme enrollments, cumulative deposits, redemptions, and available balances',
    branchLabel,
    filtersSummary: searchText.trim() ? `Search: "${searchText.trim()}"` : 'All Saving Accounts',
    kpis: [
      { label: 'Active Accounts', value: String(accounts.length) },
      { label: 'Total Deposited', value: formatINRDecimal(totalDepositedPool) },
      { label: 'Total Adjusted', value: formatINRDecimal(totalAdjustedPool) },
      { label: 'Available Pool', value: formatINRDecimal(totalAvailablePool) },
    ],
    columns: [
      { key: 'account_no', header: 'Account #', widthWeight: 1.1 },
      { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
      { key: 'customer_mobile', header: 'Mobile', widthWeight: 1.0 },
      { key: 'scheme_name', header: 'Scheme Name', widthWeight: 1.6 },
      { key: 'target_monthly_amount', header: 'Target/mo', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      { key: 'total_deposited', header: 'Deposited', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      { key: 'total_adjusted', header: 'Adjusted', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      { key: 'available_balance', header: 'Available', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      { key: 'status', header: 'Status', widthWeight: 0.8 },
    ],
    rows: accounts,
    totalsRow: {
      account_no: 'TOTAL',
      customer_name: `${accounts.length} accounts`,
      total_deposited: Number(totalDepositedPool.toFixed(2)),
      total_adjusted: Number(totalAdjustedPool.toFixed(2)),
      available_balance: Number(totalAvailablePool.toFixed(2)),
    },
    filename: 'JewelFlow_Saving_Accounts_Directory',
  });

  const buildAccountLedgerReport = (): PrintableReportPayload | null => {
    if (!accountDetail) return null;
    const a = accountDetail.account;
    const txns = accountDetail.transactions || [];
    return {
      company: accountDetail.company || masters?.company || null,
      title: `Saving Account Ledger — ${a.account_no}`,
      subtitle: `${a.customer_name} (${a.customer_mobile || ''}) · ${a.scheme_name}`,
      branchLabel,
      kpis: [
        { label: 'Deposited', value: formatINRDecimal(a.total_deposited || 0) },
        { label: 'Adjusted', value: formatINRDecimal(a.total_adjusted || 0) },
        { label: 'Reversed', value: formatINRDecimal(a.total_reversed || 0) },
        { label: 'Available', value: formatINRDecimal(a.available_balance || 0) },
      ],
      columns: [
        { key: 'txn_date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
        { key: 'receipt_no', header: 'Receipt / Ref', widthWeight: 1.3, pdfFormat: (v, r) => String(v || r.txn_no || '—'), excelFormat: (v, r) => String(v || r.txn_no || '') },
        { key: 'period', header: 'Month/Year', widthWeight: 0.9, pdfFormat: (_, r) => `${MONTH_NAMES[(Number(r.deposit_month || 1) - 1) % 12]?.slice(0, 3)} ${r.deposit_year}`, excelFormat: (_, r) => `${r.deposit_month}/${r.deposit_year}` },
        { key: 'txn_type', header: 'Type', widthWeight: 0.9 },
        { key: 'payment_mode', header: 'Mode', widthWeight: 0.9 },
        { key: 'amount', header: 'Amount', align: 'right', widthWeight: 1.1, pdfFormat: (v, r) => `${r.txn_type === 'Adjustment' ? '-' : '+'}${formatINRDecimal(Number(v || 0))}`, excelFormat: (v) => Number(v || 0) },
        { key: 'balance_after', header: 'Balance After', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      ],
      rows: txns,
      filename: `Saving_Ledger_${a.account_no}`,
    };
  };

  const buildStatementReportPayload = (): PrintableReportPayload | null => {
    if (!statementData) return null;
    const cust = statementData.customer;
    const fParts = [
      stmtAccountId ? `Account #${stmtAccountId}` : 'All Saving Accounts',
      stmtDateFrom || stmtDateTo ? `Dates: ${stmtDateFrom || 'Start'} to ${stmtDateTo || 'Today'}` : null,
      stmtMonth ? `Month: ${MONTH_NAMES[(Number(stmtMonth) - 1) % 12]}` : null,
      stmtYear ? `Year: ${stmtYear}` : null,
    ].filter(Boolean);
    return {
      company: statementData.company || masters?.company || null,
      title: 'Customer Saving Scheme Statement',
      subtitle: `${cust.full_name} (${cust.customer_code}) · Mobile: ${cust.mobile || '—'}`,
      branchLabel,
      filtersSummary: fParts.join(' | '),
      kpis: [
        { label: 'Opening Balance', value: formatINRDecimal(statementData.openingBalance || 0) },
        { label: 'Period Deposited', value: formatINRDecimal(statementData.periodSummary?.deposited || 0) },
        { label: 'Period Adjusted', value: formatINRDecimal(statementData.periodSummary?.adjusted || 0) },
        { label: 'Current Available', value: formatINRDecimal(statementData.overallSummary?.currentAvailableBalance || 0) },
      ],
      columns: [
        { key: 'txn_date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
        { key: 'receipt_no', header: 'Receipt / Ref', widthWeight: 1.3, pdfFormat: (v, r) => String(v || r.txn_no || '—'), excelFormat: (v, r) => String(v || r.txn_no || '') },
        { key: 'account_no', header: 'Account', widthWeight: 1.1 },
        { key: 'txn_type', header: 'Type', widthWeight: 0.9 },
        { key: 'payment_mode', header: 'Mode / Remarks', widthWeight: 1.6, pdfFormat: (v, r) => `${v || ''} ${r.remarks ? `· ${r.remarks}` : ''}`, excelFormat: (v, r) => `${v || ''} ${r.remarks ? `· ${r.remarks}` : ''}` },
        { key: 'signed_amount', header: 'Signed Amount', align: 'right', widthWeight: 1.1, pdfFormat: (v) => `${Number(v || 0) >= 0 ? '+' : ''}${formatINRDecimal(Number(v || 0))}`, excelFormat: (v) => Number(v || 0) },
        { key: 'statement_running_balance', header: 'Running Bal', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      ],
      rows: statementData.transactions || [],
      totalsRow: {
        txn_date: 'CLOSING',
        receipt_no: `${(statementData.transactions || []).length} entries`,
        signed_amount: Number(statementData.periodSummary?.deposited || 0),
        statement_running_balance: Number(statementData.closingBalance || 0),
      },
      filename: `Saving_Statement_${cust.customer_code}`,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Customer Monthly Saving &amp; Advance Scheme
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
            Collect flexible monthly deposits, issue printable receipts, track running balances, and auto-adjust at POS billing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportToolbar
            compact
            onPrint={() => setReportModal(tab === 'statement' && statementData ? buildStatementReportPayload() : buildAccountsDirectoryReport())}
            onPdf={() => {
              if (tab === 'statement' && statementData) {
                downloadSavingStatementPdf(statementData);
              } else {
                downloadReportPdf(buildAccountsDirectoryReport());
              }
            }}
            onExcel={() => {
              if (tab === 'statement' && statementData) {
                const rep = buildStatementReportPayload()!;
                downloadReportExcel(rep.filename, [
                  {
                    name: 'Statement Entries',
                    title: `${rep.title} — ${rep.subtitle}`,
                    subtitle: rep.filtersSummary,
                    columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                    rows: rep.rows,
                    totalsRow: rep.totalsRow,
                  },
                  {
                    name: 'Month-Wise Summary',
                    title: 'Month-Wise Totals',
                    columns: [
                      { key: 'month', header: 'Month' },
                      { key: 'year', header: 'Year', align: 'right' },
                      { key: 'deposited', header: 'Deposited', align: 'right', format: (v) => Number(v || 0) },
                      { key: 'adjusted', header: 'Adjusted', align: 'right', format: (v) => Number(v || 0) },
                      { key: 'reversed', header: 'Reversed', align: 'right', format: (v) => Number(v || 0) },
                    ],
                    rows: statementData.monthWiseSummary || [],
                  },
                ]);
              } else {
                const rep = buildAccountsDirectoryReport();
                downloadReportExcel(rep.filename, [
                  {
                    name: 'Saving Accounts',
                    title: rep.title,
                    columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                    rows: rep.rows,
                    totalsRow: rep.totalsRow,
                  },
                ]);
              }
            }}
            onCsv={() => {
              const rep = tab === 'statement' && statementData ? buildStatementReportPayload()! : buildAccountsDirectoryReport();
              downloadCsv(
                rep.filename,
                rep.columns.map((c) => c.header),
                rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
              );
            }}
          />
          <div className="inline-flex rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-1">
            {([
              { id: 'accounts', label: 'Accounts & Deposits' },
              { id: 'orders', label: 'Jewellery Orders' },
              { id: 'statement', label: 'Account Statement' },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A]'
                    : 'text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowNewAcc(true)}
            className="flex items-center gap-1.5 rounded-xl bg-[#B68938] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Start Saving Scheme
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
            <span>Saving Accounts</span>
            <PiggyBank className="w-4 h-4 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1">{accounts.length}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
            <span>Total Collected</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">
            {formatINRDecimal(totalDepositedPool)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
            <span>Adjusted in Bills</span>
            <FileText className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1">{formatINRDecimal(totalAdjustedPool)}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
            <span>Redeemable Balance</span>
            <Wallet className="w-4 h-4 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1 text-[#8F6824] dark:text-[#E8C882]">
            {formatINRDecimal(totalAvailablePool)}
          </p>
        </div>
      </div>

      {/* ACCOUNTS & DEPOSITS TAB */}
      {tab === 'accounts' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Saving Accounts Directory */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#686259] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadAccounts(true);
                    }}
                    placeholder="Search account no, customer, mobile..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs"
                  />
                </div>
                <button
                  onClick={() => loadAccounts(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
                >
                  Filter
                </button>
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {accounts.length === 0 ? (
                  <p className="text-xs text-[#686259] dark:text-[#A39B8F] py-6 text-center">
                    No customer saving schemes found. Click "Start Saving Scheme" to open an account.
                  </p>
                ) : (
                  accounts.map((acc) => {
                    const active = selectedAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setSelectedAccountId(acc.id)}
                        className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                          active
                            ? 'border-[#B68938] bg-[#F5EFE2]/60 dark:bg-[#1C2029]'
                            : 'border-[#E6E0D4] dark:border-[#282C38] hover:border-[#B68938]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-sm text-[#1C1917] dark:text-[#F3EFE6]">{acc.customer_name}</p>
                            <p className="font-mono text-[11px] text-[#8F6824] dark:text-[#E8C882]">
                              {acc.account_no} · {acc.customer_mobile}
                            </p>
                            <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">{acc.scheme_name}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[10px] uppercase text-[#686259]">Available</p>
                            <p className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
                              {formatINRDecimal(acc.available_balance)}
                            </p>
                            <p className="text-[10px] text-[#686259]">
                              {acc.deposit_count || 0} deposits · Target {formatINRDecimal(acc.target_monthly_amount)}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right: Flexible Deposit Form & Ledger */}
          <div className="xl:col-span-7 space-y-5">
            {accountDetail ? (
              <>
                {/* Selected Account Header */}
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E6E0D4] dark:border-[#282C38]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F5EFE2] dark:bg-[#1C2029] text-[#8F6824] dark:text-[#E8C882] font-semibold">
                          {accountDetail.account.account_no}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                          {accountDetail.account.status}
                        </span>
                      </div>
                      <h2 className="font-display text-xl font-semibold mt-1">{accountDetail.account.customer_name}</h2>
                      <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
                        {accountDetail.account.scheme_name} · Mobile: {accountDetail.account.customer_mobile}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {can('approve') && Number(accountDetail.account.available_balance || 0) > 0 && accountDetail.account.status !== 'Closed' && (
                        <button
                          type="button"
                          onClick={() => {
                            withdrawIdemRef.current = createUuid();
                            setWdAmount('');
                            setWdMode('Cash');
                            setWdDate(new Date().toISOString().slice(0, 10));
                            setWdRef('');
                            setWdRemarks('');
                            setShowWithdrawModal(true);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/30"
                        >
                          <Wallet className="w-3.5 h-3.5" /> Withdraw / Adjust
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setStmtCustomerId(String(accountDetail.account.customer_id));
                          setStmtAccountId(String(accountDetail.account.id));
                          setTab('statement');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs font-semibold cursor-pointer hover:border-[#B68938]"
                      >
                        <FileText className="w-3.5 h-3.5" /> Full Statement
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs">
                    <div>
                      <span className="text-[#686259] block">Total Deposited</span>
                      <span className="font-mono font-bold text-sm">{formatINRDecimal(accountDetail.account.total_deposited)}</span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">Adjusted in POS</span>
                      <span className="font-mono font-bold text-sm">{formatINRDecimal(accountDetail.account.total_adjusted)}</span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">Manual Reversals</span>
                      <span className="font-mono font-bold text-sm">{formatINRDecimal(accountDetail.account.total_reversed)}</span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">Available Balance</span>
                      <span className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                        {formatINRDecimal(accountDetail.account.available_balance)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Flexible Deposit Form */}
                <form
                  onSubmit={(e) => handleRecordDeposit(e, false)}
                  className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Record Monthly / Advance Deposit</h3>
                    <span className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                      Supports variable amounts, partial payments &amp; multiple deposits/month
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-medium mb-1">Amount (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={depAmount}
                        onChange={(e) => setDepAmount(e.target.value)}
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Payment Mode</label>
                      <select
                        value={depMode}
                        onChange={(e) => setDepMode(e.target.value)}
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                      >
                        {['UPI', 'Cash', 'Card', 'Bank Transfer', 'NEFT', 'RTGS', 'Cheque'].map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Reference / UTR</label>
                      <input
                        value={depRef}
                        onChange={(e) => setDepRef(e.target.value)}
                        placeholder="Optional Ref #"
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Payment Date</label>
                      <input
                        type="date"
                        value={depDate}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDepDate(v);
                          if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
                            setDepYear(v.slice(0, 4));
                            setDepMonth(String(Number(v.slice(5, 7))));
                          }
                        }}
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Scheme Month &amp; Year</label>
                      <div className="flex gap-1.5">
                        <select
                          value={depMonth}
                          onChange={(e) => setDepMonth(e.target.value)}
                          className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5"
                        >
                          {MONTH_NAMES.map((m, idx) => (
                            <option key={m} value={idx + 1}>{m.slice(0, 3)}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="2020"
                          max="2099"
                          value={depYear}
                          onChange={(e) => setDepYear(e.target.value)}
                          className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Remarks</label>
                      <input
                        value={depRemarks}
                        onChange={(e) => setDepRemarks(e.target.value)}
                        placeholder="e.g., Month 1 installment"
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button
                      type="submit"
                      disabled={submittingDeposit}
                      className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingDeposit ? 'Saving...' : 'Record Deposit'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingDeposit}
                      onClick={(e) => handleRecordDeposit(e, true)}
                      className="flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Printer className="w-3.5 h-3.5" /> Record &amp; Print Receipt
                    </button>
                  </div>
                </form>

                {/* Transaction History Ledger */}
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                  <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Immutable Saving Ledger ({accountDetail.transactions.length} entries)</h3>
                    <ExportToolbar
                      compact
                      onPrint={() => {
                        const rep = buildAccountLedgerReport();
                        if (rep) setReportModal(rep);
                      }}
                      onPdf={() => {
                        const rep = buildAccountLedgerReport();
                        if (rep) downloadReportPdf(rep);
                      }}
                      onExcel={() => {
                        const rep = buildAccountLedgerReport();
                        if (!rep) return;
                        downloadReportExcel(rep.filename, [
                          {
                            name: 'Account Ledger',
                            title: rep.title,
                            subtitle: rep.subtitle,
                            columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                            rows: rep.rows,
                          },
                        ]);
                      }}
                      onCsv={() => {
                        const rep = buildAccountLedgerReport();
                        if (!rep) return;
                        downloadCsv(
                          rep.filename,
                          rep.columns.map((c) => c.header),
                          rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
                        );
                      }}
                    />
                  </div>
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                      <tr>
                        <th className="text-left px-4 py-2.5">Date / Period</th>
                        <th className="text-left px-4 py-2.5">Receipt / Txn</th>
                        <th className="text-left px-4 py-2.5">Type &amp; Mode</th>
                        <th className="text-right px-4 py-2.5">Amount</th>
                        <th className="text-right px-4 py-2.5">Balance After</th>
                        <th className="text-right px-4 py-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {accountDetail.transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-2.5">
                            <div>{formatDate(t.txn_date)}</div>
                            <div className="text-[10px] text-[#686259]">
                              {MONTH_NAMES[(Number(t.deposit_month || 1) - 1) % 12]?.slice(0, 3)} {t.deposit_year}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-mono font-semibold">{t.receipt_no || t.txn_no}</div>
                            {t.invoice_no && <div className="text-[10px] text-[#8F6824]">Invoice: {t.invoice_no}</div>}
                            {t.remarks && <div className="text-[10px] text-[#686259]">{t.remarks}</div>}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                t.txn_type === 'Deposit'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : t.txn_type === 'Adjustment'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {t.txn_type}
                            </span>
                            <div className="text-[10px] text-[#686259] mt-0.5">{t.payment_mode}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold">
                            {t.txn_type === 'Adjustment' ? '-' : '+'}
                            {formatINRDecimal(t.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatINRDecimal(t.balance_after)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {(t.receipt_no || t.txn_no) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenReceipt(t.receipt_no || t.txn_no)}
                                  className="px-2 py-1 rounded border border-[#E6E0D4] dark:border-[#282C38] text-[10px] font-semibold cursor-pointer hover:border-[#B68938] whitespace-nowrap"
                                >
                                  Receipt / PDF
                                </button>
                              )}
                              {t.txn_type === 'Deposit' && !t.is_reversed && can('approve') && (
                                <button
                                  type="button"
                                  onClick={() => setReverseTarget(t)}
                                  className="px-2 py-1 rounded border border-red-200 text-red-700 text-[10px] font-semibold cursor-pointer"
                                  title="Post immutable reversal"
                                >
                                  <RotateCcw className="w-3 h-3 inline mr-0.5" /> Reverse
                                </button>
                              )}
                              {Boolean(t.is_reversed) && (
                                <span className="text-[10px] text-red-600 font-semibold">Reversed</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-10 text-center text-xs text-[#686259]">
                Select a saving account on the left or create a new scheme account to manage monthly deposits.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MADE-TO-ORDER JEWELLERY ORDERS TAB */}
      {tab === 'orders' && (
        <SavingsJewelleryOrdersTab
          customers={customers}
          savingAccounts={accounts}
          selectedBranchId={selectedBranchId}
          onBalanceChanged={async () => {
            await loadAccounts(true);
            if (selectedAccountId) {
              await loadAccountDetail(selectedAccountId);
            }
          }}
        />
      )}

      {/* CUSTOMER ACCOUNT STATEMENT TAB */}
      {tab === 'statement' && (
        <div className="space-y-5">
          <div className="no-print rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Customer</label>
              <select
                value={stmtCustomerId}
                onChange={(e) => {
                  setStmtCustomerId(e.target.value);
                  setStmtAccountId('');
                }}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 min-w-[200px]"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Scheme Account</label>
              <select
                value={stmtAccountId}
                onChange={(e) => setStmtAccountId(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
              >
                <option value="">All Accounts</option>
                {accounts
                  .filter((a) => !stmtCustomerId || String(a.customer_id) === String(stmtCustomerId))
                  .map((a) => (
                    <option key={a.id} value={a.id}>{a.account_no}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">From</label>
              <input
                type="date"
                value={stmtDateFrom}
                onChange={(e) => setStmtDateFrom(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">To</label>
              <input
                type="date"
                value={stmtDateTo}
                onChange={(e) => setStmtDateTo(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Month / Year</label>
              <div className="flex gap-1">
                <select
                  value={stmtMonth}
                  onChange={(e) => setStmtMonth(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5"
                >
                  <option value="">All</option>
                  {MONTH_NAMES.map((m, i) => (
                    <option key={m} value={i + 1}>{m.slice(0, 3)}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Year"
                  value={stmtYear}
                  onChange={(e) => setStmtYear(e.target.value)}
                  className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadStatement()}
              className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-1.5 font-semibold cursor-pointer"
            >
              {loadingStmt ? 'Loading...' : 'Generate Statement'}
            </button>
            {statementData && (
              <ExportToolbar
                onPrint={() => {
                  const rep = buildStatementReportPayload();
                  if (rep) setReportModal(rep);
                }}
                onPdf={() => downloadSavingStatementPdf(statementData)}
                onExcel={() => {
                  const rep = buildStatementReportPayload();
                  if (!rep) return;
                  downloadReportExcel(rep.filename, [
                    {
                      name: 'Statement Entries',
                      title: `${rep.title} — ${rep.subtitle}`,
                      subtitle: rep.filtersSummary,
                      columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                      rows: rep.rows,
                      totalsRow: rep.totalsRow,
                    },
                    {
                      name: 'Month-Wise Summary',
                      title: 'Month-Wise Totals',
                      columns: [
                        { key: 'month', header: 'Month' },
                        { key: 'year', header: 'Year', align: 'right' },
                        { key: 'deposited', header: 'Deposited', align: 'right', format: (v) => Number(v || 0) },
                        { key: 'adjusted', header: 'Adjusted', align: 'right', format: (v) => Number(v || 0) },
                        { key: 'reversed', header: 'Reversed', align: 'right', format: (v) => Number(v || 0) },
                      ],
                      rows: statementData.monthWiseSummary || [],
                    },
                  ]);
                }}
                onCsv={() => {
                  const rep = buildStatementReportPayload();
                  if (!rep) return;
                  downloadCsv(
                    rep.filename,
                    rep.columns.map((c) => c.header),
                    rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
                  );
                }}
              />
            )}
          </div>

          {statementData && (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-5">
              <div className="flex flex-wrap justify-between gap-4 pb-4 border-b border-[#E6E0D4] dark:border-[#282C38]">
                <div>
                  <h3 className="font-display text-xl font-semibold">
                    {statementData.customer.full_name} ({statementData.customer.customer_code})
                  </h3>
                  <p className="text-xs text-[#686259]">
                    Mobile: {statementData.customer.mobile} · Accounts: {statementData.accounts.length}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-[#686259] block">Opening Bal</span>
                    <span className="font-mono font-semibold">{formatINRDecimal(statementData.openingBalance)}</span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">Deposited</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {formatINRDecimal(statementData.periodSummary.deposited)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">Adjusted</span>
                    <span className="font-mono font-semibold text-amber-700">
                      {formatINRDecimal(statementData.periodSummary.adjusted)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">Available Balance</span>
                    <span className="font-mono font-bold text-sm text-[#8F6824]">
                      {formatINRDecimal(statementData.overallSummary.currentAvailableBalance)}
                    </span>
                  </div>
                </div>
              </div>

              {statementData.monthWiseSummary?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#686259] mb-2">Month-Wise Totals</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 text-xs">
                    {statementData.monthWiseSummary.map((m: any, idx: number) => (
                      <div key={idx} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-2.5">
                        <p className="font-semibold">
                          {MONTH_NAMES[(Number(m.month || 1) - 1) % 12]?.slice(0, 3)} {m.year}
                        </p>
                        <p className="font-mono text-emerald-700 text-[11px]">+{formatINRDecimal(m.deposited)}</p>
                        {Number(m.adjusted || 0) > 0 && (
                          <p className="font-mono text-amber-700 text-[11px]">-{formatINRDecimal(m.adjusted)} adj</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-y border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                    <tr>
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Receipt / Ref</th>
                      <th className="text-left px-3 py-2">Account</th>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-left px-3 py-2">Mode / Remarks</th>
                      <th className="text-right px-3 py-2">Signed Amount</th>
                      <th className="text-right px-3 py-2">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {statementData.transactions.map((t: any) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2">{formatDate(t.txn_date)}</td>
                        <td className="px-3 py-2 font-mono">{t.receipt_no || t.txn_no}</td>
                        <td className="px-3 py-2 font-mono">{t.account_no}</td>
                        <td className="px-3 py-2 font-semibold">{t.txn_type}</td>
                        <td className="px-3 py-2 text-[#686259]">{t.payment_mode} · {t.remarks}</td>
                        <td className={`px-3 py-2 text-right font-mono font-semibold ${Number(t.signed_amount) >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {Number(t.signed_amount) >= 0 ? '+' : ''}
                          {formatINRDecimal(t.signed_amount)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          {formatINRDecimal(t.statement_running_balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* START NEW SAVING SCHEME MODAL */}
      {showNewAcc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAccount}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Start New Customer Saving Scheme</h3>
              <button type="button" onClick={() => setShowNewAcc(false)} className="text-[#686259] cursor-pointer">
                ✕
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCustMode('existing')}
                className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  custMode === 'existing' ? 'bg-[#12141A] text-white border-[#12141A]' : 'border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                Existing Customer
              </button>
              <button
                type="button"
                onClick={() => setCustMode('new')}
                className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer flex items-center justify-center gap-1 ${
                  custMode === 'new' ? 'bg-[#12141A] text-white border-[#12141A]' : 'border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> New Customer
              </button>
            </div>

            {custMode === 'existing' ? (
              <div>
                <label className="block font-medium mb-1">Select Customer *</label>
                <select
                  value={newCustId}
                  onChange={(e) => setNewCustId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Full Name *"
                  value={qcName}
                  onChange={(e) => setQcName(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
                <input
                  required
                  placeholder="Mobile *"
                  value={qcMobile}
                  onChange={(e) => setQcMobile(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
                <input
                  placeholder="City"
                  value={qcCity}
                  onChange={(e) => setQcCity(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Scheme Name *</label>
              <input
                required
                value={schemeName}
                onChange={(e) => setSchemeName(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-medium mb-1">Monthly Target (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={targetMonthly}
                  onChange={(e) => setTargetMonthly(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Duration (Months)</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Notes</label>
              <input
                value={accNotes}
                onChange={(e) => setAccNotes(e.target.value)}
                placeholder="Optional scheme notes"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewAcc(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingAcc}
                className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingAcc ? 'Opening...' : 'Open Saving Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REVERSAL MODAL */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReverseTransaction}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-lg font-semibold text-red-700">Reverse Erroneous Saving Deposit</h3>
            <p className="text-[#686259]">
              Immutable reversal entry will be posted for <strong>{reverseTarget.receipt_no}</strong> ({formatINRDecimal(reverseTarget.amount)}). Original record remains in audit trail.
            </p>
            <input
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Reason for reversal (e.g., Duplicate UPI entry)"
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reversing}
                className="px-4 py-2 rounded-lg bg-red-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {reversing ? 'Reversing...' : 'Confirm Immutable Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WITHDRAWAL / MANUAL ADJUSTMENT MODAL */}
      {showWithdrawModal && accountDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordWithdrawal}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-lg font-semibold">Savings Withdrawal / Manual Adjustment</h3>
            <p className="text-[#686259]">
              Account <strong>{accountDetail.account.account_no}</strong> ({accountDetail.account.customer_name}) · Available:{' '}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatINRDecimal(accountDetail.account.available_balance)}
              </strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  max={Number(accountDetail.account.available_balance || 0)}
                  step="0.01"
                  required
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Mode</label>
                <select
                  value={wdMode}
                  onChange={(e) => setWdMode(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  {['Cash', 'UPI', 'Bank Transfer', 'NEFT', 'RTGS', 'Cheque'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Date</label>
                <input
                  type="date"
                  value={wdDate}
                  onChange={(e) => setWdDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Reference / UTR</label>
                <input
                  value={wdRef}
                  onChange={(e) => setWdRef(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Reason / Remarks *</label>
                <input
                  required
                  value={wdRemarks}
                  onChange={(e) => setWdRemarks(e.target.value)}
                  placeholder="e.g., Customer cash refund / scheme exit adjustment"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={withdrawing}
                className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {withdrawing ? 'Posting...' : 'Confirm Withdrawal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE SAVING RECEIPT MODAL */}
      {receiptModal && (
        <PrintableSavingReceiptModal payload={receiptModal} onClose={() => setReceiptModal(null)} />
      )}
      {reportModal && <PrintableReportModal report={reportModal} onClose={() => setReportModal(null)} />}
    </div>
  );
}
