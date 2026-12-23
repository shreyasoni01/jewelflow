import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Coins,
  Download,
  Edit3,
  FileCheck2,
  Gem,
  Hammer,
  History,
  IndianRupee,
  Lock,
  Package,
  Plus,
  Printer,
  Search,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, formatDate, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import PrintableInvoiceModal, { PrintableInvoiceDetail } from './PrintableInvoiceModal';
import { PrintableSlipModal, PrintableSlipPayload } from './PrintableDocumentModals';
import { downloadOrderPaymentReceiptPdf } from '../lib/pdfGenerator';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'In Production', 'Ready', 'Delivered', 'Cancelled'] as const;
const PAYMENT_MODES = ['UPI', 'Cash', 'Card', 'Bank Transfer', 'NEFT', 'RTGS', 'Cheque'] as const;

const STATUS_BADGE: Record<string, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800/60',
  Confirmed: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-800/60',
  'In Production': 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-300 dark:border-indigo-800/60',
  Ready: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/60',
  Delivered: 'bg-[#F5EFE2] text-[#8F6824] border-[#E0CFA8] dark:bg-[#231F16] dark:text-[#E8C882] dark:border-[#5C4924]',
  Cancelled: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-800/60',
};

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const r2 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
const r3 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 1000) / 1000;

interface Props {
  customers: Array<Record<string, any>>;
  savingAccounts: Array<Record<string, any>>;
  selectedBranchId: string | number | null;
  onBalanceChanged: () => Promise<void>;
}

export default function SavingsJewelleryOrdersTab({
  customers,
  savingAccounts,
  selectedBranchId,
  onBalanceChanged,
}: Props) {
  const { masters, can, notify } = useAuth();
  const [orders, setOrders] = useState<Array<Record<string, any>>>([]);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchText, setSearchText] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [orderDetail, setOrderDetail] = useState<{
    order: Record<string, any>;
    oldGoldEntries: Array<Record<string, any>>;
    payments: Array<Record<string, any>>;
    history?: Array<Record<string, any>>;
    customerSavingAccounts: Array<Record<string, any>>;
    customerSavingBalance: number;
    finalInvoice: Record<string, any> | null;
  } | null>(null);
  const [loadingList, setLoadingList] = useState(false);

  // Approved showroom rates, karigars, and catalog ornaments for linking
  const [approvedRates, setApprovedRates] = useState<Array<Record<string, any>>>([]);
  const [karigars, setKarigars] = useState<Array<Record<string, any>>>([]);
  const [ornamentOptions, setOrnamentOptions] = useState<Array<Record<string, any>>>([]);

  // Create Order Modal state (includes Wastage, Photo, Karigar & Ornament Link)
  const todayStr = new Date().toISOString().slice(0, 10);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formOrderNo, setFormOrderNo] = useState('');
  const [formOrderDate, setFormOrderDate] = useState(todayStr);
  const [formExpectedDelivery, setFormExpectedDelivery] = useState('');
  const [formSavingAccId, setFormSavingAccId] = useState('');
  const [formStatus, setFormStatus] = useState('Pending');
  const [formItemName, setFormItemName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formMetal, setFormMetal] = useState('Gold');
  const [formPurity, setFormPurity] = useState('22K');
  const [formHsn, setFormHsn] = useState('7113');
  const [formHuid, setFormHuid] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formQty, setFormQty] = useState('1');
  const [formGrossWt, setFormGrossWt] = useState('');
  const [formNetWt, setFormNetWt] = useState('');
  const [formRatePerGm, setFormRatePerGm] = useState('');
  const [formMaking, setFormMaking] = useState('0');
  const [formWastagePct, setFormWastagePct] = useState('0');
  const [formWastageCharge, setFormWastageCharge] = useState('');
  const [formHallmark, setFormHallmark] = useState('0');
  const [formStone, setFormStone] = useState('0');
  const [formExtra, setFormExtra] = useState('0');
  const [formDiscount, setFormDiscount] = useState('0');
  const [formGstRate, setFormGstRate] = useState('3');
  const [formRemarks, setFormRemarks] = useState('');
  const [createPhotoFile, setCreatePhotoFile] = useState<File | null>(null);
  const [formLinkedOrnamentId, setFormLinkedOrnamentId] = useState('');
  const [formKarigarId, setFormKarigarId] = useState('');
  const [formCreateKarigarJob, setFormCreateKarigarJob] = useState(false);
  const [formKarigarIssuedWt, setFormKarigarIssuedWt] = useState('');
  const [formKarigarLossPct, setFormKarigarLossPct] = useState('1.5');
  const [formKarigarLabour, setFormKarigarLabour] = useState('0');

  // Optional inline Old Gold / Advance / Savings inside Create Modal
  const [includeInitOg, setIncludeInitOg] = useState(false);
  const [initOgDesc, setInitOgDesc] = useState('');
  const [initOgMetal, setInitOgMetal] = useState('Gold');
  const [initOgPurity, setInitOgPurity] = useState('22K');
  const [initOgPurityPct, setInitOgPurityPct] = useState('91.6');
  const [initOgGross, setInitOgGross] = useState('');
  const [initOgStoneDed, setInitOgStoneDed] = useState('0');
  const [initOgNet, setInitOgNet] = useState('');
  const [initOgNetManual, setInitOgNetManual] = useState(false);
  const [initOgRate, setInitOgRate] = useState('');
  const [initOgMeltPct, setInitOgMeltPct] = useState('0');
  const [initOgTestDed, setInitOgTestDed] = useState('0');
  const [initOgFinalOverride, setInitOgFinalOverride] = useState('');
  const [includeInitAdv, setIncludeInitAdv] = useState(false);
  const [initAdvAmt, setInitAdvAmt] = useState('');
  const [initAdvMode, setInitAdvMode] = useState('UPI');
  const [initAdvRef, setInitAdvRef] = useState('');
  const [includeInitSav, setIncludeInitSav] = useState(false);
  const [initSavAccId, setInitSavAccId] = useState('');
  const [initSavAmt, setInitSavAmt] = useState('');

  // Edit Order Modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    itemName: '',
    categoryName: '',
    metalName: 'Gold',
    purityName: '22K',
    hsnCode: '7113',
    huid: '',
    size: '',
    quantity: '1',
    grossWeight: '',
    netWeight: '',
    ratePerGm: '',
    unlockRateOverride: false,
    makingCharge: '0',
    wastagePercent: '0',
    wastageCharge: '',
    hallmarkCharge: '0',
    stoneCharge: '0',
    extraCharge: '0',
    discountAmount: '0',
    gstRate: '3',
    expectedDeliveryDate: '',
    karigarId: '',
    linkedOrnamentId: '',
    remarks: '',
    changeReason: '',
  });

  // Upload Photo & Assign Karigar Job modals
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showKarigarModal, setShowKarigarModal] = useState(false);
  const [assigningKarigar, setAssigningKarigar] = useState(false);
  const [karigarForm, setKarigarForm] = useState({
    karigarId: '',
    issuedWeight: '',
    expectedLossPercent: '1.5',
    labourCharges: '0',
    dueDate: '',
    notes: '',
  });

  // Add Old Gold Modal (for existing order)
  const [showOgModal, setShowOgModal] = useState(false);
  const [ogDesc, setOgDesc] = useState('');
  const [ogMetal, setOgMetal] = useState('Gold');
  const [ogPurity, setOgPurity] = useState('22K');
  const [ogPurityPct, setOgPurityPct] = useState('91.6');
  const [ogGross, setOgGross] = useState('');
  const [ogStoneDed, setOgStoneDed] = useState('0');
  const [ogNet, setOgNet] = useState('');
  const [ogNetManual, setOgNetManual] = useState(false);
  const [ogRate, setOgRate] = useState('');
  const [ogMeltPct, setOgMeltPct] = useState('0');
  const [ogTestDed, setOgTestDed] = useState('0');
  const [ogFinalOverride, setOgFinalOverride] = useState('');
  const [ogNotes, setOgNotes] = useState('');
  const [savingOg, setSavingOg] = useState(false);

  // Add Payment / Savings Adjustment Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [paySource, setPaySource] = useState<'Advance' | 'Savings'>('Advance');
  const [payAmt, setPayAmt] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payDate, setPayDate] = useState(todayStr);
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [paySavingAccId, setPaySavingAccId] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const payIdemRef = useRef<string>(createUuid());

  // Generate Final Invoice Modal
  const [showInvModal, setShowInvModal] = useState(false);
  const [fpAmt, setFpAmt] = useState('0');
  const [fpMode, setFpMode] = useState('UPI');
  const [fpRef, setFpRef] = useState('');
  const [fpHuid, setFpHuid] = useState('');
  const [fpHsn, setFpHsn] = useState('');
  const [generatingInv, setGeneratingInv] = useState(false);

  // Cancel Order Modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Printable Invoice & Payment Receipt Modals
  const [invoicePreview, setInvoicePreview] = useState<PrintableInvoiceDetail | null>(null);
  const [paymentSlipModal, setPaymentSlipModal] = useState<PrintableSlipPayload | null>(null);

  const loadOrders = async (keepSelection = true) => {
    setLoadingList(true);
    try {
      const p = new URLSearchParams();
      if (selectedBranchId) p.set('branchId', String(selectedBranchId));
      if (statusFilter && statusFilter !== 'All') p.set('status', statusFilter);
      if (searchText.trim()) p.set('search', searchText.trim());
      const res = await apiFetch<{ orders: Array<Record<string, any>> }>(
        `/api/savings/orders${p.toString() ? `?${p.toString()}` : ''}`
      );
      const list = res.orders || [];
      setOrders(list);
      if (list.length) {
        const nextId =
          keepSelection && selectedOrderId && list.some((o) => o.id === selectedOrderId)
            ? selectedOrderId
            : list[0].id;
        setSelectedOrderId(nextId);
      } else {
        setSelectedOrderId(null);
        setOrderDetail(null);
      }
    } catch (err) {
      notify('error', 'Orders Load Error', err instanceof Error ? err.message : 'Unable to load jewellery orders');
    } finally {
      setLoadingList(false);
    }
  };

  const loadOrderDetail = async (id: number) => {
    try {
      const res = await apiFetch<NonNullable<typeof orderDetail>>(`/api/savings/orders/${id}`);
      setOrderDetail(res);
    } catch (err) {
      notify('error', 'Order Detail Error', err instanceof Error ? err.message : 'Unable to load order detail');
    }
  };

  useEffect(() => {
    loadOrders(true);
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    if (selectedOrderId) {
      loadOrderDetail(selectedOrderId);
    }
  }, [selectedOrderId]);

  useEffect(() => {
    setApprovedRates([]);
    apiFetch<{ karigars?: Array<Record<string, any>> }>('/api/operations/karigars')
      .then((res) => setKarigars(res.karigars || []))
      .catch(() => setKarigars([]));
    apiFetch<{ data?: Array<Record<string, any>> }>('/api/ornaments?limit=100')
      .then((res) => setOrnamentOptions(res.data || []))
      .catch(() => setOrnamentOptions([]));
  }, []);

  useEffect(() => {
    if (!formCustomerId && customers.length) {
      setFormCustomerId(String(customers[0].id));
    }
  }, [customers]);

  const lookupRate = (metal: string, purity: string): number => {
    const match = approvedRates.find(
      (r) =>
        String(r.metal_name || '').toLowerCase() === metal.toLowerCase() &&
        (String(r.purity_name || '').toLowerCase() === purity.toLowerCase() ||
          String(r.purity_code || '').toLowerCase() === purity.toLowerCase())
    );
    return match ? Number(match.rate_per_gram ?? match.rate_per_gm ?? 0) : 0;
  };

  const openCreateModal = () => {
    const defaultMetal = 'Gold';
    const defaultPurity = '22K';
    const rate = lookupRate(defaultMetal, defaultPurity);
    setFormOrderNo('');
    setFormOrderDate(new Date().toISOString().slice(0, 10));
    setFormExpectedDelivery('');
    setFormStatus('Pending');
    setFormItemName('');
    setFormCategory(masters?.categories?.[0]?.name || 'Necklace');
    setFormMetal(defaultMetal);
    setFormPurity(defaultPurity);
    setFormHsn('7113');
    setFormHuid('');
    setFormSize('');
    setFormQty('1');
    setFormGrossWt('');
    setFormNetWt('');
    setFormRatePerGm(rate > 0 ? String(rate) : '');
    setFormMaking('0');
    setFormWastagePct('0');
    setFormWastageCharge('');
    setFormHallmark('0');
    setFormStone('0');
    setFormExtra('0');
    setFormDiscount('0');
    setFormGstRate('3');
    setFormRemarks('');
    setCreatePhotoFile(null);
    setFormLinkedOrnamentId('');
    setFormKarigarId('');
    setFormCreateKarigarJob(false);
    setFormKarigarIssuedWt('');
    setFormKarigarLossPct('1.5');
    setFormKarigarLabour('0');
    setIncludeInitOg(false);
    setInitOgDesc('');
    setInitOgMetal('Gold');
    setInitOgPurity('22K');
    setInitOgPurityPct('91.6');
    setInitOgGross('');
    setInitOgStoneDed('0');
    setInitOgNet('');
    setInitOgNetManual(false);
    setInitOgRate(rate > 0 ? String(rate) : '');
    setInitOgMeltPct('0');
    setInitOgTestDed('0');
    setInitOgFinalOverride('');
    setIncludeInitAdv(false);
    setInitAdvAmt('');
    setInitAdvRef('');
    setIncludeInitSav(false);
    setInitSavAmt('');
    if (!formCustomerId && customers.length) setFormCustomerId(String(customers[0].id));
    setShowCreateModal(true);
  };

  const selectedCustSavingAccounts = useMemo(
    () => savingAccounts.filter((a) => String(a.customer_id) === String(formCustomerId)),
    [savingAccounts, formCustomerId]
  );

  useEffect(() => {
    const firstActive = selectedCustSavingAccounts.find((a) => Number(a.available_balance || 0) > 0) || selectedCustSavingAccounts[0];
    setFormSavingAccId(firstActive ? String(firstActive.id) : '');
    setInitSavAccId(firstActive ? String(firstActive.id) : '');
  }, [formCustomerId, selectedCustSavingAccounts.length]);

  const liveCalc = useMemo(() => {
    const net = Number(formNetWt || 0);
    const rate = Number(formRatePerGm || 0);
    const metalAmt = r2(net * rate);
    const making = Number(formMaking || 0);
    const wastageAmt =
      formWastageCharge.trim() !== '' && Number.isFinite(Number(formWastageCharge))
        ? r2(Math.max(0, Number(formWastageCharge)))
        : r2(metalAmt * (Number(formWastagePct || 0) / 100));
    const hallmark = Number(formHallmark || 0);
    const stone = Number(formStone || 0);
    const extra = Number(formExtra || 0);
    const disc = Number(formDiscount || 0);
    const taxable = r2(Math.max(0, metalAmt + making + wastageAmt + hallmark + stone + extra - disc));
    const gstPct = Number(formGstRate || 0);
    const gstAmt = r2(taxable * (gstPct / 100));
    const total = r2(taxable + gstAmt);

    let ogVal = 0;
    if (includeInitOg && Number(initOgGross || 0) > 0) {
      const ogGrossNum = Number(initOgGross || 0);
      const ogStoneNum = Number(initOgStoneDed || 0);
      const ogNetNum =
        initOgNet.trim() !== '' && Number.isFinite(Number(initOgNet))
          ? Math.min(ogGrossNum, Math.max(0, Number(initOgNet)))
          : Math.max(0, ogGrossNum - ogStoneNum);
      const ogGv = r2(ogNetNum * Number(initOgRate || 0));
      const meltDed = r2(ogGv * (Number(initOgMeltPct || 0) / 100));
      const computedOg = r2(Math.max(0, ogGv - meltDed - Number(initOgTestDed || 0)));
      ogVal =
        initOgFinalOverride.trim() !== '' && Number.isFinite(Number(initOgFinalOverride))
          ? r2(Math.max(0, Number(initOgFinalOverride)))
          : computedOg;
    }
    const advVal = includeInitAdv ? r2(Math.max(0, Number(initAdvAmt || 0))) : 0;
    const savVal = includeInitSav ? r2(Math.max(0, Number(initSavAmt || 0))) : 0;
    const remaining = r2(Math.max(0, total - ogVal - advVal - savVal));
    return { metalAmt, wastageAmt, taxable, gstAmt, total, ogVal, advVal, savVal, remaining };
  }, [
    formNetWt,
    formRatePerGm,
    formMaking,
    formWastagePct,
    formWastageCharge,
    formHallmark,
    formStone,
    formExtra,
    formDiscount,
    formGstRate,
    includeInitOg,
    initOgGross,
    initOgStoneDed,
    initOgNet,
    initOgRate,
    initOgMeltPct,
    initOgTestDed,
    initOgFinalOverride,
    includeInitAdv,
    initAdvAmt,
    includeInitSav,
    initSavAmt,
  ]);

  const ogModalPreview = useMemo(() => {
    const gross = Number(ogGross || 0);
    const stone = Number(ogStoneDed || 0);
    const net = r3(
      ogNet.trim() !== '' && Number.isFinite(Number(ogNet))
        ? Math.min(gross, Math.max(0, Number(ogNet)))
        : Math.max(0, gross - stone)
    );
    const rate = Number(ogRate || 0);
    const gv = r2(net * rate);
    const meltDed = r2(gv * (Number(ogMeltPct || 0) / 100));
    const computedFinal = r2(Math.max(0, gv - meltDed - Number(ogTestDed || 0)));
    const finalVal =
      ogFinalOverride.trim() !== '' && Number.isFinite(Number(ogFinalOverride))
        ? r2(Math.max(0, Number(ogFinalOverride)))
        : computedFinal;
    return { net, gv, meltDed, computedFinal, finalVal };
  }, [ogGross, ogStoneDed, ogNet, ogRate, ogMeltPct, ogTestDed, ogFinalOverride]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (!formCustomerId) {
      notify('error', 'Missing Customer', 'Please select a customer.');
      return;
    }
    if (!formItemName.trim()) {
      notify('error', 'Missing Item Name', 'Please enter the jewellery item name.');
      return;
    }
    const gWt = Number(formGrossWt || 0);
    const nWt = Number(formNetWt || 0);
    if (gWt > 0 && nWt > gWt + 0.0005) {
      notify('error', 'Weight Error', 'Net weight cannot exceed gross weight.');
      return;
    }

    setCreating(true);
    try {
      const payload: Record<string, any> = {
        customerId: Number(formCustomerId),
        branchId: selectedBranchId ? Number(selectedBranchId) : 1,
        savingAccountId: formSavingAccId ? Number(formSavingAccId) : null,
        orderNo: formOrderNo.trim() || undefined,
        orderDate: formOrderDate,
        expectedDeliveryDate: formExpectedDelivery || null,
        status: formStatus,
        itemName: formItemName.trim(),
        categoryName: formCategory.trim() || null,
        metalName: formMetal,
        purityName: formPurity,
        hsnCode: formHsn.trim() || (formMetal.toLowerCase().includes('silver') ? '7114' : '7113'),
        huid: formHuid.trim() || null,
        size: formSize.trim() || null,
        quantity: Number(formQty || 1),
        grossWeight: gWt || nWt,
        netWeight: nWt,
        ratePerGm: Number(formRatePerGm || 0),
        makingCharge: Number(formMaking || 0),
        wastagePercent: Number(formWastagePct || 0),
        wastageCharge:
          formWastageCharge.trim() !== '' && Number.isFinite(Number(formWastageCharge))
            ? Number(formWastageCharge)
            : undefined,
        hallmarkCharge: Number(formHallmark || 0),
        stoneCharge: Number(formStone || 0),
        extraCharge: Number(formExtra || 0),
        discountAmount: Number(formDiscount || 0),
        gstRate: Number(formGstRate || 3),
        remarks: formRemarks.trim() || null,
        karigarId: formKarigarId ? Number(formKarigarId) : null,
        linkedOrnamentId: formLinkedOrnamentId ? Number(formLinkedOrnamentId) : null,
        createKarigarJob: Boolean(formCreateKarigarJob && formKarigarId),
        karigarIssuedWeight: formCreateKarigarJob ? Number(formKarigarIssuedWt || gWt || nWt || 0) : undefined,
        karigarLossPercent: formCreateKarigarJob ? Number(formKarigarLossPct || 1.5) : undefined,
        karigarLabourCharges: formCreateKarigarJob ? Number(formKarigarLabour || formMaking || 0) : undefined,
      };
      if (includeInitOg && Number(initOgGross || 0) > 0) {
        const initGrossNum = Number(initOgGross);
        const initStoneNum = Number(initOgStoneDed || 0);
        const initNetVal =
          initOgNet.trim() !== '' && Number.isFinite(Number(initOgNet))
            ? Math.min(initGrossNum, Math.max(0, Number(initOgNet)))
            : Math.max(0, initGrossNum - initStoneNum);
        payload.initialOldGold = {
          itemDescription: initOgDesc.trim() || `${initOgMetal} ${initOgPurity} Old Exchange`,
          metalType: initOgMetal,
          purityLabel: initOgPurity,
          purityPercent: Number(initOgPurityPct || 91.6),
          grossWeight: initGrossNum,
          stoneDeductionWt: initStoneNum,
          netWeight: initNetVal,
          applicableRate: Number(initOgRate || 0),
          meltingLossPercent: Number(initOgMeltPct || 0),
          testingDeduction: Number(initOgTestDed || 0),
          finalExchangeAmount:
            initOgFinalOverride.trim() !== '' && Number.isFinite(Number(initOgFinalOverride))
              ? Number(initOgFinalOverride)
              : undefined,
        };
      }
      if (includeInitAdv && Number(initAdvAmt || 0) > 0) {
        payload.initialAdvance = {
          amount: Number(initAdvAmt),
          paymentMode: initAdvMode,
          referenceNo: initAdvRef.trim(),
          idempotencyKey: createUuid(),
        };
      }
      if (includeInitSav && Number(initSavAmt || 0) > 0) {
        payload.initialSavingAdjustment = {
          savingAccountId: initSavAccId ? Number(initSavAccId) : undefined,
          amount: Number(initSavAmt),
          idempotencyKey: createUuid(),
        };
      }

      const res = await apiFetch<NonNullable<typeof orderDetail>>('/api/savings/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      let latestDetail = res;
      if (createPhotoFile && res.order?.id) {
        const fd = new FormData();
        fd.append('image', createPhotoFile);
        const photoRes = await apiFetch<NonNullable<typeof orderDetail>>(`/api/savings/orders/${res.order.id}/photo`, {
          method: 'POST',
          body: fd,
        });
        latestDetail = photoRes;
      }

      notify('success', 'Jewellery Order Created', `${res.order.order_no} saved for ${res.order.customer_name}.`);
      setShowCreateModal(false);
      await Promise.all([loadOrders(false), onBalanceChanged()]);
      setSelectedOrderId(res.order.id);
      setOrderDetail(latestDetail);
    } catch (err) {
      notify('error', 'Create Order Failed', err instanceof Error ? err.message : 'Unable to create jewellery order');
    } finally {
      setCreating(false);
    }
  };

  const openEditOrderModal = () => {
    if (!orderDetail) return;
    const o = orderDetail.order;
    setEditForm({
      itemName: o.item_name || '',
      categoryName: o.category_name || '',
      metalName: o.metal_name || 'Gold',
      purityName: o.purity_name || '22K',
      hsnCode: o.hsn_code || '7113',
      huid: o.huid || '',
      size: o.size || '',
      quantity: String(o.quantity ?? 1),
      grossWeight: String(o.gross_weight ?? 0),
      netWeight: String(o.net_weight ?? 0),
      ratePerGm: String(o.rate_per_gm ?? 0),
      unlockRateOverride: false,
      makingCharge: String(o.making_charge ?? 0),
      wastagePercent: String(o.wastage_percent ?? 0),
      wastageCharge: o.wastage_charge != null ? String(o.wastage_charge) : '',
      hallmarkCharge: String(o.hallmark_charge ?? 0),
      stoneCharge: String(o.stone_charge ?? 0),
      extraCharge: String(o.extra_charge ?? 0),
      discountAmount: String(o.discount_amount ?? 0),
      gstRate: String(o.gst_rate ?? 3),
      expectedDeliveryDate: o.expected_delivery_date ? String(o.expected_delivery_date).slice(0, 10) : '',
      karigarId: o.karigar_id ? String(o.karigar_id) : '',
      linkedOrnamentId: o.linked_ornament_id ? String(o.linked_ornament_id) : '',
      remarks: o.remarks || '',
      changeReason: '',
    });
    setShowEditModal(true);
  };

  const handleSaveEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || savingEdit) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, any> = {
        itemName: editForm.itemName.trim(),
        categoryName: editForm.categoryName.trim() || null,
        metalName: editForm.metalName,
        purityName: editForm.purityName,
        hsnCode: editForm.hsnCode.trim(),
        huid: editForm.huid.trim() || null,
        size: editForm.size.trim() || null,
        quantity: Number(editForm.quantity || 1),
        grossWeight: Number(editForm.grossWeight || 0),
        netWeight: Number(editForm.netWeight || 0),
        makingCharge: Number(editForm.makingCharge || 0),
        wastagePercent: Number(editForm.wastagePercent || 0),
        wastageCharge:
          editForm.wastageCharge.trim() !== '' && Number.isFinite(Number(editForm.wastageCharge))
            ? Number(editForm.wastageCharge)
            : undefined,
        hallmarkCharge: Number(editForm.hallmarkCharge || 0),
        stoneCharge: Number(editForm.stoneCharge || 0),
        extraCharge: Number(editForm.extraCharge || 0),
        discountAmount: Number(editForm.discountAmount || 0),
        gstRate: Number(editForm.gstRate || 3),
        expectedDeliveryDate: editForm.expectedDeliveryDate || null,
        karigarId: editForm.karigarId ? Number(editForm.karigarId) : null,
        linkedOrnamentId: editForm.linkedOrnamentId ? Number(editForm.linkedOrnamentId) : null,
        remarks: editForm.remarks.trim() || null,
        changeReason: editForm.changeReason.trim() || 'Order details updated',
      };
      if (editForm.unlockRateOverride && editForm.ratePerGm.trim() !== '') {
        payload.ratePerGm = Number(editForm.ratePerGm);
      }

      const res = await apiFetch<NonNullable<typeof orderDetail>>(`/api/savings/orders/${orderDetail.order.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setOrderDetail(res);
      setShowEditModal(false);
      notify('success', 'Order Updated', `${res.order.order_no} updated & change logged to history.`);
      await Promise.all([loadOrders(true), onBalanceChanged()]);
    } catch (err) {
      notify('error', 'Order Update Failed', err instanceof Error ? err.message : 'Unable to update order');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUploadOrderPhoto = async (file: File) => {
    if (!orderDetail) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiFetch<NonNullable<typeof orderDetail>>(`/api/savings/orders/${orderDetail.order.id}/photo`, {
        method: 'POST',
        body: fd,
      });
      setOrderDetail(res);
      notify('success', 'Order Reference Photo Saved');
      await loadOrders(true);
    } catch (err) {
      notify('error', 'Photo Upload Failed', err instanceof Error ? err.message : 'Unable to upload order photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAssignKarigarJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || assigningKarigar) return;
    setAssigningKarigar(true);
    try {
      await apiFetch(`/api/savings/orders/${orderDetail.order.id}/karigar-job`, {
        method: 'POST',
        body: JSON.stringify({
          karigarId: Number(karigarForm.karigarId),
          issuedWeight: Number(karigarForm.issuedWeight),
          expectedLossPercent: Number(karigarForm.expectedLossPercent || 1.5),
          labourCharges: Number(karigarForm.labourCharges || 0),
          dueDate: karigarForm.dueDate || undefined,
          notes: karigarForm.notes.trim() || undefined,
        }),
      });
      notify('success', 'Karigar Job Linked', `Manufacturing job created for ${orderDetail.order.order_no}.`);
      setShowKarigarModal(false);
      await Promise.all([loadOrderDetail(orderDetail.order.id), loadOrders(true)]);
    } catch (err) {
      notify('error', 'Karigar Job Failed', err instanceof Error ? err.message : 'Unable to link Karigar job');
    } finally {
      setAssigningKarigar(false);
    }
  };

  const handleOpenOrderPaymentReceipt = async (paymentId: number, mode: 'print' | 'pdf') => {
    try {
      const res = await apiFetch<{
        company?: Record<string, any> | null;
        payment: Record<string, any>;
        order: Record<string, any>;
        customer: Record<string, any>;
      }>(`/api/savings/order-payments/${paymentId}/receipt`);
      if (mode === 'pdf') {
        downloadOrderPaymentReceiptPdf(res);
        return;
      }
      const { company, payment, order, customer } = res;
      const isSavingAdj = payment.payment_source === 'Savings';
      const receiptNo = String(payment.voucher_no || `ORD-PAY-${payment.id || '0'}`);
      setPaymentSlipModal({
        company: company || masters?.company || null,
        docType: isSavingAdj ? 'Order Savings Adjustment Receipt' : 'Order Advance Payment Receipt',
        docNo: receiptNo,
        docDate: String(payment.payment_date || '').slice(0, 10),
        status: String(order.status || 'Confirmed'),
        partyTitle: 'Customer',
        partyName: `${customer.full_name || '-'} (${customer.customer_code || '-'})`,
        partySub: `Mobile: ${customer.mobile || '-'}`,
        metaPairs: [
          { label: 'Jewellery Order No', value: String(order.order_no || '-') },
          { label: 'Ordered Item', value: `${order.item_name || '-'} (${order.metal_name || 'Gold'} ${order.purity_name || ''})` },
          { label: 'Payment Source', value: isSavingAdj ? `Monthly Savings (${payment.saving_account_no || '-'})` : 'Advance Receipt' },
          { label: 'Payment Mode', value: `${payment.payment_mode || '-'}${payment.reference_no ? ` (${payment.reference_no})` : ''}` },
          { label: 'Staff Recorded By', value: String(payment.created_by || 'Staff') },
          { label: 'Gross / Net Wt', value: `${Number(order.gross_weight || 0).toFixed(3)}g / ${Number(order.net_weight || 0).toFixed(3)}g` },
        ],
        summaryRows: [
          { label: 'Total Estimated Order Amount', value: formatINRDecimal(order.total_amount) },
          { label: 'Receipt Amount Received / Adjusted Now', value: formatINRDecimal(payment.amount), bold: true },
          { label: 'Total Old Gold Exchange Adjusted', value: `-${formatINRDecimal(order.old_gold_adjusted || 0)}` },
          { label: 'Total Monthly Savings Adjusted', value: `-${formatINRDecimal(order.saving_adjusted || 0)}` },
          { label: 'Total Advance Payments Received', value: `-${formatINRDecimal(order.advance_paid || 0)}` },
          { label: 'Remaining Order Balance Due', value: formatINRDecimal(order.remaining_balance || 0), bold: true },
        ],
        notes: payment.remarks || undefined,
        filename: receiptNo,
      });
    } catch (err) {
      notify('error', 'Receipt Load Error', err instanceof Error ? err.message : 'Unable to load payment receipt');
    }
  };

  const handleAddOldGold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || savingOg) return;
    setSavingOg(true);
    try {
      const grossNum = Number(ogGross);
      const stoneNum = Number(ogStoneDed || 0);
      const netVal =
        ogNet.trim() !== '' && Number.isFinite(Number(ogNet))
          ? Math.min(grossNum, Math.max(0, Number(ogNet)))
          : Math.max(0, grossNum - stoneNum);
      const res = await apiFetch<NonNullable<typeof orderDetail>>(
        `/api/savings/orders/${orderDetail.order.id}/old-gold`,
        {
          method: 'POST',
          body: JSON.stringify({
            itemDescription: ogDesc.trim() || `${ogMetal} ${ogPurity} Old Exchange`,
            metalType: ogMetal,
            purityLabel: ogPurity,
            purityPercent: Number(ogPurityPct || 91.6),
            grossWeight: grossNum,
            stoneDeductionWt: stoneNum,
            netWeight: netVal,
            applicableRate: Number(ogRate),
            meltingLossPercent: Number(ogMeltPct || 0),
            testingDeduction: Number(ogTestDed || 0),
            finalExchangeAmount:
              ogFinalOverride.trim() !== '' && Number.isFinite(Number(ogFinalOverride))
                ? Number(ogFinalOverride)
                : undefined,
            notes: ogNotes.trim() || undefined,
          }),
        }
      );
      notify('success', 'Old Gold Exchange Recorded', `Remaining balance: ${formatINRDecimal(res.order.remaining_balance)}`);
      setOrderDetail(res);
      setShowOgModal(false);
      setOgDesc('');
      setOgGross('');
      setOgNet('');
      setOgNetManual(false);
      setOgFinalOverride('');
      setOgNotes('');
      await loadOrders(true);
    } catch (err) {
      notify('error', 'Old Gold Failed', err instanceof Error ? err.message : 'Unable to record old gold');
    } finally {
      setSavingOg(false);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || savingPay) return;
    setSavingPay(true);
    try {
      const res = await apiFetch<NonNullable<typeof orderDetail> & { deduplicated?: boolean }>(
        `/api/savings/orders/${orderDetail.order.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentSource: paySource,
            savingAccountId: paySource === 'Savings' && paySavingAccId ? Number(paySavingAccId) : undefined,
            amount: Number(payAmt),
            paymentMode: paySource === 'Savings' ? 'Saving Adjustment' : payMode,
            paymentDate: payDate,
            referenceNo: payRef.trim() || undefined,
            remarks: payRemarks.trim() || undefined,
            idempotencyKey: payIdemRef.current,
          }),
        }
      );
      payIdemRef.current = createUuid();
      notify(
        'success',
        res.deduplicated
          ? 'Duplicate Payment Prevented'
          : paySource === 'Savings'
          ? 'Savings Adjusted'
          : 'Advance Payment Recorded',
        `Updated balance: ${formatINRDecimal(res.order.remaining_balance)}`
      );
      setOrderDetail(res);
      setShowPayModal(false);
      setPayAmt('');
      setPayRef('');
      setPayRemarks('');
      await Promise.all([loadOrders(true), onBalanceChanged()]);
    } catch (err) {
      notify('error', 'Payment Failed', err instanceof Error ? err.message : 'Unable to record payment');
    } finally {
      setSavingPay(false);
    }
  };

  const handleChangeStatus = async (nextStatus: string) => {
    if (!orderDetail || updatingStatus) return;
    if (nextStatus === 'Cancelled') {
      setCancelReason('');
      setShowCancelModal(true);
      return;
    }
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<NonNullable<typeof orderDetail>>(
        `/api/savings/orders/${orderDetail.order.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setOrderDetail(res);
      notify('success', 'Order Status Updated', `${res.order.order_no} marked as ${nextStatus}.`);
      await loadOrders(true);
    } catch (err) {
      notify('error', 'Status Update Failed', err instanceof Error ? err.message : 'Unable to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<NonNullable<typeof orderDetail>>(
        `/api/savings/orders/${orderDetail.order.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'Cancelled',
            reason: cancelReason.trim() || 'Cancelled by customer',
          }),
        }
      );
      setOrderDetail(res);
      setShowCancelModal(false);
      notify('success', 'Order Cancelled', `${res.order.order_no} cancelled. Any linked savings adjustments were restored.`);
      await Promise.all([loadOrders(true), onBalanceChanged()]);
    } catch (err) {
      notify('error', 'Cancellation Failed', err instanceof Error ? err.message : 'Unable to cancel order');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const openInvoicePreview = async (invoiceId: number) => {
    try {
      const detail = await apiFetch<PrintableInvoiceDetail>(`/api/sales/invoices/${invoiceId}`);
      setInvoicePreview(detail);
    } catch (err) {
      notify('error', 'Invoice Load Error', err instanceof Error ? err.message : 'Unable to load final invoice');
    }
  };

  const handleGenerateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDetail || generatingInv) return;
    setGeneratingInv(true);
    try {
      const fpAmountNum = Number(fpAmt || 0);
      const res = await apiFetch<
        NonNullable<typeof orderDetail> & { deduplicated?: boolean; invoiceId: number; invoice: Record<string, any> }
      >(`/api/savings/orders/${orderDetail.order.id}/generate-invoice`, {
        method: 'POST',
        body: JSON.stringify({
          huid: fpHuid.trim() || undefined,
          hsnCode: fpHsn.trim() || undefined,
          finalPayment:
            fpAmountNum > 0
              ? { amount: fpAmountNum, paymentMode: fpMode, referenceNo: fpRef.trim() || undefined }
              : undefined,
        }),
      });
      setOrderDetail(res);
      setShowInvModal(false);
      notify(
        'success',
        res.deduplicated ? 'Existing Invoice Linked' : 'Final Tax Invoice Generated',
        `${res.invoice?.invoice_no || ''} · Order marked Delivered.`
      );
      await Promise.all([loadOrders(true), onBalanceChanged()]);
      if (res.invoiceId) {
        await openInvoicePreview(res.invoiceId);
      }
    } catch (err) {
      notify('error', 'Invoice Generation Failed', err instanceof Error ? err.message : 'Unable to generate invoice');
    } finally {
      setGeneratingInv(false);
    }
  };

  const kpis = useMemo(() => {
    const active = orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status)).length;
    const totalVal = orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const totalRem = orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.remaining_balance || 0), 0);
    return { total: orders.length, active, totalVal, totalRem };
  }, [orders]);

  const puritiesForMetal = useMemo(() => {
    if (formMetal.toLowerCase().includes('silver')) return ['999S', '925S', '900S'];
    if (formMetal.toLowerCase().includes('platinum')) return ['950PT', '900PT'];
    return ['24K', '22K', '20K', '18K', '14K'];
  }, [formMetal]);

  return (
    <div className="space-y-5">
      {/* Order KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259]">
            <span>Jewellery Orders</span>
            <Package className="w-4 h-4 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1">{kpis.total}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259]">
            <span>Active / Pending</span>
            <Gem className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1 text-indigo-700 dark:text-indigo-400">{kpis.active}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259]">
            <span>Total Order Value</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1">{formatINRDecimal(kpis.totalVal)}</p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#686259]">
            <span>Final Balance Due</span>
            <Wallet className="w-4 h-4 text-[#B68938]" />
          </div>
          <p className="font-mono text-2xl font-bold mt-1 text-[#8F6824] dark:text-[#E8C882]">
            {formatINRDecimal(kpis.totalRem)}
          </p>
        </div>
      </div>

      {/* Main Split Directory & Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Directory */}
        <div className="xl:col-span-4 space-y-3">
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Made-to-Order Queue</h3>
              {can('create') && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B68938] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[#9C732B]"
                >
                  <Plus className="w-3.5 h-3.5" /> New Order
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#686259] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadOrders(true);
                  }}
                  placeholder="Order #, item, customer..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => loadOrders(true)}
                className="px-2.5 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
              >
                Go
              </button>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-xs"
            >
              <option value="All">All Statuses</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {loadingList ? (
                <p className="text-xs text-[#686259] py-6 text-center">Loading orders...</p>
              ) : orders.length === 0 ? (
                <p className="text-xs text-[#686259] py-8 text-center">
                  No jewellery orders yet. Click &quot;New Order&quot; to record a custom order with old gold, advance, or savings adjustment.
                </p>
              ) : (
                orders.map((ord) => {
                  const active = selectedOrderId === ord.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`w-full text-left rounded-xl p-3 border transition cursor-pointer ${
                        active
                          ? 'border-[#B68938] bg-[#F5EFE2]/60 dark:bg-[#1C2029]'
                          : 'border-[#E6E0D4] dark:border-[#282C38] hover:border-[#B68938]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-[#8F6824] dark:text-[#E8C882]">
                              {ord.order_no}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${
                                STATUS_BADGE[ord.status] || STATUS_BADGE.Pending
                              }`}
                            >
                              {ord.status}
                            </span>
                          </div>
                          <p className="font-semibold text-xs text-[#1C1917] dark:text-[#F3EFE6] truncate mt-1">
                            {ord.item_name}
                          </p>
                          <p className="text-[11px] text-[#686259] truncate">
                            {ord.customer_name} · {ord.metal_name} {ord.purity_name} · {Number(ord.net_weight || 0).toFixed(3)}g
                          </p>
                          {ord.final_invoice_no && (
                            <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                              Invoice: {ord.final_invoice_no}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[10px] text-[#686259]">Balance</p>
                          <p className="font-mono font-bold text-xs text-[#8F6824] dark:text-[#E8C882]">
                            {formatINRDecimal(ord.remaining_balance)}
                          </p>
                          <p className="text-[10px] font-mono text-[#686259]">
                            of {formatINRDecimal(ord.total_amount)}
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

        {/* Right Order Detail */}
        <div className="xl:col-span-8 space-y-4">
          {orderDetail ? (
            <>
              {/* Header & Status Bar */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E6E0D4] dark:border-[#282C38]">
                  <div className="flex items-start gap-3">
                    {orderDetail.order.photo_url ? (
                      <img
                        src={orderDetail.order.photo_url}
                        alt={orderDetail.order.item_name}
                        className="w-16 h-16 rounded-xl object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-center text-[#B68938] shrink-0">
                        <Gem className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F5EFE2] dark:bg-[#1C2029] text-[#8F6824] dark:text-[#E8C882] font-bold">
                          {orderDetail.order.order_no}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded border font-semibold ${
                            STATUS_BADGE[orderDetail.order.status] || STATUS_BADGE.Pending
                          }`}
                        >
                          {orderDetail.order.status}
                        </span>
                        {orderDetail.order.final_invoice_no && (
                          <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono font-semibold">
                            Invoiced: {orderDetail.order.final_invoice_no}
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-xl font-semibold mt-1">{orderDetail.order.item_name}</h2>
                      <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
                        {orderDetail.order.customer_name} ({orderDetail.order.customer_mobile}) · Order Date:{' '}
                        {formatDate(orderDetail.order.order_date)}
                        {orderDetail.order.expected_delivery_date && (
                          <> · Expected Delivery: {formatDate(orderDetail.order.expected_delivery_date)}</>
                        )}
                      </p>
                      <p className="text-[11px] text-[#686259] mt-0.5">
                        PAN: {orderDetail.order.customer_pan_masked || 'Not provided'} · GSTIN:{' '}
                        {orderDetail.order.customer_gstin || 'Unregistered (URD)'} · Customer Savings Balance:{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                          {formatINRDecimal(orderDetail.customerSavingBalance)}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {can('update') &&
                      orderDetail.order.status !== 'Cancelled' &&
                      orderDetail.order.status !== 'Delivered' &&
                      !orderDetail.order.final_invoice_id && (
                        <>
                          <button
                            type="button"
                            onClick={openEditOrderModal}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-xs font-semibold hover:border-[#B68938] cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit Order
                          </button>
                          <label className="inline-flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-xs font-semibold hover:border-[#B68938] cursor-pointer whitespace-nowrap">
                            <Camera className="w-3.5 h-3.5" />
                            <span>{uploadingPhoto ? 'Uploading...' : orderDetail.order.photo_url ? 'Change Photo' : 'Upload Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadOrderPhoto(file);
                              }}
                            />
                          </label>
                          <select
                            value={orderDetail.order.status}
                            disabled={updatingStatus}
                            onChange={(e) => handleChangeStatus(e.target.value)}
                            className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            {ORDER_STATUSES.filter((s) => s !== 'Delivered').map((s) => (
                              <option key={s} value={s}>
                                Status: {s}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                    {orderDetail.order.final_invoice_id ? (
                      <button
                        type="button"
                        onClick={() => openInvoicePreview(Number(orderDetail.order.final_invoice_id))}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print / Download Invoice
                      </button>
                    ) : (
                      orderDetail.order.status !== 'Cancelled' &&
                      can('create') && (
                        <button
                          type="button"
                          onClick={() => {
                            setFpAmt(String(Number(orderDetail.order.remaining_balance || 0)));
                            setFpMode('UPI');
                            setFpRef('');
                            setFpHuid(orderDetail.order.huid || '');
                            setFpHsn(orderDetail.order.hsn_code || '7113');
                            setShowInvModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[#9C732B] whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" /> Generate Final Invoice
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Settlement Formula Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] p-3 border border-[#E6E0D4] dark:border-[#282C38]">
                    <span className="text-[10px] uppercase text-[#686259] block">Order Total</span>
                    <span className="font-mono font-bold text-sm">{formatINRDecimal(orderDetail.order.total_amount)}</span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] p-3 border border-[#E6E0D4] dark:border-[#282C38]">
                    <span className="text-[10px] uppercase text-[#686259] block">− Old Gold</span>
                    <span className="font-mono font-bold text-sm text-amber-700 dark:text-amber-400">
                      {formatINRDecimal(orderDetail.order.old_gold_adjusted)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] p-3 border border-[#E6E0D4] dark:border-[#282C38]">
                    <span className="text-[10px] uppercase text-[#686259] block">− Savings Adj.</span>
                    <span className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
                      {formatINRDecimal(orderDetail.order.saving_adjusted)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] p-3 border border-[#E6E0D4] dark:border-[#282C38]">
                    <span className="text-[10px] uppercase text-[#686259] block">− Advances</span>
                    <span className="font-mono font-bold text-sm text-sky-700 dark:text-sky-400">
                      {formatINRDecimal(orderDetail.order.advance_paid)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F5EFE2] dark:bg-[#231F16] p-3 border border-[#D4B472] dark:border-[#5C4924]">
                    <span className="text-[10px] uppercase text-[#8F6824] dark:text-[#E8C882] font-semibold block">
                      = Final Payable
                    </span>
                    <span className="font-mono font-bold text-sm text-[#1C1917] dark:text-[#F3EFE6]">
                      {formatINRDecimal(orderDetail.order.remaining_balance)}
                    </span>
                  </div>
                </div>

                {/* Spec & Price Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs pt-1">
                  <div>
                    <span className="text-[10px] text-[#686259] block">Category</span>
                    <span className="font-medium">{orderDetail.order.category_name || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Metal / Purity</span>
                    <span className="font-medium">
                      {orderDetail.order.metal_name} · {orderDetail.order.purity_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Qty / HSN</span>
                    <span className="font-mono">
                      {orderDetail.order.quantity} · {orderDetail.order.hsn_code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">BIS HUID / Size</span>
                    <span className="font-mono">
                      {orderDetail.order.huid || 'Pending'}
                      {orderDetail.order.size ? ` · ${orderDetail.order.size}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Gross / Net Wt</span>
                    <span className="font-mono">
                      {Number(orderDetail.order.gross_weight || 0).toFixed(3)}g /{' '}
                      {Number(orderDetail.order.net_weight || 0).toFixed(3)}g
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-[#B68938]" /> Locked Rate / g
                    </span>
                    <span className="font-mono font-semibold">{formatINRDecimal(orderDetail.order.rate_per_gm)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Metal Rs.</span>
                    <span className="font-mono">{formatINRDecimal(orderDetail.order.metal_amount)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Making Charge</span>
                    <span className="font-mono">{formatINRDecimal(orderDetail.order.making_charge)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Wastage ({Number(orderDetail.order.wastage_percent || 0)}%)</span>
                    <span className="font-mono">{formatINRDecimal(orderDetail.order.wastage_charge || 0)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Hallmark / Stone</span>
                    <span className="font-mono">
                      {formatINRDecimal(orderDetail.order.hallmark_charge)} /{' '}
                      {formatINRDecimal(orderDetail.order.stone_charge)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Extra / Discount</span>
                    <span className="font-mono">
                      {formatINRDecimal(orderDetail.order.extra_charge)} / −
                      {formatINRDecimal(orderDetail.order.discount_amount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#686259] block">Taxable + GST ({orderDetail.order.gst_rate}%)</span>
                    <span className="font-mono font-semibold">
                      {formatINRDecimal(orderDetail.order.taxable_amount)} + {formatINRDecimal(orderDetail.order.gst_amount)}
                    </span>
                  </div>
                </div>

                {/* Linked Karigar & Ornament Reference */}
                {(orderDetail.order.karigar_name || orderDetail.order.karigar_job_no || orderDetail.order.linked_ornament_code) && (
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] px-3.5 py-2.5 border border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3">
                      {(orderDetail.order.karigar_name || orderDetail.order.karigar_job_no) && (
                        <span>
                          <strong className="text-[#8F6824] dark:text-[#E8C882]">Karigar:</strong>{' '}
                          {orderDetail.order.karigar_name || 'Assigned'}{' '}
                          {orderDetail.order.karigar_job_no && (
                            <span className="font-mono">
                              ({orderDetail.order.karigar_job_no} · {orderDetail.order.karigar_job_status || 'Issued'} ·{' '}
                              {Number(orderDetail.order.karigar_issued_weight || 0).toFixed(3)}g)
                            </span>
                          )}
                        </span>
                      )}
                      {orderDetail.order.linked_ornament_code && (
                        <span className="font-mono text-[#686259] dark:text-[#A39B8F]">
                          Ref Design: {orderDetail.order.linked_ornament_code} ({orderDetail.order.linked_ornament_name})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {orderDetail.order.remarks && (
                  <p className="text-[11px] text-[#686259] bg-[#FAF8F4] dark:bg-[#1C2029] rounded-lg px-3 py-2 border border-[#E6E0D4] dark:border-[#282C38]">
                    <span className="font-semibold">Internal Remarks (not printed on invoice):</span>{' '}
                    {orderDetail.order.remarks}
                  </p>
                )}

                {orderDetail.order.status !== 'Cancelled' && !orderDetail.order.final_invoice_id && can('create') && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
                    <button
                      type="button"
                      onClick={() => {
                        const rate = lookupRate('Gold', '22K');
                        setOgDesc('');
                        setOgMetal('Gold');
                        setOgPurity('22K');
                        setOgPurityPct('91.6');
                        setOgGross('');
                        setOgStoneDed('0');
                        setOgNet('');
                        setOgNetManual(false);
                        setOgRate(rate > 0 ? String(rate) : '');
                        setOgMeltPct('0');
                        setOgTestDed('0');
                        setOgFinalOverride('');
                        setOgNotes('');
                        setShowOgModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[#F5EFE2]/60 whitespace-nowrap"
                    >
                      <Coins className="w-3.5 h-3.5" /> + Add Old Gold Exchange
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        payIdemRef.current = createUuid();
                        setPaySource('Advance');
                        setPayAmt('');
                        setPayMode('UPI');
                        setPayDate(new Date().toISOString().slice(0, 10));
                        setPayRef('');
                        setPayRemarks('');
                        const firstAcc =
                          orderDetail.customerSavingAccounts.find((a) => Number(a.available_balance || 0) > 0) ||
                          orderDetail.customerSavingAccounts[0];
                        setPaySavingAccId(firstAcc ? String(firstAcc.id) : '');
                        setShowPayModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Wallet className="w-3.5 h-3.5" /> + Advance / Savings Adjustment
                    </button>
                    {!orderDetail.order.karigar_job_id && can('update') && (
                      <button
                        type="button"
                        onClick={() => {
                          setKarigarForm({
                            karigarId: orderDetail.order.karigar_id
                              ? String(orderDetail.order.karigar_id)
                              : karigars[0]?.id
                              ? String(karigars[0].id)
                              : '',
                            issuedWeight: String(orderDetail.order.gross_weight || orderDetail.order.net_weight || ''),
                            expectedLossPercent: String(orderDetail.order.wastage_percent || '1.5'),
                            labourCharges: String(orderDetail.order.making_charge || '0'),
                            dueDate: orderDetail.order.expected_delivery_date
                              ? String(orderDetail.order.expected_delivery_date).slice(0, 10)
                              : '',
                            notes: orderDetail.order.remarks || '',
                          });
                          setShowKarigarModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 text-xs font-semibold hover:border-[#B68938] cursor-pointer whitespace-nowrap"
                      >
                        <Hammer className="w-3.5 h-3.5 text-[#B68938]" /> + Assign Karigar Job
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Old Gold Exchange History */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    Old Gold Exchange Entries ({orderDetail.oldGoldEntries.length})
                  </h3>
                  <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Total: {formatINRDecimal(orderDetail.order.old_gold_adjusted)}
                  </span>
                </div>
                {orderDetail.oldGoldEntries.length === 0 ? (
                  <p className="text-xs text-[#686259] px-5 py-4">No old gold exchange recorded for this order.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] text-[#686259] border-b border-[#E6E0D4] dark:border-[#282C38]">
                      <tr>
                        <th className="text-left px-4 py-2">Exchange #</th>
                        <th className="text-left px-4 py-2">Metal / Purity</th>
                        <th className="text-right px-4 py-2">Gross / Net Wt</th>
                        <th className="text-right px-4 py-2">Rate / g</th>
                        <th className="text-right px-4 py-2">Loss / Ded.</th>
                        <th className="text-right px-4 py-2">Final Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {orderDetail.oldGoldEntries.map((og) => (
                        <tr key={og.id}>
                          <td className="px-4 py-2 font-mono font-semibold">{og.exchange_no}</td>
                          <td className="px-4 py-2">
                            {og.metal_type} · {og.purity_label} ({og.purity_percent}%)
                          </td>
                          <td className="px-4 py-2 text-right font-mono">
                            {Number(og.gross_weight).toFixed(3)}g / {Number(og.net_weight).toFixed(3)}g
                          </td>
                          <td className="px-4 py-2 text-right font-mono">{formatINRDecimal(og.applicable_rate)}</td>
                          <td className="px-4 py-2 text-right font-mono">
                            {og.melting_loss_percent}% · {formatINRDecimal(og.testing_deduction)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {formatINRDecimal(og.final_exchange_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Payments & Saving Adjustments Table */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    Advance Payments &amp; Savings Adjustments ({orderDetail.payments.length})
                  </h3>
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Total:{' '}
                    {formatINRDecimal(
                      Number(orderDetail.order.advance_paid || 0) + Number(orderDetail.order.saving_adjusted || 0)
                    )}
                  </span>
                </div>
                {orderDetail.payments.length === 0 ? (
                  <p className="text-xs text-[#686259] px-5 py-4">No advance payments or savings adjustments recorded yet.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] text-[#686259] border-b border-[#E6E0D4] dark:border-[#282C38]">
                      <tr>
                        <th className="text-left px-4 py-2">Date</th>
                        <th className="text-left px-4 py-2">Voucher #</th>
                        <th className="text-left px-4 py-2">Source</th>
                        <th className="text-left px-4 py-2">Mode / Ref</th>
                        <th className="text-right px-4 py-2">Amount</th>
                        <th className="text-right px-4 py-2">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                      {orderDetail.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-2">{formatDate(p.payment_date)}</td>
                          <td className="px-4 py-2 font-mono font-semibold">{p.voucher_no}</td>
                          <td className="px-4 py-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                p.payment_source === 'Savings'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {p.payment_source === 'Savings'
                                ? `Savings${p.saving_account_no ? ` (${p.saving_account_no})` : ''}`
                                : 'Advance'}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <div>{p.payment_mode}</div>
                            {(p.reference_no || p.remarks) && (
                              <div className="text-[10px] text-[#686259]">
                                {[p.reference_no, p.remarks].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatINRDecimal(p.amount)}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenOrderPaymentReceipt(p.id, 'print')}
                                className="px-2 py-1 rounded border border-[#E6E0D4] dark:border-[#282C38] text-[10px] font-semibold hover:border-[#B68938] cursor-pointer"
                              >
                                Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenOrderPaymentReceipt(p.id, 'pdf')}
                                className="px-2 py-1 rounded border border-[#B68938] text-[#8F6824] dark:text-[#E8C882] text-[10px] font-semibold cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <Download className="w-3 h-3" /> PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Order Edit & Status Change History */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                <div className="px-5 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <History className="w-4 h-4 text-[#B68938]" /> Order Modification &amp; Status History ({(orderDetail.history || []).length})
                  </h3>
                </div>
                {(orderDetail.history || []).length === 0 ? (
                  <p className="text-xs text-[#686259] px-5 py-4">No order history entries yet.</p>
                ) : (
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38] max-h-56 overflow-y-auto text-xs">
                    {(orderDetail.history || []).map((h) => (
                      <div key={h.id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase font-bold text-[#8F6824] dark:text-[#E8C882] mr-2">
                            {h.action_type}
                          </span>
                          <span>{h.summary}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[#686259] shrink-0">
                          {h.created_at} · {h.changed_by || 'Staff'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-12 text-center text-xs text-[#686259]">
              Select a jewellery order on the left or click &quot;New Order&quot; to start a custom made-to-order record.
            </div>
          )}
        </div>
      </div>

      {/* CREATE JEWELLERY ORDER MODAL (ALL 21+ FIELDS + OPTIONAL INITIAL SETTLEMENT) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateOrder}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold">New Customer Jewellery Order (Made-to-Order)</h3>
                <p className="text-[11px] text-[#686259]">
                  Capture full ornament specifications, pricing, optional old gold exchange, advance payment &amp; savings adjustment.
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section 1: Customer & Order Info */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Customer *</label>
                <select
                  required
                  value={formCustomerId}
                  onChange={(e) => setFormCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.mobile}) — {c.customer_code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Order Number (Auto if blank)</label>
                <input
                  value={formOrderNo}
                  onChange={(e) => setFormOrderNo(e.target.value)}
                  placeholder="JWO-2026-XXXX"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Order Date *</label>
                <input
                  type="date"
                  required
                  value={formOrderDate}
                  onChange={(e) => setFormOrderDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Expected Delivery Date</label>
                <input
                  type="date"
                  value={formExpectedDelivery}
                  onChange={(e) => setFormExpectedDelivery(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Initial Status</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  {['Pending', 'Confirmed', 'In Production', 'Ready'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              {selectedCustSavingAccounts.length > 0 && (
                <div className="sm:col-span-3">
                  <label className="block font-medium mb-1">Linked Saving Scheme Account (Optional)</label>
                  <select
                    value={formSavingAccId}
                    onChange={(e) => setFormSavingAccId(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                  >
                    <option value="">None</option>
                    {selectedCustSavingAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_no} — {a.scheme_name} (Available: {formatINRDecimal(a.available_balance)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Section 2: Jewellery Item Specs */}
            <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Item Name *</label>
                <input
                  required
                  value={formItemName}
                  onChange={(e) => setFormItemName(e.target.value)}
                  placeholder="e.g., Custom Bridal Temple Haar"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <input
                  list="order-categories-list"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  placeholder="Necklace / Ring / Bangle"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
                <datalist id="order-categories-list">
                  {(masters?.categories || []).map((c: any) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-medium mb-1">Metal Type *</label>
                <select
                  value={formMetal}
                  onChange={(e) => {
                    const m = e.target.value;
                    setFormMetal(m);
                    const nextPur = m.toLowerCase().includes('silver') ? '999S' : m.toLowerCase().includes('platinum') ? '950PT' : '22K';
                    setFormPurity(nextPur);
                    setFormHsn(m.toLowerCase().includes('silver') ? '7114' : '7113');
                    const r = lookupRate(m, nextPur);
                    if (r > 0) setFormRatePerGm(String(r));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                  <option value="Platinum">Platinum</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Purity *</label>
                <select
                  value={formPurity}
                  onChange={(e) => {
                    const p = e.target.value;
                    setFormPurity(p);
                    const r = lookupRate(formMetal, p);
                    if (r > 0) setFormRatePerGm(String(r));
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  {puritiesForMetal.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity *</label>
                <input
                  type="number"
                  min="0.001"
                  step="1"
                  required
                  value={formQty}
                  onChange={(e) => setFormQty(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Gross Weight (g) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  required
                  value={formGrossWt}
                  onChange={(e) => {
                    setFormGrossWt(e.target.value);
                    if (!formNetWt) setFormNetWt(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Net Weight (g) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  required
                  value={formNetWt}
                  onChange={(e) => setFormNetWt(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Rate / Gram (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={formRatePerGm}
                  onChange={(e) => setFormRatePerGm(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Metal Rs. (Auto)</label>
                <input
                  readOnly
                  value={liveCalc.metalAmt.toFixed(2)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Making Charges (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formMaking}
                  onChange={(e) => setFormMaking(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Wastage (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={formWastagePct}
                  onChange={(e) => {
                    setFormWastagePct(e.target.value);
                    setFormWastageCharge('');
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Wastage Charge (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formWastageCharge}
                  onChange={(e) => setFormWastageCharge(e.target.value)}
                  placeholder={liveCalc.wastageAmt.toFixed(2)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Hallmark Charges (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formHallmark}
                  onChange={(e) => setFormHallmark(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Stone Charges (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formStone}
                  onChange={(e) => setFormStone(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Extra Charges (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formExtra}
                  onChange={(e) => setFormExtra(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Item Discount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formDiscount}
                  onChange={(e) => setFormDiscount(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">GST Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="28"
                  step="0.1"
                  value={formGstRate}
                  onChange={(e) => setFormGstRate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">HSN Code *</label>
                <input
                  required
                  value={formHsn}
                  onChange={(e) => setFormHsn(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">BIS HUID (Optional)</label>
                <input
                  value={formHuid}
                  onChange={(e) => setFormHuid(e.target.value)}
                  placeholder="Can add at delivery"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Size (Optional)</label>
                <input
                  value={formSize}
                  onChange={(e) => setFormSize(e.target.value)}
                  placeholder="e.g. Ring 14 / 2.4 in / 18 in"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Design Reference Photo (Optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setCreatePhotoFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Link Catalog Design (Optional)</label>
                <select
                  value={formLinkedOrnamentId}
                  onChange={(e) => setFormLinkedOrnamentId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                >
                  <option value="">Custom Design (None)</option>
                  {ornamentOptions.map((orn) => (
                    <option key={orn.id} value={orn.id}>
                      {orn.ornament_code} — {orn.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Assign Karigar (Optional)</label>
                <select
                  value={formKarigarId}
                  onChange={(e) => setFormKarigarId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                >
                  <option value="">Assign Later</option>
                  {karigars.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.karigar_code} — {k.name}
                    </option>
                  ))}
                </select>
              </div>
              {formKarigarId && (
                <div className="sm:col-span-4 rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center">
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCreateKarigarJob}
                      onChange={(e) => {
                        setFormCreateKarigarJob(e.target.checked);
                        if (!formKarigarIssuedWt) setFormKarigarIssuedWt(formGrossWt || formNetWt || '');
                        if (formKarigarLabour === '0' && formMaking) setFormKarigarLabour(formMaking);
                      }}
                    />
                    Create Linked Karigar Job
                  </label>
                  {formCreateKarigarJob && (
                    <>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={formKarigarIssuedWt}
                        onChange={(e) => setFormKarigarIssuedWt(e.target.value)}
                        placeholder="Issued Metal Wt (g)"
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1 font-mono"
                      />
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={formKarigarLossPct}
                        onChange={(e) => setFormKarigarLossPct(e.target.value)}
                        placeholder="Allowed Loss %"
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1 font-mono"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formKarigarLabour}
                        onChange={(e) => setFormKarigarLabour(e.target.value)}
                        placeholder="Karigar Labour ₹"
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1 font-mono"
                      />
                    </>
                  )}
                </div>
              )}
              <div className="sm:col-span-4">
                <label className="block font-medium mb-1">Remarks (Internal only — never printed on invoice)</label>
                <input
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  placeholder="Design notes, karigar instructions..."
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                />
              </div>
            </div>

            {/* Section 3: Optional Initial Old Gold / Advance / Savings */}
            <div className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-3 space-y-3">
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input type="checkbox" checked={includeInitOg} onChange={(e) => setIncludeInitOg(e.target.checked)} />
                  Include Old Gold Exchange
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input type="checkbox" checked={includeInitAdv} onChange={(e) => setIncludeInitAdv(e.target.checked)} />
                  Collect Initial Advance Payment
                </label>
                {selectedCustSavingAccounts.some((a) => Number(a.available_balance || 0) > 0) && (
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input type="checkbox" checked={includeInitSav} onChange={(e) => setIncludeInitSav(e.target.checked)} />
                    Adjust Customer Savings Balance
                  </label>
                )}
              </div>

              {includeInitOg && (
                <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] mb-1">Item Description *</label>
                    <input value={initOgDesc} onChange={(e) => setInitOgDesc(e.target.value)} placeholder="e.g., Old Gold Bangle / Chain" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Metal</label>
                    <select value={initOgMetal} onChange={(e) => setInitOgMetal(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1">
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Purity Label</label>
                    <select
                      value={initOgPurity}
                      onChange={(e) => {
                        const lbl = e.target.value;
                        setInitOgPurity(lbl);
                        if (lbl === '24K') setInitOgPurityPct('99.5');
                        else if (lbl === '22K') setInitOgPurityPct('91.6');
                        else if (lbl === '20K') setInitOgPurityPct('83.3');
                        else if (lbl === '18K') setInitOgPurityPct('75.0');
                        else if (lbl === '14K') setInitOgPurityPct('58.5');
                        else if (lbl === '999S') setInitOgPurityPct('99.9');
                      }}
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1"
                    >
                      <option value="22K">22K</option>
                      <option value="24K">24K</option>
                      <option value="20K">20K</option>
                      <option value="18K">18K</option>
                      <option value="14K">14K</option>
                      <option value="999S">999S</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Purity %</label>
                    <input type="number" step="0.1" value={initOgPurityPct} onChange={(e) => setInitOgPurityPct(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Gross Wt (g) *</label>
                    <input
                      type="number"
                      step="0.001"
                      value={initOgGross}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInitOgGross(val);
                        if (!initOgNetManual) {
                          const g = Number(val || 0);
                          const s = Number(initOgStoneDed || 0);
                          setInitOgNet(val === '' ? '' : Math.max(0, g - s).toFixed(3));
                        }
                      }}
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Stone Ded. (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      value={initOgStoneDed}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInitOgStoneDed(val);
                        if (!initOgNetManual && initOgGross !== '') {
                          const g = Number(initOgGross || 0);
                          const s = Number(val || 0);
                          setInitOgNet(Math.max(0, g - s).toFixed(3));
                        }
                      }}
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Net Wt (g) *</label>
                    <input
                      type="number"
                      step="0.001"
                      value={initOgNet}
                      onChange={(e) => {
                        setInitOgNetManual(e.target.value.trim() !== '');
                        setInitOgNet(e.target.value);
                      }}
                      placeholder="Auto or edit"
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Rate / g (₹) *</label>
                    <input type="number" step="0.01" value={initOgRate} onChange={(e) => setInitOgRate(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Melting Loss %</label>
                    <input type="number" step="0.1" value={initOgMeltPct} onChange={(e) => setInitOgMeltPct(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Testing Ded. (₹)</label>
                    <input type="number" step="0.01" value={initOgTestDed} onChange={(e) => setInitOgTestDed(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Final Value (₹, optional)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={initOgFinalOverride}
                      onChange={(e) => setInitOgFinalOverride(e.target.value)}
                      placeholder={liveCalc.ogVal > 0 ? liveCalc.ogVal.toFixed(2) : 'Auto'}
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono font-semibold"
                    />
                  </div>
                </div>
              )}

              {includeInitAdv && (
                <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] mb-1">Advance Amount (₹) *</label>
                    <input type="number" min="1" step="0.01" value={initAdvAmt} onChange={(e) => setInitAdvAmt(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Payment Mode</label>
                    <select value={initAdvMode} onChange={(e) => setInitAdvMode(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1">
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Reference / UTR</label>
                    <input value={initAdvRef} onChange={(e) => setInitAdvRef(e.target.value)} placeholder="Optional" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1" />
                  </div>
                </div>
              )}

              {includeInitSav && (
                <div className="rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] mb-1">Saving Account *</label>
                    <select value={initSavAccId} onChange={(e) => setInitSavAccId(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1">
                      {selectedCustSavingAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.account_no} (Avail: {formatINRDecimal(a.available_balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] mb-1">Savings Amount to Adjust (₹) *</label>
                    <input type="number" min="1" step="0.01" value={initSavAmt} onChange={(e) => setInitSavAmt(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono" />
                  </div>
                </div>
              )}
            </div>

            {/* Live Totals Preview */}
            <div className="rounded-xl bg-[#F5EFE2] dark:bg-[#231F16] border border-[#D4B472] dark:border-[#5C4924] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-5">
                <div>
                  <span className="text-[10px] text-[#686259] block">Taxable</span>
                  <span className="font-mono font-semibold">{formatINRDecimal(liveCalc.taxable)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#686259] block">GST ({formGstRate}%)</span>
                  <span className="font-mono font-semibold">{formatINRDecimal(liveCalc.gstAmt)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#686259] block">Order Total</span>
                  <span className="font-mono font-bold">{formatINRDecimal(liveCalc.total)}</span>
                </div>
                {(liveCalc.ogVal > 0 || liveCalc.advVal > 0 || liveCalc.savVal > 0) && (
                  <div>
                    <span className="text-[10px] text-[#686259] block">Less Initial Credits</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      −{formatINRDecimal(liveCalc.ogVal + liveCalc.advVal + liveCalc.savVal)}
                    </span>
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase text-[#8F6824] dark:text-[#E8C882] font-semibold block">
                  Net Balance Payable
                </span>
                <span className="font-mono text-lg font-bold">{formatINRDecimal(liveCalc.remaining)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Save Jewellery Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD OLD GOLD EXCHANGE MODAL */}
      {showOgModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAddOldGold}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Add Old Gold Exchange — {orderDetail.order.order_no}</h3>
              <button type="button" onClick={() => setShowOgModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Item Description *</label>
                <input required value={ogDesc} onChange={(e) => setOgDesc(e.target.value)} placeholder="e.g., Old Gold Bangle / Broken Chain" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div>
                <label className="block font-medium mb-1">Metal Type</label>
                <select value={ogMetal} onChange={(e) => setOgMetal(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Purity Label</label>
                <select
                  value={ogPurity}
                  onChange={(e) => {
                    const lbl = e.target.value;
                    setOgPurity(lbl);
                    if (lbl === '24K') setOgPurityPct('99.5');
                    else if (lbl === '22K') setOgPurityPct('91.6');
                    else if (lbl === '20K') setOgPurityPct('83.3');
                    else if (lbl === '18K') setOgPurityPct('75.0');
                    else if (lbl === '14K') setOgPurityPct('58.5');
                    else if (lbl === '999S') setOgPurityPct('99.9');
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                >
                  <option value="22K">22K</option>
                  <option value="24K">24K</option>
                  <option value="20K">20K</option>
                  <option value="18K">18K</option>
                  <option value="14K">14K</option>
                  <option value="999S">999S</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Purity % *</label>
                <input type="number" step="0.1" min="1" max="100" required value={ogPurityPct} onChange={(e) => setOgPurityPct(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Gross Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={ogGross}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOgGross(val);
                    if (!ogNetManual) {
                      const g = Number(val || 0);
                      const s = Number(ogStoneDed || 0);
                      setOgNet(val === '' ? '' : Math.max(0, g - s).toFixed(3));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Stone Deduction (g)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={ogStoneDed}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOgStoneDed(val);
                    if (!ogNetManual && ogGross !== '') {
                      const g = Number(ogGross || 0);
                      const s = Number(val || 0);
                      setOgNet(Math.max(0, g - s).toFixed(3));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Net Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={ogNet}
                  onChange={(e) => {
                    setOgNetManual(e.target.value.trim() !== '');
                    setOgNet(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Applicable Rate / g (₹) *</label>
                <input type="number" step="0.01" min="1" required value={ogRate} onChange={(e) => setOgRate(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Melting Loss (%)</label>
                <input type="number" step="0.1" min="0" max="50" value={ogMeltPct} onChange={(e) => setOgMeltPct(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Testing Deduction (₹)</label>
                <input type="number" step="0.01" min="0" value={ogTestDed} onChange={(e) => setOgTestDed(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Final Value (₹, optional)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={ogFinalOverride}
                  onChange={(e) => setOgFinalOverride(e.target.value)}
                  placeholder={ogModalPreview.computedFinal.toFixed(2)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Notes</label>
                <input value={ogNotes} onChange={(e) => setOgNotes(e.target.value)} placeholder="e.g., Old broken chain received" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
            </div>
            <div className="rounded-lg bg-[#F5EFE2] dark:bg-[#231F16] p-3 flex items-center justify-between">
              <span className="text-[#686259]">Net Wt: <strong className="font-mono">{ogModalPreview.net.toFixed(3)}g</strong></span>
              <span className="font-semibold">Exchange Value: <strong className="font-mono text-sm text-[#8F6824] dark:text-[#E8C882]">{formatINRDecimal(ogModalPreview.finalVal)}</strong></span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowOgModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingOg} className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50">
                {savingOg ? 'Recording...' : 'Record Old Gold Exchange'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RECORD ADVANCE / SAVINGS ADJUSTMENT MODAL */}
      {showPayModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddPayment}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Record Payment — {orderDetail.order.order_no}</h3>
              <button type="button" onClick={() => setShowPayModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="inline-flex w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-1">
              {(['Advance', 'Savings'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setPaySource(src)}
                  className={`flex-1 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    paySource === src
                      ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A]'
                      : 'text-[#686259]'
                  }`}
                >
                  {src === 'Advance' ? 'Advance Payment' : 'Adjust Savings Balance'}
                </button>
              ))}
            </div>

            {paySource === 'Savings' && (
              <div>
                <label className="block font-medium mb-1">Customer Saving Account *</label>
                {orderDetail.customerSavingAccounts.length === 0 ? (
                  <p className="text-red-600 text-[11px]">This customer has no saving scheme accounts.</p>
                ) : (
                  <select
                    required
                    value={paySavingAccId}
                    onChange={(e) => setPaySavingAccId(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5"
                  >
                    {orderDetail.customerSavingAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_no} — Avail: {formatINRDecimal(a.available_balance)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              {paySource === 'Advance' && (
                <>
                  <div>
                    <label className="block font-medium mb-1">Payment Mode</label>
                    <select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Reference / UTR</label>
                    <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
                  </div>
                </>
              )}
              <div className="col-span-2">
                <label className="block font-medium mb-1">Remarks</label>
                <input value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder="Optional note" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
            </div>
            <p className="text-[11px] text-[#686259]">
              Current remaining order balance: <strong className="font-mono">{formatINRDecimal(orderDetail.order.remaining_balance)}</strong>
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowPayModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Cancel</button>
              <button
                type="submit"
                disabled={savingPay || (paySource === 'Savings' && orderDetail.customerSavingAccounts.length === 0)}
                className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingPay ? 'Saving...' : paySource === 'Savings' ? 'Apply Savings' : 'Record Advance'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GENERATE FINAL INVOICE MODAL */}
      {showInvModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleGenerateInvoice}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-[#B68938]" /> Generate Final Tax Invoice
              </h3>
              <button type="button" onClick={() => setShowInvModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1 font-mono">
              <div className="flex justify-between"><span>Order Total:</span><strong>{formatINRDecimal(orderDetail.order.total_amount)}</strong></div>
              <div className="flex justify-between text-amber-700"><span>Old Gold Linked:</span><span>−{formatINRDecimal(orderDetail.order.old_gold_adjusted)}</span></div>
              <div className="flex justify-between text-emerald-700"><span>Savings Linked:</span><span>−{formatINRDecimal(orderDetail.order.saving_adjusted)}</span></div>
              <div className="flex justify-between text-sky-700"><span>Advances Linked:</span><span>−{formatINRDecimal(orderDetail.order.advance_paid)}</span></div>
              <div className="flex justify-between border-t border-[#E6E0D4] dark:border-[#282C38] pt-1 font-bold">
                <span>Remaining Before Handover:</span>
                <span>{formatINRDecimal(orderDetail.order.remaining_balance)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">BIS HUID (optional update)</label>
                <input value={fpHuid} onChange={(e) => setFpHuid(e.target.value)} placeholder="e.g. A7K29P" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono uppercase" />
              </div>
              <div>
                <label className="block font-medium mb-1">HSN Code</label>
                <input value={fpHsn} onChange={(e) => setFpHsn(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Handover Payment (₹)</label>
                <input type="number" min="0" step="0.01" value={fpAmt} onChange={(e) => setFpAmt(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono font-semibold" />
              </div>
              <div>
                <label className="block font-medium mb-1">Payment Mode</label>
                <select value={fpMode} onChange={(e) => setFpMode(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Handover Reference / UTR</label>
                <input value={fpRef} onChange={(e) => setFpRef(e.target.value)} placeholder="Optional reference" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
            </div>
            <p className="text-[11px] text-[#686259]">
              All prior old gold exchanges, advance receipts, and customer savings adjustments are linked automatically without duplicate entries. Only one invoice can be generated per order.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowInvModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Cancel</button>
              <button type="submit" disabled={generatingInv} className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50">
                {generatingInv ? 'Generating...' : 'Confirm & Generate Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CANCEL ORDER MODAL */}
      {showCancelModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-lg font-semibold text-red-700 flex items-center gap-1.5">
              <XCircle className="w-5 h-5" /> Cancel Order {orderDetail.order.order_no}
            </h3>
            <p className="text-[#686259]">
              Any linked customer savings adjustment ({formatINRDecimal(orderDetail.order.saving_adjusted)}) will be automatically restored to the customer&apos;s saving account via an immutable reversal entry.
            </p>
            <input
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Cancellation reason..."
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCancelModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Back</button>
              <button type="submit" disabled={updatingStatus} className="px-4 py-2 rounded-lg bg-red-700 text-white font-semibold cursor-pointer disabled:opacity-50">
                {updatingStatus ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT ORDER MODAL (Preserves Locked Rate by Default) */}
      {showEditModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEditOrder}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold">Edit Jewellery Order — {orderDetail.order.order_no}</h3>
                <p className="text-[11px] text-[#686259]">
                  Original locked rate ({formatINRDecimal(orderDetail.order.rate_per_gm)}/g) is preserved unless explicitly unlocked. Every change logs to Order History.
                </p>
              </div>
              <button type="button" onClick={() => setShowEditModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Item Name *</label>
                <input required value={editForm.itemName} onChange={(e) => setEditForm((p) => ({ ...p, itemName: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <input value={editForm.categoryName} onChange={(e) => setEditForm((p) => ({ ...p, categoryName: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div>
                <label className="block font-medium mb-1">Expected Delivery</label>
                <input type="date" value={editForm.expectedDeliveryDate} onChange={(e) => setEditForm((p) => ({ ...p, expectedDeliveryDate: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Metal</label>
                <select value={editForm.metalName} onChange={(e) => setEditForm((p) => ({ ...p, metalName: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                  <option value="Platinum">Platinum</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Purity</label>
                <input value={editForm.purityName} onChange={(e) => setEditForm((p) => ({ ...p, purityName: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div>
                <label className="block font-medium mb-1">Size</label>
                <input value={editForm.size} onChange={(e) => setEditForm((p) => ({ ...p, size: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div>
                <label className="block font-medium mb-1">Qty</label>
                <input type="number" min="0.001" step="1" value={editForm.quantity} onChange={(e) => setEditForm((p) => ({ ...p, quantity: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Gross Wt (g)</label>
                <input type="number" step="0.001" min="0" value={editForm.grossWeight} onChange={(e) => setEditForm((p) => ({ ...p, grossWeight: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Net Wt (g)</label>
                <input type="number" step="0.001" min="0" value={editForm.netWeight} onChange={(e) => setEditForm((p) => ({ ...p, netWeight: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#B68938]" /> Rate/g (₹)
                  </label>
                  <label className="text-[10px] text-[#8F6824] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.unlockRateOverride}
                      onChange={(e) => setEditForm((p) => ({ ...p, unlockRateOverride: e.target.checked }))}
                      className="mr-1"
                    />
                    Override
                  </label>
                </div>
                <input
                  type="number"
                  step="0.01"
                  disabled={!editForm.unlockRateOverride}
                  value={editForm.ratePerGm}
                  onChange={(e) => setEditForm((p) => ({ ...p, ratePerGm: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Making (₹)</label>
                <input type="number" step="0.01" min="0" value={editForm.makingCharge} onChange={(e) => setEditForm((p) => ({ ...p, makingCharge: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Wastage (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={editForm.wastagePercent}
                  onChange={(e) => setEditForm((p) => ({ ...p, wastagePercent: e.target.value, wastageCharge: '' }))}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Wastage Charge (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editForm.wastageCharge}
                  onChange={(e) => setEditForm((p) => ({ ...p, wastageCharge: e.target.value }))}
                  placeholder="Auto from %"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Hallmark (₹)</label>
                <input type="number" step="0.01" min="0" value={editForm.hallmarkCharge} onChange={(e) => setEditForm((p) => ({ ...p, hallmarkCharge: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Stone (₹)</label>
                <input type="number" step="0.01" min="0" value={editForm.stoneCharge} onChange={(e) => setEditForm((p) => ({ ...p, stoneCharge: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Extra (₹)</label>
                <input type="number" step="0.01" min="0" value={editForm.extraCharge} onChange={(e) => setEditForm((p) => ({ ...p, extraCharge: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Discount (₹)</label>
                <input type="number" step="0.01" min="0" value={editForm.discountAmount} onChange={(e) => setEditForm((p) => ({ ...p, discountAmount: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">GST %</label>
                <input type="number" step="0.1" min="0" value={editForm.gstRate} onChange={(e) => setEditForm((p) => ({ ...p, gstRate: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">HSN / HUID</label>
                <div className="flex gap-1">
                  <input value={editForm.hsnCode} onChange={(e) => setEditForm((p) => ({ ...p, hsnCode: e.target.value }))} className="w-1/2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono" />
                  <input value={editForm.huid} onChange={(e) => setEditForm((p) => ({ ...p, huid: e.target.value.toUpperCase() }))} placeholder="HUID" className="w-1/2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono uppercase" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Karigar</label>
                <select value={editForm.karigarId} onChange={(e) => setEditForm((p) => ({ ...p, karigarId: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                  <option value="">None</option>
                  {karigars.map((k) => (
                    <option key={k.id} value={k.id}>{k.karigar_code} — {k.name}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Linked Catalog Design</label>
                <select value={editForm.linkedOrnamentId} onChange={(e) => setEditForm((p) => ({ ...p, linkedOrnamentId: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5">
                  <option value="">Custom Design (None)</option>
                  {ornamentOptions.map((orn) => (
                    <option key={orn.id} value={orn.id}>{orn.ornament_code} — {orn.name}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Internal Remarks (Not printed)</label>
                <input value={editForm.remarks} onChange={(e) => setEditForm((p) => ({ ...p, remarks: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Reason for Modification *</label>
                <input required value={editForm.changeReason} onChange={(e) => setEditForm((p) => ({ ...p, changeReason: e.target.value }))} placeholder="e.g., Customer requested +2g chain length" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowEditModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50">
                {savingEdit ? 'Updating...' : 'Save Order Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGN KARIGAR JOB MODAL */}
      {showKarigarModal && orderDetail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignKarigarJob}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Assign Karigar Job — {orderDetail.order.order_no}</h3>
              <button type="button" onClick={() => setShowKarigarModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-medium mb-1">Karigar *</label>
                <select required value={karigarForm.karigarId} onChange={(e) => setKarigarForm((p) => ({ ...p, karigarId: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2">
                  <option value="">Select Karigar</option>
                  {karigars.map((k) => (
                    <option key={k.id} value={k.id}>{k.karigar_code} — {k.name} ({k.specialization || 'Artisan'})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Issued Metal Wt (g) *</label>
                  <input type="number" step="0.001" min="0.001" required value={karigarForm.issuedWeight} onChange={(e) => setKarigarForm((p) => ({ ...p, issuedWeight: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Allowed Loss (%)</label>
                  <input type="number" step="0.1" min="0" value={karigarForm.expectedLossPercent} onChange={(e) => setKarigarForm((p) => ({ ...p, expectedLossPercent: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Labour Charges (₹)</label>
                  <input type="number" step="0.01" min="0" value={karigarForm.labourCharges} onChange={(e) => setKarigarForm((p) => ({ ...p, labourCharges: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Due Date</label>
                  <input type="date" value={karigarForm.dueDate} onChange={(e) => setKarigarForm((p) => ({ ...p, dueDate: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Karigar Instructions</label>
                <input value={karigarForm.notes} onChange={(e) => setKarigarForm((p) => ({ ...p, notes: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowKarigarModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer">Cancel</button>
              <button type="submit" disabled={assigningKarigar} className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50">
                {assigningKarigar ? 'Linking...' : 'Create & Link Karigar Job'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINTABLE TAX INVOICE MODAL */}
      {invoicePreview && (
        <PrintableInvoiceModal
          detail={invoicePreview}
          onClose={() => setInvoicePreview(null)}
          onReprint={async (invId) => {
            await apiFetch(`/api/sales/invoices/${invId}/reprint`, { method: 'POST' });
            const refreshed = await apiFetch<PrintableInvoiceDetail>(`/api/sales/invoices/${invId}`);
            setInvoicePreview({ ...refreshed, isReprint: true });
          }}
        />
      )}

      {/* PRINTABLE ORDER ADVANCE / SAVINGS RECEIPT MODAL */}
      {paymentSlipModal && <PrintableSlipModal slip={paymentSlipModal} onClose={() => setPaymentSlipModal(null)} />}
    </div>
  );
}
