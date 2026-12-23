import React, { useEffect, useRef, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Printer,
  Award,
  X,
  Wifi,
  WifiOff,
  RefreshCw,
  FileText,
  Scale,
  UserPlus,
  RotateCcw,
  ArrowRight,
  PackagePlus,
  PiggyBank,
  Link2,
  MapPin,
  Barcode,
  Pencil,
  Clock,
  Camera,
  Search,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../components/PWAComponents';
import { OrnamentRecord } from '../types/erp';
import PrintableInvoiceModal from '../components/PrintableInvoiceModal';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload, PrintableReportColumn } from '../components/PrintableReportModal';
import { PrintableCertificateModal, PrintableSlipModal, PrintableSlipPayload } from '../components/PrintableDocumentModals';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { extractLookupCodeFromScan } from '../lib/barcodeGenerator';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';
import {
  listOfflineInvoiceDrafts,
  OfflineInvoiceDraft,
  removeOfflineInvoiceDraft,
  saveOfflineInvoiceDraft,
} from '../lib/offlineQueue';

interface CustomerOption {
  id: number;
  customer_code: string;
  full_name: string;
  mobile: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pan?: string | null;
  gstin?: string | null;
  aadhaar_masked?: string | null;
  has_aadhaar?: boolean;
  advance_balance: number;
  outstanding_balance: number;
}

interface InvoiceSummary {
  id: number;
  invoice_no: string;
  invoice_date: string;
  customer_name: string;
  customer_mobile: string;
  branch_name: string;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: string;
}

interface InvoiceDetail {
  company: { name: string; legal_name: string; gstin: string; address: string; phone: string };
  invoice: Record<string, any>;
  items: Array<Record<string, any>>;
  payments: Array<Record<string, any>>;
  oldGoldExchanges: Array<Record<string, any>>;
  savingAdjustments?: Array<Record<string, any>>;
  nonStockOrders?: Array<Record<string, any>>;
  accountingEntries: Array<{
    id: number;
    voucher_no: string;
    voucher_type: string;
    narration: string;
    lines?: Array<Record<string, any>>;
    items?: Array<Record<string, any>>;
  }>;
  certificates: Array<{
    certificate_no: string;
    ornament_name: string;
    ornament_code: string;
    design_number: string;
    gross_weight: number;
    net_weight: number;
    huid: string;
    issued_date: string;
    qrDataUrl: string;
  }>;
}

interface CartItemEntry {
  key: string;
  isNonStock: boolean;
  ornament?: OrnamentRecord;
  ornamentId?: number;
  itemName: string;
  categoryName: string;
  hsnCode?: string;
  metalName: string;
  purityName: string;
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  size?: string;
  quantity: number;
  lockedRate: number;
  metalAmount: number;
  makingPerGm?: number;
  makingCharge: number;
  wastagePercent: number;
  wastageCharge: number;
  stoneValue: number;
  hallmarkCharge: number;
  otherCharges: number;
  discountAmount: number;
  gstRate: number;
  remarks: string;
  orderStatus: 'Pending' | 'Ordered' | 'In Production' | 'Ready' | 'Delivered';
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

export default function SalesPOSView({ initialInvoiceId }: { initialInvoiceId?: number | null }) {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [tab, setTab] = useState<'pos' | 'invoices' | 'nonstock' | 'quotations' | 'oldgold'>('pos');

  // POS Catalog & Customer options
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [searchedCustomers, setSearchedCustomers] = useState<CustomerOption[] | null>(null);
  const [searchingCustomers, setSearchingCustomers] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [availableOrnaments, setAvailableOrnaments] = useState<OrnamentRecord[]>([]);
  const [catalogTemplates, setCatalogTemplates] = useState<OrnamentRecord[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLookupError, setBarcodeLookupError] = useState('');
  const posScanBusyRef = useRef(false);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(true);
  const [posCameraOpen, setPosCameraOpen] = useState(false);

  const activeDropdowns = (groupKey: string) =>
    (masters?.dropdownOptions || []).filter((o) => o.group_key === groupKey && Number(o.is_active) === 1);
  const posCategoryChoices = Array.from(
    new Set([
      ...(masters?.categories || []).filter((c) => Number(c.is_active ?? 1) === 1).map((c) => c.name),
      ...activeDropdowns('category').map((o) => o.label),
      ...activeDropdowns('ornament_type').map((o) => o.label),
    ])
  ).filter(Boolean);
  const posMetalChoices = (() => {
    const dyn = activeDropdowns('metal_type').map((o) => o.label);
    const base = (masters?.metals || []).map((m) => m.name);
    return Array.from(new Set([...base, ...dyn, 'Gold', 'Silver', 'Other'])).filter(Boolean);
  })();
  const posPurityChoices = (() => {
    const dyn = activeDropdowns('purity').map((o) => o.code || o.label);
    const base = (masters?.purities || []).map((p) => p.code);
    return Array.from(new Set([...base, ...dyn, '24K', '22K', '20K', '18K', '14K', '999S', '925S', '900S', '950PT', 'Custom'])).filter(Boolean);
  })();
  const posHsnChoices = Array.from(
    new Set([
      ...(masters?.hsnMaster || []).filter((h) => Number(h.is_active ?? 1) === 1).map((h) => h.hsn_code),
      ...activeDropdowns('hsn_code').map((o) => o.code || o.label),
      '7113',
      '7114',
    ])
  ).filter(Boolean);
  const posSizeChoices = activeDropdowns('size').map((o) => o.label);

  // Quick Add Customer Modal
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcMobile, setQcMobile] = useState('');
  const [qcCity, setQcCity] = useState('Jamnagar');
  const [qcAadhaar, setQcAadhaar] = useState('');

  // Inline Edit Selected Customer Details Modal (Authorised Staff)
  const [editCustOpen, setEditCustOpen] = useState(false);
  const [editCustAddress, setEditCustAddress] = useState('');
  const [editCustCity, setEditCustCity] = useState('');
  const [editCustState, setEditCustState] = useState('');
  const [editCustPan, setEditCustPan] = useState('');
  const [editCustGstin, setEditCustGstin] = useState('');
  const [editCustAadhaar, setEditCustAadhaar] = useState('');
  const [editCustClearAadhaar, setEditCustClearAadhaar] = useState(false);
  const [savingCustEdit, setSavingCustEdit] = useState(false);

  const selectedCustomer =
    customers.find((c) => String(c.id) === String(selectedCustomerId)) ||
    (searchedCustomers || []).find((c) => String(c.id) === String(selectedCustomerId)) ||
    null;

  const displayedCustomers = (() => {
    const base = searchedCustomers !== null ? searchedCustomers : customers;
    if (selectedCustomer && !base.some((c) => c.id === selectedCustomer.id)) {
      return [selectedCustomer, ...base];
    }
    return base;
  })();

  const openEditCustomerModal = () => {
    if (!selectedCustomer) return;
    setEditCustAddress(selectedCustomer.address || '');
    setEditCustCity(selectedCustomer.city || '');
    setEditCustState(selectedCustomer.state || '');
    setEditCustPan(selectedCustomer.pan || '');
    setEditCustGstin(selectedCustomer.gstin || '');
    setEditCustAadhaar('');
    setEditCustClearAadhaar(false);
    setEditCustOpen(true);
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const cleanNewAadhaar = editCustAadhaar.replace(/[\s-]+/g, '').trim();
    if (!editCustClearAadhaar && cleanNewAadhaar && !/^\d{12}$/.test(cleanNewAadhaar)) {
      notify('error', 'Invalid Aadhaar Number', 'Aadhaar number must be exactly 12 numeric digits.');
      return;
    }
    setSavingCustEdit(true);
    try {
      const payload: Record<string, unknown> = {
        address: editCustAddress.trim(),
        city: editCustCity.trim(),
        state: editCustState.trim(),
        pan: editCustPan.trim().toUpperCase() || null,
        gstin: editCustGstin.trim().toUpperCase() || null,
      };
      if (editCustClearAadhaar) {
        payload.aadhaar = null;
      } else if (cleanNewAadhaar) {
        payload.aadhaar = cleanNewAadhaar;
      }
      const updated = await apiFetch<CustomerOption>(`/api/crm/customers/${selectedCustomer.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setCustomers((prev) => prev.map((c) => (c.id === selectedCustomer.id ? { ...c, ...updated } : c)));
      setSearchedCustomers((prev) => (prev ? prev.map((c) => (c.id === selectedCustomer.id ? { ...c, ...updated } : c)) : null));
      setEditCustOpen(false);
      notify('success', 'Customer Updated', `Saved customer details for ${selectedCustomer.full_name}.`);
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Unable to update customer details');
    } finally {
      setSavingCustEdit(false);
    }
  };

  // Cart items & Pricing Mode
  const [cart, setCart] = useState<CartItemEntry[]>([]);
  const [convertedQuotationId, setConvertedQuotationId] = useState<number | null>(null);
  const [pricingMode, setPricingMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [isInterstate, setIsInterstate] = useState(false);

  // Create Bill Without Stock Modal
  const [showNonStockModal, setShowNonStockModal] = useState(false);
  const [nsMode, setNsMode] = useState<'custom' | 'template'>('custom');
  const [nsTemplateId, setNsTemplateId] = useState('');
  const [nsItemName, setNsItemName] = useState('');
  const [nsCategory, setNsCategory] = useState('Ring');
  const [nsHsnCode, setNsHsnCode] = useState('7113');
  const [nsMetal, setNsMetal] = useState<'Gold' | 'Silver' | 'Other'>('Gold');
  const [nsPurity, setNsPurity] = useState('22K');
  const [nsSize, setNsSize] = useState('');
  const [nsQty, setNsQty] = useState('1');
  const [nsGrossWt, setNsGrossWt] = useState('4.000');
  const [nsExtraCharges, setNsExtraCharges] = useState('0');
  const [nsNetWt, setNsNetWt] = useState('4.000');
  const [nsRate, setNsRate] = useState('');
  const [nsRateRs, setNsRateRs] = useState('');
  const [nsMakingPerGm, setNsMakingPerGm] = useState('0');
  const [nsMaking, setNsMaking] = useState('2500');
  const [nsHallmarkCharge, setNsHallmarkCharge] = useState('0');
  const [nsStoneCharge, setNsStoneCharge] = useState('0');
  const [nsDiscount, setNsDiscount] = useState('0');
  const [nsGstRate, setNsGstRate] = useState('3');
  const [nsRemarks, setNsRemarks] = useState('Made to Order');
  const [nsOrderStatus, setNsOrderStatus] = useState<'Pending' | 'Ordered' | 'In Production' | 'Ready' | 'Delivered'>('Pending');

  // Edit Cart Item Modal (All 17 Fields for Stock & Non-Stock Items)
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editHsnCode, setEditHsnCode] = useState('7113');
  const [editMetal, setEditMetal] = useState<'Gold' | 'Silver' | 'Other'>('Gold');
  const [editPurity, setEditPurity] = useState('22K');
  const [editSize, setEditSize] = useState('');
  const [editGrossWt, setEditGrossWt] = useState('0');
  const [editNetWt, setEditNetWt] = useState('0');
  const [editQty, setEditQty] = useState('1');
  const [editMetalRate, setEditMetalRate] = useState('0');
  const [editMakingPerGm, setEditMakingPerGm] = useState('0');
  const [editMakingCharge, setEditMakingCharge] = useState('0');
  const [editWastagePercent, setEditWastagePercent] = useState('0');
  const [editHallmarkCharge, setEditHallmarkCharge] = useState('0');
  const [editStoneCharge, setEditStoneCharge] = useState('0');
  const [editExtraCharge, setEditExtraCharge] = useState('0');
  const [editGstRate, setEditGstRate] = useState('3');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editRemarks, setEditRemarks] = useState('');

  // Customer Saving Balance Adjustment at POS
  const [savingSummary, setSavingSummary] = useState<{
    totalAvailableBalance: number;
    accounts: Array<Record<string, any>>;
  }>({ totalAvailableBalance: 0, accounts: [] });
  const [useSavingBalance, setUseSavingBalance] = useState(false);
  const [savingAdjustInput, setSavingAdjustInput] = useState('0');

  // Manual rate fallback list (no automated live rate engine)
  const [approvedRates] = useState<
    Array<{
      id: number;
      purity_id: number;
      purity_code: string;
      rate_per_gram: number;
      source: string;
      data_source?: string;
      effective_date: string;
      effective_time: string;
    }>
  >([]);
  const ogRateEditedRef = useRef(false);
  const ogStandaloneRateEditedRef = useRef(false);

  // Discount & Old Gold Exchange at POS
  const [discountAmount, setDiscountAmount] = useState('0');
  const [useOldGold, setUseOldGold] = useState(false);
  const [ogDesc, setOgDesc] = useState('22K Old Gold Exchange');
  const [ogMetalType, setOgMetalType] = useState<'Gold' | 'Silver' | 'Platinum'>('Gold');
  const [ogPurityLabel, setOgPurityLabel] = useState('22K');
  const [ogGross, setOgGross] = useState('');
  const [ogStone, setOgStone] = useState('0');
  const [ogNetInput, setOgNetInput] = useState('');
  const [ogNetManual, setOgNetManual] = useState(false);
  const [ogPurity, setOgPurity] = useState('91.6');
  const [ogMeltPct, setOgMeltPct] = useState('2.0');
  const [ogRate, setOgRate] = useState('');
  const [ogTestingDed, setOgTestingDed] = useState('0');
  const [ogFinalOverride, setOgFinalOverride] = useState('');
  const [ogNotes, setOgNotes] = useState('');

  // Split Payments
  const [splitPayments, setSplitPayments] = useState<Array<{ mode: string; amount: string; referenceNo: string }>>([
    { mode: 'UPI', amount: '', referenceNo: '' },
  ]);

  // Offline Draft Queue & Auto-Sync
  const isOnline = useOnlineStatus();
  const syncingRef = useRef(false);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineInvoiceDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Invoices & Detail Drill-down + Print Modal
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [invoiceDetail, setInvoiceDetail] = useState<InvoiceDetail | null>(null);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [activeCert, setActiveCert] = useState<InvoiceDetail['certificates'][number] | null>(null);
  const [salesReportPreview, setSalesReportPreview] = useState<PrintableReportPayload | null>(null);
  const [salesSlipPreview, setSalesSlipPreview] = useState<PrintableSlipPayload | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [showReturnBox, setShowReturnBox] = useState(false);

  // Non-Stock Orders Lifecycle State
  const [nonStockOrders, setNonStockOrders] = useState<Array<Record<string, any>>>([]);
  const [nsFilterStatus, setNsFilterStatus] = useState('');
  const [linkOrderTarget, setLinkOrderTarget] = useState<Record<string, any> | null>(null);
  const [linkOrnamentId, setLinkOrnamentId] = useState('');

  // Quotations & Create Quotation Form
  const [quotations, setQuotations] = useState<Array<Record<string, any>>>([]);
  const [showNewQuote, setShowNewQuote] = useState(false);
  const [qCustId, setQCustId] = useState('');
  const [qOrnId, setQOrnId] = useState('');
  const [qValidUntil, setQValidUntil] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [qNotes, setQNotes] = useState('');

  // Old Gold List & Standalone Form
  const [oldGoldList, setOldGoldList] = useState<Array<Record<string, any>>>([]);
  const [showNewOg, setShowNewOg] = useState(false);
  const [ogStandaloneCustId, setOgStandaloneCustId] = useState('');
  const [ogStandaloneDesc, setOgStandaloneDesc] = useState('');
  const [ogStandaloneMetalType, setOgStandaloneMetalType] = useState<'Gold' | 'Silver' | 'Platinum'>('Gold');
  const [ogStandaloneGross, setOgStandaloneGross] = useState('');
  const [ogStandaloneStone, setOgStandaloneStone] = useState('0');
  const [ogStandaloneNet, setOgStandaloneNet] = useState('');
  const [ogStandaloneNetManual, setOgStandaloneNetManual] = useState(false);
  const [ogStandalonePurityLabel, setOgStandalonePurityLabel] = useState('22K');
  const [ogStandalonePurityPct, setOgStandalonePurityPct] = useState('91.6');
  const [ogStandaloneMeltPct, setOgStandaloneMeltPct] = useState('2.0');
  const [ogStandaloneRate, setOgStandaloneRate] = useState('');
  const [ogStandaloneTestingDed, setOgStandaloneTestingDed] = useState('0');
  const [ogStandaloneFinalOverride, setOgStandaloneFinalOverride] = useState('');
  const [ogStandaloneNotes, setOgStandaloneNotes] = useState('');

  const loadPOSDependencies = async () => {
    const [custRes, ornRes, allOrnRes, invRes, nsRes, qRes, ogRes] = await Promise.all([
      apiFetch<{ customers: CustomerOption[] }>('/api/crm/customers'),
      apiFetch<{ data: OrnamentRecord[] }>('/api/ornaments?status=Available&limit=80'),
      apiFetch<{ data: OrnamentRecord[] }>('/api/ornaments?limit=150'),
      apiFetch<{ data: InvoiceSummary[] }>('/api/sales/invoices?limit=40'),
      apiFetch<{ orders: Array<Record<string, any>> }>('/api/sales/non-stock-orders'),
      apiFetch<{ quotations: Array<Record<string, any>> }>('/api/sales/quotations'),
      apiFetch<{ exchanges: Array<Record<string, any>> }>('/api/sales/old-gold'),
    ]);
    setCustomers(custRes.customers);
    if (!selectedCustomerId && custRes.customers[0]) {
      setSelectedCustomerId(String(custRes.customers[0].id));
    }
    if (!qCustId && custRes.customers[0]) setQCustId(String(custRes.customers[0].id));
    if (!ogStandaloneCustId && custRes.customers[0]) setOgStandaloneCustId(String(custRes.customers[0].id));
    setAvailableOrnaments(ornRes.data);
    setCatalogTemplates(allOrnRes.data);
    if (!qOrnId && ornRes.data[0]) setQOrnId(String(ornRes.data[0].id));
    setInvoices(invRes.data);
    setNonStockOrders(nsRes.orders || []);
    setQuotations(qRes.quotations);
    setOldGoldList(ogRes.exchanges);
    setOfflineDrafts(await listOfflineInvoiceDrafts().catch(() => []));
  };

  const fetchCustomerSavingAvailability = async (custId: string) => {
    if (!custId) {
      setSavingSummary({ totalAvailableBalance: 0, accounts: [] });
      setUseSavingBalance(false);
      setSavingAdjustInput('0');
      return;
    }
    try {
      const res = await apiFetch<{ totalAvailableBalance: number; accounts: Array<Record<string, any>> }>(
        `/api/savings/customers/${custId}/available`
      );
      const avail = round2(Number(res.totalAvailableBalance || 0));
      setSavingSummary({ totalAvailableBalance: avail, accounts: res.accounts || [] });
      setUseSavingBalance(avail > 0);
      setSavingAdjustInput(avail > 0 ? String(avail) : '0');
    } catch {
      setSavingSummary({ totalAvailableBalance: 0, accounts: [] });
      setUseSavingBalance(false);
      setSavingAdjustInput('0');
    }
  };

  useEffect(() => {
    let active = true;
    loadPOSDependencies().catch((e) => {
      if (active) notify('error', 'POS Load Error', e.message);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetchCustomerSavingAvailability(selectedCustomerId);
  }, [selectedCustomerId]);

  useEffect(() => {
    const q = customerSearch.trim();
    if (!q) {
      setSearchedCustomers(null);
      setSearchingCustomers(false);
      return;
    }
    let active = true;
    setSearchingCustomers(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ customers: CustomerOption[] }>(
          `/api/crm/customers?search=${encodeURIComponent(q)}&limit=100`
        );
        if (active) setSearchedCustomers(res.customers || []);
      } catch {
        if (active) {
          const stripped = q.replace(/[\s-]+/g, '').toLowerCase();
          setSearchedCustomers(
            customers.filter(
              (c) =>
                c.full_name.toLowerCase().includes(q.toLowerCase()) ||
                c.mobile.toLowerCase().includes(q.toLowerCase()) ||
                c.customer_code.toLowerCase().includes(q.toLowerCase()) ||
                (c.aadhaar_masked || '').replace(/[\s-]+/g, '').toLowerCase().includes(stripped)
            )
          );
        }
      } finally {
        if (active) setSearchingCustomers(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [customerSearch]);

  useEffect(() => {
    if (!isOnline || offlineDrafts.length === 0 || syncingRef.current) return;
    syncingRef.current = true;
    (async () => {
      const queued = await listOfflineInvoiceDrafts();
      let syncedCount = 0;
      for (const draft of queued) {
        try {
          const inv = await apiFetch<{ id: number; invoice_no: string }>('/api/sales/invoices', {
            method: 'POST',
            body: JSON.stringify(draft),
          });
          await removeOfflineInvoiceDraft(draft.offlineClientId);
          syncedCount++;
          notify('success', `Offline Bill Auto-Synced (${inv.invoice_no})`);
        } catch (err) {
          notify(
            'error',
            `Offline Sync Conflict (${draft.offlineClientId})`,
            err instanceof Error ? err.message : 'Unable to sync'
          );
        }
      }
      setOfflineDrafts(await listOfflineInvoiceDrafts());
      if (syncedCount > 0) {
        await loadPOSDependencies();
      }
    })().finally(() => {
      syncingRef.current = false;
    });
  }, [isOnline, offlineDrafts.length]);

  const openInvoiceDetail = async (id: number) => {
    try {
      const res = await apiFetch<InvoiceDetail>(`/api/sales/invoices/${id}`);
      setInvoiceDetail(res);
      setShowCancelBox(false);
      setShowReturnBox(false);
      setTab('invoices');
    } catch (err) {
      notify('error', 'Failed to load invoice', err instanceof Error ? err.message : 'Error');
    }
  };

  useEffect(() => {
    if (initialInvoiceId) {
      openInvoiceDetail(initialInvoiceId);
    }
  }, [initialInvoiceId]);

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAadhaar = qcAadhaar.replace(/[\s-]+/g, '').trim();
    if (cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) {
      notify('error', 'Invalid Aadhaar Number', 'Aadhaar number must be exactly 12 numeric digits.');
      return;
    }
    try {
      const created = await apiFetch<CustomerOption>('/api/crm/customers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: qcName,
          mobile: qcMobile,
          city: qcCity,
          aadhaar: cleanAadhaar || null,
        }),
      });
      notify('success', `Customer ${created.full_name} Added`);
      setShowQuickCust(false);
      setQcName('');
      setQcMobile('');
      setQcAadhaar('');
      setCustomerSearch('');
      await loadPOSDependencies();
      setSelectedCustomerId(String(created.id));
    } catch (err) {
      notify('error', 'Customer Add Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const resolveRateByPurityCode = (purityCode: string, metalName = 'Gold'): number => {
    const normCode = String(purityCode || '').trim().toUpperCase();
    const match = approvedRates.find((r) => String(r.purity_code || '').toUpperCase() === normCode)?.rate_per_gram;
    if (match && Number(match) > 0) return Number(match);

    const finenessMap: Record<string, number> = {
      '24K': 0.999,
      '22K': 0.916,
      '20K': 0.833,
      '18K': 0.75,
      '14K': 0.585,
      '999S': 0.999,
      '925S': 0.925,
      '900S': 0.9,
      '950PT': 0.95,
    };
    const isSilver = metalName === 'Silver' || normCode.endsWith('S');
    if (isSilver) {
      const s999 = Number(approvedRates.find((r) => r.purity_code === '999S')?.rate_per_gram || 0);
      if (s999 > 0) {
        const factor = finenessMap[normCode] ?? 1;
        return round2(s999 * (normCode === '999S' ? 1 : factor));
      }
      return 0;
    }
    const g24 = Number(approvedRates.find((r) => r.purity_code === '24K')?.rate_per_gram || 0);
    if (g24 > 0 && finenessMap[normCode]) {
      return round2(g24 * finenessMap[normCode]);
    }
    const g22 = Number(approvedRates.find((r) => r.purity_code === '22K')?.rate_per_gram || 0);
    return g22 > 0 ? g22 : 0;
  };

  const resolveActiveApprovedRate = (orn: OrnamentRecord): number => {
    const byId = approvedRates.find((r) => r.purity_id === orn.purity_id)?.rate_per_gram;
    if (byId && Number(byId) > 0) return Number(byId);
    const byCode = approvedRates.find((r) => r.purity_code === orn.purity_code)?.rate_per_gram;
    if (byCode && Number(byCode) > 0) return Number(byCode);
    if (orn.current_metal_rate && Number(orn.current_metal_rate) > 0) return Number(orn.current_metal_rate);
    return resolveRateByPurityCode(orn.purity_code || '22K', orn.metal_name || 'Gold');
  };

  const buildStockCartEntry = (orn: OrnamentRecord): CartItemEntry => {
    const qty = Math.max(1, Math.round(Number(orn.quantity ?? 1)));
    const netW = Number(orn.net_weight || 0);
    const savedRate = Number(orn.metal_rate || 0) > 0 ? Number(orn.metal_rate) : resolveActiveApprovedRate(orn);
    const metalAmount = Number(orn.metal_amount || 0) > 0 ? round2(Number(orn.metal_amount)) : round2(netW * qty * savedRate);
    const wastagePercent = Number(orn.wastage_percent ?? 0);
    const wastageCharge = round2((metalAmount * wastagePercent) / 100);
    return {
      key: `STK-${orn.id}`,
      isNonStock: false,
      ornament: orn,
      ornamentId: orn.id,
      itemName: orn.name,
      categoryName: orn.category_name || 'Ornament',
      hsnCode: orn.hsn_code || (orn.metal_name === 'Silver' ? '7114' : '7113'),
      metalName: orn.metal_name || 'Gold',
      purityName: orn.purity_code || '22K',
      grossWeight: Number(orn.gross_weight || 0),
      stoneWeight: Number(orn.stone_weight || 0),
      netWeight: netW,
      size: orn.size ? String(orn.size) : '',
      quantity: qty,
      lockedRate: savedRate,
      metalAmount,
      makingPerGm: Number(orn.making_per_gm ?? 0),
      makingCharge: Number(orn.making_cost ?? 0),
      wastagePercent,
      wastageCharge,
      stoneValue: Number(orn.stone_cost ?? 0),
      hallmarkCharge: Number(orn.hallmark_charge ?? 0),
      otherCharges: Number(orn.other_cost ?? 0),
      discountAmount: Number(orn.item_discount ?? 0),
      gstRate: 3,
      remarks: orn.remarks ? String(orn.remarks) : '',
      orderStatus: 'Delivered',
    };
  };

  const openCreateNonStockModal = () => {
    const defaultRate = resolveRateByPurityCode('22K', 'Gold');
    setNsMode('custom');
    setNsTemplateId(catalogTemplates[0] ? String(catalogTemplates[0].id) : '');
    setNsItemName('');
    setNsCategory('Ring');
    setNsHsnCode('7113');
    setNsMetal('Gold');
    setNsPurity('22K');
    setNsSize('');
    setNsQty('1');
    setNsGrossWt('4.000');
    setNsExtraCharges('0');
    setNsNetWt('4.000');
    setNsRate(String(defaultRate));
    setNsRateRs(String(round2(4 * defaultRate)));
    setNsMakingPerGm('0');
    setNsMaking('2500');
    setNsHallmarkCharge('0');
    setNsStoneCharge('0');
    setNsDiscount('0');
    setNsGstRate('3');
    setNsRemarks('Made to Order');
    setNsOrderStatus('Pending');
    setShowNonStockModal(true);
  };

  const applyTemplateToNonStockForm = (templateOrnId: string) => {
    setNsTemplateId(templateOrnId);
    const orn = catalogTemplates.find((o) => String(o.id) === templateOrnId);
    if (!orn) return;
    const metal = orn.metal_name === 'Silver' ? 'Silver' : orn.metal_name === 'Gold' ? 'Gold' : 'Other';
    const qty = Math.max(1, Math.round(Number(orn.quantity ?? 1)));
    const netW = Number(orn.net_weight || 0);
    const rate = Number(orn.metal_rate || 0) > 0 ? Number(orn.metal_rate) : resolveActiveApprovedRate(orn);
    const metalRs = Number(orn.metal_amount || 0) > 0 ? round2(Number(orn.metal_amount)) : round2(netW * qty * rate);
    setNsItemName(orn.name);
    setNsCategory(orn.category_name || 'Custom');
    setNsHsnCode(orn.hsn_code || (metal === 'Silver' ? '7114' : '7113'));
    setNsMetal(metal);
    setNsPurity(orn.purity_code || '22K');
    setNsSize(orn.size ? String(orn.size) : '');
    setNsQty(String(qty));
    setNsGrossWt(String(orn.gross_weight || 0));
    setNsNetWt(String(netW));
    setNsRate(String(rate));
    setNsRateRs(String(metalRs));
    setNsMakingPerGm(String(orn.making_per_gm ?? 0));
    setNsMaking(String(orn.making_cost ?? 0));
    setNsStoneCharge(String(orn.stone_cost ?? 0));
    setNsHallmarkCharge(String(orn.hallmark_charge ?? 0));
    setNsExtraCharges(String(orn.other_cost ?? 0));
    setNsDiscount(String(orn.item_discount ?? 0));
    setNsRemarks(orn.remarks ? String(orn.remarks) : 'Not Available in Stock');
  };

  const handleAddNonStockItem = (e: React.FormEvent) => {
    e.preventDefault();
    const itemName = nsItemName.trim();
    if (!itemName) {
      notify('error', 'Item Name Required', 'Enter a jewellery item name.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(nsQty || 1)));
    const grossWt = Number(nsGrossWt || 0);
    const netWt = Number(nsNetWt || grossWt);
    if (!Number.isFinite(netWt) || netWt <= 0) {
      notify('error', 'Invalid Weight', 'Net weight must be greater than 0.');
      return;
    }
    const effGross = grossWt >= netWt ? grossWt : netWt;
    const derivedStoneWt = Math.max(0, Math.round((effGross - netWt) * 1000) / 1000);
    const extraCharges = round2(Number(nsExtraCharges || 0));
    const hallmarkCharge = round2(Number(nsHallmarkCharge || 0));
    const makingPerGm = round2(Number(nsMakingPerGm || 0));
    const making = round2(Number(nsMaking || 0));
    const stoneVal = round2(Number(nsStoneCharge || 0));
    const itemDisc = round2(Number(nsDiscount || 0));
    const gstR = Number(nsGstRate ?? 3);
    const rateInput = Number(nsRate || 0);
    const rateRsInput = nsRateRs.trim() !== '' ? Number(nsRateRs) : NaN;
    const metalVal = Number.isFinite(rateRsInput) && rateRsInput >= 0
      ? round2(rateRsInput)
      : round2(netWt * qty * rateInput);
    const rate = rateInput > 0
      ? round2(rateInput)
      : netWt * qty > 0
        ? round2(metalVal / (netWt * qty))
        : 0;

    if ([rate, metalVal, makingPerGm, making, stoneVal, hallmarkCharge, extraCharges, itemDisc, gstR].some((v) => !Number.isFinite(v) || v < 0)) {
      notify('error', 'Invalid Amounts', 'Rates, charges, GST%, and discount must be non-negative numbers.');
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        key: `NS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        isNonStock: true,
        ornamentId: nsMode === 'template' && nsTemplateId ? Number(nsTemplateId) : undefined,
        itemName,
        categoryName: nsCategory.trim() || 'Custom',
        hsnCode: nsHsnCode.trim() || (nsMetal === 'Silver' ? '7114' : '7113'),
        metalName: nsMetal,
        purityName: nsPurity,
        grossWeight: effGross,
        stoneWeight: derivedStoneWt,
        netWeight: netWt,
        size: nsSize.trim(),
        quantity: qty,
        lockedRate: rate,
        metalAmount: metalVal,
        makingPerGm,
        makingCharge: making,
        wastagePercent: 0,
        wastageCharge: 0,
        stoneValue: stoneVal,
        hallmarkCharge,
        otherCharges: extraCharges,
        discountAmount: itemDisc,
        gstRate: gstR,
        remarks: nsRemarks.trim() || 'Made to Order',
        orderStatus: nsOrderStatus,
      },
    ]);
    setShowNonStockModal(false);
    notify('success', 'Non-Stock Item Added', `${itemName} added to bill without modifying inventory stock.`);
  };

  const populateCartEditModal = (index: number, item: CartItemEntry) => {
    setEditingCartIndex(index);
    setEditItemName(item.itemName || '');
    setEditCategory(item.categoryName || 'Custom');
    setEditHsnCode(item.hsnCode || (item.metalName === 'Silver' ? '7114' : '7113'));
    setEditMetal(item.metalName === 'Silver' ? 'Silver' : item.metalName === 'Gold' ? 'Gold' : 'Other');
    setEditPurity(item.purityName || '22K');
    setEditSize(item.size || '');
    setEditGrossWt(String(item.grossWeight ?? 0));
    setEditNetWt(String(item.netWeight ?? 0));
    setEditQty(String(Math.max(1, item.quantity ?? 1)));
    setEditMetalRate(String(item.lockedRate ?? 0));
    setEditMakingPerGm(String(item.makingPerGm ?? 0));
    setEditMakingCharge(String(item.makingCharge ?? 0));
    setEditWastagePercent(String(item.wastagePercent ?? 0));
    setEditHallmarkCharge(String(item.hallmarkCharge ?? 0));
    setEditStoneCharge(String(item.stoneValue ?? 0));
    setEditExtraCharge(String(item.otherCharges ?? 0));
    setEditGstRate(String(item.gstRate ?? 3));
    setEditDiscount(String(item.discountAmount ?? 0));
    setEditRemarks(item.remarks || '');
  };

  const openEditCartModal = (index: number) => {
    const item = cart[index];
    if (!item) return;
    populateCartEditModal(index, item);
  };

  const handleSaveCartEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCartIndex === null) return;
    const target = cart[editingCartIndex];
    if (!target) return;

    const itemName = editItemName.trim();
    if (!itemName) {
      notify('error', 'Item Name Required', 'Enter a jewellery item name.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(editQty || 1)));
    const grossWeight = round3(Number(editGrossWt || 0));
    const netWeight = round3(Number(editNetWt || 0));
    if (!Number.isFinite(grossWeight) || grossWeight <= 0 || !Number.isFinite(netWeight) || netWeight <= 0) {
      notify('error', 'Invalid Weight', 'Gross weight and Net weight must be greater than 0.');
      return;
    }
    if (netWeight > grossWeight + 0.001) {
      notify('error', 'Invalid Weight', 'Net weight cannot exceed Gross weight.');
      return;
    }
    const stoneWeight = round3(Math.max(0, grossWeight - netWeight));
    const lockedRate = round2(Number(editMetalRate || 0));
    const makingPerGm = round2(Number(editMakingPerGm || 0));
    const makingCharge = round2(Number(editMakingCharge || 0));
    const wastagePercent = round2(Number(editWastagePercent || 0));
    const hallmarkCharge = round2(Number(editHallmarkCharge || 0));
    const stoneValue = round2(Number(editStoneCharge || 0));
    const otherCharges = round2(Number(editExtraCharge || 0));
    const gstRate = Number(editGstRate ?? 3);
    const discountAmount = round2(Number(editDiscount || 0));

    if ([qty, lockedRate, makingPerGm, makingCharge, wastagePercent, hallmarkCharge, stoneValue, otherCharges, gstRate, discountAmount].some((v) => !Number.isFinite(v) || v < 0)) {
      notify('error', 'Invalid Amounts', 'Quantity, rates, wastage%, charges, GST%, and discount must be non-negative numbers.');
      return;
    }

    const metalAmount = round2(netWeight * qty * lockedRate);
    const wastageCharge = round2((metalAmount * wastagePercent) / 100);

    setCart((prev) =>
      prev.map((c, i) =>
        i === editingCartIndex
          ? {
              ...c,
              itemName,
              categoryName: editCategory.trim() || c.categoryName || 'Custom',
              hsnCode: editHsnCode.trim() || (editMetal === 'Silver' ? '7114' : '7113'),
              metalName: editMetal,
              purityName: editPurity.trim() || '22K',
              size: editSize.trim(),
              grossWeight,
              stoneWeight,
              netWeight,
              quantity: qty,
              lockedRate,
              metalAmount,
              makingPerGm,
              makingCharge,
              wastagePercent,
              wastageCharge,
              stoneValue,
              hallmarkCharge,
              otherCharges,
              discountAmount,
              gstRate,
              remarks: editRemarks.trim(),
            }
          : c
      )
    );
    setEditingCartIndex(null);
    notify('success', 'Cart Item Updated', `${itemName} updated and invoice totals recalculated.`);
  };

  const cartNeedsRateSync = cart.some(
    (item) => !item.isNonStock && item.ornament && Math.abs(resolveActiveApprovedRate(item.ornament) - item.lockedRate) > 0.01
  );

  const syncCartToLatestApprovedRates = () => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.isNonStock || !item.ornament) return item;
        const latestRate = resolveActiveApprovedRate(item.ornament);
        const qty = Math.max(1, item.quantity || 1);
        const metalVal = round2(item.netWeight * qty * latestRate);
        const wastageCharge = round2((metalVal * item.wastagePercent) / 100);
        return {
          ...item,
          lockedRate: latestRate,
          metalAmount: metalVal,
          wastageCharge,
        };
      })
    );
    notify('success', 'Cart Updated to Official Approved Rates', 'Cart items recalculated using latest approved showroom rates.');
  };

  const addOrnamentToCart = (orn: OrnamentRecord) => {
    const existingIdx = cart.findIndex((c) => !c.isNonStock && c.ornament?.id === orn.id);
    if (existingIdx >= 0) {
      notify('info', 'Already in cart', `${orn.ornament_code} — opened editor for existing item.`);
      populateCartEditModal(existingIdx, cart[existingIdx]);
      return;
    }
    const entry = buildStockCartEntry(orn);
    const nextIdx = cart.length;
    setCart((prev) => {
      if (prev.some((c) => !c.isNonStock && c.ornament?.id === orn.id)) {
        return prev;
      }
      return [...prev, entry];
    });
    populateCartEditModal(nextIdx, entry);
  };

  const addOrnamentByBarcode = async (rawCode: string) => {
    const cleaned = extractLookupCodeFromScan(rawCode);
    if (!cleaned || posScanBusyRef.current) return;
    posScanBusyRef.current = true;
    setBarcodeLookupError('');
    try {
      const res = await apiFetch<{ ornament: OrnamentRecord; archivedWarning?: string | null }>(
        `/api/ornaments/lookup/${encodeURIComponent(cleaned)}`
      );
      if (Number(res.ornament.is_archived || 0) === 1 || String(res.ornament.status || '').toLowerCase() === 'archived') {
        const msg = res.archivedWarning || `${res.ornament.ornament_code} is Archived and cannot be billed.`;
        setBarcodeLookupError(msg);
        notify('error', 'Archived Ornament', msg);
        return;
      }
      if (res.ornament.status !== 'Available') {
        const msg = `${res.ornament.ornament_code} (${res.ornament.barcode || cleaned}) is ${res.ornament.status} and cannot be billed.`;
        setBarcodeLookupError(msg);
        notify('error', 'Not Available', msg);
        return;
      }
      const existingIdx = cart.findIndex((c) => !c.isNonStock && c.ornament?.id === res.ornament.id);
      if (existingIdx >= 0) {
        setBarcodeInput('');
        setBarcodeLookupError('');
        notify('info', 'Already in cart', `${res.ornament.ornament_code} is already added — opened Edit Invoice Cart Item.`);
        populateCartEditModal(existingIdx, cart[existingIdx]);
        return;
      }
      addOrnamentToCart(res.ornament);
      setBarcodeInput('');
      setBarcodeLookupError('');
      notify(
        'success',
        `Item ${res.ornament.barcode || res.ornament.qr_token || res.ornament.ornament_code} Added`,
        `${res.ornament.name} — opened Edit Invoice Cart Item.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : `No ornament found matching QR / barcode "${cleaned}"`;
      setBarcodeLookupError(msg);
      notify('error', 'Item Not Found', msg);
    } finally {
      posScanBusyRef.current = false;
    }
  };

  const handleBarcodeAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await addOrnamentByBarcode(barcodeInput);
  };

  // Match backend GST & custom GST rate rules exactly
  let totalBaseSum = 0;
  let totalItemTaxable = 0;
  let totalItemGst = 0;
  let hasCustomGstRate = false;
  for (const item of cart) {
    const qty = Math.max(1, item.quantity || 1);
    const metalVal = Number.isFinite(item.metalAmount) ? round2(item.metalAmount) : round2(item.netWeight * qty * item.lockedRate);
    const base = round2(
      Math.max(
        0,
        metalVal + item.makingCharge + item.wastageCharge + item.stoneValue + item.hallmarkCharge + (item.otherCharges || 0) - item.discountAmount
      )
    );
    const gstR = item.gstRate ?? 3;
    if (Math.abs(gstR - 3) > 0.001) hasCustomGstRate = true;
    const lineTaxable = pricingMode === 'inclusive' ? round2(base / (1 + gstR / 100)) : base;
    const lineGst = pricingMode === 'inclusive' ? round2(base - lineTaxable) : round2((lineTaxable * gstR) / 100);
    totalBaseSum = round2(totalBaseSum + base);
    totalItemTaxable = round2(totalItemTaxable + lineTaxable);
    totalItemGst = round2(totalItemGst + lineGst);
  }
  const disc = round2(Math.max(0, Number(discountAmount || 0)));
  let taxableTotal = 0;
  let gstTotal = 0;
  if (!hasCustomGstRate) {
    const afterDisc = round2(Math.max(0, totalBaseSum - disc));
    taxableTotal = pricingMode === 'inclusive' ? round2(afterDisc / 1.03) : afterDisc;
    gstTotal = pricingMode === 'inclusive' ? round2(afterDisc - taxableTotal) : round2(taxableTotal * 0.03);
  } else {
    const ratio = totalBaseSum > 0 ? Math.max(0, (totalBaseSum - disc) / totalBaseSum) : 0;
    taxableTotal = round2(totalItemTaxable * ratio);
    gstTotal = round2(totalItemGst * ratio);
  }
  const grandTotal = round2(taxableTotal + gstTotal);

  const ogGrossNum = useOldGold ? round3(Math.max(0, Number(ogGross || 0))) : 0;
  const ogStoneNum = useOldGold ? round3(Math.max(0, Number(ogStone || 0))) : 0;
  const ogNet =
    useOldGold && ogGrossNum > 0
      ? round3(
          ogNetInput.trim() !== '' && Number.isFinite(Number(ogNetInput))
            ? Math.min(ogGrossNum, Math.max(0, Number(ogNetInput)))
            : Math.max(0, ogGrossNum - ogStoneNum)
        )
      : 0;
  const ogMeltNum = Math.max(0, Number(ogMeltPct || 0));
  const ogFine = useOldGold && ogNet > 0 ? round3(ogNet * (Number(ogPurity || 0) / 100) * (1 - ogMeltNum / 100)) : 0;
  const ogTestingDedNum = round2(Math.max(0, Number(ogTestingDed || 0)));
  const ogComputedVal = useOldGold && ogNet > 0 ? round2(Math.max(0, ogFine * Number(ogRate || 0) - ogTestingDedNum)) : 0;
  const ogFinalVal =
    useOldGold && ogNet > 0
      ? ogFinalOverride.trim() !== '' && Number.isFinite(Number(ogFinalOverride))
        ? round2(Math.max(0, Number(ogFinalOverride)))
        : ogComputedVal
      : 0;

  const maxSavingAllowed = round2(Math.max(0, grandTotal - ogFinalVal));
  const requestedSaving = useSavingBalance ? round2(Math.max(0, Number(savingAdjustInput || 0))) : 0;
  const savingApplied = round2(Math.min(savingSummary.totalAvailableBalance, maxSavingAllowed, requestedSaving));
  const remainingSavingAfterBill = round2(Math.max(0, savingSummary.totalAvailableBalance - savingApplied));
  const payableAfterAdjustments = round2(Math.max(0, grandTotal - ogFinalVal - savingApplied));

  const totalCashBankAllocated = round2(splitPayments.reduce((s, p) => s + Number(p.amount || 0), 0));
  const remainingBalance = round2(Math.max(0, payableAfterAdjustments - totalCashBankAllocated));

  const handleCheckout = async () => {
    if (!selectedCustomerId || cart.length === 0) {
      notify('error', 'Incomplete Bill', 'Select a customer and add at least one jewellery item.');
      return;
    }
    setSubmitting(true);
    const payload = {
      customerId: Number(selectedCustomerId),
      branchId: selectedBranchId || 1,
      calcMethod: 'METHOD_A',
      pricingMode,
      isInterstate,
      rateSourceBasis: 'manual',
      rateSourceProvider: 'Manual Entry',
      rateSourceMarketBasis: 'Jamnagar, Gujarat, India',
      quotationId: convertedQuotationId || undefined,
      discountAmount: disc,
      useSavingBalance: useSavingBalance && savingApplied > 0,
      savingAdjustmentAmount: savingApplied,
      items: cart.map((c) =>
        c.isNonStock
          ? {
              isNonStock: true,
              ornamentId: c.ornamentId,
              itemName: c.itemName,
              categoryName: c.categoryName,
              hsnCode: c.hsnCode || (c.metalName === 'Silver' ? '7114' : '7113'),
              metalName: c.metalName,
              purityName: c.purityName,
              size: c.size || null,
              grossWeight: c.grossWeight,
              stoneWeight: c.stoneWeight,
              netWeight: c.netWeight,
              quantity: c.quantity,
              lockedRate: c.lockedRate,
              metalValue: c.metalAmount,
              makingPerGm: c.makingPerGm ?? 0,
              makingCharge: c.makingCharge,
              wastagePercent: c.wastagePercent,
              wastageCharge: c.wastageCharge,
              stoneValue: c.stoneValue,
              hallmarkCharge: c.hallmarkCharge,
              otherCharges: c.otherCharges || 0,
              discountAmount: c.discountAmount,
              gstRate: c.gstRate,
              remarks: c.remarks,
              orderStatus: c.orderStatus,
            }
          : {
              ornamentId: c.ornamentId,
              itemName: c.itemName,
              categoryName: c.categoryName,
              hsnCode: c.hsnCode || (c.metalName === 'Silver' ? '7114' : '7113'),
              metalName: c.metalName,
              purityName: c.purityName,
              size: c.size || null,
              grossWeight: c.grossWeight,
              stoneWeight: c.stoneWeight,
              netWeight: c.netWeight,
              quantity: c.quantity,
              lockedRate: c.lockedRate,
              metalValue: c.metalAmount,
              makingPerGm: c.makingPerGm ?? 0,
              makingCharge: c.makingCharge,
              wastagePercent: c.wastagePercent,
              wastageCharge: c.wastageCharge,
              stoneValue: c.stoneValue,
              hallmarkCharge: c.hallmarkCharge,
              otherCharges: c.otherCharges || 0,
              discountAmount: c.discountAmount,
              gstRate: c.gstRate,
              remarks: c.remarks,
            }
      ),
      payments: splitPayments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({ mode: p.mode, amount: Number(p.amount), referenceNo: p.referenceNo })),
      oldGold:
        useOldGold && ogGrossNum > 0 && ogNet > 0
          ? {
              itemDescription: ogDesc.trim() || 'Old Gold Exchange',
              description: ogDesc.trim() || 'Old Gold Exchange',
              metalType: ogMetalType,
              purityLabel: ogPurityLabel,
              purityPercent: Number(ogPurity),
              grossWeight: ogGrossNum,
              stoneWeight: ogStoneNum,
              netWeight: ogNet,
              meltingLossPercent: ogMeltNum,
              purchaseRate: Number(ogRate),
              testingDeduction: ogTestingDedNum,
              finalExchangeAmount:
                ogFinalOverride.trim() !== '' && Number.isFinite(Number(ogFinalOverride))
                  ? round2(Math.max(0, Number(ogFinalOverride)))
                  : undefined,
              notes: ogNotes.trim() || undefined,
            }
          : undefined,
    };

    try {
      const created = await apiFetch<{ id: number; invoice_no: string }>('/api/sales/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      notify(
        'success',
        `Invoice ${created.invoice_no} Finalized`,
        savingApplied > 0
          ? `Saving balance adjusted (-${formatINRDecimal(savingApplied)}) & journals posted.`
          : 'Stock, Customer Ledger & Double-Entry Journals posted.'
      );
      setCart([]);
      setConvertedQuotationId(null);
      setSplitPayments([{ mode: 'UPI', amount: '', referenceNo: '' }]);
      setUseOldGold(false);
      setOgGross('');
      setOgStone('0');
      setOgNetInput('');
      setOgNetManual(false);
      setOgTestingDed('0');
      setOgFinalOverride('');
      setOgNotes('');
      await loadPOSDependencies();
      await fetchCustomerSavingAvailability(selectedCustomerId);
      await openInvoiceDetail(created.id);
    } catch (err) {
      notify('error', 'Billing Failed', err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveOfflineDraft = async () => {
    if (!selectedCustomerId || cart.length === 0) return;
    if (cart.some((c) => c.isNonStock)) {
      notify('info', 'Online Checkout Recommended', 'Non-stock items require online checkout.');
      return;
    }
    const cust = customers.find((c) => String(c.id) === selectedCustomerId);
    const draft: OfflineInvoiceDraft = {
      offlineClientId: `OFF-${Date.now()}`,
      createdAt: new Date().toISOString(),
      customerId: Number(selectedCustomerId),
      customerName: cust?.full_name || 'Customer',
      branchId: selectedBranchId || 1,
      calcMethod: 'METHOD_A',
      pricingMode,
      isInterstate,
      items: cart.map((c) => ({
        ornamentId: c.ornamentId!,
        ornamentCode: c.ornament?.ornament_code || 'ITEM',
        ornamentName: c.itemName,
        lockedRate: c.lockedRate,
        makingCharge: c.makingCharge,
        wastageCharge: c.wastageCharge,
        stoneValue: c.stoneValue,
        hallmarkCharge: c.hallmarkCharge,
        otherCharges: c.otherCharges || 0,
      })),
      payments: splitPayments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({ mode: p.mode, amount: Number(p.amount), referenceNo: p.referenceNo })),
      discountAmount: disc,
      totalEstimated: grandTotal,
    };
    await saveOfflineInvoiceDraft(draft);
    setOfflineDrafts(await listOfflineInvoiceDrafts());
    setCart([]);
    notify('info', 'Saved to Offline IndexedDB Queue', 'Draft is NOT finalized until synced with server.');
  };

  const syncOfflineDraft = async (draft: OfflineInvoiceDraft) => {
    try {
      const inv = await apiFetch<{ id: number; invoice_no: string }>('/api/sales/invoices', {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      await removeOfflineInvoiceDraft(draft.offlineClientId);
      setOfflineDrafts(await listOfflineInvoiceDrafts());
      notify('success', `Offline Draft Synced (${inv.invoice_no})`);
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Sync Conflict', err instanceof Error ? err.message : 'Unable to sync');
    }
  };

  const handleReprintInvoice = async (invoiceId: number) => {
    const res = await apiFetch<InvoiceDetail>(`/api/sales/invoices/${invoiceId}/reprint`, { method: 'POST' });
    setInvoiceDetail((prev) => (prev ? { ...prev, ...res } : res));
    notify('success', 'Reprint Logged', `Reprint #${res.invoice?.reprint_count || 1} — historical totals preserved.`);
  };

  const handleUpdateNonStockStatus = async (orderId: number, status: string) => {
    try {
      await apiFetch(`/api/sales/non-stock-orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `Order Status Updated to ${status}`);
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Unable to update order status');
    }
  };

  const handleLinkStockToOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkOrderTarget || !linkOrnamentId) return;
    try {
      await apiFetch(`/api/sales/non-stock-orders/${linkOrderTarget.id}/link-stock`, {
        method: 'POST',
        body: JSON.stringify({ ornamentId: Number(linkOrnamentId) }),
      });
      notify('success', 'Received Stock Linked', `Stock deducted once for ${linkOrderTarget.order_no}.`);
      setLinkOrderTarget(null);
      setLinkOrnamentId('');
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Stock Link Failed', err instanceof Error ? err.message : 'Unable to link stock');
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoiceDetail || !cancelReason.trim()) return;
    try {
      await apiFetch(`/api/sales/invoices/${invoiceDetail.invoice.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      notify('success', 'Invoice Cancelled', 'Ornament returned to Available stock & audit log recorded.');
      setShowCancelBox(false);
      setCancelReason('');
      await loadPOSDependencies();
      await openInvoiceDetail(invoiceDetail.invoice.id);
    } catch (err) {
      notify('error', 'Cancellation Denied', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReturnInvoice = async () => {
    if (!invoiceDetail || !returnReason.trim()) return;
    try {
      await apiFetch(`/api/sales/invoices/${invoiceDetail.invoice.id}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason: returnReason }),
      });
      notify('success', 'Sales Return Processed', 'Stock restored, credit credited to Customer Advance & reversal journal posted.');
      setShowReturnBox(false);
      setReturnReason('');
      await loadPOSDependencies();
      await openInvoiceDetail(invoiceDetail.invoice.id);
    } catch (err) {
      notify('error', 'Sales Return Denied', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/sales/quotations', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(qCustId),
          branchId: selectedBranchId || 1,
          ornamentId: Number(qOrnId),
          validUntil: qValidUntil,
          notes: qNotes,
          rateSourceBasis: 'manual',
        }),
      });
      notify('success', 'Quotation Created');
      setShowNewQuote(false);
      setQNotes('');
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Quotation Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const updateQuotationStatus = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/sales/quotations/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `Quotation marked ${status}`);
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Status Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const convertQuotationToCart = (q: Record<string, any>) => {
    setSelectedCustomerId(String(q.customer_id));
    setConvertedQuotationId(q.id);
    const items = (q.items || []) as Array<{ ornament_id: number }>;
    const matched = items
      .map((qi) => availableOrnaments.find((o) => o.id === qi.ornament_id))
      .filter((o): o is OrnamentRecord => Boolean(o));
    if (matched.length > 0) {
      setCart(matched.map((orn) => buildStockCartEntry(orn)));
      notify('info', `Loaded ${q.quotation_no} into POS Cart`);
    } else {
      notify('info', `Customer pre-selected from ${q.quotation_no}`, 'Quoted piece already sold/reserved; pick a replacement piece.');
    }
    setTab('pos');
  };

  const handleCreateStandaloneOldGold = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const gNum = Number(ogStandaloneGross);
      const sNum = Number(ogStandaloneStone || 0);
      const nNum =
        ogStandaloneNet.trim() !== '' && Number.isFinite(Number(ogStandaloneNet))
          ? Math.min(gNum, Math.max(0, Number(ogStandaloneNet)))
          : Math.max(0, gNum - sNum);
      await apiFetch('/api/sales/old-gold', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(ogStandaloneCustId),
          branchId: selectedBranchId || 1,
          itemDescription: ogStandaloneDesc,
          metalType: ogStandaloneMetalType,
          grossWeight: gNum,
          stoneWeight: sNum,
          netWeight: nNum,
          purityLabel: ogStandalonePurityLabel,
          purityPercent: Number(ogStandalonePurityPct),
          meltingLossPercent: Number(ogStandaloneMeltPct || 0),
          purchaseRate: Number(ogStandaloneRate),
          testingDeduction: Number(ogStandaloneTestingDed || 0),
          finalExchangeAmount:
            ogStandaloneFinalOverride.trim() !== '' && Number.isFinite(Number(ogStandaloneFinalOverride))
              ? round2(Math.max(0, Number(ogStandaloneFinalOverride)))
              : undefined,
          notes: ogStandaloneNotes,
        }),
      });
      notify('success', 'Old Gold Exchange Recorded', 'Customer Advance, Metal Inventory, Metal Ledger & Journal posted.');
      setShowNewOg(false);
      setOgStandaloneDesc('');
      setOgStandaloneGross('');
      setOgStandaloneStone('0');
      setOgStandaloneNet('');
      setOgStandaloneNetManual(false);
      setOgStandaloneTestingDed('0');
      setOgStandaloneFinalOverride('');
      setOgStandaloneNotes('');
      await loadPOSDependencies();
    } catch (err) {
      notify('error', 'Old Gold Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const buildSalesTabReport = (): PrintableReportPayload | null => {
    const branchLabel = selectedBranchId
      ? masters?.branches.find((b) => b.id === selectedBranchId)?.name || `Branch #${selectedBranchId}`
      : 'All Branches';
    if (tab === 'invoices') {
      const sumTotal = invoices.reduce((s, r) => s + Number(r.total_amount || 0), 0);
      const sumPaid = invoices.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
      const sumBal = invoices.reduce((s, r) => s + Number(r.balance_amount || 0), 0);
      return {
        company: masters?.company,
        title: 'Sales & Tax Invoices Register',
        branchLabel,
        filtersSummary: `Invoices Shown: ${invoices.length}`,
        orientation: 'landscape',
        filename: 'Sales_Invoices_Register',
        kpis: [
          { label: 'Invoices Count', value: String(invoices.length) },
          { label: 'Billed Total', value: formatINR(sumTotal) },
          { label: 'Total Paid', value: formatINR(sumPaid) },
          { label: 'Balance Receivable', value: formatINR(sumBal) },
        ],
        columns: [
          { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.2 },
          { key: 'invoice_date', header: 'Date', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.6 },
          { key: 'customer_mobile', header: 'Mobile', widthWeight: 1.1 },
          { key: 'total_amount', header: 'Total (INR)', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'paid_amount', header: 'Paid (INR)', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'balance_amount', header: 'Balance (INR)', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: invoices,
        totalsRow: { invoice_no: 'TOTAL', total_amount: formatINRDecimal(sumTotal), paid_amount: formatINRDecimal(sumPaid), balance_amount: formatINRDecimal(sumBal) },
      };
    }
    if (tab === 'nonstock') {
      const filtered = nonStockOrders.filter((o) => !nsFilterStatus || o.status === nsFilterStatus);
      const sumAmt = filtered.reduce((s, r) => s + Number(r.final_amount || 0), 0);
      const sumMetal = filtered.reduce((s, r) => s + Number(r.metal_amount || round2(Number(r.net_weight || 0) * Math.max(1, Number(r.quantity || 1)) * Number(r.rate_per_gm || 0))), 0);
      const sumMaking = filtered.reduce((s, r) => s + Number(r.making_charge || 0), 0);
      const sumGst = filtered.reduce((s, r) => s + Number(r.gst_amount || 0), 0);
      return {
        company: masters?.company,
        title: 'Non-Stock & Made-to-Order Register',
        branchLabel,
        filtersSummary: `Status: ${nsFilterStatus || 'All'} · ${filtered.length} Orders`,
        orientation: 'landscape',
        filename: 'Non_Stock_Orders',
        columns: [
          { key: 'order_no', header: 'Order #', widthWeight: 1.0 },
          { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.0 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.2 },
          { key: 'item_name', header: 'Item Name', widthWeight: 1.4 },
          { key: 'category_name', header: 'Category', widthWeight: 0.9 },
          { key: 'hsn_code', header: 'HSN', widthWeight: 0.7 },
          { key: 'metal_name', header: 'Metal', widthWeight: 0.7 },
          { key: 'purity_name', header: 'Purity', widthWeight: 0.7 },
          { key: 'size', header: 'Size', widthWeight: 0.7, pdfFormat: (v) => String(v || '-') },
          { key: 'gross_weight', header: 'Gross Wt', align: 'right', widthWeight: 0.8, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'net_weight', header: 'Net Wt', align: 'right', widthWeight: 0.8, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'quantity', header: 'Qty', align: 'right', widthWeight: 0.6, pdfFormat: (v) => String(Number(v || 1)), excelFormat: (v) => Number(v || 1) },
          { key: 'rate_per_gm', header: 'Metal Rate', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'metal_amount', header: 'Metal Amt', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'making_per_gm', header: 'Mk/g (₹/g)', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'making_charge', header: 'Making Chg', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'hallmark_charge', header: 'Hallmark', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'stone_value', header: 'Stone', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'other_charges', header: 'Extra', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'gst_amount', header: 'GST', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'discount_amount', header: 'Discount', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'final_amount', header: 'Final Amt', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'remarks', header: 'Remarks', widthWeight: 1.1, pdfFormat: (v) => String(v || '-') },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: filtered.map((r) => ({
          ...r,
          metal_amount: Number(r.metal_amount || round2(Number(r.net_weight || 0) * Math.max(1, Number(r.quantity || 1)) * Number(r.rate_per_gm || 0))),
        })),
        totalsRow: {
          order_no: 'TOTAL',
          metal_amount: formatINRDecimal(sumMetal),
          making_charge: formatINRDecimal(sumMaking),
          gst_amount: formatINRDecimal(sumGst),
          final_amount: formatINRDecimal(sumAmt),
        },
      };
    }
    if (tab === 'quotations') {
      const sumQuote = quotations.reduce((s, r) => s + Number(r.total_amount || 0), 0);
      return {
        company: masters?.company,
        title: 'Quotations & Customer Orders Register',
        branchLabel,
        filtersSummary: `${quotations.length} Quotations`,
        orientation: 'landscape',
        filename: 'Quotations_Register',
        columns: [
          { key: 'quotation_no', header: 'Quotation #', widthWeight: 1.2 },
          { key: 'quotation_date', header: 'Date', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'valid_until', header: 'Valid Until', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
          { key: 'total_amount', header: 'Total Quote (INR)', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 1.0 },
        ],
        rows: quotations,
        totalsRow: { quotation_no: 'TOTAL', total_amount: formatINRDecimal(sumQuote) },
      };
    }
    if (tab === 'oldgold') {
      const sumOg = oldGoldList.reduce((s, r) => s + Number(r.final_value || 0), 0);
      return {
        company: masters?.company,
        title: 'Old Gold Exchange & Purchase Register',
        branchLabel,
        filtersSummary: `${oldGoldList.length} Old Gold Vouchers`,
        orientation: 'landscape',
        filename: 'Old_Gold_Exchanges',
        columns: [
          { key: 'exchange_no', header: 'Exchange #', widthWeight: 1.1 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
          { key: 'item_description', header: 'Item Description', widthWeight: 1.8 },
          { key: 'purity_label', header: 'Purity', widthWeight: 0.8 },
          { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'fine_gold_gm', header: 'Fine Wt (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'final_value', header: 'Credit Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: oldGoldList,
        totalsRow: { exchange_no: 'TOTAL', final_value: formatINRDecimal(sumOg) },
      };
    }
    return null;
  };

  const openQuotationSlip = (q: Record<string, any>) => {
    setSalesSlipPreview({
      company: masters?.company,
      docType: 'Jewellery Estimate / Quotation',
      docNo: q.quotation_no,
      docDate: q.quotation_date,
      status: q.status,
      partyTitle: 'Customer',
      partyName: q.customer_name,
      metaPairs: [
        { label: 'Valid Until', value: formatDate(q.valid_until) },
        { label: 'Status', value: q.status },
      ],
      columns: [
        { key: 'description', header: 'Ornament / Item', widthWeight: 2.4 },
        { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, format: (v) => Number(v || 0).toFixed(3) },
        { key: 'amount', header: 'Estimate (INR)', align: 'right', widthWeight: 1.3, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: (q.items && q.items.length > 0) ? q.items : [{ description: q.notes || 'Custom Jewellery Quote', net_weight: 0, amount: q.total_amount }],
      summaryRows: [{ label: 'Total Estimated Quote', value: formatINRDecimal(q.total_amount), bold: true }],
      notes: q.notes || 'Estimate subject to prevailing bullion rate at final invoice confirmation.',
      filename: `Quotation_${q.quotation_no}`,
    });
  };

  const openOldGoldSlip = (og: Record<string, any>) => {
    setSalesSlipPreview({
      company: masters?.company,
      docType: 'Old Gold Melting & Exchange Voucher',
      docNo: og.exchange_no,
      docDate: og.created_at || new Date().toISOString().slice(0, 10),
      status: og.status,
      partyTitle: 'Customer',
      partyName: og.customer_name,
      metaPairs: [
        { label: 'Assayed Purity', value: `${og.purity_label} (${og.purity_percent || ''}%)` },
        { label: 'Refinery Fine Gold', value: `${Number(og.fine_gold_gm || 0).toFixed(3)} g` },
      ],
      columns: [
        { key: 'item_description', header: 'Item Description', widthWeight: 2.0 },
        { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, format: (v) => Number(v || 0).toFixed(3) },
        { key: 'fine_gold_gm', header: 'Fine Wt (g)', align: 'right', widthWeight: 1.0, format: (v) => Number(v || 0).toFixed(3) },
        { key: 'final_value', header: 'Credit Value', align: 'right', widthWeight: 1.2, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: [og],
      summaryRows: [{ label: 'Total Customer Exchange Credit', value: formatINRDecimal(og.final_value), bold: true }],
      notes: og.notes || 'Credited against customer advance / POS settlement and transferred to refinery bullion pool.',
      filename: `OldGold_${og.exchange_no}`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
              Sales POS, Quotations &amp; Certificates
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                isOnline
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'Online — Live Billing' : 'Offline — Draft Queue Mode'}
            </span>
          </div>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Rate-locked billing, CGST/SGST &amp; IGST, sales returns, split payments, old gold exchange, offline queue &amp; QR certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'pos' && (
            <ExportToolbar
              compact
              onPrint={() => {
                const rep = buildSalesTabReport();
                if (rep) setSalesReportPreview(rep);
              }}
              onPdf={() => {
                const rep = buildSalesTabReport();
                if (rep) {
                  downloadReportPdf({
                    ...rep,
                    columns: rep.columns.map((c: PrintableReportColumn) => ({ key: c.key, header: c.header, align: c.align, widthWeight: c.widthWeight, format: c.pdfFormat })),
                  });
                }
              }}
              onExcel={() => {
                const rep = buildSalesTabReport();
                if (rep) {
                  downloadReportExcel(rep.filename, [
                    {
                      name: rep.title.slice(0, 28),
                      title: `${masters?.company?.legal_name || masters?.company?.name || 'JewelFlow'} — ${rep.title}`,
                      subtitle: rep.filtersSummary,
                      columns: rep.columns.map((c: PrintableReportColumn) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat })),
                      rows: rep.rows,
                      totalsRow: rep.totalsRow,
                    },
                  ]);
                }
              }}
              onCsv={() => {
                const rep = buildSalesTabReport();
                if (rep) {
                  downloadCsv(
                    rep.filename,
                    rep.columns.map((c: PrintableReportColumn) => c.header),
                    rep.rows.map((r) => rep.columns.map((c: PrintableReportColumn) => (c.excelFormat ? c.excelFormat(r[c.key], r) : r[c.key] ?? '')))
                  );
                }
              }}
            />
          )}
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'pos', l: 'POS Billing' },
              { k: 'invoices', l: `Invoices (${invoices.length})` },
              { k: 'nonstock', l: `Non-Stock Orders (${nonStockOrders.length})` },
              { k: 'quotations', l: `Quotations & Orders (${quotations.length})` },
              { k: 'oldgold', l: `Old Gold (${oldGoldList.length})` },
            ].map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k as typeof tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  tab === t.k ? 'bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm' : 'text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6]'
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: FAST POS BILLING */}
      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Ornament Picker & Cart */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-3">
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[260px] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold">Customer *</label>
                    <button
                      type="button"
                      onClick={() => setShowQuickCust(true)}
                      className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <UserPlus className="w-3 h-3" /> Quick Add Customer
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-5 relative">
                      <Search className="w-3.5 h-3.5 text-[#686259] dark:text-[#A39B8F] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search Name, Mobile or Aadhaar..."
                        aria-label="Search customer by name, mobile, or Aadhaar"
                        className="w-full pl-8 pr-7 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-xs"
                      />
                      {customerSearch && (
                        <button
                          type="button"
                          onClick={() => setCustomerSearch('')}
                          title="Clear customer search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#686259] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="sm:col-span-7">
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                        className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
                      >
                        <option value="">
                          {searchingCustomers
                            ? 'Searching customers...'
                            : customerSearch.trim()
                            ? `Select from ${(searchedCustomers || []).length} match(es)`
                            : 'Select Customer'}
                        </option>
                        {displayedCustomers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.full_name} ({c.mobile}){c.aadhaar_masked ? ` · ${c.aadhaar_masked}` : ''} — Adv {formatINR(c.advance_balance)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {customerSearch.trim() && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#686259] dark:text-[#A39B8F]">
                      <span>
                        {searchingCustomers
                          ? 'Searching customer directory...'
                          : `${(searchedCustomers || []).length} customer match(es)`}
                      </span>
                      {!searchingCustomers &&
                        (searchedCustomers || []).slice(0, 3).map((match) => (
                          <button
                            key={match.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomerId(String(match.id));
                              setCustomers((prev) =>
                                prev.some((p) => p.id === match.id) ? prev : [match, ...prev]
                              );
                            }}
                            className={`rounded border px-1.5 py-0.5 font-medium cursor-pointer ${
                              String(selectedCustomerId) === String(match.id)
                                ? 'border-[#B68938] bg-[#F5EFE2] dark:bg-[#232732] text-[#8F6824] dark:text-[#E8C882]'
                                : 'border-[#E6E0D4] dark:border-[#282C38] hover:border-[#B68938]'
                            }`}
                          >
                            {match.full_name} ({match.mobile}){match.aadhaar_masked ? ` · ${match.aadhaar_masked}` : ''}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openCreateNonStockModal}
                  className="flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-[#8F6824]"
                >
                  <PackagePlus className="w-3.5 h-3.5" /> Create Bill Without Stock
                </button>
              </div>

              {/* Selected Customer Address, Tax & Masked Aadhaar Details */}
              <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1A1D26] border border-[#E6E0D4] dark:border-[#282C38] px-3.5 py-2.5">
                {selectedCustomer ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-[11px]">
                    <div className="sm:col-span-5 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-[#686259] dark:text-[#A39B8F] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#8F6824] dark:text-[#E8C882]" /> Customer Address
                      </p>
                      <p className="text-xs font-medium text-[#1C1917] dark:text-[#F3EFE6] truncate mt-0.5" title={[selectedCustomer.address, selectedCustomer.city, selectedCustomer.state].filter(Boolean).join(', ') || 'Not provided'}>
                        {[selectedCustomer.address, selectedCustomer.city, selectedCustomer.state].filter(Boolean).join(', ') || (
                          <span className="italic text-[#686259] dark:text-[#A39B8F] font-normal">Not provided</span>
                        )}
                      </p>
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-[#686259] dark:text-[#A39B8F]">
                        PAN Number
                      </p>
                      <p className="text-xs font-mono text-[#1C1917] dark:text-[#F3EFE6] mt-0.5 truncate">
                        {selectedCustomer.pan ? (
                          selectedCustomer.pan
                        ) : (
                          <span className="font-sans italic text-[#686259] dark:text-[#A39B8F] text-[11px]">Not provided</span>
                        )}
                      </p>
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-[#686259] dark:text-[#A39B8F]">
                        GST Number
                      </p>
                      <p className="text-xs font-mono text-[#1C1917] dark:text-[#F3EFE6] mt-0.5 truncate">
                        {selectedCustomer.gstin ? (
                          selectedCustomer.gstin
                        ) : (
                          <span className="font-sans italic text-[#686259] dark:text-[#A39B8F] text-[11px]">Unregistered (URD)</span>
                        )}
                      </p>
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-[#686259] dark:text-[#A39B8F]">
                        Aadhaar (Masked)
                      </p>
                      <p className="text-xs font-mono text-[#1C1917] dark:text-[#F3EFE6] mt-0.5 truncate">
                        {selectedCustomer.aadhaar_masked ? (
                          selectedCustomer.aadhaar_masked
                        ) : (
                          <span className="font-sans italic text-[#686259] dark:text-[#A39B8F] text-[11px]">Not provided</span>
                        )}
                      </p>
                    </div>
                    <div className="sm:col-span-1 flex sm:justify-end">
                      {can('update') && (
                        <button
                          type="button"
                          onClick={openEditCustomerModal}
                          title="Edit customer address, PAN, GSTIN & Aadhaar"
                          className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1 text-[10.5px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:border-[#B68938] cursor-pointer"
                        >
                          <Pencil className="w-2.5 h-2.5" /> Edit
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] italic text-[#686259] dark:text-[#A39B8F]">
                    Select a customer above to display their saved billing address, PAN number, GST number, and masked Aadhaar.
                  </p>
                )}
              </div>
            </div>

            {convertedQuotationId && (
              <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#B68938]/50 px-4 py-2 text-xs flex items-center justify-between">
                <span>
                  Linked to Quotation ID <strong>#{convertedQuotationId}</strong> (will mark as Converted on finalize)
                </span>
                <button type="button" onClick={() => setConvertedQuotationId(null)} className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer">
                  Unlink
                </button>
              </div>
            )}

            {/* Available Showroom Pieces Quick Strip + Dedicated Barcode/HUID Scanner */}
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-semibold text-[#686259] dark:text-[#A39B8F]">
                  Available Ready-to-Bill Ornaments (Click to Add to Cart)
                </p>
                <button
                  type="button"
                  onClick={() => setShowBarcodeScanner((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    showBarcodeScanner
                      ? 'bg-[#12141A] text-white border-[#12141A] dark:bg-[#C99E4C] dark:text-[#12141A] dark:border-[#C99E4C]'
                      : 'border-[#E6E0D4] dark:border-[#282C38] text-[#3D3830] dark:text-[#E6E0D4] hover:border-[#B68938]'
                  }`}
                >
                  <Barcode className="w-3.5 h-3.5" />
                  {showBarcodeScanner ? 'Hide Scanner' : 'Scan QR / Barcode / HUID'}
                </button>
              </div>
              {showBarcodeScanner && (
                <div className="mb-3 space-y-1.5">
                  <form onSubmit={handleBarcodeAdd} className="flex flex-wrap gap-2 p-2.5 rounded-lg bg-[#FAF8F4] dark:bg-[#1A1D26] border border-[#E6E0D4] dark:border-[#282C38]">
                    <input
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => {
                        setBarcodeInput(e.target.value);
                        if (barcodeLookupError) setBarcodeLookupError('');
                      }}
                      placeholder="Scan QR Code (JF-...), barcode (e.g. 001), BIS HUID, or SKU"
                      className="flex-1 min-w-[180px] rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setPosCameraOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#B68938] px-3 py-1.5 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Camera
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Find &amp; Add Item
                    </button>
                  </form>
                  {barcodeLookupError && (
                    <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/35 px-3 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                      {barcodeLookupError}
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {availableOrnaments.map((o) => {
                  const cardEntry = buildStockCartEntry(o);
                  const liveEstPreGst = round2(
                    Math.max(
                      0,
                      cardEntry.metalAmount +
                        cardEntry.makingCharge +
                        cardEntry.wastageCharge +
                        cardEntry.stoneValue +
                        cardEntry.hallmarkCharge +
                        cardEntry.otherCharges -
                        cardEntry.discountAmount
                    )
                  );
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => addOrnamentToCart(o)}
                      className="text-left rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-2.5 hover:border-[#B68938] transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      {o.primary_image ? (
                        <img
                          src={o.primary_image}
                          alt={o.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{o.name}</p>
                        <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] font-mono tabular-nums">
                          {o.barcode ? `#${o.barcode} · ` : ''}{o.purity_code} · {o.net_weight}g · {formatINR(liveEstPreGst)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Billing Cart */}
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
                <span className="text-sm font-semibold flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#B68938]" />
                  Invoice Cart ({cart.length} items)
                </span>
                <button
                  type="button"
                  onClick={openCreateNonStockModal}
                  className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                >
                  + Add Custom / Non-Stock Item
                </button>
              </div>
              {cart.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
                  Select an ornament above, scan a barcode, or click "Create Bill Without Stock" to add a custom item.
                </p>
              ) : (
                <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {cart.map((item, idx) => {
                    const qty = Math.max(1, item.quantity || 1);
                    const metalVal = Number.isFinite(item.metalAmount) ? round2(item.metalAmount) : round2(item.netWeight * qty * item.lockedRate);
                    const linePreGst = round2(
                      Math.max(
                        0,
                        metalVal + item.makingCharge + item.wastageCharge + item.stoneValue + item.hallmarkCharge + (item.otherCharges || 0) - item.discountAmount
                      )
                    );
                    return (
                      <div key={item.key} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                        <div className="min-w-0 flex-1 flex items-start gap-3">
                          {item.ornament?.primary_image ? (
                            <img
                              src={item.ornament.primary_image}
                              alt={item.itemName}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-md object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-md bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-center shrink-0 text-[#B68938]">
                              <ShoppingBag className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                                {item.ornament?.ornament_code ? `${item.ornament.ornament_code} · ` : ''}
                                {item.itemName}
                                {qty > 1 ? ` × ${qty}` : ''}
                              </p>
                              <span className="text-[10px] text-[#686259] dark:text-[#A39B8F]">
                                {item.categoryName}
                              </span>
                            {item.isNonStock && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-semibold">
                                Non-Stock · {item.orderStatus}
                              </span>
                            )}
                          </div>
                          <p className="text-[#686259] dark:text-[#A39B8F] font-mono mt-0.5 tabular-nums break-words">
                            {item.metalName} {item.purityName}{item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}{item.size ? ` · Size ${item.size}` : ''} · Gross {item.grossWeight}g · Net {item.netWeight}g × ₹{item.lockedRate}/g = {formatINR(metalVal)}
                            {item.makingCharge > 0 || Number(item.makingPerGm || 0) > 0
                              ? ` + Mk ${formatINR(item.makingCharge)}${Number(item.makingPerGm || 0) > 0 ? ` (₹${item.makingPerGm}/g)` : ''}`
                              : ''}
                            {item.wastageCharge > 0 ? ` + Wst ${formatINR(item.wastageCharge)}` : ''}
                            {item.stoneValue > 0 ? ` + Stn ${formatINR(item.stoneValue)}` : ''}
                            {item.hallmarkCharge > 0 ? ` + HM ${formatINR(item.hallmarkCharge)}` : ''}
                            {(item.otherCharges || 0) > 0 ? ` + Extra ${formatINR(item.otherCharges)}` : ''}
                            {item.discountAmount > 0 ? ` - Disc ${formatINR(item.discountAmount)}` : ''}
                            {` · GST ${item.gstRate ?? 3}%`}
                          </p>
                          {item.remarks && (
                            <p className="text-[11px] italic text-[#8F6824] dark:text-[#E8C882] mt-0.5">
                              Remark: {item.remarks}
                            </p>
                          )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-sm tabular-nums">{formatINR(linePreGst)}</span>
                          <button
                            type="button"
                            onClick={() => openEditCartModal(idx)}
                            aria-label="Edit Cart Item"
                            title="Edit Cart Item"
                            className="p-1.5 rounded-md text-[#8F6824] dark:text-[#E8C882] hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Delete Cart Item"
                            title="Remove Cart Item"
                            className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Offline Draft Queue */}
            {offlineDrafts.length > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <WifiOff className="w-4 h-4" />
                  Local Offline Drafts (IndexedDB — Auto-Syncs When Online)
                </div>
                {offlineDrafts.map((d) => (
                  <div key={d.offlineClientId} className="flex items-center justify-between bg-white dark:bg-[#151820] rounded-lg border border-amber-200 dark:border-amber-900/60 px-3 py-2 text-xs">
                    <span>
                      {d.offlineClientId} · {d.customerName} · {d.items.length} pcs ({formatINR(d.totalEstimated)})
                    </span>
                    <button
                      onClick={() => syncOfflineDraft(d)}
                      className="flex items-center gap-1 text-[#8F6824] dark:text-[#E8C882] font-semibold hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sync Now
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Totals, GST Mode, Old Gold Exchange & Split Payments */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4 text-xs">
              <h2 className="text-sm font-semibold">Bill Summary & Split Settlement</h2>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pricingMode}
                  onChange={(e) => setPricingMode(e.target.value as 'exclusive' | 'inclusive')}
                  className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5 text-[11px] font-semibold"
                >
                  <option value="exclusive">GST Exclusive (+3%)</option>
                  <option value="inclusive">GST Inclusive (3%)</option>
                </select>
                <select
                  value={isInterstate ? 'igst' : 'cgst'}
                  onChange={(e) => setIsInterstate(e.target.value === 'igst')}
                  className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5 text-[11px] font-semibold"
                >
                  <option value="cgst">Intra-State (CGST+SGST)</option>
                  <option value="igst">Inter-State (IGST 3%)</option>
                </select>
              </div>

              <div className="space-y-1.5 pb-3 border-b border-[#E6E0D4] dark:border-[#282C38] tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#686259] dark:text-[#A39B8F]">Taxable Value</span>
                  <span className="font-mono">{formatINR(taxableTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#686259] dark:text-[#A39B8F]">Discount (₹)</span>
                  <input
                    type="number"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-24 text-right rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                  />
                </div>
                <div className="flex justify-between">
                  <span className="text-[#686259] dark:text-[#A39B8F]">
                    {isInterstate ? 'IGST (3%)' : 'GST (1.5% CGST + 1.5% SGST)'}
                  </span>
                  <span className="font-mono">{formatINR(gstTotal)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-1 text-[#1C1917] dark:text-[#F3EFE6]">
                  <span>Jewellery Total</span>
                  <span className="font-mono">{formatINR(grandTotal)}</span>
                </div>
              </div>

              {/* Customer Monthly Saving Scheme Adjustment */}
              <div className="space-y-2 pb-3 border-b border-[#E6E0D4] dark:border-[#282C38]">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useSavingBalance}
                      disabled={savingSummary.totalAvailableBalance <= 0}
                      onChange={(e) => {
                        setUseSavingBalance(e.target.checked);
                        if (e.target.checked && Number(savingAdjustInput) <= 0) {
                          setSavingAdjustInput(String(Math.min(savingSummary.totalAvailableBalance, maxSavingAllowed)));
                        }
                      }}
                      className="accent-[#B68938]"
                    />
                    <PiggyBank className="w-3.5 h-3.5 text-emerald-700" />
                    Use Customer Advance / Saving Balance
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Avail {formatINRDecimal(savingSummary.totalAvailableBalance)}
                  </span>
                </div>
                {savingSummary.totalAvailableBalance > 0 && useSavingBalance && (
                  <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-900 dark:text-emerald-300">Adjust Amount (₹)</span>
                      <input
                        type="number"
                        min="0"
                        max={Math.min(savingSummary.totalAvailableBalance, maxSavingAllowed)}
                        step="0.01"
                        value={savingAdjustInput}
                        onChange={(e) => setSavingAdjustInput(e.target.value)}
                        className="w-28 text-right rounded border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-[#1C2029] px-2 py-1 font-mono font-semibold"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-emerald-800 dark:text-emerald-300">
                      <span>Previous monthly deposits adjusted</span>
                      <span className="font-mono font-bold">-{formatINRDecimal(savingApplied)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      <span>Remaining payable after scheme</span>
                      <span className="font-mono">{formatINRDecimal(payableAfterAdjustments)}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-[#686259] dark:text-[#A39B8F]">
                      <span>Remaining Saving Balance</span>
                      <span className="font-mono">{formatINRDecimal(remainingSavingAfterBill)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Old Gold Exchange Toggle */}
              <div className="space-y-2 pb-3 border-b border-[#E6E0D4] dark:border-[#282C38]">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useOldGold}
                    onChange={(e) => setUseOldGold(e.target.checked)}
                    className="accent-[#B68938]"
                  />
                  <Scale className="w-3.5 h-3.5 text-[#B68938]" />
                  Adjust Old Gold Exchange
                </label>
                {useOldGold && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      value={ogDesc}
                      onChange={(e) => setOgDesc(e.target.value)}
                      placeholder="Item Description *"
                      className="col-span-2 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5"
                    />
                    <select
                      value={ogMetalType}
                      onChange={(e) => setOgMetalType(e.target.value as 'Gold' | 'Silver' | 'Platinum')}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5"
                    >
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                      <option value="Platinum">Platinum</option>
                    </select>
                    <select
                      value={ogPurityLabel}
                      onChange={(e) => {
                        const lbl = e.target.value;
                        setOgPurityLabel(lbl);
                        if (lbl === '24K') setOgPurity('99.5');
                        else if (lbl === '22K') setOgPurity('91.6');
                        else if (lbl === '20K') setOgPurity('83.3');
                        else if (lbl === '18K') setOgPurity('75.0');
                        else if (lbl === '14K') setOgPurity('58.5');
                        else if (lbl === '999S') setOgPurity('99.9');
                      }}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5"
                    >
                      <option value="22K">22K</option>
                      <option value="24K">24K</option>
                      <option value="20K">20K</option>
                      <option value="18K">18K</option>
                      <option value="14K">14K</option>
                      <option value="999S">999S</option>
                    </select>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Purity %</label>
                      <input
                        type="number"
                        step="0.1"
                        value={ogPurity}
                        onChange={(e) => setOgPurity(e.target.value)}
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Gross Wt (g) *</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ogGross}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOgGross(val);
                          if (!ogNetManual) {
                            const g = Number(val || 0);
                            const s = Number(ogStone || 0);
                            setOgNetInput(val === '' ? '' : Math.max(0, g - s).toFixed(3));
                          }
                        }}
                        placeholder="0.000"
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Stone / Dust (g)</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ogStone}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOgStone(val);
                          if (!ogNetManual && ogGross !== '') {
                            const g = Number(ogGross || 0);
                            const s = Number(val || 0);
                            setOgNetInput(Math.max(0, g - s).toFixed(3));
                          }
                        }}
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Net Wt (g) *</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ogNetInput}
                        onChange={(e) => {
                          setOgNetManual(e.target.value.trim() !== '');
                          setOgNetInput(e.target.value);
                        }}
                        placeholder="Editable"
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Melt Loss %</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="50"
                        value={ogMeltPct}
                        onChange={(e) => setOgMeltPct(e.target.value)}
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Applicable Rate ₹/g</label>
                      <input
                        type="number"
                        step="0.01"
                        value={ogRate}
                        onChange={(e) => {
                          ogRateEditedRef.current = true;
                          setOgRate(e.target.value);
                        }}
                        placeholder="Rate ₹/g"
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Testing Ded. (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ogTestingDed}
                        onChange={(e) => setOgTestingDed(e.target.value)}
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#686259] mb-0.5">Final Exchange (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ogFinalOverride}
                        onChange={(e) => setOgFinalOverride(e.target.value)}
                        placeholder={ogComputedVal > 0 ? ogComputedVal.toFixed(2) : 'Auto'}
                        className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono font-semibold"
                      />
                    </div>
                    <input
                      type="text"
                      value={ogNotes}
                      onChange={(e) => setOgNotes(e.target.value)}
                      placeholder="Assay / testing notes (optional)"
                      className="col-span-2 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1"
                    />
                    <div className="col-span-2 flex justify-between font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <span className="text-[#686259] dark:text-[#A39B8F] font-normal">
                        {ogNet > 0 ? `${ogFine.toFixed(3)}g fine (${ogMeltNum}% melt)` : 'Fine wt basis'}
                      </span>
                      <span>Old Gold Credit: -{formatINRDecimal(ogFinalVal)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Split Payment Modes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Split Payments</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSplitPayments([{ mode: 'UPI', amount: String(payableAfterAdjustments), referenceNo: '' }])
                      }
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Fill Remaining
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitPayments((prev) => [...prev, { mode: 'Cash', amount: '', referenceNo: '' }])}
                      className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Mode
                    </button>
                  </div>
                </div>

                {splitPayments.map((sp, i) => (
                  <div key={i} className="grid grid-cols-12 gap-1.5">
                    <select
                      value={sp.mode}
                      onChange={(e) =>
                        setSplitPayments((prev) => prev.map((x, idx) => (idx === i ? { ...x, mode: e.target.value } : x)))
                      }
                      className="col-span-4 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank">Bank / NEFT</option>
                      <option value="Advance">Advance</option>
                    </select>
                    <input
                      type="number"
                      value={sp.amount}
                      onChange={(e) =>
                        setSplitPayments((prev) => prev.map((x, idx) => (idx === i ? { ...x, amount: e.target.value } : x)))
                      }
                      placeholder="Amount ₹"
                      className="col-span-5 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono"
                    />
                    <input
                      type="text"
                      value={sp.referenceNo}
                      onChange={(e) =>
                        setSplitPayments((prev) => prev.map((x, idx) => (idx === i ? { ...x, referenceNo: e.target.value } : x)))
                      }
                      placeholder="Ref"
                      className="col-span-3 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono"
                    />
                  </div>
                ))}

                <div className="flex justify-between pt-2 text-xs font-semibold">
                  <span className="text-[#686259] dark:text-[#A39B8F]">Remaining Balance Due (Credit)</span>
                  <span className={`font-mono ${remainingBalance > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {formatINR(remainingBalance)}
                  </span>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={submitting || cart.length === 0}
                  onClick={handleCheckout}
                  className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold hover:bg-[#232732] dark:hover:bg-[#E8C882] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Finalizing Invoice...' : 'Finalize & Issue Invoice'}
                </button>
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={handleSaveOfflineDraft}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] py-2 font-medium text-[#686259] dark:text-[#A39B8F] hover:border-[#B68938] disabled:opacity-50 cursor-pointer"
                >
                  Save Offline Draft (IndexedDB)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INVOICES LIST & DRILL-DOWN */}
      {tab === 'invoices' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Invoice #</th>
                  <th className="text-left px-4 py-3">Date & Branch</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-right px-4 py-3">Total</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-right px-4 py-3">Balance</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoiceDetail(inv.id)}
                    className="hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029]/60 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{inv.invoice_no}</td>
                    <td className="px-4 py-3">
                      {formatDate(inv.invoice_date)} · {inv.branch_name}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {inv.customer_name} <span className="text-[#686259] dark:text-[#A39B8F]">({inv.customer_mobile})</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatINR(inv.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatINR(inv.paid_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatINR(inv.balance_amount)}
                    </td>
                    <td className="px-4 py-3 font-semibold">{inv.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {invoiceDetail && (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E0D4] dark:border-[#282C38] pb-4">
                <div>
                  <p className="text-xs text-[#8F6824] dark:text-[#E8C882] font-semibold">
                    Tax Invoice · {invoiceDetail.invoice.status} · {invoiceDetail.invoice.branch_name}
                  </p>
                  <h2 className="font-display text-2xl font-semibold mt-0.5">
                    {invoiceDetail.invoice.invoice_no} — {invoiceDetail.invoice.customer_name}
                  </h2>
                  <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">
                    {invoiceDetail.invoice.customer_address} · Mobile: {invoiceDetail.invoice.customer_mobile}
                    {' · '}CGST {formatINR(invoiceDetail.invoice.cgst_amount || 0)} / SGST {formatINR(invoiceDetail.invoice.sgst_amount || 0)} / IGST {formatINR(invoiceDetail.invoice.igst_amount || 0)}
                  </p>
                  {(invoiceDetail.invoice as any).rate_source_basis && (
                    <p className="text-[11px] font-mono text-[#8F6824] dark:text-[#E8C882] mt-1">
                      Rate Basis: {(invoiceDetail.invoice as any).rate_source_provider || ((invoiceDetail.invoice as any).rate_source_basis === 'manual' ? 'Manual Entry' : String((invoiceDetail.invoice as any).rate_source_basis))}
                    </p>
                  )}
                </div>
                <div className="no-print flex flex-wrap gap-2">
                  <button
                    onClick={() => setPrintPreviewOpen(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] px-3 py-1.5 text-xs font-semibold hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Preview / Bill / PDF
                  </button>
                  <button
                    onClick={async () => {
                      await handleReprintInvoice(invoiceDetail.invoice.id);
                      setPrintPreviewOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reprint Bill
                  </button>
                  {invoiceDetail.certificates[0] && (
                    <button
                      onClick={() => setActiveCert(invoiceDetail.certificates[0])}
                      className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-[#C99E4C] dark:text-[#12141A]" /> Digital Certificate
                    </button>
                  )}
                  {can('approve') && invoiceDetail.invoice.status === 'Finalized' && (
                    <>
                      <button
                        onClick={() => {
                          setShowReturnBox((v) => !v);
                          setShowCancelBox(false);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Sales Return
                      </button>
                      <button
                        onClick={() => {
                          setShowCancelBox((v) => !v);
                          setShowReturnBox(false);
                        }}
                        className="rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Cancel Invoice
                      </button>
                    </>
                  )}
                </div>
              </div>

              {showCancelBox && (
                <div className="no-print rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/35 p-4 flex flex-wrap gap-3 items-center">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Mandatory cancellation audit reason..."
                    className="flex-1 rounded border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#1C2029] px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={handleCancelInvoice}
                    className="rounded bg-red-700 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Confirm Cancellation
                  </button>
                  <button onClick={() => setShowCancelBox(false)} className="text-xs text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                    Dismiss
                  </button>
                </div>
              )}

              {showReturnBox && (
                <div className="no-print rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-wrap gap-3 items-center">
                  <input
                    type="text"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Sales return / exchange reason (restores stock & credits Customer Advance)..."
                    className="flex-1 rounded border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#1C2029] px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={handleReturnInvoice}
                    className="rounded bg-amber-800 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Process Return Credit
                  </button>
                  <button onClick={() => setShowReturnBox(false)} className="text-xs text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                    Dismiss
                  </button>
                </div>
              )}

              {/* Line Items — 14 Bill Columns (GST, Discount & Amount shown in Summary Totals only) */}
              <div className="overflow-x-auto rounded-lg border border-[#E6E0D4] dark:border-[#282C38]">
                <table className="w-full text-[11px] min-w-[980px]">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-2.5 py-2 whitespace-nowrap">Item Name</th>
                      <th className="text-left px-2 py-2 whitespace-nowrap">Category</th>
                      <th className="text-center px-2 py-2 whitespace-nowrap">HSN Code</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Qty</th>
                      <th className="text-left px-2 py-2 whitespace-nowrap">Metal Type</th>
                      <th className="text-left px-2 py-2 whitespace-nowrap">Purity</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Gross Wt.</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Net Wt.</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Metal Rate</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Metal Rs.</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Stone Chg.</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Making Chg.</th>
                      <th className="text-right px-2 py-2 whitespace-nowrap">Hallmark Chg.</th>
                      <th className="text-right px-2.5 py-2 whitespace-nowrap">Extra Chg.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {invoiceDetail.items.map((it) => {
                      const qty = Number(it.quantity || 1);
                      const metalRs = Number(it.metal_value ?? round2(Number(it.net_weight || 0) * qty * Number(it.locked_rate_per_gm || 0)));
                      const wastageVal = Number(it.wastage_charge || 0);
                      const hsnCode = String(it.hsn_code || '').trim() || (String(it.metal_name || '').toLowerCase() === 'silver' ? '7114' : '7113');
                      return (
                        <tr key={it.id} className="hover:bg-[#FAF8F4]/60 dark:hover:bg-[#1C2029]/60">
                          <td className="px-2.5 py-2">
                            <div className="flex items-center gap-2">
                              {it.image_url && (
                                <img
                                  src={it.image_url}
                                  alt={it.ornament_name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold flex items-center gap-1 flex-wrap">
                                  <span>{it.ornament_name}</span>
                                  {Number(it.is_non_stock) === 1 && (
                                    <span className="px-1 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[9px] font-semibold">
                                      Non-Stock
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-[#686259] dark:text-[#A39B8F]">
                                  {it.ornament_code}{it.huid ? ` · HUID ${it.huid}` : ''}{it.size ? ` · Size ${it.size}` : ''}
                                </div>
                                {it.remarks && (
                                  <div className="text-[10px] italic text-[#8F6824] dark:text-[#E8C882]">{it.remarks}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-[#686259] dark:text-[#A39B8F] whitespace-nowrap">{it.category_name || '—'}</td>
                          <td className="px-2 py-2 text-center font-mono whitespace-nowrap">{hsnCode}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">{qty}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{it.metal_name || '—'}</td>
                          <td className="px-2 py-2 font-mono whitespace-nowrap">{it.purity_name || '—'}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatGm(it.gross_weight)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatGm(it.net_weight)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatINRDecimal(it.locked_rate_per_gm)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatINRDecimal(metalRs)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatINRDecimal(it.stone_value || 0)}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{formatINRDecimal(it.making_charge || 0)}</div>
                            {Number(it.making_per_gm || 0) > 0 && (
                              <div className="text-[9px] text-[#8F6824] dark:text-[#E8C882]">
                                {formatINRDecimal(it.making_per_gm)}/g
                              </div>
                            )}
                            {wastageVal > 0 && (
                              <div className="text-[9px] text-[#686259]">+Wst {formatINRDecimal(wastageVal)}</div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatINRDecimal(it.hallmark_charge || 0)}</td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">{formatINRDecimal(it.other_charges || 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Linked Payments & Double-Entry Accounting Journals */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-2">
                  <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Split Payments & Adjustments</p>
                  {Number(invoiceDetail.invoice.saving_adjustment || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span>Previous monthly deposits adjusted</span>
                      <span className="font-mono">-{formatINRDecimal(invoiceDetail.invoice.saving_adjustment)}</span>
                    </div>
                  )}
                  {(invoiceDetail.savingAdjustments || []).map((sa) => (
                    <div key={sa.id} className="flex justify-between text-[11px] text-[#686259]">
                      <span>Scheme {sa.account_no} ({sa.status})</span>
                      <span className="font-mono">{formatINRDecimal(sa.adjusted_amount)}</span>
                    </div>
                  ))}
                  {invoiceDetail.payments.map((p) => (
                    <div key={p.id} className="flex justify-between text-[#686259] dark:text-[#A39B8F]">
                      <span>
                        {p.voucher_no} · {p.payment_mode} ({p.reference_no || 'Verified'})
                      </span>
                      <span className="font-mono font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                  {invoiceDetail.oldGoldExchanges.map((og) => (
                    <div key={og.id} className="flex justify-between text-[#8F6824] dark:text-[#E8C882]">
                      <span>
                        Old Gold {og.exchange_no} ({og.net_weight}g)
                      </span>
                      <span className="font-mono font-semibold">{formatINR(og.final_value)}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-2">
                  <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Auto-Posted Double-Entry Journals</p>
                  {invoiceDetail.accountingEntries.map((je) => (
                    <div key={je.id} className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-2 first:border-t-0 first:pt-0">
                      <p className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">
                        {je.voucher_no} · {je.voucher_type}
                      </p>
                      {(je.lines || je.items || []).map((line) => (
                        <div key={line.id} className="flex justify-between text-[#686259] dark:text-[#A39B8F]">
                          <span>
                            {line.account_code} {line.account_name}
                          </span>
                          <span className="font-mono tabular-nums">
                            {line.debit > 0 ? `Dr ${formatINR(line.debit)}` : `Cr ${formatINR(line.credit)}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: NON-STOCK / MADE-TO-ORDER ORDERS */}
      {tab === 'nonstock' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="font-semibold text-sm">Non-Stock &amp; Made-to-Order Supply Lifecycle</h3>
              <p className="text-[#686259] dark:text-[#A39B8F]">
                Track orders created via "Create Bill Without Stock" and link physical stock once received (no negative or duplicate deductions).
              </p>
            </div>
            <select
              value={nsFilterStatus}
              onChange={(e) => setNsFilterStatus(e.target.value)}
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
            >
              <option value="">All Statuses</option>
              {['Pending', 'Ordered', 'In Production', 'Ready', 'Delivered', 'Cancelled'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259]">
                <tr>
                  <th className="text-left px-4 py-3">Order / Invoice</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Item, Category, Metal &amp; Weights</th>
                  <th className="text-right px-4 py-3">Rate, Making &amp; Charges</th>
                  <th className="text-right px-4 py-3">Final Amount</th>
                  <th className="text-left px-4 py-3">Supply Status</th>
                  <th className="text-right px-4 py-3">Stock Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {nonStockOrders
                  .filter((o) => !nsFilterStatus || o.status === nsFilterStatus)
                  .map((o) => {
                    const qty = Math.max(1, Number(o.quantity || 1));
                    const metalAmt = Number(o.metal_amount || round2(Number(o.net_weight || 0) * qty * Number(o.rate_per_gm || 0)));
                    return (
                    <tr key={o.id}>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="font-mono font-semibold text-[#8F6824]">{o.order_no}</div>
                        <div className="text-[11px] font-mono text-[#686259]">{o.invoice_no}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium">{o.customer_name}</div>
                        <div className="text-[11px] text-[#686259]">{o.customer_mobile}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold">
                          {o.item_name} {qty > 1 ? `× ${qty}` : ''}
                        </div>
                        <div className="text-[11px] text-[#686259] font-mono">
                          {o.category_name || 'Custom'} · HSN {o.hsn_code || '7113'} · {o.metal_name} {o.purity_name}
                          {o.size ? ` · Size ${o.size}` : ''}
                        </div>
                        <div className="text-[11px] text-[#686259] font-mono">
                          Gross {Number(o.gross_weight || 0).toFixed(3)}g · Net {Number(o.net_weight || 0).toFixed(3)}g · Qty {qty}
                        </div>
                        {o.remarks && (
                          <div className="text-[11px] italic text-[#8F6824] dark:text-[#E8C882]">Remark: {o.remarks}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono text-[11px] space-y-0.5 whitespace-nowrap">
                        <div>Metal: {formatINRDecimal(o.rate_per_gm || 0)}/g = {formatINRDecimal(metalAmt)}</div>
                        <div>
                          Making: {formatINRDecimal(o.making_charge || 0)}
                          {Number(o.making_per_gm || 0) > 0 ? ` (${formatINRDecimal(o.making_per_gm)}/g)` : ''}
                        </div>
                        <div className="text-[#686259]">
                          HM {formatINRDecimal(o.hallmark_charge || 0)} · Stn {formatINRDecimal(o.stone_value || 0)} · Ext {formatINRDecimal(o.other_charges || 0)}
                        </div>
                        <div className="text-[#686259]">
                          GST ({Number(o.gst_rate ?? 3)}%): {formatINRDecimal(o.gst_amount || 0)}
                          {Number(o.discount_amount || 0) > 0 ? ` · Disc -${formatINRDecimal(o.discount_amount)}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono font-semibold whitespace-nowrap">{formatINRDecimal(o.final_amount)}</td>
                      <td className="px-4 py-3">
                        <select
                          value={o.status}
                          disabled={o.status === 'Cancelled' || o.status === 'Returned'}
                          onChange={(e) => handleUpdateNonStockStatus(o.id, e.target.value)}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-xs font-semibold"
                        >
                          {['Pending', 'Ordered', 'In Production', 'Ready', 'Delivered'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {Number(o.stock_deducted) === 1 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-mono text-[11px] font-semibold">
                            Linked ({o.linked_ornament_code || `#${o.linked_ornament_id}`})
                          </span>
                        ) : o.status === 'Cancelled' || o.status === 'Returned' ? (
                          <span className="text-[11px] text-[#686259]">Closed</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setLinkOrderTarget(o);
                              setLinkOrnamentId(availableOrnaments[0] ? String(availableOrnaments[0].id) : '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#B68938] text-[#8F6824] font-semibold text-[11px] cursor-pointer hover:bg-[#F5EFE2]"
                          >
                            <Link2 className="w-3 h-3" /> Link Received Stock
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: QUOTATIONS & CUSTOMER ORDERS */}
      {tab === 'quotations' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            {can('create') && (
              <button
                type="button"
                onClick={() => setShowNewQuote((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Estimate / Quotation
              </button>
            )}
          </div>

          {showNewQuote && (
            <form onSubmit={handleCreateQuotation} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <select value={qCustId} onChange={(e) => setQCustId(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                ))}
              </select>
              <select value={qOrnId} onChange={(e) => setQOrnId(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                {availableOrnaments.map((o) => (
                  <option key={o.id} value={o.id}>{o.ornament_code} · {o.name} ({formatINR(o.selling_price)})</option>
                ))}
              </select>
              <input type="date" value={qValidUntil} onChange={(e) => setQValidUntil(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              <div className="flex gap-2">
                <input type="text" value={qNotes} onChange={(e) => setQNotes(e.target.value)} placeholder="Notes / Custom spec" className="flex-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2" />
                <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">Save</button>
              </div>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Quotation #</th>
                  <th className="text-left px-4 py-3">Date / Valid Until</th>
                  <th className="text-left px-4 py-3">Customer & Items</th>
                  <th className="text-right px-4 py-3">Total Quote</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {quotations.map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{q.quotation_no}</td>
                    <td className="px-4 py-3">
                      {formatDate(q.quotation_date)} → {formatDate(q.valid_until)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{q.customer_name}</div>
                      <div className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                        {(q.items || []).map((it: any) => it.description).join(', ') || q.notes}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatINR(q.total_amount)}</td>
                    <td className="px-4 py-3 font-semibold">{q.status}</td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openQuotationSlip(q)}
                        className="inline-flex items-center gap-1 rounded border border-[#B68938]/50 text-[#8F6824] dark:text-[#E8C882] px-2 py-1 font-semibold hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer"
                      >
                        <Printer className="w-3 h-3" /> Print / PDF
                      </button>
                      {q.status === 'Open' && (
                        <>
                          <button onClick={() => updateQuotationStatus(q.id, 'Approved')} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-semibold hover:border-[#B68938] cursor-pointer">
                            Approve
                          </button>
                          <button onClick={() => updateQuotationStatus(q.id, 'Rejected')} className="rounded border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 px-2 py-1 font-semibold cursor-pointer">
                            Reject
                          </button>
                        </>
                      )}
                      {q.status === 'Approved' && (
                        <button onClick={() => updateQuotationStatus(q.id, 'Order Confirmed')} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-semibold hover:border-[#B68938] cursor-pointer">
                          Confirm Order
                        </button>
                      )}
                      {q.status === 'Order Confirmed' && (
                        <button onClick={() => updateQuotationStatus(q.id, 'Ready')} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-semibold hover:border-[#B68938] cursor-pointer">
                          Mark Ready
                        </button>
                      )}
                      {!['Converted', 'Rejected'].includes(q.status) && (
                        <button
                          onClick={() => convertQuotationToCart(q)}
                          className="inline-flex items-center gap-1 rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-2.5 py-1 font-semibold cursor-pointer"
                        >
                          Bill in POS <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: OLD GOLD EXCHANGES */}
      {tab === 'oldgold' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            {can('create') && (
              <button
                type="button"
                onClick={() => setShowNewOg((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Record Standalone Old Gold Purchase
              </button>
            )}
          </div>

          {showNewOg && (
            <form onSubmit={handleCreateStandaloneOldGold} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Customer *</label>
                <select value={ogStandaloneCustId} onChange={(e) => setOgStandaloneCustId(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Item Description *</label>
                <input type="text" required value={ogStandaloneDesc} onChange={(e) => setOgStandaloneDesc(e.target.value)} placeholder="Old gold item description *" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2" />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Metal Type</label>
                <select value={ogStandaloneMetalType} onChange={(e) => setOgStandaloneMetalType(e.target.value as 'Gold' | 'Silver' | 'Platinum')} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                  <option value="Platinum">Platinum</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Purity Label</label>
                <select
                  value={ogStandalonePurityLabel}
                  onChange={(e) => {
                    const v = e.target.value;
                    setOgStandalonePurityLabel(v);
                    setOgStandalonePurityPct(
                      v === '24K' ? '99.5' : v === '22K' ? '91.6' : v === '20K' ? '83.3' : v === '18K' ? '75.0' : v === '14K' ? '58.5' : '99.9'
                    );
                  }}
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                >
                  <option value="22K">22K (91.6%)</option>
                  <option value="24K">24K (99.5%)</option>
                  <option value="20K">20K (83.3%)</option>
                  <option value="18K">18K (75.0%)</option>
                  <option value="14K">14K (58.5%)</option>
                  <option value="999S">999S (99.9%)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Purity %</label>
                <input type="number" step="0.1" value={ogStandalonePurityPct} onChange={(e) => setOgStandalonePurityPct(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Gross Wt (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={ogStandaloneGross}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOgStandaloneGross(val);
                    if (!ogStandaloneNetManual) {
                      const g = Number(val || 0);
                      const s = Number(ogStandaloneStone || 0);
                      setOgStandaloneNet(val === '' ? '' : Math.max(0, g - s).toFixed(3));
                    }
                  }}
                  placeholder="Gross Wt (g) *"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Stone Deduction (g)</label>
                <input
                  type="number"
                  step="0.001"
                  value={ogStandaloneStone}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOgStandaloneStone(val);
                    if (!ogStandaloneNetManual && ogStandaloneGross !== '') {
                      const g = Number(ogStandaloneGross || 0);
                      const s = Number(val || 0);
                      setOgStandaloneNet(Math.max(0, g - s).toFixed(3));
                    }
                  }}
                  placeholder="Stone Deduction (g)"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Net Wt (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={ogStandaloneNet}
                  onChange={(e) => {
                    setOgStandaloneNetManual(e.target.value.trim() !== '');
                    setOgStandaloneNet(e.target.value);
                  }}
                  placeholder="Editable Net Wt (g)"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Melting Loss %</label>
                <input type="number" step="0.1" value={ogStandaloneMeltPct} onChange={(e) => setOgStandaloneMeltPct(e.target.value)} placeholder="Melting Loss %" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Applicable Rate ₹/g *</label>
                <input type="number" step="0.01" value={ogStandaloneRate} onChange={(e) => { ogStandaloneRateEditedRef.current = true; setOgStandaloneRate(e.target.value); }} placeholder="Buy Rate ₹/g" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Testing / Other Ded. (₹)</label>
                <input type="number" step="0.01" min="0" value={ogStandaloneTestingDed} onChange={(e) => setOgStandaloneTestingDed(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-[10px] text-[#686259] mb-1">Final Value Override (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={ogStandaloneFinalOverride}
                  onChange={(e) => setOgStandaloneFinalOverride(e.target.value)}
                  placeholder="Auto if blank"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-3">
                <input type="text" value={ogStandaloneNotes} onChange={(e) => setOgStandaloneNotes(e.target.value)} placeholder="Assay / exchange remarks (optional)" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2" />
              </div>
              <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
                Credit Customer & Add Refinery Gold
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Exchange #</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Description</th>
                  <th className="text-right px-4 py-3">Net / Fine Wt</th>
                  <th className="text-right px-4 py-3">Final Credit Value</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {oldGoldList.map((og) => (
                  <tr key={og.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{og.exchange_no}</td>
                    <td className="px-4 py-3 font-medium">{og.customer_name}</td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">
                      {og.item_description} ({og.purity_label})
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {og.net_weight}g → {og.fine_gold_gm}g fine
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatINR(og.final_value)}
                    </td>
                    <td className="px-4 py-3 flex items-center justify-between gap-2">
                      <span>{og.status}</span>
                      <button
                        type="button"
                        onClick={() => openOldGoldSlip(og)}
                        className="inline-flex items-center gap-1 rounded border border-[#B68938]/50 text-[#8F6824] dark:text-[#E8C882] px-2 py-0.5 text-[11px] font-semibold hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer"
                      >
                        <Printer className="w-3 h-3" /> Slip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {showQuickCust && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleQuickCreateCustomer} className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-md w-full p-6 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Quick Register Customer</h3>
              <button type="button" onClick={() => setShowQuickCust(false)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input type="text" required value={qcName} onChange={(e) => setQcName(e.target.value)} placeholder="Customer Full Name *" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
            <input type="tel" required value={qcMobile} onChange={(e) => setQcMobile(e.target.value)} placeholder="Mobile Number *" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
            <input type="text" value={qcCity} onChange={(e) => setQcCity(e.target.value)} placeholder="City" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
            <input
              type="text"
              maxLength={14}
              value={qcAadhaar}
              onChange={(e) => setQcAadhaar(e.target.value.replace(/[^\d\s-]/g, ''))}
              placeholder="Aadhaar Number (12 digits, optional)"
              className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowQuickCust(false)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-4 py-2 cursor-pointer">Cancel</button>
              <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">Save & Select</button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE BILL WITHOUT STOCK MODAL */}
      {showNonStockModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddNonStockItem}
            className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-2xl max-w-2xl w-full p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-3">
              <div>
                <h3 className="font-display text-xl font-semibold">Create Bill Without Stock</h3>
                <p className="text-[11px] text-[#686259]">
                  Add custom / zero-stock / made-to-order jewellery without deducting or fabricating inventory.
                </p>
              </div>
              <button type="button" onClick={() => setShowNonStockModal(false)} className="text-[#686259] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setNsMode('custom')}
                className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  nsMode === 'custom' ? 'bg-[#12141A] text-white border-[#12141A]' : 'border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                New Custom Item
              </button>
              <button
                type="button"
                onClick={() => setNsMode('template')}
                className={`flex-1 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  nsMode === 'template' ? 'bg-[#12141A] text-white border-[#12141A]' : 'border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                Select Existing Product (No Stock Deducted)
              </button>
            </div>

            {nsMode === 'template' && (
              <div>
                <label className="block font-medium mb-1">Choose Existing Product Specification</label>
                <select
                  value={nsTemplateId}
                  onChange={(e) => applyTemplateToNonStockForm(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                >
                  <option value="">-- Select Product Template --</option>
                  {catalogTemplates.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.ornament_code} · {o.name} ({o.metal_name} {o.purity_code} · {o.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Item Name *</label>
                <input
                  required
                  value={nsItemName}
                  onChange={(e) => setNsItemName(e.target.value)}
                  placeholder="e.g., Custom Bridal Gold Necklace"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Category</label>
                <input
                  list="jf-pos-category-list"
                  value={nsCategory}
                  onChange={(e) => setNsCategory(e.target.value)}
                  placeholder="Ring / Necklace / Bangle"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Metal Type</label>
                <select
                  value={nsMetal}
                  onChange={(e) => {
                    const m = e.target.value as 'Gold' | 'Silver' | 'Other';
                    setNsMetal(m);
                    setNsHsnCode(m === 'Silver' ? '7114' : '7113');
                    const p = m === 'Silver' ? '999S' : '22K';
                    setNsPurity(p);
                    const nextRate = resolveRateByPurityCode(p, m);
                    setNsRate(String(nextRate));
                    setNsRateRs(String(round2(Number(nsNetWt || 0) * Math.max(1, Number(nsQty || 1)) * nextRate)));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                >
                  {posMetalChoices.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Purity</label>
                <select
                  value={nsPurity}
                  onChange={(e) => {
                    const p = e.target.value;
                    setNsPurity(p);
                    const nextRate = resolveRateByPurityCode(p, nsMetal);
                    setNsRate(String(nextRate));
                    setNsRateRs(String(round2(Number(nsNetWt || 0) * Math.max(1, Number(nsQty || 1)) * nextRate)));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                >
                  {posPurityChoices.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">HSN Code</label>
                <input
                  list="jf-pos-hsn-list"
                  value={nsHsnCode}
                  onChange={(e) => setNsHsnCode(e.target.value)}
                  placeholder="7113 / 7114"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Size (Optional)</label>
                <input
                  list="jf-pos-size-list"
                  value={nsSize}
                  onChange={(e) => setNsSize(e.target.value)}
                  placeholder="e.g. Ring 14 / 2.4 in / 18 in"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={nsQty}
                  onChange={(e) => {
                    const qVal = e.target.value;
                    setNsQty(qVal);
                    const qNum = Math.max(1, Number(qVal || 1));
                    setNsRateRs(String(round2(Number(nsNetWt || 0) * qNum * Number(nsRate || 0))));
                    if (Number(nsMakingPerGm || 0) > 0) {
                      setNsMaking(String(round2(Number(nsNetWt || 0) * qNum * Number(nsMakingPerGm || 0))));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Gross Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={nsGrossWt}
                  onChange={(e) => {
                    const gStr = e.target.value;
                    setNsGrossWt(gStr);
                    const gNum = Number(gStr || 0);
                    if (gStr !== '' && Number.isFinite(gNum)) {
                      setNsNetWt(gStr);
                      const qNum = Math.max(1, Number(nsQty || 1));
                      setNsRateRs(String(round2(gNum * qNum * Number(nsRate || 0))));
                      if (Number(nsMakingPerGm || 0) > 0) {
                        setNsMaking(String(round2(gNum * qNum * Number(nsMakingPerGm || 0))));
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Net Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={nsNetWt}
                  onChange={(e) => {
                    const nStr = e.target.value;
                    setNsNetWt(nStr);
                    const nNum = Number(nStr || 0);
                    const qNum = Math.max(1, Number(nsQty || 1));
                    setNsRateRs(String(round2(nNum * qNum * Number(nsRate || 0))));
                    if (Number(nsMakingPerGm || 0) > 0) {
                      setNsMaking(String(round2(nNum * qNum * Number(nsMakingPerGm || 0))));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Rate / Gram (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={nsRate}
                  onChange={(e) => {
                    const rStr = e.target.value;
                    setNsRate(rStr);
                    const rNum = Number(rStr || 0);
                    setNsRateRs(String(round2(Number(nsNetWt || 0) * Math.max(1, Number(nsQty || 1)) * rNum)));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Rate Rs. (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsRateRs}
                  onChange={(e) => {
                    const rsStr = e.target.value;
                    setNsRateRs(rsStr);
                    const rsNum = Number(rsStr || 0);
                    const denom = Number(nsNetWt || 0) * Math.max(1, Number(nsQty || 1));
                    if (denom > 0 && Number.isFinite(rsNum) && rsNum >= 0) {
                      setNsRate(String(round2(rsNum / denom)));
                    }
                  }}
                  placeholder="Net Wt × Rate/g"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Making Charge per Gram (₹/g)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsMakingPerGm}
                  onChange={(e) => {
                    const mpStr = e.target.value;
                    setNsMakingPerGm(mpStr);
                    const mpNum = Math.max(0, Number(mpStr || 0));
                    const qNum = Math.max(1, Number(nsQty || 1));
                    setNsMaking(String(round2(Number(nsNetWt || 0) * qNum * mpNum)));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
                {Number(nsMakingPerGm || 0) > 0 && (
                  <p className="text-[10px] text-[#8F6824] dark:text-[#E8C882] font-mono mt-0.5">
                    {Number(nsNetWt || 0).toFixed(3)}g × {Math.max(1, Number(nsQty || 1))} × ₹{Number(nsMakingPerGm || 0).toFixed(2)}/g = {formatINRDecimal(round2(Number(nsNetWt || 0) * Math.max(1, Number(nsQty || 1)) * Number(nsMakingPerGm || 0)))}
                  </p>
                )}
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Total Making Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsMaking}
                  onChange={(e) => {
                    setNsMaking(e.target.value);
                    setNsMakingPerGm('0');
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Stone Charges (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsStoneCharge}
                  onChange={(e) => setNsStoneCharge(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Hallmark Charges (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsHallmarkCharge}
                  onChange={(e) => setNsHallmarkCharge(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Extra Charges (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsExtraCharges}
                  onChange={(e) => setNsExtraCharges(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Item Discount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nsDiscount}
                  onChange={(e) => setNsDiscount(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">GST (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={nsGstRate}
                  onChange={(e) => setNsGstRate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Initial Order Status</label>
                <select
                  value={nsOrderStatus}
                  onChange={(e) => setNsOrderStatus(e.target.value as typeof nsOrderStatus)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                >
                  {['Pending', 'Ordered', 'In Production', 'Ready', 'Delivered'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-6">
                <label className="block font-medium mb-1">Remarks</label>
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {['Made to Order', 'Special Order', 'Not Available in Stock'].map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => setNsRemarks(preset)}
                      className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${
                        nsRemarks === preset ? 'bg-[#F5EFE2] border-[#B68938] text-[#8F6824] font-semibold' : 'border-[#E6E0D4] dark:border-[#282C38]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  value={nsRemarks}
                  onChange={(e) => setNsRemarks(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
            </div>

            {(() => {
              const qtyNum = Math.max(1, Number(nsQty || 1));
              const mv = nsRateRs.trim() !== '' && Number.isFinite(Number(nsRateRs))
                ? round2(Math.max(0, Number(nsRateRs)))
                : round2(Number(nsNetWt || 0) * qtyNum * Number(nsRate || 0));
              const mk = round2(Math.max(0, Number(nsMaking || 0)));
              const stn = round2(Math.max(0, Number(nsStoneCharge || 0)));
              const hm = round2(Math.max(0, Number(nsHallmarkCharge || 0)));
              const ext = round2(Math.max(0, Number(nsExtraCharges || 0)));
              const itemDisc = round2(Math.max(0, Number(nsDiscount || 0)));
              const pre = round2(Math.max(0, mv + mk + stn + hm + ext - itemDisc));
              const gstAmt = round2((pre * Math.max(0, Number(nsGstRate || 0))) / 100);
              const fin = round2(pre + gstAmt);
              return (
                <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1 font-mono text-[11px]">
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[#686259] dark:text-[#A39B8F]">
                    <span>Metal: {formatINRDecimal(mv)}</span>
                    <span>Making: {formatINRDecimal(mk)}</span>
                    <span>Stone: {formatINRDecimal(stn)}</span>
                    <span>Hallmark: {formatINRDecimal(hm)}</span>
                    <span>Extra: {formatINRDecimal(ext)}</span>
                    {itemDisc > 0 && <span className="text-emerald-700 dark:text-emerald-400">Disc: -{formatINRDecimal(itemDisc)}</span>}
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 pt-1 border-t border-[#E6E0D4] dark:border-[#282C38]">
                    <span>Taxable: {formatINRDecimal(pre)} + GST ({nsGstRate || 0}%): {formatINRDecimal(gstAmt)}</span>
                    <span className="font-bold text-[#8F6824] dark:text-[#E8C882]">Est Final: {formatINRDecimal(fin)}</span>
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNonStockModal(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer"
              >
                Add Non-Stock Item to Bill
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT CART ITEM MODAL (17 FIELDS FOR BOTH STOCK & NON-STOCK ITEMS) */}
      {editingCartIndex !== null && cart[editingCartIndex] && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCartEdit}
            className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-2xl w-full p-6 space-y-4 text-xs shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold">Edit Invoice Cart Item</h3>
                <p className="text-[#686259] dark:text-[#A39B8F]">
                  {cart[editingCartIndex].isNonStock
                    ? 'Non-Stock / Made-to-Order Item'
                    : `Stock Item (${cart[editingCartIndex].ornament?.ornament_code || 'Stock'})`} — All amounts recalculate automatically on save.
                </p>
              </div>
              <button type="button" onClick={() => setEditingCartIndex(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Item Name *</label>
                <input
                  required
                  value={editItemName}
                  onChange={(e) => setEditItemName(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Category</label>
                <input
                  list="jf-pos-category-list"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">HSN Code</label>
                <input
                  list="jf-pos-hsn-list"
                  value={editHsnCode}
                  onChange={(e) => setEditHsnCode(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Metal Type</label>
                <select
                  value={editMetal}
                  onChange={(e) => {
                    const m = e.target.value as 'Gold' | 'Silver' | 'Other';
                    setEditMetal(m);
                    setEditHsnCode(m === 'Silver' ? '7114' : '7113');
                    const p = m === 'Silver' ? '999S' : '22K';
                    setEditPurity(p);
                    const nextRate = resolveRateByPurityCode(p, m);
                    if (nextRate > 0) setEditMetalRate(String(nextRate));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                >
                  {posMetalChoices.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Purity</label>
                <select
                  value={editPurity}
                  onChange={(e) => {
                    const p = e.target.value;
                    setEditPurity(p);
                    const nextRate = resolveRateByPurityCode(p, editMetal);
                    if (nextRate > 0) setEditMetalRate(String(nextRate));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                >
                  {posPurityChoices.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Size</label>
                <input
                  list="jf-pos-size-list"
                  value={editSize}
                  onChange={(e) => setEditSize(e.target.value)}
                  placeholder="e.g. Ring 14 / 2.4 in"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Gross Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={editGrossWt}
                  onChange={(e) => setEditGrossWt(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Net Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={editNetWt}
                  onChange={(e) => {
                    const nStr = e.target.value;
                    setEditNetWt(nStr);
                    const nNum = Number(nStr || 0);
                    const qNum = Math.max(1, Number(editQty || 1));
                    const mpNum = Number(editMakingPerGm || 0);
                    if (mpNum > 0) {
                      setEditMakingCharge(String(round2(nNum * qNum * mpNum)));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Quantity *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={editQty}
                  onChange={(e) => {
                    const qStr = e.target.value;
                    setEditQty(qStr);
                    const qNum = Math.max(1, Number(qStr || 1));
                    const mpNum = Number(editMakingPerGm || 0);
                    if (mpNum > 0) {
                      setEditMakingCharge(String(round2(Number(editNetWt || 0) * qNum * mpNum)));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Metal Rate (₹/g)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editMetalRate}
                  onChange={(e) => setEditMetalRate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Making Charge per Gram (₹/g)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editMakingPerGm}
                  onChange={(e) => {
                    const mpStr = e.target.value;
                    setEditMakingPerGm(mpStr);
                    const mpNum = Math.max(0, Number(mpStr || 0));
                    const qNum = Math.max(1, Number(editQty || 1));
                    setEditMakingCharge(String(round2(Number(editNetWt || 0) * qNum * mpNum)));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
                {Number(editMakingPerGm || 0) > 0 && (
                  <p className="text-[10px] text-[#8F6824] dark:text-[#E8C882] font-mono mt-0.5">
                    {Number(editNetWt || 0).toFixed(3)}g × {Math.max(1, Number(editQty || 1))} × ₹{Number(editMakingPerGm || 0).toFixed(2)}/g = {formatINRDecimal(round2(Number(editNetWt || 0) * Math.max(1, Number(editQty || 1)) * Number(editMakingPerGm || 0)))}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Total Making Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editMakingCharge}
                  onChange={(e) => {
                    setEditMakingCharge(e.target.value);
                    setEditMakingPerGm('0');
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Wastage (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={editWastagePercent}
                  onChange={(e) => setEditWastagePercent(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Hallmark Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editHallmarkCharge}
                  onChange={(e) => setEditHallmarkCharge(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Stone Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editStoneCharge}
                  onChange={(e) => setEditStoneCharge(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Extra Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editExtraCharge}
                  onChange={(e) => setEditExtraCharge(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">GST (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={editGstRate}
                  onChange={(e) => setEditGstRate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Discount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDiscount}
                  onChange={(e) => setEditDiscount(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5 font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Remarks</label>
                <input
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  placeholder="Optional notes or custom sizing specification"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-1.5"
                />
              </div>
            </div>

            {(() => {
              const qNum = Math.max(1, Math.round(Number(editQty || 1)));
              const nw = Math.max(0, Number(editNetWt || 0));
              const mv = round2(nw * qNum * Math.max(0, Number(editMetalRate || 0)));
              const mk = round2(Math.max(0, Number(editMakingCharge || 0)));
              const hm = round2(Math.max(0, Number(editHallmarkCharge || 0)));
              const stn = round2(Math.max(0, Number(editStoneCharge || 0)));
              const ext = round2(Math.max(0, Number(editExtraCharge || 0)));
              const wstPct = Math.max(0, Number(editWastagePercent || 0));
              const wst = round2((mv * wstPct) / 100);
              const dsc = round2(Math.max(0, Number(editDiscount || 0)));
              const gstR = Math.max(0, Number(editGstRate || 0));
              const base = round2(Math.max(0, mv + mk + wst + stn + hm + ext - dsc));
              const txVal = pricingMode === 'inclusive' ? round2(base / (1 + gstR / 100)) : base;
              const gstAmt = pricingMode === 'inclusive' ? round2(base - txVal) : round2((txVal * gstR) / 100);
              const fin = round2(txVal + gstAmt);
              return (
                <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1 font-mono text-[11px]">
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[#686259] dark:text-[#A39B8F]">
                    <span>Metal: {formatINRDecimal(mv)}</span>
                    <span>Making: {formatINRDecimal(mk)}{Number(editMakingPerGm || 0) > 0 ? ` (₹${Number(editMakingPerGm).toFixed(2)}/g)` : ''}</span>
                    {wst > 0 && <span>Wastage ({wstPct}%): {formatINRDecimal(wst)}</span>}
                    <span>Hallmark: {formatINRDecimal(hm)}</span>
                    <span>Stone: {formatINRDecimal(stn)}</span>
                    <span>Extra: {formatINRDecimal(ext)}</span>
                    {dsc > 0 && <span className="text-emerald-700 dark:text-emerald-400">Disc: -{formatINRDecimal(dsc)}</span>}
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 pt-1 border-t border-[#E6E0D4] dark:border-[#282C38]">
                    <span>Taxable: {formatINRDecimal(txVal)} + GST ({gstR}%): {formatINRDecimal(gstAmt)}</span>
                    <span className="font-bold text-[#8F6824] dark:text-[#E8C882]">Updated Line Total: {formatINRDecimal(fin)}</span>
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCartIndex(null)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer"
              >
                Save Item Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LINK RECEIVED STOCK TO NON-STOCK ORDER MODAL */}
      {linkOrderTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleLinkStockToOrder}
            className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-md w-full p-6 space-y-4 text-xs shadow-2xl"
          >
            <h3 className="font-display text-lg font-semibold">Link Received Ornament to {linkOrderTarget.order_no}</h3>
            <p className="text-[#686259]">
              Once linked, this Available ornament will be marked Sold &amp; deducted once. Duplicate linking is blocked.
            </p>
            <select
              required
              value={linkOrnamentId}
              onChange={(e) => setLinkOrnamentId(e.target.value)}
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            >
              <option value="">Select Available Ornament...</option>
              {availableOrnaments.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.ornament_code} · {o.name} ({o.purity_code} · {o.net_weight}g)
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkOrderTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] font-semibold cursor-pointer">
                Link &amp; Deduct Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE PROFESSIONAL INVOICE MODAL */}
      {printPreviewOpen && invoiceDetail && (
        <PrintableInvoiceModal
          detail={invoiceDetail}
          onClose={() => setPrintPreviewOpen(false)}
          onReprint={handleReprintInvoice}
        />
      )}

      {/* Digital Certificate Printable Modal */}
      {activeCert && (
        <PrintableCertificateModal
          certificate={{
            ...activeCert,
            invoice_no: invoiceDetail?.invoice?.invoice_no,
          }}
          company={invoiceDetail?.company || masters?.company}
          qrDataUrl={activeCert.qrDataUrl}
          onClose={() => setActiveCert(null)}
        />
      )}

      {/* Inline Edit Customer Address & Tax Details Modal */}
      {editCustOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCustomerEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold">Edit Customer Tax &amp; Address</h3>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                  {selectedCustomer.full_name} ({selectedCustomer.mobile})
                </p>
              </div>
              <button type="button" onClick={() => setEditCustOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-medium mb-1">Street Address</label>
              <textarea
                rows={2}
                value={editCustAddress}
                onChange={(e) => setEditCustAddress(e.target.value)}
                placeholder="Shop / Flat No., Building, Street, Area"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">City</label>
                <input
                  type="text"
                  value={editCustCity}
                  onChange={(e) => setEditCustCity(e.target.value)}
                  placeholder="e.g. Jamnagar"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">State</label>
                <input
                  type="text"
                  value={editCustState}
                  onChange={(e) => setEditCustState(e.target.value)}
                  placeholder="e.g. Gujarat"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">PAN Number</label>
                <input
                  type="text"
                  maxLength={10}
                  value={editCustPan}
                  onChange={(e) => setEditCustPan(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">GST Number (GSTIN)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={editCustGstin}
                  onChange={(e) => setEditCustGstin(e.target.value.toUpperCase())}
                  placeholder="24ABCDE1234F1ZD"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs font-mono uppercase"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium">Aadhaar Number (12 digits, optional)</label>
                {selectedCustomer.aadhaar_masked && (
                  <span className="text-[10.5px] font-mono text-[#686259] dark:text-[#A39B8F]">
                    Saved: {selectedCustomer.aadhaar_masked}
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={14}
                disabled={editCustClearAadhaar}
                value={editCustAadhaar}
                onChange={(e) => setEditCustAadhaar(e.target.value.replace(/[^\d\s-]/g, ''))}
                placeholder={selectedCustomer.aadhaar_masked ? 'Enter new 12-digit Aadhaar to replace' : '12-digit Aadhaar number (optional)'}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs font-mono disabled:opacity-50"
              />
              {selectedCustomer.aadhaar_masked && (
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editCustClearAadhaar}
                    onChange={(e) => {
                      setEditCustClearAadhaar(e.target.checked);
                      if (e.target.checked) setEditCustAadhaar('');
                    }}
                  />
                  Remove saved Aadhaar
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditCustOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCustEdit}
                className="px-4 py-2 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingCustEdit ? 'Saving...' : 'Save Details'}
              </button>
            </div>
          </form>
        </div>
      )}

      {posCameraOpen && (
        <BarcodeScannerModal
          title="Scan Ornament Barcode / HUID for POS"
          onDetected={(code) => {
            const normalized = extractLookupCodeFromScan(code);
            setPosCameraOpen(false);
            setBarcodeInput(normalized);
            addOrnamentByBarcode(normalized);
          }}
          onClose={() => setPosCameraOpen(false)}
        />
      )}
      {salesReportPreview && <PrintableReportModal report={salesReportPreview} onClose={() => setSalesReportPreview(null)} />}
      {salesSlipPreview && <PrintableSlipModal slip={salesSlipPreview} onClose={() => setSalesSlipPreview(null)} />}
      <datalist id="jf-pos-category-list">
        {posCategoryChoices.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="jf-pos-hsn-list">
        {posHsnChoices.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      <datalist id="jf-pos-size-list">
        {posSizeChoices.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
