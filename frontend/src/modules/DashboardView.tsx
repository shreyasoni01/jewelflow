import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { ArrowUpRight, AlertTriangle, Gem } from 'lucide-react';
import { apiFetch, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ERPModuleKey } from '../components/ERPLayout';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

interface DashboardSummary {
  kpis: {
    todaySales: number;
    todayBills: number;
    todayCustomers: number;
    periodSales: number;
    periodBills: number;
    periodProfit: number;
    periodPurchases: number;
    todayCollection: number;
    goldStockGm: number;
    silverStockGm: number;
    diamondStockCt: number;
    totalStockValue: number;
    receivables: number;
    payables: number;
    pendingRepairs: number;
    karigarGoldOutstandingGm: number;
    karigarCashOutstanding: number;
    pendingHallmarks: number;
    pendingApprovals: number;
    lowStockCount: number;
  };
  lowStockCategories: Array<{ id: number; name: string; available_count: number }>;
  charts: {
    salesByMetal: Array<{ name: string; value: number; weight: number }>;
    salesByCategory: Array<{ name: string; sales: number; profit: number }>;
    branchPerformance: Array<{ id: number; name: string; city: string; sales: number; available_pieces: number; stock_value: number }>;
    dailyTrend: Array<{ date: string; sales: number; bills: number }>;
  };
  recentOrnaments: Array<{
    id: number;
    ornament_code: string;
    name: string;
    net_weight: number;
    selling_price: number;
    status: string;
    category_name: string;
    purity_code: string;
    image_url: string | null;
  }>;
}

const CHART_COLORS_LIGHT = ['#B68938', '#1C1917', '#686259', '#C99E4C'];
const CHART_COLORS_DARK = ['#C99E4C', '#E8C882', '#9CA3AF', '#D97706'];

export default function DashboardView({
  onNavigate,
}: {
  onNavigate: (mod: ERPModuleKey, focusId?: number) => void;
}) {
  const { masters, selectedBranchId, notify } = useAuth();
  const { isDark } = useTheme();
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'year'>('month');
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reportPreview, setReportPreview] = useState<PrintableReportPayload | null>(null);

  const gridStroke = isDark ? '#282C38' : '#EFECE5';
  const tickFill = isDark ? '#A39B8F' : '#686259';
  const tooltipStyle = {
    backgroundColor: isDark ? '#151820' : '#FFFFFF',
    borderColor: isDark ? '#282C38' : '#E6E0D4',
    color: isDark ? '#F3EFE6' : '#1C1917',
    borderRadius: '8px',
    fontSize: '12px',
  };
  const pieColors = isDark ? CHART_COLORS_DARK : CHART_COLORS_LIGHT;

  const loadDashboardSummary = React.useCallback(() => {
    const params = new URLSearchParams({ period });
    if (selectedBranchId) params.set('branchId', String(selectedBranchId));
    setLoadError(null);
    return apiFetch<DashboardSummary>(`/api/dashboard/summary?${params.toString()}`).then((res) => {
      setData(res);
      setLoadError(null);
    });
  }, [period, selectedBranchId]);

  useEffect(() => {
    setLoading(true);
    loadDashboardSummary()
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Unable to load dashboard data from the database.';
        setData(null);
        setLoadError(msg);
        notify('error', 'Dashboard Load Failed', msg);
      })
      .finally(() => setLoading(false));
  }, [loadDashboardSummary, notify]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38]" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 p-6 space-y-3">
        <div className="flex items-start gap-2.5 text-red-900 dark:text-red-200">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold">Unable to Load Dashboard Data</h2>
            <p className="text-xs mt-1">{loadError}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadDashboardSummary()
              .catch((err) => {
                const msg = err instanceof Error ? err.message : 'Unable to load dashboard data from the database.';
                setLoadError(msg);
                notify('error', 'Dashboard Load Failed', msg);
              })
              .finally(() => setLoading(false));
          }}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const hasAnyInventory =
    data.recentOrnaments.length > 0 ||
    data.kpis.totalStockValue > 0 ||
    data.kpis.goldStockGm > 0 ||
    data.kpis.silverStockGm > 0 ||
    data.kpis.diamondStockCt > 0;

  const branchLabel = selectedBranchId
    ? masters?.branches.find((b) => b.id === selectedBranchId)?.name || `Branch #${selectedBranchId}`
    : 'All Branches';

  const buildExecutiveReport = (): PrintableReportPayload => {
    const branchRows = data.charts.branchPerformance.map((b) => ({
      branch: `${b.name} (${b.city})`,
      available_pieces: b.available_pieces,
      stock_value: b.stock_value,
      sales: b.sales,
    }));
    const totalPieces = branchRows.reduce((s, r) => s + Number(r.available_pieces || 0), 0);
    const totalStock = branchRows.reduce((s, r) => s + Number(r.stock_value || 0), 0);
    const totalSales = branchRows.reduce((s, r) => s + Number(r.sales || 0), 0);

    return {
      company: masters?.company,
      title: `Executive Showroom Summary (${period.toUpperCase()})`,
      subtitle: `Inventory valuations, sales, receivables, and artisan balances`,
      branchLabel,
      filtersSummary: `Period: ${period.toUpperCase()} · Scope: ${branchLabel}`,
      orientation: 'portrait',
      filename: `Executive_Summary_${period}`,
      kpis: [
        { label: `Sales (${period})`, value: formatINR(data.kpis.periodSales) },
        { label: 'Gross Profit', value: formatINR(data.kpis.periodProfit) },
        { label: 'Vault Stock Valuation', value: formatINR(data.kpis.totalStockValue) },
        { label: 'Receivables / Payables', value: `${formatINR(data.kpis.receivables)} / ${formatINR(data.kpis.payables)}` },
        { label: 'Collection Today', value: formatINR(data.kpis.todayCollection) },
        { label: 'Gold / Silver Stock', value: `${formatGm(data.kpis.goldStockGm)} / ${formatGm(data.kpis.silverStockGm)}` },
        { label: 'Karigar Au / Cash Due', value: `${formatGm(data.kpis.karigarGoldOutstandingGm)} / ${formatINR(data.kpis.karigarCashOutstanding)}` },
        { label: 'Pending Repairs / HUID', value: `${data.kpis.pendingRepairs} / ${data.kpis.pendingHallmarks}` },
      ],
      columns: [
        { key: 'branch', header: 'Branch / City', widthWeight: 2.2 },
        { key: 'available_pieces', header: 'Available Pcs', align: 'right', widthWeight: 1.0, pdfFormat: (v) => String(v ?? 0), excelFormat: (v) => Number(v || 0) },
        { key: 'stock_value', header: 'Available Stock Value', align: 'right', widthWeight: 1.5, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'sales', header: `Sales (${period})`, align: 'right', widthWeight: 1.5, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      ],
      rows: branchRows,
      totalsRow: {
        branch: 'TOTAL',
        available_pieces: totalPieces,
        stock_value: formatINRDecimal(totalStock),
        sales: formatINRDecimal(totalSales),
      },
      footerNote: `JewelFlow ERP Executive Summary · Period ${period.toUpperCase()} · ${branchLabel}`,
    };
  };

  const handleDashboardExcel = () => {
    const rep = buildExecutiveReport();
    downloadReportExcel(`Executive_Dashboard_${period}`, [
      {
        name: 'Branch Performance',
        title: `${masters?.company?.legal_name || masters?.company?.name || 'JewelFlow'} — Executive Dashboard (${period.toUpperCase()})`,
        subtitle: rep.filtersSummary,
        columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat })),
        rows: rep.rows,
        totalsRow: rep.totalsRow,
      },
      {
        name: 'KPI Summary',
        title: `Executive KPI Summary (${period.toUpperCase()})`,
        columns: [
          { key: 'metric', header: 'Metric' },
          { key: 'value', header: 'Value', align: 'right' },
        ],
        rows: (rep.kpis || []).map((k) => ({ metric: k.label, value: k.value })),
      },
      {
        name: 'Daily Sales Trend',
        title: `Daily Revenue Trend (${period.toUpperCase()})`,
        columns: [
          { key: 'date', header: 'Date' },
          { key: 'bills', header: 'Bills', align: 'right', format: (v) => Number(v || 0) },
          { key: 'sales', header: 'Sales (INR)', align: 'right', format: (v) => Number(v || 0) },
        ],
        rows: data.charts.dailyTrend,
      },
      {
        name: 'Sales By Metal',
        title: `Sales By Metal (${period.toUpperCase()})`,
        columns: [
          { key: 'name', header: 'Metal' },
          { key: 'weight', header: 'Weight (g)', align: 'right', format: (v) => Number(v || 0) },
          { key: 'value', header: 'Revenue (INR)', align: 'right', format: (v) => Number(v || 0) },
        ],
        rows: data.charts.salesByMetal,
      },
    ]);
  };

  const handleDashboardCsv = () => {
    const rep = buildExecutiveReport();
    downloadCsv(
      `Executive_Summary_${period}`,
      ['Branch / City', 'Available Pcs', 'Available Stock Value (INR)', `Sales (${period}) (INR)`],
      rep.rows.map((r) => [r.branch, r.available_pieces, r.stock_value, r.sales])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Executive Showroom Overview
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Showroom sales, inventory positions, receivables, repairs, and artisan balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <ExportToolbar
            compact
            onPrint={() => setReportPreview(buildExecutiveReport())}
            onPdf={() => {
              const rep = buildExecutiveReport();
              downloadReportPdf({
                ...rep,
                columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, widthWeight: c.widthWeight, format: c.pdfFormat })),
              });
            }}
            onExcel={handleDashboardExcel}
            onCsv={handleDashboardCsv}
          />
          <div className="flex items-center gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {(['today', 'week', 'month', 'year'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  period === p
                    ? 'bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm'
                    : 'text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary Clickable KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('pos')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Sales ({period})</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-2 tabular-nums">
            {formatINR(data.kpis.periodSales)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            {data.kpis.periodBills} bills · Today {formatINR(data.kpis.todaySales)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('accounting')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Ornament Gross Profit</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-emerald-800 dark:text-emerald-400 mt-2 tabular-nums">
            {formatINR(data.kpis.periodProfit)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            Collection Today {formatINR(data.kpis.todayCollection)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('inventory')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Vault Stock Valuation</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-2 tabular-nums">
            {formatINR(data.kpis.totalStockValue)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            Au {formatGm(data.kpis.goldStockGm)} · Ag {formatGm(data.kpis.silverStockGm)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('crm')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Receivables / Payables</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-2 tabular-nums">
            {formatINR(data.kpis.receivables)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            Supplier Payables {formatINR(data.kpis.payables)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('operations')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Karigar Gold Outstanding</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#8F6824] dark:text-[#E8C882] mt-2 tabular-nums">
            {formatGm(data.kpis.karigarGoldOutstandingGm)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            Labour Payable {formatINR(data.kpis.karigarCashOutstanding)}
          </p>
        </button>

        <button
          onClick={() => onNavigate('operations')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Pending Repairs & HUID</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-2 tabular-nums">
            {data.kpis.pendingRepairs} Repairs
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            {data.kpis.pendingHallmarks} awaiting BIS HUID
          </p>
        </button>

        <button
          onClick={() => onNavigate('operations')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Purchases ({period})</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-2 tabular-nums">
            {formatINR(data.kpis.periodPurchases)}
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            Diamond Stock {data.kpis.diamondStockCt.toFixed(2)} ct
          </p>
        </button>

        <button
          onClick={() => onNavigate('accounting')}
          className="text-left rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
            <span>Approvals & Low Stock</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">
            {data.kpis.pendingApprovals} Pending
          </p>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1 tabular-nums">
            {hasAnyInventory ? `${data.kpis.lowStockCount} categories below min stock` : 'No inventory records found'}
          </p>
        </button>
      </div>

      {/* Refresh Error Banner (if stale data was retained) */}
      {loadError && (
        <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-5 py-3 flex items-center justify-between gap-3 text-xs text-red-900 dark:text-red-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>Failed to refresh dashboard data: {loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadDashboardSummary()
                .catch((err) => setLoadError(err instanceof Error ? err.message : 'Unable to refresh dashboard data.'))
                .finally(() => setLoading(false));
            }}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Low Stock Alert Strip (shown only when real inventory exists) */}
      {hasAnyInventory && data.lowStockCategories.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Low Stock Categories:</strong>{' '}
              {data.lowStockCategories.map((c) => `${c.name} (${c.available_count} pcs)`).join(' · ')}
            </span>
          </div>
          <button
            onClick={() => onNavigate('ornaments')}
            className="text-xs font-semibold text-amber-900 dark:text-amber-300 underline cursor-pointer"
          >
            Replenish Ornaments
          </button>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Sales Revenue Trend</h2>
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Daily finalized billing value</p>
            </div>
          </div>
          <div className="h-64">
            {data.charts.dailyTrend.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#686259] dark:text-[#A39B8F]">
                <p>No sales invoices recorded in this period.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] font-semibold hover:bg-[#FAF3E3] dark:hover:bg-[#2A2314] cursor-pointer"
                >
                  Create First Bill
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.dailyTrend}>
                  <defs>
                    <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#B68938" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#B68938" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: tickFill }} />
                  <YAxis tick={{ fontSize: 11, fill: tickFill }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatINR(Number(val || 0))} />
                  <Area type="monotone" dataKey="sales" stroke="#B68938" strokeWidth={2} fill="url(#goldFill)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Branch Stock & Sales Performance</h2>
            <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Available showroom valuation vs sales</p>
          </div>
          <div className="h-64">
            {data.charts.branchPerformance.every((b) => Number(b.stock_value || 0) === 0 && Number(b.sales || 0) === 0) ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#686259] dark:text-[#A39B8F]">
                <p>No stock valuation or sales recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('ornaments')}
                  className="px-3 py-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] font-semibold hover:bg-[#FAF3E3] dark:hover:bg-[#2A2314] cursor-pointer"
                >
                  Add First Ornament
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.branchPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="city" tick={{ fontSize: 11, fill: tickFill }} />
                  <YAxis tick={{ fontSize: 11, fill: tickFill }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatINR(Number(val || 0))} />
                  <Bar dataKey="stock_value" name="Available Stock" fill={isDark ? '#E8C882' : '#1C1917'} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sales" name="Sales" fill="#B68938" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Sales by Metal</h2>
            <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Proportion of billed metal revenue</p>
          </div>
          <div className="h-56">
            {data.charts.salesByMetal.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#686259] dark:text-[#A39B8F]">
                No metal sales in selected range
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.salesByMetal} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                    {data.charts.salesByMetal.map((_entry, idx) => (
                      <Cell key={idx} fill={pieColors[idx % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatINR(Number(val || 0))} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Recent Showroom Ornaments</h2>
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Click any piece to inspect BOM, HUID & timeline</p>
            </div>
            <button
              onClick={() => onNavigate('ornaments')}
              className="text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
            >
              View All Ornaments
            </button>
          </div>
          {data.recentOrnaments.length === 0 ? (
            <div className="h-44 rounded-lg border border-dashed border-[#E6E0D4] dark:border-[#282C38] flex flex-col items-center justify-center gap-2 text-xs text-[#686259] dark:text-[#A39B8F]">
              <Gem className="w-6 h-6 text-[#B68938]/70" />
              <p>No ornaments in stock yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('ornaments')}
                className="px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] font-semibold cursor-pointer"
              >
                Add New Ornament
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.recentOrnaments.map((orn) => (
                <button
                  key={orn.id}
                  onClick={() => onNavigate('ornaments', orn.id)}
                  className="text-left rounded-lg border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden bg-[#FAF8F4]/50 dark:bg-[#1C2029]/60 hover:border-[#B68938] dark:hover:border-[#C99E4C] transition-colors cursor-pointer"
                >
                  <div className="h-28 bg-[#EFECE5] dark:bg-[#1C2029] relative overflow-hidden flex items-center justify-center">
                    {orn.image_url ? (
                      <img
                        src={orn.image_url}
                        alt={orn.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Gem className="w-6 h-6 text-[#B68938]" />
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                      {orn.ornament_code} · {orn.purity_code} · {orn.status}
                    </p>
                    <p className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] truncate mt-0.5">{orn.name}</p>
                    <div className="flex items-center justify-between mt-1.5 text-xs">
                      <span className="font-mono tabular-nums text-[#686259] dark:text-[#A39B8F]">{formatGm(orn.net_weight)}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                        {formatINR(orn.selling_price)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {reportPreview && <PrintableReportModal report={reportPreview} onClose={() => setReportPreview(null)} />}
    </div>
  );
}
