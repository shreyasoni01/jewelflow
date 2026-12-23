import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Hammer,
  PackagePlus,
  ShieldCheck,
  Wrench,
  Sparkles,
  Receipt,
  Plus,
  RotateCcw,
  Eye,
  X,
  ImagePlus,
  Printer,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload, PrintableReportColumn } from '../components/PrintableReportModal';
import { PrintableSlipModal, PrintableSlipPayload } from '../components/PrintableDocumentModals';
import { downloadReportPdf, downloadSlipPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

export default function OperationsView() {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [tab, setTab] = useState<'karigar' | 'purchases' | 'repairs' | 'hallmark' | 'schemes' | 'expenses'>('karigar');
  const [opsReportPreview, setOpsReportPreview] = useState<PrintableReportPayload | null>(null);
  const [opsSlipPreview, setOpsSlipPreview] = useState<PrintableSlipPayload | null>(null);

  const [karigarData, setKarigarData] = useState<{ karigars: any[]; jobs: any[] }>({ karigars: [], jobs: [] });
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [repairs, setRepairs] = useState<any[]>([]);
  const [hallmarks, setHallmarks] = useState<any[]>([]);
  const [schemesData, setSchemesData] = useState<{ schemes: any[]; enrollments: any[] }>({ schemes: [], enrollments: [] });
  const [expenses, setExpenses] = useState<any[]>([]);

  // Karigar Add, Issue, Return & Settle Labour
  const [showAddKarigar, setShowAddKarigar] = useState(false);
  const [newKarName, setNewKarName] = useState('');
  const [newKarMobile, setNewKarMobile] = useState('');
  const [newKarSpec, setNewKarSpec] = useState('');
  const [newKarLimit, setNewKarLimit] = useState('300');
  const [newKarLoss, setNewKarLoss] = useState('1.5');
  const [jobKarigarId, setJobKarigarId] = useState('1');
  const [jobDesign, setJobDesign] = useState('');
  const [jobMetalId, setJobMetalId] = useState('1');
  const [jobPurityId, setJobPurityId] = useState('2');
  const [jobIssuedWt, setJobIssuedWt] = useState('');
  const [jobWastagePct, setJobWastagePct] = useState('1.5');
  const [jobLabour, setJobLabour] = useState('15000');
  const [returnWeights, setReturnWeights] = useState<Record<number, string>>({});
  const [karPayAmounts, setKarPayAmounts] = useState<Record<number, string>>({});

  // Purchase / PO / GRN+QC form & Detail modal
  const [purMode, setPurMode] = useState<'grn' | 'po'>('grn');
  const [purSupplierId, setPurSupplierId] = useState('1');
  const [purType, setPurType] = useState('Bullion');
  const [purMetalId, setPurMetalId] = useState('1');
  const [purPurityId, setPurPurityId] = useState('2');
  const [purWt, setPurWt] = useState('');
  const [purRate, setPurRate] = useState('');
  const [purPaid, setPurPaid] = useState('0');
  const [purchaseDetail, setPurchaseDetail] = useState<{ purchase: any; items: any[] } | null>(null);
  const [approvedRates, setApprovedRates] = useState<Array<{ purity_id: number; rate_per_gram: number }>>([]);
  const purRateEditedRef = useRef(false);

  // Repair form, Delivery charges & Before/After Photos
  const [repCustId, setRepCustId] = useState('1');
  const [repKarId, setRepKarId] = useState('1');
  const [repOrnament, setRepOrnament] = useState('');
  const [repProblem, setRepProblem] = useState('');
  const [repWeight, setRepWeight] = useState('');
  const [repEstimate, setRepEstimate] = useState('1500');
  const [repairFinalCharges, setRepairFinalCharges] = useState<Record<number, string>>({});
  const [repairPhotoStage, setRepairPhotoStage] = useState<Record<number, 'Before' | 'After'>>({});

  // HUID input
  const [huidInputs, setHuidInputs] = useState<Record<number, string>>({});

  // Schemes Create & Enroll
  const [showCreateScheme, setShowCreateScheme] = useState(false);
  const [schName, setSchName] = useState('');
  const [schMonths, setSchMonths] = useState('11');
  const [schMinAmt, setSchMinAmt] = useState('5000');
  const [schBonusPct, setSchBonusPct] = useState('9.09');
  const [enrCustId, setEnrCustId] = useState('1');
  const [enrSchemeId, setEnrSchemeId] = useState('1');
  const [enrAmount, setEnrAmount] = useState('10000');

  // Expense form
  const [expCatId, setExpCatId] = useState('1');
  const [expSupplier, setExpSupplier] = useState('');
  const [expBase, setExpBase] = useState('');
  const [expGst, setExpGst] = useState('0');

  const loadAll = async () => {
    const [k, p, s, c, r, h, sch, ex] = await Promise.all([
      apiFetch<{ karigars: any[]; jobs: any[] }>('/api/operations/karigars'),
      apiFetch<{ purchases: any[] }>('/api/operations/purchases'),
      apiFetch<{ suppliers: any[] }>('/api/crm/suppliers'),
      apiFetch<{ customers: any[] }>('/api/crm/customers'),
      apiFetch<{ repairs: any[] }>('/api/operations/repairs'),
      apiFetch<{ requests: any[] }>('/api/operations/hallmark'),
      apiFetch<{ schemes: any[]; enrollments: any[] }>('/api/operations/schemes'),
      apiFetch<{ expenses: any[] }>('/api/operations/expenses'),
    ]);
    setKarigarData(k);
    setPurchases(p.purchases);
    setSuppliers(s.suppliers);
    setCustomers(c.customers);
    setRepairs(r.repairs);
    setHallmarks(h.requests);
    setSchemesData(sch);
    setExpenses(ex.expenses);
    setApprovedRates([]);
  };

  useEffect(() => {
    loadAll().catch((e) => notify('error', 'Operations Load Error', e.message));
  }, []);

  useEffect(() => {
    if (purRateEditedRef.current) return;
    const match = approvedRates.find((r) => String(r.purity_id) === purPurityId);
    if (match && match.rate_per_gram > 0) {
      setPurRate(String(match.rate_per_gram));
    }
  }, [approvedRates, purPurityId]);

  const handleAddKarigar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/operations/karigars', {
        method: 'POST',
        body: JSON.stringify({
          name: newKarName,
          mobile: newKarMobile,
          specialization: newKarSpec,
          goldLimitGm: Number(newKarLimit),
          lossThresholdPercent: Number(newKarLoss),
        }),
      });
      notify('success', 'Artisan Added');
      setShowAddKarigar(false);
      setNewKarName('');
      setNewKarMobile('');
      setNewKarSpec('');
      await loadAll();
    } catch (err) {
      notify('error', 'Add Karigar Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSettleKarigar = async (karigarId: number) => {
    const amt = Number(karPayAmounts[karigarId]);
    if (!amt || amt <= 0) {
      notify('error', 'Enter a positive settlement amount');
      return;
    }
    try {
      await apiFetch(`/api/operations/karigars/${karigarId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: amt, paymentMode: 'Bank', branchId: selectedBranchId || 1 }),
      });
      notify('success', 'Karigar Labour Settled', 'Accounting voucher & ledger posted.');
      setKarPayAmounts((p) => ({ ...p, [karigarId]: '' }));
      await loadAll();
    } catch (err) {
      notify('error', 'Settlement Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleIssueJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const wstPct = Number(jobWastagePct || 0);
    if (!Number.isFinite(wstPct) || wstPct < 0 || wstPct > 100) {
      notify('error', 'Invalid Wastage (%)', 'Wastage (%) must be between 0 and 100.');
      return;
    }
    try {
      await apiFetch('/api/operations/karigar-jobs', {
        method: 'POST',
        body: JSON.stringify({
          karigarId: Number(jobKarigarId),
          branchId: selectedBranchId || 1,
          designName: jobDesign,
          metalId: Number(jobMetalId || 1),
          purityId: Number(jobPurityId || 2),
          issuedWeight: Number(jobIssuedWt),
          expectedLossPercent: wstPct,
          labourCharges: Number(jobLabour || 0),
        }),
      });
      notify('success', 'Metal Issued to Karigar');
      setJobDesign('');
      setJobIssuedWt('');
      await loadAll();
    } catch (err) {
      notify('error', 'Job Issue Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReturnJob = async (jobId: number) => {
    const wt = Number(returnWeights[jobId]);
    if (!wt || wt <= 0) {
      notify('error', 'Enter actual returned gold weight');
      return;
    }
    try {
      const updated = await apiFetch<{ excess_loss_weight: number; job_no: string }>(`/api/operations/karigar-jobs/${jobId}/return`, {
        method: 'POST',
        body: JSON.stringify({ actualReturnWeight: wt }),
      });
      if (updated.excess_loss_weight > 0) {
        notify('error', `Excess Melting Loss Alert (${updated.job_no})`, `Excess loss of ${updated.excess_loss_weight}g logged.`);
      } else {
        notify('success', `Job ${updated.job_no} Returned Within Threshold`);
      }
      await loadAll();
    } catch (err) {
      notify('error', 'Return Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (purMode === 'po') {
        await apiFetch('/api/operations/purchases/po', {
          method: 'POST',
          body: JSON.stringify({
            supplierId: Number(purSupplierId),
            branchId: selectedBranchId || 1,
            purchaseType: purType,
            metalId: Number(purMetalId),
            purityId: Number(purPurityId),
            grossWeight: Number(purWt),
            ratePerGm: Number(purRate),
          }),
        });
        notify('success', 'Purchase Order Created', 'Awaiting GRN & Assay QC inspection.');
      } else {
        await apiFetch('/api/operations/purchases', {
          method: 'POST',
          body: JSON.stringify({
            supplierId: Number(purSupplierId),
            branchId: selectedBranchId || 1,
            purchaseType: purType,
            metalId: Number(purMetalId),
            purityId: Number(purPurityId),
            grossWeight: Number(purWt),
            ratePerGm: Number(purRate),
            paidAmount: Number(purPaid || 0),
          }),
        });
        notify('success', 'Purchase & GRN Recorded', 'Metal inventory, supplier ledger & accounting journals updated.');
      }
      setPurWt('');
      await loadAll();
    } catch (err) {
      notify('error', 'Purchase Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReceiveQc = async (id: number, qcStatus: 'Passed' | 'Rejected') => {
    try {
      await apiFetch(`/api/operations/purchases/${id}/receive-qc`, {
        method: 'POST',
        body: JSON.stringify({ qcStatus, paidAmount: 0 }),
      });
      notify(
        qcStatus === 'Passed' ? 'success' : 'error',
        qcStatus === 'Passed' ? 'GRN Received & QC Passed' : 'PO Marked QC Rejected',
        qcStatus === 'Passed' ? 'Metal inventory & supplier payable ledger updated.' : 'Stock not added.'
      );
      await loadAll();
    } catch (err) {
      notify('error', 'GRN/QC Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const viewPurchaseDetail = async (id: number) => {
    const res = await apiFetch<{ purchase: any; items: any[] }>(`/api/operations/purchases/${id}`);
    setPurchaseDetail(res);
  };

  const handleReturnPurchase = async (id: number) => {
    try {
      await apiFetch(`/api/operations/purchases/${id}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Supplier Purchase Return' }),
      });
      notify('success', 'Purchase Returned', 'Metal stock, supplier payable, and accounting journal reversed.');
      await loadAll();
    } catch (err) {
      notify('error', 'Return Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/operations/repairs', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(repCustId),
          branchId: selectedBranchId || 1,
          ornamentName: repOrnament,
          problemDescription: repProblem,
          receivedWeight: Number(repWeight),
          estimatedCost: Number(repEstimate || 0),
          karigarId: Number(repKarId || 1),
        }),
      });
      notify('success', 'Repair Ticket Created');
      setRepOrnament('');
      setRepProblem('');
      setRepWeight('');
      await loadAll();
    } catch (err) {
      notify('error', 'Repair Intake Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleRepairImageUpload = async (repairId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const stage = repairPhotoStage[repairId] || 'Before';
    try {
      const fd = new FormData();
      fd.append('image', e.target.files[0]);
      fd.append('stage', stage);
      await apiFetch(`/api/operations/repairs/${repairId}/images`, { method: 'POST', body: fd });
      notify('success', `${stage} Photo Uploaded`);
      await loadAll();
    } catch (err) {
      notify('error', 'Photo Upload Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const updateRepairStatus = async (id: number, status: string, collectPayment = false, defaultCharge = 0) => {
    try {
      const charge = Number(repairFinalCharges[id] ?? defaultCharge);
      await apiFetch(`/api/operations/repairs/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          finalCharges: charge,
          collectPayment,
          paymentMode: 'UPI',
        }),
      });
      notify('success', collectPayment ? `Delivered & ₹${charge} Collected` : `Repair moved to ${status}`);
      await loadAll();
    } catch (err) {
      notify('error', 'Repair Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const verifyHuid = async (itemId: number) => {
    const huid = huidInputs[itemId];
    if (!huid || huid.trim().length !== 6) {
      notify('error', 'Enter a 6-character BIS HUID code');
      return;
    }
    try {
      await apiFetch(`/api/operations/hallmark/items/${itemId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ huid }),
      });
      notify('success', `HUID ${huid.toUpperCase()} Verified`, 'Ornament moved to Available showroom stock.');
      await loadAll();
    } catch (err) {
      notify('error', 'Verification Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/operations/schemes', {
        method: 'POST',
        body: JSON.stringify({
          name: schName,
          durationMonths: Number(schMonths),
          minMonthlyAmount: Number(schMinAmt),
          bonusPercent: Number(schBonusPct),
        }),
      });
      notify('success', 'Scheme Plan Created');
      setShowCreateScheme(false);
      setSchName('');
      await loadAll();
    } catch (err) {
      notify('error', 'Scheme Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleEnrollScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/operations/schemes/enroll', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(enrCustId),
          schemeId: Number(enrSchemeId),
          monthlyAmount: Number(enrAmount),
          branchId: selectedBranchId || 1,
        }),
      });
      notify('success', 'Customer Enrolled in Scheme', 'Month 1 installment receipt & journal posted.');
      await loadAll();
    } catch (err) {
      notify('error', 'Enrollment Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const paySchemeInstallment = async (instId: number) => {
    await apiFetch(`/api/operations/schemes/installments/${instId}/pay`, {
      method: 'POST',
      body: JSON.stringify({ paymentMode: 'UPI' }),
    });
    notify('success', 'Installment Recorded');
    await loadAll();
  };

  const redeemScheme = async (enrId: number) => {
    try {
      await apiFetch(`/api/operations/schemes/enrollments/${enrId}/redeem`, {
        method: 'POST',
      });
      notify('success', 'Scheme Redeemed with Maturity Bonus', 'Credited to Customer Advance Balance & notification sent.');
      await loadAll();
    } catch (err) {
      notify('error', 'Redemption Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/operations/expenses', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranchId || 1,
          categoryId: Number(expCatId),
          supplierName: expSupplier,
          baseAmount: Number(expBase),
          gstAmount: Number(expGst || 0),
          paymentMode: 'Bank',
        }),
      });
      notify('success', 'Expense Posted', 'Double-entry expense & GST input journal generated.');
      setExpSupplier('');
      setExpBase('');
      await loadAll();
    } catch (err) {
      notify('error', 'Expense Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const buildOpsTabReport = (): PrintableReportPayload => {
    const branchLabel = selectedBranchId
      ? masters?.branches.find((b) => b.id === selectedBranchId)?.name || `Branch #${selectedBranchId}`
      : 'All Branches';
    if (tab === 'karigar') {
      return {
        company: masters?.company,
        title: 'Karigar Job Issues & Metal Wastage Register',
        branchLabel,
        filtersSummary: `${karigarData.jobs.length} Artisan Jobs · ${karigarData.karigars.length} Artisans`,
        orientation: 'landscape',
        filename: 'Karigar_Jobs_Register',
        columns: [
          { key: 'job_no', header: 'Job #', widthWeight: 1.0 },
          { key: 'karigar_name', header: 'Karigar', widthWeight: 1.3 },
          { key: 'design_name', header: 'Design / Ornament', widthWeight: 1.6 },
          { key: 'purity_code', header: 'Metal / Purity', widthWeight: 1.0, pdfFormat: (_v, r) => `${r.metal_name || 'Gold'} ${r.purity_code || ''}`.trim(), excelFormat: (_v, r) => `${r.metal_name || 'Gold'} ${r.purity_code || ''}`.trim() },
          { key: 'issued_weight', header: 'Issued (g)', align: 'right', widthWeight: 0.8, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'actual_return_weight', header: 'Received (g)', align: 'right', widthWeight: 0.85, pdfFormat: (v) => (v ? Number(v).toFixed(3) : '—'), excelFormat: (v) => Number(v || 0) },
          { key: 'expected_loss_percent', header: 'Wastage (%)', align: 'right', widthWeight: 0.85, pdfFormat: (_v, r) => `${Number(r.status === 'Completed' ? r.actual_wastage_percent ?? 0 : r.expected_loss_percent ?? 0).toFixed(2)}%`, excelFormat: (_v, r) => Number(r.status === 'Completed' ? r.actual_wastage_percent ?? 0 : r.expected_loss_percent ?? 0) },
          { key: 'wastage_cost', header: 'Wastage Cost', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'labour_charges', header: 'Labour (INR)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'total_manufacturing_cost', header: 'Total Mfg Cost', align: 'right', widthWeight: 1.1, pdfFormat: (_v, r) => formatINRDecimal(Number(r.total_manufacturing_cost ?? r.labour_charges ?? 0)), excelFormat: (_v, r) => Number(r.total_manufacturing_cost ?? r.labour_charges ?? 0) },
          { key: 'status', header: 'Status', widthWeight: 0.85 },
        ],
        rows: karigarData.jobs,
      };
    }
    if (tab === 'purchases') {
      const sumTotal = purchases.reduce((s, r) => s + Number(r.total_amount || 0), 0);
      return {
        company: masters?.company,
        title: 'Bullion & Jewellery Purchases / GRN Register',
        branchLabel,
        filtersSummary: `${purchases.length} Purchase Vouchers`,
        orientation: 'landscape',
        filename: 'Purchases_GRN_Register',
        columns: [
          { key: 'purchase_no', header: 'Purchase #', widthWeight: 1.1 },
          { key: 'grn_no', header: 'GRN #', widthWeight: 1.1, pdfFormat: (v) => String(v || 'Pending PO') },
          { key: 'purchase_date', header: 'Date', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'supplier_name', header: 'Supplier', widthWeight: 1.6 },
          { key: 'total_amount', header: 'Total (INR)', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'paid_amount', header: 'Paid (INR)', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'qc_status', header: 'QC', widthWeight: 0.9 },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: purchases,
        totalsRow: { purchase_no: 'TOTAL', total_amount: formatINRDecimal(sumTotal) },
      };
    }
    if (tab === 'repairs') {
      return {
        company: masters?.company,
        title: 'Customer Jewellery Repairs Register',
        branchLabel,
        filtersSummary: `${repairs.length} Repair Tickets`,
        orientation: 'landscape',
        filename: 'Repairs_Register',
        columns: [
          { key: 'repair_no', header: 'Repair #', widthWeight: 1.1 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
          { key: 'ornament_name', header: 'Ornament', widthWeight: 1.6 },
          { key: 'problem_description', header: 'Problem / Work', widthWeight: 1.8 },
          { key: 'received_weight', header: 'Wt (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'final_charges', header: 'Charges (INR)', align: 'right', widthWeight: 1.1, pdfFormat: (_v, r) => formatINRDecimal(Number(r.final_charges || r.estimated_cost || 0)), excelFormat: (_v, r) => Number(r.final_charges || r.estimated_cost || 0) },
          { key: 'status', header: 'Status', widthWeight: 1.0 },
        ],
        rows: repairs,
      };
    }
    if (tab === 'hallmark') {
      const flat = hallmarks.flatMap((req) =>
        (req.items || []).map((it: any) => ({
          request_no: req.request_no,
          centre_name: req.centre_name,
          ornament_code: it.ornament_code,
          ornament_name: it.ornament_name,
          purity_code: it.purity_code,
          gross_weight: it.gross_weight,
          huid: it.huid || 'Pending',
          verification_status: it.verification_status,
        }))
      );
      return {
        company: masters?.company,
        title: 'BIS Hallmark & HUID Assay Register',
        branchLabel,
        filtersSummary: `${hallmarks.length} Requests · ${flat.length} Ornaments`,
        orientation: 'landscape',
        filename: 'Hallmark_HUID_Register',
        columns: [
          { key: 'request_no', header: 'Request #', widthWeight: 1.1 },
          { key: 'centre_name', header: 'Assay Centre', widthWeight: 1.6 },
          { key: 'ornament_code', header: 'Code', widthWeight: 1.1 },
          { key: 'ornament_name', header: 'Ornament', widthWeight: 1.7 },
          { key: 'purity_code', header: 'Purity', widthWeight: 0.8 },
          { key: 'gross_weight', header: 'Gross (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'huid', header: 'HUID', widthWeight: 0.9 },
          { key: 'verification_status', header: 'Assay Status', widthWeight: 1.0 },
        ],
        rows: flat,
      };
    }
    if (tab === 'schemes') {
      return {
        company: masters?.company,
        title: 'Gold Savings Schemes Enrollments Register',
        branchLabel,
        filtersSummary: `${schemesData.enrollments.length} Enrollments`,
        orientation: 'landscape',
        filename: 'Scheme_Enrollments',
        columns: [
          { key: 'enrollment_no', header: 'Enrollment #', widthWeight: 1.2 },
          { key: 'scheme_name', header: 'Plan Name', widthWeight: 1.6 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.5 },
          { key: 'monthly_amount', header: 'Monthly (INR)', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'installments_paid', header: 'Paid Months', align: 'right', widthWeight: 0.9, pdfFormat: (_v, r) => `${r.installments_paid}/${r.duration_months}`, excelFormat: (v) => Number(v || 0) },
          { key: 'total_paid', header: 'Total Paid', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'bonus_earned', header: 'Bonus', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: schemesData.enrollments,
      };
    }
    const sumExp = expenses.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    return {
      company: masters?.company,
      title: 'Showroom Operating Expenses & Input GST Register',
      branchLabel,
      filtersSummary: `${expenses.length} Expense Vouchers`,
      orientation: 'portrait',
      filename: 'Showroom_Expenses',
      columns: [
        { key: 'expense_no', header: 'Expense #', widthWeight: 1.2 },
        { key: 'expense_date', header: 'Date', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
        { key: 'category_name', header: 'Category', widthWeight: 1.4 },
        { key: 'supplier_name', header: 'Vendor / Payee', widthWeight: 1.5 },
        { key: 'total_amount', header: 'Total (incl. GST)', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'status', header: 'Status', widthWeight: 0.9 },
      ],
      rows: expenses,
      totalsRow: { expense_no: 'TOTAL', total_amount: formatINRDecimal(sumExp) },
    };
  };

  const openPurchaseSlip = (pd: { purchase: any; items: any[] }) => {
    setOpsSlipPreview({
      company: masters?.company,
      docType: pd.purchase.grn_no ? 'Purchase & GRN Receipt' : 'Purchase Order',
      docNo: pd.purchase.purchase_no,
      docDate: pd.purchase.purchase_date,
      status: `${pd.purchase.status} (${pd.purchase.qc_status})`,
      partyTitle: 'Supplier',
      partyName: pd.purchase.supplier_name,
      partySub: pd.purchase.grn_no ? `GRN: ${pd.purchase.grn_no}` : 'Pending GRN',
      metaPairs: [
        { label: 'Branch', value: pd.purchase.branch_name || 'Jamnagar Showroom' },
        { label: 'QC Status', value: pd.purchase.qc_status || 'Pending' },
      ],
      columns: [
        { key: 'description', header: 'Description', widthWeight: 2.2, format: (_v, r) => `${r.description} (${r.metal_name} ${r.purity_code})` },
        { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, format: (v) => Number(v || 0).toFixed(3) },
        { key: 'rate_per_gm', header: 'Rate/g', align: 'right', widthWeight: 1.0, format: (v) => formatINRDecimal(Number(v || 0)) },
        { key: 'line_total', header: 'Taxable (INR)', align: 'right', widthWeight: 1.2, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: pd.items,
      summaryRows: [
        { label: 'GST Amount', value: formatINRDecimal(pd.purchase.gst_amount) },
        { label: 'Total Purchase Value', value: formatINRDecimal(pd.purchase.total_amount), bold: true },
        { label: 'Amount Paid', value: formatINRDecimal(pd.purchase.paid_amount) },
      ],
      filename: `Purchase_${pd.purchase.purchase_no}`,
    });
  };

  const openRepairSlip = (r: any) => {
    setOpsSlipPreview({
      company: masters?.company,
      docType: 'Jewellery Repair Job Ticket',
      docNo: r.repair_no,
      docDate: r.created_at || new Date().toISOString().slice(0, 10),
      status: r.status,
      partyTitle: 'Customer',
      partyName: r.customer_name,
      metaPairs: [
        { label: 'Ornament', value: r.ornament_name },
        { label: 'Received Weight', value: `${Number(r.received_weight || 0).toFixed(3)} g` },
      ],
      columns: [
        { key: 'ornament_name', header: 'Ornament', widthWeight: 1.6 },
        { key: 'problem_description', header: 'Repair Instructions', widthWeight: 2.2 },
        { key: 'received_weight', header: 'Wt (g)', align: 'right', widthWeight: 0.9, format: (v) => Number(v || 0).toFixed(3) },
        { key: 'charges', header: 'Charges (INR)', align: 'right', widthWeight: 1.1, format: () => formatINRDecimal(Number(r.final_charges || r.estimated_cost || 0)) },
      ],
      rows: [r],
      summaryRows: [
        { label: 'Estimated Cost', value: formatINRDecimal(r.estimated_cost) },
        { label: 'Final Repair Charges', value: formatINRDecimal(r.final_charges || r.estimated_cost), bold: true },
      ],
      notes: 'Please present this Repair Job Ticket at delivery for weight verification.',
      filename: `Repair_${r.repair_no}`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Manufacturing, Purchases, Repairs &amp; Schemes
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Karigar loss detection &amp; labour settlement, PO → GRN → QC workflows, repair photo documentation, BIS HUID, schemes &amp; expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportToolbar
            compact
            onPrint={() => setOpsReportPreview(buildOpsTabReport())}
            onPdf={() => {
              const rep = buildOpsTabReport();
              downloadReportPdf({
                ...rep,
                columns: rep.columns.map((c: PrintableReportColumn) => ({ key: c.key, header: c.header, align: c.align, widthWeight: c.widthWeight, format: c.pdfFormat })),
              });
            }}
            onExcel={() => {
              const rep = buildOpsTabReport();
              downloadReportExcel(rep.filename, [
                {
                  name: rep.title.slice(0, 28),
                  title: `${masters?.company?.legal_name || masters?.company?.name || 'Bansi Jewellers'} — ${rep.title}`,
                  subtitle: rep.filtersSummary,
                  columns: rep.columns.map((c: PrintableReportColumn) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat })),
                  rows: rep.rows,
                  totalsRow: rep.totalsRow,
                },
              ]);
            }}
            onCsv={() => {
              const rep = buildOpsTabReport();
              downloadCsv(
                rep.filename,
                rep.columns.map((c: PrintableReportColumn) => c.header),
                rep.rows.map((r) => rep.columns.map((c: PrintableReportColumn) => (c.excelFormat ? c.excelFormat(r[c.key], r) : r[c.key] ?? '')))
              );
            }}
          />
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'karigar', l: 'Karigar & Jobs' },
              { k: 'purchases', l: 'Purchases & PO' },
              { k: 'repairs', l: 'Repairs' },
              { k: 'hallmark', l: 'Hallmark / HUID' },
              { k: 'schemes', l: 'Schemes' },
              { k: 'expenses', l: 'Expenses' },
            ].map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k as typeof tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  tab === t.k
                    ? 'bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm'
                    : 'text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KARIGAR & JOB WORK */}
      {tab === 'karigar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
              <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
                <Hammer className="w-4 h-4 text-[#B68938]" />
                Issue Metal to Karigar
              </h2>
              <form onSubmit={handleIssueJob} className="space-y-3 text-xs">
                <select
                  value={jobKarigarId}
                  onChange={(e) => setJobKarigarId(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  {karigarData.karigars.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} (Out: {k.metal_outstanding_gm}g / Limit {k.gold_limit_gm}g)
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={jobDesign}
                  onChange={(e) => setJobDesign(e.target.value)}
                  placeholder="Design / Ornament Name"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Metal Type</label>
                    <select
                      value={jobMetalId}
                      onChange={(e) => {
                        const mId = e.target.value;
                        setJobMetalId(mId);
                        const firstPurity = masters?.purities.find((p) => String(p.metal_id) === mId);
                        if (firstPurity) setJobPurityId(String(firstPurity.id));
                      }}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.metals.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Purity</label>
                    <select
                      value={jobPurityId}
                      onChange={(e) => setJobPurityId(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.purities
                        .filter((p) => String(p.metal_id) === jobMetalId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>{p.code}</option>
                        ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Issued Wt (g) *</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      required
                      value={jobIssuedWt}
                      onChange={(e) => setJobIssuedWt(e.target.value)}
                      placeholder="0.000"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Wastage (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={jobWastagePct}
                      onChange={(e) => setJobWastagePct(e.target.value)}
                      placeholder="1.5"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Labour (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={jobLabour}
                      onChange={(e) => setJobLabour(e.target.value)}
                      placeholder="15000"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
                    />
                  </div>
                </div>
                {Number(jobIssuedWt) > 0 && (
                  <p className="text-[11px] font-mono text-[#686259] dark:text-[#A39B8F]">
                    Expected Return: {(Number(jobIssuedWt) * (1 - Math.max(0, Number(jobWastagePct || 0)) / 100)).toFixed(3)} g · Allowed Wastage: {(Number(jobIssuedWt) * Math.max(0, Number(jobWastagePct || 0)) / 100).toFixed(3)} g
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer"
                >
                  Issue Metal & Create Job
                </button>
              </form>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Artisan Balances & Labour Settlement</h3>
                {can('create') && (
                  <button
                    type="button"
                    onClick={() => setShowAddKarigar((v) => !v)}
                    className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Artisan
                  </button>
                )}
              </div>

              {showAddKarigar && (
                <form onSubmit={handleAddKarigar} className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-2 text-xs">
                  <input type="text" required value={newKarName} onChange={(e) => setNewKarName(e.target.value)} placeholder="Artisan Name *" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                  <input type="tel" required value={newKarMobile} onChange={(e) => setNewKarMobile(e.target.value)} placeholder="Mobile *" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                  <input type="text" value={newKarSpec} onChange={(e) => setNewKarSpec(e.target.value)} placeholder="Specialization (e.g. Kundan / Filigree)" className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" value={newKarLimit} onChange={(e) => setNewKarLimit(e.target.value)} placeholder="Gold Limit (g)" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono" />
                    <input type="number" step="0.1" value={newKarLoss} onChange={(e) => setNewKarLoss(e.target.value)} placeholder="Loss %" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono" />
                  </div>
                  <button type="submit" className="w-full rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-1.5 font-semibold cursor-pointer">
                    Save Artisan
                  </button>
                </form>
              )}

              {karigarData.karigars.map((k) => (
                <div key={k.id} className="border-t border-[#E6E0D4] dark:border-[#282C38] pt-2.5 text-xs space-y-1.5">
                  <p className="font-semibold">
                    {k.name} · {k.karigar_code}
                  </p>
                  <p className="text-[#686259] dark:text-[#A39B8F]">{k.specialization}</p>
                  <div className="flex justify-between font-mono">
                    <span className="text-[#8F6824] dark:text-[#E8C882]">Gold Held: {formatGm(k.metal_outstanding_gm)}</span>
                    <span>Labour Due: {formatINR(k.cash_outstanding)}</span>
                  </div>
                  {k.cash_outstanding > 0 && can('create') && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="number"
                        value={karPayAmounts[k.id] || ''}
                        onChange={(e) => setKarPayAmounts((p) => ({ ...p, [k.id]: e.target.value }))}
                        placeholder={`Pay ₹ (max ${k.cash_outstanding})`}
                        className="flex-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSettleKarigar(k.id)}
                        className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        Settle
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
              Karigar Manufacturing Jobs & Melting Loss Tracking
            </div>
            <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {karigarData.jobs.map((job) => (
                <div key={job.id} className="p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{job.job_no}</span> ·{' '}
                      <strong>{job.design_name}</strong> ({job.karigar_name}) ·{' '}
                      <span className="text-[#686259] dark:text-[#A39B8F]">{job.metal_name} {job.purity_code}</span>
                    </div>
                    <span className="font-semibold">{job.status}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[#FAF8F4] dark:bg-[#1C2029] rounded-lg p-2.5 font-mono tabular-nums">
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Issued</span>
                      {job.issued_weight}g
                    </div>
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Expected Ret.</span>
                      {job.expected_return_weight}g
                    </div>
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Received Wt</span>
                      {job.actual_return_weight ? `${job.actual_return_weight}g` : '—'}
                    </div>
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Actual Loss</span>
                      {job.actual_loss_weight || 0}g
                    </div>
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Wastage (%)</span>
                      {job.status === 'Completed'
                        ? `${Number(job.actual_wastage_percent ?? 0).toFixed(2)}% (Exp ${Number(job.expected_loss_percent || 0).toFixed(1)}%)`
                        : `${Number(job.expected_loss_percent || 0).toFixed(1)}% (Exp)`}
                    </div>
                    <div>
                      <span className="text-[10px] text-[#686259] dark:text-[#A39B8F] block">Excess Loss</span>
                      <span className={job.excess_loss_weight > 0 ? 'text-red-700 dark:text-red-400 font-bold' : 'text-emerald-700 dark:text-emerald-400'}>
                        {job.excess_loss_weight}g
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#686259] dark:text-[#A39B8F]">
                    <span>
                      Wastage Cost: {formatINRDecimal(Number(job.wastage_cost || 0))} · Labour: {formatINRDecimal(Number(job.labour_charges || 0))}
                    </span>
                    <span className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      Total Manufacturing Cost: {formatINRDecimal(Number(job.total_manufacturing_cost ?? job.labour_charges ?? 0))}
                    </span>
                  </div>
                  {job.excess_loss_weight > 0 && (
                    <div className="flex items-center gap-1.5 text-red-700 dark:text-red-400 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Excess material loss beyond {job.expected_loss_percent}% threshold flagged for deduction/review.
                    </div>
                  )}
                  {job.status === 'In Progress' && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="number"
                        step="0.001"
                        value={returnWeights[job.id] || ''}
                        onChange={(e) => setReturnWeights((p) => ({ ...p, [job.id]: e.target.value }))}
                        placeholder="Actual Return Wt (g)"
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 font-mono w-44"
                      />
                      <button
                        onClick={() => handleReturnJob(job.id)}
                        className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-1.5 font-semibold cursor-pointer"
                      >
                        Receive & Verify Loss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PURCHASES & PO -> GRN -> QC */}
      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 h-fit space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-[#B68938]" />
                {purMode === 'po' ? 'Create Purchase Order (PO)' : 'Direct Purchase & GRN'}
              </h2>
              <div className="flex gap-1 p-0.5 bg-[#EFECE5] dark:bg-[#1C2029] rounded text-[11px]">
                <button
                  type="button"
                  onClick={() => setPurMode('grn')}
                  className={`px-2 py-1 rounded font-semibold cursor-pointer ${purMode === 'grn' ? 'bg-white dark:bg-[#151820] shadow-sm' : 'text-[#686259] dark:text-[#A39B8F]'}`}
                >
                  GRN
                </button>
                <button
                  type="button"
                  onClick={() => setPurMode('po')}
                  className={`px-2 py-1 rounded font-semibold cursor-pointer ${purMode === 'po' ? 'bg-white dark:bg-[#151820] shadow-sm' : 'text-[#686259] dark:text-[#A39B8F]'}`}
                >
                  PO Flow
                </button>
              </div>
            </div>

            <form onSubmit={handleCreatePurchase} className="space-y-3 text-xs">
              <select
                value={purSupplierId}
                onChange={(e) => setPurSupplierId(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={purType}
                onChange={(e) => setPurType(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
              >
                <option value="Bullion">Bullion</option>
                <option value="Finished Jewellery">Finished Jewellery</option>
                <option value="Loose Materials">Loose Materials</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={purMetalId}
                  onChange={(e) => {
                    setPurMetalId(e.target.value);
                    const first = masters?.purities.find((p) => String(p.metal_id) === e.target.value);
                    if (first) {
                      purRateEditedRef.current = false;
                      setPurPurityId(String(first.id));
                    }
                  }}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                >
                  {masters?.metals.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <select
                  value={purPurityId}
                  onChange={(e) => {
                    purRateEditedRef.current = false;
                    setPurPurityId(e.target.value);
                  }}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                >
                  {masters?.purities.filter((p) => String(p.metal_id) === purMetalId).map((p) => (
                    <option key={p.id} value={p.id}>{p.code}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.001"
                  required
                  value={purWt}
                  onChange={(e) => setPurWt(e.target.value)}
                  placeholder="Weight (g)"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={purRate}
                  onChange={(e) => {
                    purRateEditedRef.current = true;
                    setPurRate(e.target.value);
                  }}
                  placeholder="Rate ₹/g"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              </div>
              {Number(purWt) > 0 && Number(purRate) > 0 && (
                <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 flex justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-[#686259] dark:text-[#A39B8F]">Est. incl. 3% GST</span>
                  <span className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                    {formatINR(Math.round(Number(purWt) * Number(purRate) * 1.03 * 100) / 100)}
                  </span>
                </div>
              )}
              {purMode === 'grn' && (
                <input
                  type="number"
                  value={purPaid}
                  onChange={(e) => setPurPaid(e.target.value)}
                  placeholder="Advance / Paid ₹"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer"
              >
                {purMode === 'po' ? 'Issue Purchase Order (PO)' : 'Receive Goods & Post Accounting'}
              </button>
            </form>
          </div>
          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Purchase / GRN</th>
                  <th className="text-left px-4 py-3">Supplier</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Total (incl. GST)</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-left px-4 py-3">Status & QC</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {p.purchase_no} · {p.grn_no || 'Pending GRN'}
                    </td>
                    <td className="px-4 py-3 font-medium">{p.supplier_name}</td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{p.purchase_type}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatINR(p.total_amount)}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatINR(p.paid_amount)}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{p.status}</span>
                      <span className="block text-[10px] text-[#686259] dark:text-[#A39B8F]">QC: {p.qc_status}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      {p.status === 'Ordered' && can('approve') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReceiveQc(p.id, 'Passed')}
                            className="inline-flex items-center gap-1 rounded bg-emerald-700 text-white px-2.5 py-1 font-semibold cursor-pointer"
                          >
                            Receive GRN & Pass QC
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReceiveQc(p.id, 'Rejected')}
                            className="inline-flex items-center gap-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 px-2 py-1 cursor-pointer"
                          >
                            Reject QC
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => viewPurchaseDetail(p.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 hover:border-[#B68938] cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Details
                      </button>
                      {p.status === 'Received' && can('approve') && (
                        <button
                          type="button"
                          onClick={() => handleReturnPurchase(p.id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 px-2 py-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Return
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

      {/* REPAIRS */}
      {tab === 'repairs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 h-fit">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
              <Wrench className="w-4 h-4 text-[#B68938]" />
              New Repair Intake
            </h2>
            <form onSubmit={handleCreateRepair} className="space-y-3 text-xs">
              <select
                value={repCustId}
                onChange={(e) => setRepCustId(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
              <select
                value={repKarId}
                onChange={(e) => setRepKarId(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
              >
                {karigarData.karigars.map((k) => (
                  <option key={k.id} value={k.id}>
                    Assign Karigar: {k.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={repOrnament}
                onChange={(e) => setRepOrnament(e.target.value)}
                placeholder="Customer Ornament Description"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
              <input
                type="text"
                required
                value={repProblem}
                onChange={(e) => setRepProblem(e.target.value)}
                placeholder="Repair issue (e.g. broken clasp, resize)"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.001"
                  required
                  value={repWeight}
                  onChange={(e) => setRepWeight(e.target.value)}
                  placeholder="Received Wt (g)"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
                <input
                  type="number"
                  value={repEstimate}
                  onChange={(e) => setRepEstimate(e.target.value)}
                  placeholder="Estimate ₹"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer">
                Create Repair Ticket
              </button>
            </form>
          </div>
          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
            {repairs.map((r) => (
              <div key={r.id} className="p-4 text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {r.repair_no} · {r.ornament_name} ({r.customer_name})
                    </p>
                    <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {r.problem_description} · Wt {formatGm(r.received_weight)} · Est {formatINR(r.estimated_cost)} · Final {formatINR(r.final_charges || r.estimated_cost)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      value={repairFinalCharges[r.id] ?? String(r.final_charges || r.estimated_cost || '')}
                      onChange={(e) => setRepairFinalCharges((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder="Charges ₹"
                      className="w-24 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1.5 font-mono"
                    />
                    <select
                      value={r.status}
                      onChange={(e) => updateRepairStatus(r.id, e.target.value, false, r.estimated_cost)}
                      className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 font-semibold"
                    >
                      {['Received', 'Inspection', 'Estimate', 'Approved', 'In Repair', 'Quality Check', 'Ready', 'Delivered'].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {r.status !== 'Delivered' && (
                      <button
                        type="button"
                        onClick={() => updateRepairStatus(r.id, 'Delivered', true, r.estimated_cost)}
                        className="rounded-lg bg-emerald-700 text-white px-3 py-1.5 font-semibold cursor-pointer"
                      >
                        Deliver &amp; Collect
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openRepairSlip(r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#B68938]/50 text-[#8F6824] dark:text-[#E8C882] px-2.5 py-1.5 font-semibold cursor-pointer"
                    >
                      <Printer className="w-3 h-3" /> Ticket
                    </button>
                  </div>
                </div>

                {/* Before / After Repair Photos */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6E0D4]/60 dark:border-[#282C38]">
                  <div className="flex flex-wrap items-center gap-2">
                    {(r.images || []).map((img: any) => (
                      <a
                        key={img.id}
                        href={img.file_path}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-1 pr-2"
                      >
                        <img src={img.file_path} alt={img.stage} className="w-8 h-8 rounded object-cover" />
                        <span className="text-[10px] font-semibold">{img.stage}</span>
                      </a>
                    ))}
                  </div>
                  {can('update') && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={repairPhotoStage[r.id] || 'Before'}
                        onChange={(e) => setRepairPhotoStage((p) => ({ ...p, [r.id]: e.target.value as 'Before' | 'After' }))}
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1 text-[11px]"
                      >
                        <option value="Before">Before</option>
                        <option value="After">After</option>
                      </select>
                      <label className="inline-flex items-center gap-1 rounded border border-dashed border-[#B68938] px-2.5 py-1 text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] cursor-pointer">
                        <ImagePlus className="w-3 h-3" /> Photo
                        <input type="file" accept="image/*" onChange={(e) => handleRepairImageUpload(r.id, e)} className="hidden" />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HALLMARK / HUID */}
      {tab === 'hallmark' && (
        <div className="space-y-4">
          {hallmarks.map((req) => (
            <div key={req.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{req.request_no}</span> ·{' '}
                  <strong>{req.centre_name}</strong>
                </div>
                <span className="font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-[#B68938]" /> {req.status}
                </span>
              </div>
              <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38] border-t border-[#E6E0D4] dark:border-[#282C38]">
                {req.items.map((it: any) => (
                  <div key={it.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold">
                        {it.ornament_code} · {it.ornament_name}
                      </p>
                      <p className="text-[#686259] dark:text-[#A39B8F]">
                        {it.purity_code} · {formatGm(it.gross_weight)} · Status: {it.verification_status}
                      </p>
                    </div>
                    {it.verification_status === 'Verified' ? (
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> HUID: {it.huid}
                      </span>
                    ) : (
                      can('approve') && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={6}
                            value={huidInputs[it.id] || ''}
                            onChange={(e) => setHuidInputs((p) => ({ ...p, [it.id]: e.target.value.toUpperCase() }))}
                            placeholder="6-char HUID"
                            className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 font-mono w-28"
                          />
                          <button
                            onClick={() => verifyHuid(it.id)}
                            className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 font-semibold cursor-pointer"
                          >
                            Verify & Stock
                          </button>
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SCHEMES */}
      {tab === 'schemes' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form onSubmit={handleEnrollScheme} className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap items-end gap-3 text-xs">
              <div className="flex-1 min-w-[160px]">
                <label className="block font-semibold mb-1">Enroll Customer</label>
                <select value={enrCustId} onChange={(e) => setEnrCustId(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block font-semibold mb-1">Scheme Plan</label>
                <select value={enrSchemeId} onChange={(e) => setEnrSchemeId(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  {schemesData.schemes.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.duration_months}m · +{s.bonus_percent}%)</option>
                  ))}
                </select>
              </div>
              <div className="w-36">
                <label className="block font-semibold mb-1">Monthly ₹</label>
                <input type="number" required value={enrAmount} onChange={(e) => setEnrAmount(e.target.value)} className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              </div>
              <button type="submit" className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
                Enroll & Collect Month 1
              </button>
            </form>

            <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold">Scheme Plans ({schemesData.schemes.length})</p>
                <p className="text-[#686259] dark:text-[#A39B8F]">11+1 Gold Savings & Maturity Bonus</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateScheme((v) => !v)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-semibold hover:border-[#B68938] cursor-pointer"
              >
                + New Plan
              </button>
            </div>
          </div>

          {showCreateScheme && (
            <form onSubmit={handleCreateScheme} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <input type="text" required value={schName} onChange={(e) => setSchName(e.target.value)} placeholder="Plan Name *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2" />
              <input type="number" required value={schMonths} onChange={(e) => setSchMonths(e.target.value)} placeholder="Months" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              <input type="number" required value={schMinAmt} onChange={(e) => setSchMinAmt(e.target.value)} placeholder="Min Monthly ₹" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              <input type="number" step="0.01" required value={schBonusPct} onChange={(e) => setSchBonusPct(e.target.value)} placeholder="Bonus %" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
              <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2 font-semibold cursor-pointer">Save Scheme Plan</button>
            </form>
          )}

          {schemesData.enrollments.map((enr) => (
            <div key={enr.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-display text-xl font-semibold">
                    {enr.scheme_name} · {enr.customer_name}
                  </p>
                  <p className="text-[#686259] dark:text-[#A39B8F]">
                    {enr.enrollment_no} · Monthly {formatINR(enr.monthly_amount)} · Paid {enr.installments_paid}/{enr.duration_months} months ({formatINR(enr.total_paid)}) · Bonus {formatINR(enr.bonus_earned)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> {enr.status}
                  </span>
                  {enr.status === 'Active' && can('approve') && (
                    <button
                      type="button"
                      onClick={() => redeemScheme(enr.id)}
                      className="rounded-lg bg-[#B68938] text-white px-3 py-1.5 font-semibold cursor-pointer"
                    >
                      Redeem + Bonus to Advance
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {enr.installments.map((inst: any) => (
                  <div
                    key={inst.id}
                    className={`rounded-lg border p-2.5 text-[11px] ${
                      inst.status === 'Paid'
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25'
                        : 'border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029]'
                    }`}
                  >
                    <p className="font-semibold">Month {inst.installment_no}</p>
                    <p className="text-[#686259] dark:text-[#A39B8F]">{formatDate(inst.due_date)}</p>
                    <p className="font-mono font-semibold mt-1">{formatINR(inst.amount)}</p>
                    {inst.status === 'Paid' ? (
                      <p className="text-emerald-700 dark:text-emerald-400 font-semibold mt-1">Paid</p>
                    ) : (
                      <button
                        onClick={() => paySchemeInstallment(inst.id)}
                        className="mt-1.5 w-full rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-1 text-[10px] font-semibold cursor-pointer"
                      >
                        Collect
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* EXPENSES */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 h-fit">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
              <Receipt className="w-4 h-4 text-[#B68938]" />
              Record Showroom Expense
            </h2>
            <form onSubmit={handleCreateExpense} className="space-y-3 text-xs">
              <select
                value={expCatId}
                onChange={(e) => setExpCatId(e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
              >
                <option value="1">Showroom Rent</option>
                <option value="2">Staff Salaries</option>
                <option value="3">Electricity & Security</option>
                <option value="4">Marketing &amp; Exhibitions</option>
                <option value="5">Hallmarking Charges</option>
                <option value="6">Card &amp; Bank Charges</option>
              </select>
              <input
                type="text"
                value={expSupplier}
                onChange={(e) => setExpSupplier(e.target.value)}
                placeholder="Vendor / Payee"
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  value={expBase}
                  onChange={(e) => setExpBase(e.target.value)}
                  placeholder="Base Amount ₹"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
                <input
                  type="number"
                  value={expGst}
                  onChange={(e) => setExpGst(e.target.value)}
                  placeholder="GST Input ₹"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer">
                Approve & Post Expense
              </button>
            </form>
          </div>
          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Expense #</th>
                  <th className="text-left px-4 py-3">Category & Payee</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-right px-4 py-3">Total (incl. GST)</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{ex.expense_no}</td>
                    <td className="px-4 py-3">
                      <strong>{ex.category_name}</strong> · {ex.supplier_name}
                    </td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{formatDate(ex.expense_date)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatINR(ex.total_amount)}</td>
                    <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400 font-semibold">{ex.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PURCHASE DETAIL MODAL */}
      {purchaseDetail && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-2xl w-full p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[#8F6824] dark:text-[#E8C882] font-semibold">
                  {purchaseDetail.purchase.purchase_no} · {purchaseDetail.purchase.grn_no || 'Pending GRN'}
                </p>
                <h3 className="font-display text-2xl font-semibold">{purchaseDetail.purchase.supplier_name}</h3>
                <p className="text-[#686259] dark:text-[#A39B8F]">
                  {purchaseDetail.purchase.branch_name} · Date {formatDate(purchaseDetail.purchase.purchase_date)} · Status {purchaseDetail.purchase.status} · QC {purchaseDetail.purchase.qc_status}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ExportToolbar
                  compact
                  onPrint={() => openPurchaseSlip(purchaseDetail)}
                  onPdf={() => downloadSlipPdf({
                    company: masters?.company,
                    docType: purchaseDetail.purchase.grn_no ? 'Purchase & GRN Receipt' : 'Purchase Order',
                    docNo: purchaseDetail.purchase.purchase_no,
                    docDate: purchaseDetail.purchase.purchase_date,
                    status: purchaseDetail.purchase.status,
                    partyTitle: 'Supplier',
                    partyName: purchaseDetail.purchase.supplier_name,
                    columns: [
                      { key: 'description', header: 'Description', widthWeight: 2.2 },
                      { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, format: (v) => Number(v || 0).toFixed(3) },
                      { key: 'rate_per_gm', header: 'Rate/g', align: 'right', widthWeight: 1.0, format: (v) => formatINRDecimal(Number(v || 0)) },
                      { key: 'line_total', header: 'Taxable (INR)', align: 'right', widthWeight: 1.2, format: (v) => formatINRDecimal(Number(v || 0)) },
                    ],
                    rows: purchaseDetail.items,
                    summaryRows: [
                      { label: 'GST Amount', value: formatINRDecimal(purchaseDetail.purchase.gst_amount) },
                      { label: 'Total Purchase Value', value: formatINRDecimal(purchaseDetail.purchase.total_amount), bold: true },
                    ],
                    filename: `Purchase_${purchaseDetail.purchase.purchase_no}`,
                  })}
                />
                <button onClick={() => setPurchaseDetail(null)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <table className="w-full border border-[#E6E0D4] dark:border-[#282C38]">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-3 py-2">Description</th>
                  <th className="text-right px-3 py-2">Net Wt</th>
                  <th className="text-right px-3 py-2">Rate</th>
                  <th className="text-right px-3 py-2">Taxable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {purchaseDetail.items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">{it.description} ({it.metal_name} {it.purity_code})</td>
                    <td className="px-3 py-2 text-right font-mono">{formatGm(it.net_weight)}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatINR(it.rate_per_gm)}/g</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">{formatINR(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between font-semibold pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
              <span>GST: {formatINR(purchaseDetail.purchase.gst_amount)}</span>
              <span>Total: {formatINR(purchaseDetail.purchase.total_amount)} (Paid {formatINR(purchaseDetail.purchase.paid_amount)})</span>
            </div>
          </div>
        </div>
      )}

      {opsReportPreview && <PrintableReportModal report={opsReportPreview} onClose={() => setOpsReportPreview(null)} />}
      {opsSlipPreview && <PrintableSlipModal slip={opsSlipPreview} onClose={() => setOpsSlipPreview(null)} />}
    </div>
  );
}
