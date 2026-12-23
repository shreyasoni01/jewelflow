import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  ClipboardCheck,
  Plus,
  AlertTriangle,
  SlidersHorizontal,
  X,
  QrCode,
  Camera,
  Printer,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload, PrintableReportColumn } from '../components/PrintableReportModal';
import { PrintableOrnamentTagModal } from '../components/PrintableDocumentModals';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { extractLookupCodeFromScan } from '../lib/barcodeGenerator';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

interface InventoryPayload {
  pieces: Array<{
    id: number;
    ornament_code: string;
    barcode?: string;
    sku?: string;
    huid?: string | null;
    ornament_type?: string | null;
    size?: string | null;
    primary_image?: string | null;
    name: string;
    category_name: string;
    metal_name: string;
    purity_code: string;
    branch_name: string;
    quantity?: number;
    gross_weight: number;
    net_weight: number;
    metal_rate?: number;
    metal_amount?: number;
    making_per_gm?: number;
    making_cost?: number;
    stone_cost?: number;
    hallmark_charge?: number;
    other_cost?: number;
    item_discount?: number;
    remarks?: string | null;
    selling_price: number;
    status: string;
    age_days: number;
  }>;
  metals: Array<{
    id: number;
    metal_name: string;
    purity_code: string;
    branch_name: string;
    gross_weight: number;
    fine_weight: number;
    avg_cost_per_gm: number;
    current_rate: number;
  }>;
  stones: Array<{
    id: number;
    lot_code: string;
    stone_name: string;
    shape: string;
    color: string;
    grade: string;
    branch_name: string;
    quantity_pcs: number;
    weight_ct: number;
    total_value: number;
  }>;
  looseMaterials: Array<{
    id: number;
    material_code: string;
    name: string;
    material_type: string;
    branch_name: string;
    quantity: number;
    weight_gm: number;
    avg_cost: number;
  }>;
  transactions: Array<{
    id: number;
    layer_type: string;
    item_name: string;
    txn_type: string;
    weight_delta: number;
    value_delta: number;
    reference_id: string;
    branch_name: string;
    created_by: string;
    created_at: string;
  }>;
  transfers: Array<{
    id: number;
    transfer_no: string;
    from_branch_name: string;
    to_branch_name: string;
    status: string;
    total_items: number;
    total_weight: number;
    total_value: number;
    requested_by: string;
    created_at: string;
  }>;
  audits: Array<{
    id: number;
    audit_no: string;
    audit_date: string;
    branch_name: string;
    metal_name: string;
    system_weight: number;
    physical_weight: number;
    variance_weight: number;
    variance_value: number;
    status: string;
    notes: string;
  }>;
}

export default function InventoryView() {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [tab, setTab] = useState<'layers' | 'transfers' | 'audits' | 'valuation' | 'reports' | 'ledger'>('layers');
  const [layerSub, setLayerSub] = useState<'pieces' | 'metals' | 'stones' | 'loose'>('pieces');
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [reportPreview, setReportPreview] = useState<PrintableReportPayload | null>(null);

  // Piece Inventory 3-Digit Barcode Search & Tag Modal
  const [pieceBarcodeInput, setPieceBarcodeInput] = useState('');
  const [pieceLookupError, setPieceLookupError] = useState('');
  const [scannedPieceDetail, setScannedPieceDetail] = useState<{
    ornament: Record<string, any>;
    components: Array<Record<string, any>>;
  } | null>(null);
  const [pieceCameraOpen, setPieceCameraOpen] = useState(false);
  const [tagPrintOrnament, setTagPrintOrnament] = useState<{
    ornament: Record<string, any>;
    bom?: Array<Record<string, any>>;
  } | null>(null);

  // Inventory Reports
  const [invReports, setInvReports] = useState<any | null>(null);

  // Valuation state
  const [valMethod, setValMethod] = useState<'current_rate' | 'purchase_cost' | 'weighted_avg' | 'fine_metal'>('current_rate');
  const [valuation, setValuation] = useState<{
    totals: { purchaseCost: number; marketSellingValue: number; selectedMethodValue: number };
    items: Array<{
      id: number;
      ornament_code: string;
      name: string;
      purity_code: string;
      net_weight: number;
      total_cost: number;
      selling_price: number;
      methodValue: number;
      unrealizedMargin: number;
    }>;
  } | null>(null);

  // Add Direct Stock Entry (Metal / Stone / Loose)
  const [showStockEntry, setShowStockEntry] = useState(false);
  const [entryLayer, setEntryLayer] = useState<'Metal' | 'Stone' | 'Loose'>('Metal');
  const [entryBranchId, setEntryBranchId] = useState('1');
  const [entryMetalId, setEntryMetalId] = useState('1');
  const [entryPurityId, setEntryPurityId] = useState('2');
  const [entryWeightGm, setEntryWeightGm] = useState('');
  const [entryCostPerGm, setEntryCostPerGm] = useState('');
  const [approvedRates, setApprovedRates] = useState<Array<{ purity_id: number; rate_per_gram: number }>>([]);
  const entryCostEditedRef = useRef(false);
  const [entryStoneId, setEntryStoneId] = useState('1');
  const [entryLotCode, setEntryLotCode] = useState('');
  const [entryQtyPcs, setEntryQtyPcs] = useState('10');
  const [entryWeightCt, setEntryWeightCt] = useState('');
  const [entryAvgRate, setEntryAvgRate] = useState('42000');
  const [entryMatCode, setEntryMatCode] = useState('');
  const [entryMatName, setEntryMatName] = useState('');
  const [entryMatType, setEntryMatType] = useState('Findings');

  // Stock Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<
    | { layerType: 'Piece'; id: number; label: string; currentStatus: string }
    | { layerType: 'Metal'; id: number; label: string; currentWeight: number }
    | null
  >(null);
  const [adjustAction, setAdjustAction] = useState('Damaged');
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Transfer Form
  const [fromBranch, setFromBranch] = useState('1');
  const [toBranch, setToBranch] = useState(() => String(masters?.branches?.[1]?.id || masters?.branches?.[0]?.id || '1'));
  const [selectedOrnIds, setSelectedOrnIds] = useState<number[]>([]);
  const [transferNotes, setTransferNotes] = useState('');

  // Audit Form
  const [auditBranch, setAuditBranch] = useState('1');
  const [auditMetal, setAuditMetal] = useState('1');
  const [physicalWeight, setPhysicalWeight] = useState('');
  const [auditNotes, setAuditNotes] = useState('');

  const loadAll = async () => {
    const q = selectedBranchId ? `?branchId=${selectedBranchId}` : '';
    const res = await apiFetch<InventoryPayload>(`/api/inventory/layers${q}`);
    setData(res);
  };

  useEffect(() => {
    loadAll().catch((e) => notify('error', 'Inventory Load Error', e.message));
  }, [selectedBranchId]);

  useEffect(() => {
    if (entryCostEditedRef.current) return;
    const match = approvedRates.find((r) => String(r.purity_id) === entryPurityId);
    if (match && match.rate_per_gram > 0) {
      setEntryCostPerGm(String(match.rate_per_gram));
    }
  }, [approvedRates, entryPurityId]);

  useEffect(() => {
    if (tab === 'valuation') {
      apiFetch<typeof valuation>(`/api/inventory/valuation?method=${valMethod}`)
        .then(setValuation)
        .catch((err) => notify('error', 'Valuation Load Failed', err instanceof Error ? err.message : 'Unable to load valuation'));
    }
    if (tab === 'reports') {
      const q = selectedBranchId ? `?branchId=${selectedBranchId}` : '';
      apiFetch<any>(`/api/inventory/reports${q}`)
        .then(setInvReports)
        .catch((err) => notify('error', 'Reports Load Failed', err instanceof Error ? err.message : 'Unable to load inventory reports'));
    }
  }, [tab, valMethod, selectedBranchId]);

  const handleStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventory/stock-entry', {
        method: 'POST',
        body: JSON.stringify({
          layerType: entryLayer,
          branchId: Number(entryBranchId),
          metalId: Number(entryMetalId),
          purityId: Number(entryPurityId),
          weightGm: Number(entryWeightGm || 0),
          costPerGm: Number(entryCostPerGm || 0),
          stoneId: Number(entryStoneId),
          lotCode: entryLotCode,
          quantityPcs: Number(entryQtyPcs || 1),
          weightCt: Number(entryWeightCt || 0),
          avgRate: Number(entryAvgRate || 0),
          materialCode: entryMatCode,
          materialName: entryMatName,
          materialType: entryMatType,
          quantity: Number(entryQtyPcs || 1),
        }),
      });
      notify('success', `${entryLayer} Stock Added`);
      setShowStockEntry(false);
      setEntryWeightGm('');
      setEntryLotCode('');
      setEntryWeightCt('');
      setEntryMatCode('');
      setEntryMatName('');
      await loadAll();
    } catch (err) {
      notify('error', 'Stock Entry Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !adjustReason.trim()) return;
    try {
      await apiFetch('/api/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify(
          adjustTarget.layerType === 'Piece'
            ? { layerType: 'Piece', ornamentId: adjustTarget.id, actionType: adjustAction, reason: adjustReason }
            : { layerType: 'Metal', metalInventoryId: adjustTarget.id, weightDelta: Number(adjustDelta), reason: adjustReason }
        ),
      });
      notify('success', 'Stock Adjustment Recorded', 'Audit trail and stock ledger updated.');
      setAdjustTarget(null);
      setAdjustReason('');
      setAdjustDelta('');
      await loadAll();
    } catch (err) {
      notify('error', 'Adjustment Rejected', err instanceof Error ? err.message : 'Error');
    }
  };

  const handlePieceBarcodeLookup = async (rawCode: string) => {
    const cleaned = extractLookupCodeFromScan(rawCode);
    if (!cleaned) return;
    setPieceLookupError('');
    try {
      const res = await apiFetch<{ ornament: Record<string, any>; components: Array<Record<string, any>> }>(
        `/api/ornaments/lookup/${encodeURIComponent(cleaned)}`
      );
      setScannedPieceDetail({ ornament: res.ornament, components: res.components || [] });
      setPieceLookupError('');
      notify('success', `Barcode ${res.ornament.barcode || cleaned} Found`, res.ornament.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : `No ornament found for "${cleaned}"`;
      setScannedPieceDetail(null);
      setPieceLookupError(msg);
      notify('error', 'Barcode Not Found', msg);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventory/transfers', {
        method: 'POST',
        body: JSON.stringify({
          fromBranchId: Number(fromBranch),
          toBranchId: Number(toBranch),
          ornamentIds: selectedOrnIds,
          notes: transferNotes,
        }),
      });
      notify('success', 'Transfer Requested', 'Ornaments reserved for inter-branch dispatch.');
      setSelectedOrnIds([]);
      setTransferNotes('');
      await loadAll();
    } catch (err) {
      notify('error', 'Transfer Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const advanceTransfer = async (id: number, nextStatus: string) => {
    try {
      await apiFetch(`/api/inventory/transfers/${id}/advance`, {
        method: 'PATCH',
        body: JSON.stringify({ nextStatus }),
      });
      notify('success', `Transfer ${nextStatus}`);
      await loadAll();
    } catch (err) {
      notify('error', 'Action Denied', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventory/audits', {
        method: 'POST',
        body: JSON.stringify({
          branchId: Number(auditBranch),
          metalId: Number(auditMetal),
          physicalWeight: Number(physicalWeight),
          notes: auditNotes,
        }),
      });
      notify('success', 'Stock Audit Recorded', 'Variance computed against system vault balances.');
      setPhysicalWeight('');
      setAuditNotes('');
      await loadAll();
    } catch (err) {
      notify('error', 'Audit Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const availableForTransfer = data?.pieces.filter((p) => p.status === 'Available') || [];

  const branchLabel = selectedBranchId
    ? masters?.branches.find((b) => b.id === selectedBranchId)?.name || `Branch #${selectedBranchId}`
    : 'All Branches';

  const buildInventoryReport = (): PrintableReportPayload => {
    if (tab === 'layers') {
      if (layerSub === 'pieces') {
        const rows = data?.pieces || [];
        const sumNet = rows.reduce((s, r) => s + Number(r.net_weight || 0), 0);
        const sumVal = rows.reduce((s, r) => s + Number(r.selling_price || 0), 0);
        return {
          company: masters?.company,
          title: 'Inventory Layer 1 — Piece Ornaments Stock',
          branchLabel,
          filtersSummary: `Scope: ${branchLabel} · ${rows.length} Pieces`,
          orientation: 'landscape',
          filename: 'Inventory_Pieces',
          kpis: [
            { label: 'Total Pieces', value: String(rows.length) },
            { label: 'Net Metal Weight', value: formatGm(sumNet) },
            { label: 'Selling Valuation', value: formatINR(sumVal) },
          ],
          columns: [
            { key: 'ornament_code', header: 'Code', widthWeight: 1.2 },
            { key: 'name', header: 'Ornament', widthWeight: 2.0 },
            { key: 'category_name', header: 'Category', widthWeight: 1.1 },
            { key: 'metal_purity', header: 'Metal / Purity', widthWeight: 1.1, pdfFormat: (_v, r) => `${r.metal_name} ${r.purity_code}`, excelFormat: (_v, r) => `${r.metal_name} ${r.purity_code}` },
            { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
            { key: 'gross_weight', header: 'Gross (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
            { key: 'net_weight', header: 'Net (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
            { key: 'selling_price', header: 'Selling Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
            { key: 'age_days', header: 'Age (d)', align: 'right', widthWeight: 0.7, pdfFormat: (v) => `${v ?? 0}d`, excelFormat: (v) => Number(v || 0) },
            { key: 'status', header: 'Status', widthWeight: 0.9 },
          ],
          rows,
          totalsRow: { ornament_code: 'TOTAL', name: `${rows.length} Pieces`, net_weight: sumNet.toFixed(3), selling_price: formatINRDecimal(sumVal) },
        };
      }
      if (layerSub === 'metals') {
        const rows = data?.metals || [];
        const sumFine = rows.reduce((s, r) => s + Number(r.fine_weight || 0), 0);
        return {
          company: masters?.company,
          title: 'Inventory Layer 2 — Bullion Metal Pool',
          branchLabel,
          filtersSummary: `Scope: ${branchLabel} · ${rows.length} Metal Pools`,
          orientation: 'portrait',
          filename: 'Inventory_Metal_Pool',
          columns: [
            { key: 'metal_name', header: 'Metal', widthWeight: 1.1 },
            { key: 'purity_code', header: 'Purity', widthWeight: 0.9 },
            { key: 'branch_name', header: 'Branch', widthWeight: 1.3 },
            { key: 'gross_weight', header: 'Gross (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
            { key: 'fine_weight', header: 'Fine (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
            { key: 'avg_cost_per_gm', header: 'Avg Cost/g', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
            { key: 'current_rate', header: 'Live Rate/g', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          ],
          rows,
          totalsRow: { metal_name: 'TOTAL', fine_weight: sumFine.toFixed(3) },
        };
      }
      if (layerSub === 'stones') {
        const rows = data?.stones || [];
        const sumVal = rows.reduce((s, r) => s + Number(r.total_value || 0), 0);
        return {
          company: masters?.company,
          title: 'Inventory Layer 3 — Certified Stone & Diamond Lots',
          branchLabel,
          filtersSummary: `Scope: ${branchLabel} · ${rows.length} Stone Lots`,
          orientation: 'landscape',
          filename: 'Inventory_Stone_Lots',
          columns: [
            { key: 'lot_code', header: 'Lot Code', widthWeight: 1.1 },
            { key: 'stone_name', header: 'Stone', widthWeight: 1.5 },
            { key: 'grade', header: 'Shape / Color / Grade', widthWeight: 1.6, pdfFormat: (_v, r) => `${r.shape} ${r.color} ${r.grade}`, excelFormat: (_v, r) => `${r.shape} ${r.color} ${r.grade}` },
            { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
            { key: 'quantity_pcs', header: 'Qty Pcs', align: 'right', widthWeight: 0.8, excelFormat: (v) => Number(v || 0) },
            { key: 'weight_ct', header: 'Carat Wt', align: 'right', widthWeight: 0.9, pdfFormat: (v) => Number(v || 0).toFixed(2), excelFormat: (v) => Number(v || 0) },
            { key: 'total_value', header: 'Lot Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          ],
          rows,
          totalsRow: { lot_code: 'TOTAL', total_value: formatINRDecimal(sumVal) },
        };
      }
      const rows = data?.looseMaterials || [];
      return {
        company: masters?.company,
        title: 'Inventory Layer 4 — Loose Materials & Findings',
        branchLabel,
        filtersSummary: `Scope: ${branchLabel} · ${rows.length} Materials`,
        orientation: 'portrait',
        filename: 'Inventory_Loose_Materials',
        columns: [
          { key: 'material_code', header: 'Code', widthWeight: 1.1 },
          { key: 'name', header: 'Material Name', widthWeight: 1.8 },
          { key: 'material_type', header: 'Type', widthWeight: 1.1 },
          { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
          { key: 'quantity', header: 'Qty', align: 'right', widthWeight: 0.8, excelFormat: (v) => Number(v || 0) },
          { key: 'weight_gm', header: 'Weight (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'avg_cost', header: 'Avg Cost', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows,
      };
    }

    if (tab === 'transfers') {
      const rows = data?.transfers || [];
      return {
        company: masters?.company,
        title: 'Inter-Branch Stock Transfers Register',
        branchLabel,
        filtersSummary: `${rows.length} Transfer Vouchers`,
        orientation: 'landscape',
        filename: 'Branch_Transfers',
        columns: [
          { key: 'transfer_no', header: 'Transfer #', widthWeight: 1.2 },
          { key: 'from_branch_name', header: 'From Branch', widthWeight: 1.4 },
          { key: 'to_branch_name', header: 'To Branch', widthWeight: 1.4 },
          { key: 'total_items', header: 'Items', align: 'right', widthWeight: 0.8, excelFormat: (v) => Number(v || 0) },
          { key: 'total_weight', header: 'Weight (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'total_value', header: 'Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 1.0 },
        ],
        rows,
      };
    }

    if (tab === 'audits') {
      const rows = data?.audits || [];
      return {
        company: masters?.company,
        title: 'Physical Vault Stock Audits & Variance Register',
        branchLabel,
        filtersSummary: `${rows.length} Audits`,
        orientation: 'landscape',
        filename: 'Stock_Audits',
        columns: [
          { key: 'audit_no', header: 'Audit #', widthWeight: 1.1 },
          { key: 'audit_date', header: 'Date', widthWeight: 1.0, pdfFormat: (v) => formatDate(String(v || '')) },
          { key: 'branch_name', header: 'Branch', widthWeight: 1.3 },
          { key: 'metal_name', header: 'Metal', widthWeight: 0.9 },
          { key: 'system_weight', header: 'System (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'physical_weight', header: 'Physical (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'variance_weight', header: 'Variance (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'variance_value', header: 'Var Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows,
      };
    }

    if (tab === 'valuation') {
      const rows = valuation?.items || [];
      return {
        company: masters?.company,
        title: `Stock Valuation Report (${valMethod.replace('_', ' ').toUpperCase()})`,
        branchLabel,
        filtersSummary: `Method: ${valMethod} · ${rows.length} Items`,
        orientation: 'landscape',
        filename: `Stock_Valuation_${valMethod}`,
        kpis: valuation
          ? [
              { label: 'Purchase Cost', value: formatINR(valuation.totals.purchaseCost) },
              { label: 'Market Selling Value', value: formatINR(valuation.totals.marketSellingValue) },
              { label: 'Selected Method Value', value: formatINR(valuation.totals.selectedMethodValue) },
            ]
          : undefined,
        columns: [
          { key: 'ornament_code', header: 'Code', widthWeight: 1.2 },
          { key: 'name', header: 'Ornament', widthWeight: 2.0 },
          { key: 'purity_code', header: 'Purity', widthWeight: 0.8 },
          { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'total_cost', header: 'Book Cost', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'selling_price', header: 'Selling Price', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'methodValue', header: 'Method Value', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'unrealizedMargin', header: 'Unrealized Margin', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows,
      };
    }

    if (tab === 'reports') {
      const ageingRows = invReports?.ageing || invReports?.slowMoving || [];
      return {
        company: masters?.company,
        title: 'Inventory Ageing & Slow-Moving Stock Analysis',
        branchLabel,
        filtersSummary: `Scope: ${branchLabel} · ${ageingRows.length} Records`,
        orientation: 'landscape',
        filename: 'Inventory_Ageing_Report',
        columns: [
          { key: 'ornament_code', header: 'Code', widthWeight: 1.2 },
          { key: 'name', header: 'Item / Category', widthWeight: 2.0, pdfFormat: (_v, r) => String(r.name || r.category_name || r.ornament_code || '-') },
          { key: 'purity_code', header: 'Purity', widthWeight: 0.9, pdfFormat: (v) => String(v || '-') },
          { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
          { key: 'selling_price', header: 'Value (INR)', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'age_days', header: 'Age (Days)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => String(v ?? 0), excelFormat: (v) => Number(v || 0) },
        ],
        rows: ageingRows,
      };
    }

    const txns = data?.transactions || [];
    return {
      company: masters?.company,
      title: 'Inventory Stock Movements & Audit Ledger',
      branchLabel,
      filtersSummary: `Scope: ${branchLabel} · ${txns.length} Movements`,
      orientation: 'landscape',
      filename: 'Stock_Movements_Ledger',
      columns: [
        { key: 'created_at', header: 'Date', widthWeight: 1.1, pdfFormat: (v) => formatDate(String(v || '')) },
        { key: 'layer_type', header: 'Layer', widthWeight: 0.9 },
        { key: 'item_name', header: 'Item', widthWeight: 1.8 },
        { key: 'txn_type', header: 'Txn Type', widthWeight: 1.1 },
        { key: 'weight_delta', header: 'Weight Delta (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
        { key: 'value_delta', header: 'Value Delta', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'reference_id', header: 'Reference', widthWeight: 1.1 },
        { key: 'branch_name', header: 'Branch', widthWeight: 1.1 },
      ],
      rows: txns,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Four-Layer Inventory &amp; Stock Control
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Piece ornaments, bullion metal pools, certified stone lots, loose materials, stock adjustments, transfers, ageing &amp; audits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportToolbar
            compact
            onPrint={() => setReportPreview(buildInventoryReport())}
            onPdf={() => {
              const rep = buildInventoryReport();
              downloadReportPdf({
                ...rep,
                columns: rep.columns.map((c: PrintableReportColumn) => ({ key: c.key, header: c.header, align: c.align, widthWeight: c.widthWeight, format: c.pdfFormat })),
              });
            }}
            onExcel={() => {
              const rep = buildInventoryReport();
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
            }}
            onCsv={() => {
              const rep = buildInventoryReport();
              downloadCsv(
                rep.filename,
                rep.columns.map((c: PrintableReportColumn) => c.header),
                rep.rows.map((r) => rep.columns.map((c: PrintableReportColumn) => (c.excelFormat ? c.excelFormat(r[c.key], r) : r[c.key] ?? '')))
              );
            }}
          />
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'layers', l: '4 Inventory Layers' },
              { k: 'transfers', l: 'Branch Transfers' },
              { k: 'audits', l: 'Stock Audits' },
              { k: 'valuation', l: 'Valuation' },
              { k: 'reports', l: 'Reports & Ageing' },
              { k: 'ledger', l: 'Stock Movements' },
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

      {/* TAB 1: 4 INVENTORY LAYERS */}
      {tab === 'layers' && data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {[
                { k: 'pieces', l: `1. Piece Inventory (${data.pieces.length})` },
                { k: 'metals', l: `2. Metal Pool (${data.metals.length})` },
                { k: 'stones', l: `3. Stone Lots (${data.stones.length})` },
                { k: 'loose', l: `4. Loose Materials (${data.looseMaterials.length})` },
              ].map((s) => (
                <button
                  key={s.k}
                  onClick={() => setLayerSub(s.k as typeof layerSub)}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    layerSub === s.k
                      ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                      : 'bg-white dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38] text-[#1C1917] dark:text-[#F3EFE6] hover:border-[#B68938] dark:hover:border-[#C99E4C]'
                  }`}
                >
                  {s.l}
                </button>
              ))}
            </div>

            {can('create') && (
              <button
                type="button"
                onClick={() => setShowStockEntry((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Bullion / Stone / Loose Stock
              </button>
            )}
          </div>

          {showStockEntry && (
            <form onSubmit={handleStockEntry} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-sm">Add Direct Inventory Stock Entry</p>
                <button type="button" onClick={() => setShowStockEntry(false)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select value={entryLayer} onChange={(e) => setEntryLayer(e.target.value as typeof entryLayer)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  <option value="Metal">Metal Bullion Lot</option>
                  <option value="Stone">Stone / Diamond Lot</option>
                  <option value="Loose">Loose Material / Findings</option>
                </select>
                <select value={entryBranchId} onChange={(e) => setEntryBranchId(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                  {masters?.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>

                {entryLayer === 'Metal' && (
                  <>
                    <select
                      value={entryMetalId}
                      onChange={(e) => {
                        setEntryMetalId(e.target.value);
                        const first = masters?.purities.find((p) => String(p.metal_id) === e.target.value);
                        if (first) {
                          entryCostEditedRef.current = false;
                          setEntryPurityId(String(first.id));
                        }
                      }}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.metals.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <select
                      value={entryPurityId}
                      onChange={(e) => {
                        entryCostEditedRef.current = false;
                        setEntryPurityId(e.target.value);
                      }}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.purities.filter((p) => String(p.metal_id) === entryMetalId).map((p) => (
                        <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
                      ))}
                    </select>
                    <input type="number" step="0.001" required value={entryWeightGm} onChange={(e) => setEntryWeightGm(e.target.value)} placeholder="Gross Weight (g) *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input
                      type="number"
                      step="0.01"
                      value={entryCostPerGm}
                      onChange={(e) => {
                        entryCostEditedRef.current = true;
                        setEntryCostPerGm(e.target.value);
                      }}
                      placeholder="Avg Cost ₹/g"
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono"
                    />
                  </>
                )}

                {entryLayer === 'Stone' && (
                  <>
                    <select value={entryStoneId} onChange={(e) => setEntryStoneId(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2">
                      {masters?.stones.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.grade})</option>
                      ))}
                    </select>
                    <input type="text" required value={entryLotCode} onChange={(e) => setEntryLotCode(e.target.value)} placeholder="Lot Code (e.g. DIA-LOT-05) *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="number" value={entryQtyPcs} onChange={(e) => setEntryQtyPcs(e.target.value)} placeholder="Quantity (pcs)" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="number" step="0.01" required value={entryWeightCt} onChange={(e) => setEntryWeightCt(e.target.value)} placeholder="Weight (ct) *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="number" value={entryAvgRate} onChange={(e) => setEntryAvgRate(e.target.value)} placeholder="Rate ₹/ct" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                  </>
                )}

                {entryLayer === 'Loose' && (
                  <>
                    <input type="text" required value={entryMatCode} onChange={(e) => setEntryMatCode(e.target.value)} placeholder="Material Code (e.g. LOOSE-05) *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="text" required value={entryMatName} onChange={(e) => setEntryMatName(e.target.value)} placeholder="Material Name *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2" />
                    <input type="text" value={entryMatType} onChange={(e) => setEntryMatType(e.target.value)} placeholder="Type (Findings/Clasps)" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2" />
                    <input type="number" value={entryQtyPcs} onChange={(e) => setEntryQtyPcs(e.target.value)} placeholder="Quantity" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="number" step="0.001" value={entryWeightGm} onChange={(e) => setEntryWeightGm(e.target.value)} placeholder="Weight (g)" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                    <input type="number" value={entryCostPerGm} onChange={(e) => setEntryCostPerGm(e.target.value)} placeholder="Avg Cost ₹/g" className="rounded border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-2.5 py-2 font-mono" />
                  </>
                )}
              </div>
              <button type="submit" className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
                Save Stock Entry
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
            {layerSub === 'pieces' && (
              <div className="p-4 border-b border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/70 dark:bg-[#1C2029]/60 space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handlePieceBarcodeLookup(pieceBarcodeInput);
                  }}
                  className="flex flex-wrap items-center gap-2 text-xs"
                >
                  <div className="relative flex-1 min-w-[230px]">
                    <QrCode className="w-3.5 h-3.5 text-[#B68938] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={pieceBarcodeInput}
                      onChange={(e) => {
                        setPieceBarcodeInput(e.target.value);
                        if (pieceLookupError) setPieceLookupError('');
                      }}
                      placeholder="Search or scan 3-digit Barcode (e.g. 001), Ornament Code, or BIS HUID..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#B68938]/50 bg-white dark:bg-[#151820] font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-2 font-semibold cursor-pointer"
                  >
                    Search Barcode
                  </button>
                  <button
                    type="button"
                    onClick={() => setPieceCameraOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#B68938] px-3 py-2 font-semibold text-[#8F6824] dark:text-[#E8C882] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Scan
                  </button>
                  {scannedPieceDetail && (
                    <button
                      type="button"
                      onClick={() => {
                        setScannedPieceDetail(null);
                        setPieceBarcodeInput('');
                      }}
                      className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 text-[#686259] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </form>

                {pieceLookupError && (
                  <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/35 px-3 py-2 text-xs text-red-700 dark:text-red-300 font-semibold">
                    {pieceLookupError}
                  </div>
                )}

                {scannedPieceDetail && (() => {
                  const o = scannedPieceDetail.ornament;
                  const chg = Number(o.making_cost || 0) + Number(o.stone_cost || 0) + Number(o.hallmark_charge || 0) + Number(o.other_cost || 0);
                  return (
                    <div className="rounded-xl border-2 border-[#B68938]/60 bg-white dark:bg-[#151820] p-4 flex flex-wrap items-start justify-between gap-4 text-xs">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {o.primary_image ? (
                          <img
                            src={o.primary_image}
                            alt={o.name}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-lg object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#FAF3E3] dark:bg-[#2A2314] border border-[#B68938] font-mono font-bold text-[#8F6824] dark:text-[#E8C882]">
                              BARCODE: {o.barcode || o.ornament_code}
                            </span>
                            <span className="font-mono text-[#686259] dark:text-[#A39B8F]">
                              {o.ornament_code} · HUID: {o.huid || 'Not Set'} · {o.status}
                            </span>
                          </div>
                          <p className="font-display text-lg font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{o.name}</p>
                          <p className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                            {o.category_name}{o.ornament_type ? ` (${o.ornament_type})` : ''} · {o.metal_name} {o.purity_code}
                            {o.size ? ` · Size: ${o.size}` : ''} · G.W.: {Number(o.gross_weight || 0).toFixed(3)} g · N.W.: {Number(o.net_weight || 0).toFixed(3)} g
                            {' · '}Charges: {formatINRDecimal(chg)} · Selling: <strong className="text-[#8F6824] dark:text-[#E8C882]">{formatINRDecimal(o.selling_price)}</strong>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setTagPrintOrnament({
                              ornament: o,
                              bom: (scannedPieceDetail.components || []).map((c) => ({
                                id: c.id,
                                component_type: c.material_type,
                                description: c.material_name,
                                quantity: c.quantity,
                                weight_gm: c.weight,
                                cost: c.amount,
                              })),
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3 py-1.5 font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> Print Jewellery Label
                        </button>
                        {o.status !== 'Sold' && can('update') && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget({
                                layerType: 'Piece',
                                id: Number(o.id),
                                label: `${o.ornament_code} · ${o.name}`,
                                currentStatus: String(o.status || 'Available'),
                              });
                              setAdjustAction('Damaged');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust Status
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
            <div className="overflow-x-auto">
              {layerSub === 'pieces' && (
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-3.5 py-3">Item Name & Code</th>
                      <th className="text-left px-3 py-3">Category / Metal / Purity</th>
                      <th className="text-right px-3 py-3">Qty</th>
                      <th className="text-right px-3 py-3">Gross / Net Wt</th>
                      <th className="text-right px-3 py-3">Metal Rate / Rs.</th>
                      <th className="text-right px-3 py-3">Charges / Disc</th>
                      <th className="text-left px-3 py-3">Branch & Remarks</th>
                      <th className="text-right px-3 py-3">Ageing</th>
                      <th className="text-right px-3 py-3">Selling Value</th>
                      <th className="text-left px-3 py-3">Status</th>
                      <th className="text-right px-3.5 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {data.pieces.map((p) => {
                      const qty = Math.max(1, Number(p.quantity ?? 1));
                      const mRate = Number(p.metal_rate || 0);
                      const mAmt = Number(p.metal_amount || 0) || (mRate > 0 ? Math.round(Number(p.net_weight || 0) * qty * mRate * 100) / 100 : 0);
                      const charges = Number(p.stone_cost || 0) + Number(p.making_cost || 0) + Number(p.hallmark_charge || 0) + Number(p.other_cost || 0);
                      const disc = Number(p.item_discount || 0);
                      return (
                        <tr key={p.id} className="hover:bg-[#FAF8F4]/60 dark:hover:bg-[#1C2029]/60">
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2.5">
                              {p.primary_image ? (
                                <img
                                  src={p.primary_image}
                                  alt={p.name}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-md object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-[#1C1917] dark:text-[#F3EFE6] truncate">{p.name}</div>
                                <div className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                                  {p.barcode ? `Tag ${p.barcode} · ` : ''}{p.ornament_code}{p.huid ? ` · HUID ${p.huid}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div>
                              {p.category_name}
                              {p.ornament_type ? ` (${p.ornament_type})` : ''}
                            </div>
                            <div className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                              {p.metal_name} · {p.purity_code}{p.size ? ` · Sz ${p.size}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{qty}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{formatGm(p.gross_weight)}</div>
                            <div className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Net {formatGm(p.net_weight)}</div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{mRate > 0 ? `${formatINRDecimal(mRate)}/g` : '—'}</div>
                            {mAmt > 0 && <div className="text-[11px] text-[#8F6824] dark:text-[#E8C882]">{formatINR(mAmt)}</div>}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="text-[11px]">+{formatINR(charges)}</div>
                            <div className="text-[10px] text-[#686259] dark:text-[#A39B8F]">
                              Mk {formatINR(Number(p.making_cost || 0))}
                              {Number(p.making_per_gm || 0) > 0 ? ` (${formatINRDecimal(Number(p.making_per_gm))}/g)` : ''}
                              {' · '}Stn {formatINR(Number(p.stone_cost || 0))}
                              {Number(p.hallmark_charge || 0) > 0 ? ` · HM ${formatINR(Number(p.hallmark_charge))}` : ''}
                              {Number(p.other_cost || 0) > 0 ? ` · Ext ${formatINR(Number(p.other_cost))}` : ''}
                            </div>
                            {disc > 0 && <div className="text-[10px] text-emerald-700 dark:text-emerald-400">Disc -{formatINR(disc)}</div>}
                          </td>
                          <td className="px-3 py-3 text-[#686259] dark:text-[#A39B8F] max-w-[160px]">
                            <div className="truncate">{p.branch_name}</div>
                            {p.remarks && <div className="text-[10px] italic text-[#8F6824] dark:text-[#E8C882] truncate" title={p.remarks}>{p.remarks}</div>}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className={p.age_days > 180 ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-[#686259] dark:text-[#A39B8F]'}>
                              {p.age_days}d {p.age_days > 180 ? '(Slow)' : ''}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {formatINR(p.selling_price)}
                          </td>
                          <td className="px-3 py-3 font-medium whitespace-nowrap">{p.status}</td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setTagPrintOrnament({ ornament: p })}
                                title="Print Jewellery Label"
                                className="inline-flex items-center gap-1 rounded border border-[#B68938]/60 px-2 py-1 text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#FAF3E3] dark:hover:bg-[#1C2029] cursor-pointer"
                              >
                                <Printer className="w-3 h-3" /> Tag
                              </button>
                              {p.status !== 'Sold' && can('update') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustTarget({
                                      layerType: 'Piece',
                                      id: p.id,
                                      label: `${p.ornament_code} · ${p.name}`,
                                      currentStatus: p.status,
                                    });
                                    setAdjustAction('Damaged');
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-[11px] font-semibold hover:border-[#B68938] cursor-pointer"
                                >
                                  <SlidersHorizontal className="w-3 h-3" /> Adjust
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {layerSub === 'metals' && (
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-3">Branch</th>
                      <th className="text-left px-4 py-3">Metal & Purity</th>
                      <th className="text-right px-4 py-3">Gross Wt</th>
                      <th className="text-right px-4 py-3">Fine Wt</th>
                      <th className="text-right px-4 py-3">Avg Cost / g</th>
                      <th className="text-right px-4 py-3">Live Market Value</th>
                      <th className="text-right px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {data.metals.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-medium">{m.branch_name}</td>
                        <td className="px-4 py-3">
                          {m.metal_name} · {m.purity_code}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(m.gross_weight)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(m.fine_weight)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(m.avg_cost_per_gm)}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {formatINR(m.gross_weight * (m.current_rate || m.avg_cost_per_gm))}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {can('update') && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdjustTarget({
                                  layerType: 'Metal',
                                  id: m.id,
                                  label: `${m.branch_name} — ${m.metal_name} ${m.purity_code}`,
                                  currentWeight: m.gross_weight,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 text-[11px] font-semibold hover:border-[#B68938] cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" /> Adjust Wt
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {layerSub === 'stones' && (
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-3">Lot Code</th>
                      <th className="text-left px-4 py-3">Stone & Specs</th>
                      <th className="text-left px-4 py-3">Branch</th>
                      <th className="text-right px-4 py-3">Pieces</th>
                      <th className="text-right px-4 py-3">Weight (ct)</th>
                      <th className="text-right px-4 py-3">Valuation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {data.stones.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 font-mono font-semibold">{s.lot_code}</td>
                        <td className="px-4 py-3">
                          {s.stone_name} · {s.shape} · {s.color} {s.grade}
                        </td>
                        <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{s.branch_name}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{s.quantity_pcs}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{s.weight_ct.toFixed(2)} ct</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {formatINR(s.total_value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {layerSub === 'loose' && (
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-3">Material Code</th>
                      <th className="text-left px-4 py-3">Material Name</th>
                      <th className="text-left px-4 py-3">Type</th>
                      <th className="text-left px-4 py-3">Branch</th>
                      <th className="text-right px-4 py-3">Qty / Weight</th>
                      <th className="text-right px-4 py-3">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {data.looseMaterials.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-3 font-mono font-semibold">{l.material_code}</td>
                        <td className="px-4 py-3 font-medium">{l.name}</td>
                        <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{l.material_type}</td>
                        <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{l.branch_name}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {l.quantity} units · {formatGm(l.weight_gm)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {formatINR(l.weight_gm * l.avg_cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BRANCH STOCK TRANSFERS */}
      {tab === 'transfers' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {can('create') && (
            <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
              <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
                <ArrowRightLeft className="w-4 h-4 text-[#B68938]" />
                Initiate Inter-Branch Stock Transfer
              </h2>
              <form onSubmit={handleCreateTransfer} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">From Branch</label>
                    <select
                      value={fromBranch}
                      onChange={(e) => setFromBranch(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">To Branch</label>
                    <select
                      value={toBranch}
                      onChange={(e) => setToBranch(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                    >
                      {masters?.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Select Available Ornaments</label>
                  <div className="max-h-44 overflow-y-auto border border-[#E6E0D4] dark:border-[#282C38] rounded-lg divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {availableForTransfer.map((o) => (
                      <label key={o.id} className="flex items-center justify-between px-3 py-2 hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedOrnIds.includes(o.id)}
                            onChange={(e) =>
                              setSelectedOrnIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((x) => x !== o.id)
                              )
                            }
                            className="accent-[#B68938]"
                          />
                          <span>
                            {o.ornament_code} · {o.name} ({o.branch_name})
                          </span>
                        </span>
                        <span className="font-mono">{formatGm(o.gross_weight)}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Transfer memo / courier guard ref"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2"
                />

                {masters && masters.branches.length < 2 && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                    Only one showroom branch ({masters.branches[0]?.name || 'Jamnagar Showroom'}) is currently configured. Add a second branch in Masters to transfer stock between locations.
                  </div>
                )}
                <button
                  type="submit"
                  disabled={!masters || masters.branches.length < 2}
                  className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Request Transfer
                </button>
              </form>
            </div>
          )}

          <div className={`${can('create') ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
              Branch Transfer History
            </div>
            <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {data.transfers.map((trf) => (
                <div key={trf.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      {trf.transfer_no} · {trf.from_branch_name} → {trf.to_branch_name}
                    </p>
                    <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {trf.total_items} pcs · {formatGm(trf.total_weight)} · {formatINR(trf.total_value)} · Status:{' '}
                      <strong className="text-[#8F6824] dark:text-[#E8C882]">{trf.status}</strong>
                    </p>
                  </div>
                  {can('approve') && (
                    <div className="flex items-center gap-2">
                      {trf.status === 'Requested' && (
                        <button
                          onClick={() => advanceTransfer(trf.id, 'Approved')}
                          className="px-3 py-1.5 rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {trf.status === 'Approved' && (
                        <button
                          onClick={() => advanceTransfer(trf.id, 'Dispatched')}
                          className="px-3 py-1.5 rounded bg-[#B68938] text-white font-semibold cursor-pointer"
                        >
                          Dispatch
                        </button>
                      )}
                      {trf.status === 'Dispatched' && (
                        <button
                          onClick={() => advanceTransfer(trf.id, 'Received')}
                          className="px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Confirm Receipt
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STOCK AUDITS */}
      {tab === 'audits' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
              <ClipboardCheck className="w-4 h-4 text-[#B68938]" />
              Log Physical Vault Count
            </h2>
            <form onSubmit={handleCreateAudit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Branch</label>
                <select
                  value={auditBranch}
                  onChange={(e) => setAuditBranch(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  {masters?.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Metal</label>
                <select
                  value={auditMetal}
                  onChange={(e) => setAuditMetal(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  {masters?.metals.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Physical Count Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={physicalWeight}
                  onChange={(e) => setPhysicalWeight(e.target.value)}
                  placeholder="e.g. 1254.200"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Audit Notes</label>
                <input
                  type="text"
                  value={auditNotes}
                  onChange={(e) => setAuditNotes(e.target.value)}
                  placeholder="Supervisor physical verification remarks"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer"
              >
                Compare with System Stock
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">
              Physical vs System Stock Audits
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-3">Audit #</th>
                    <th className="text-left px-4 py-3">Branch / Metal</th>
                    <th className="text-right px-4 py-3">System Wt</th>
                    <th className="text-right px-4 py-3">Physical Wt</th>
                    <th className="text-right px-4 py-3">Variance</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {data.audits.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{a.audit_no}</td>
                      <td className="px-4 py-3">
                        {a.branch_name} · {a.metal_name}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(a.system_weight)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(a.physical_weight)}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        <span className={a.variance_weight < 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {a.variance_weight > 0 ? `+${a.variance_weight}` : a.variance_weight} g
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {a.status === 'Pending Approval' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Pending Approval
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{a.status}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STOCK VALUATION */}
      {tab === 'valuation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
            <div className="flex flex-wrap gap-2">
              {[
                { k: 'current_rate', l: 'Current Metal Rate' },
                { k: 'purchase_cost', l: 'Purchase Cost' },
                { k: 'weighted_avg', l: 'Weighted Average' },
                { k: 'fine_metal', l: 'Fine-Metal Valuation' },
              ].map((m) => (
                <button
                  key={m.k}
                  onClick={() => setValMethod(m.k as typeof valMethod)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    valMethod === m.k ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A]' : 'bg-[#FAF8F4] dark:bg-[#1C2029] text-[#686259] dark:text-[#A39B8F]'
                  }`}
                >
                  {m.l}
                </button>
              ))}
            </div>
            {valuation && (
              <div className="flex gap-6 text-xs">
                <div>
                  <span className="text-[#686259] dark:text-[#A39B8F]">Purchase Cost: </span>
                  <strong className="font-mono">{formatINR(valuation.totals.purchaseCost)}</strong>
                </div>
                <div>
                  <span className="text-[#686259] dark:text-[#A39B8F]">Selected Method: </span>
                  <strong className="font-mono text-[#8F6824] dark:text-[#E8C882]">{formatINR(valuation.totals.selectedMethodValue)}</strong>
                </div>
                <div>
                  <span className="text-[#686259] dark:text-[#A39B8F]">Market Value: </span>
                  <strong className="font-mono">{formatINR(valuation.totals.marketSellingValue)}</strong>
                </div>
              </div>
            )}
          </div>

          {valuation && (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-3">Ornament</th>
                    <th className="text-right px-4 py-3">Net Wt</th>
                    <th className="text-right px-4 py-3">Purchase Cost</th>
                    <th className="text-right px-4 py-3">Valuation ({valMethod})</th>
                    <th className="text-right px-4 py-3">Selling Price</th>
                    <th className="text-right px-4 py-3">Potential Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {valuation.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-3 font-medium">
                        {it.ornament_code} · {it.name} ({it.purity_code})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(it.net_weight)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(it.total_cost)}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#8F6824] dark:text-[#E8C882] tabular-nums">
                        {formatINR(it.methodValue)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(it.selling_price)}</td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                        {formatINR(it.unrealizedMargin)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: STOCK REPORTS & AGEING ANALYSIS */}
      {tab === 'reports' && invReports && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Fresh (0–30 Days)</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">{invReports.ageingBuckets.fresh_0_30}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Standard (31–90 Days)</p>
              <p className="font-mono text-2xl font-bold mt-1">{invReports.ageingBuckets.mid_31_90}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Slow Moving (91–180d)</p>
              <p className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1">{invReports.ageingBuckets.slow_91_180}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">Dead Stock (180+ Days)</p>
              <p className="font-mono text-2xl font-bold text-red-700 dark:text-red-400 mt-1">{invReports.ageingBuckets.dead_180_plus}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Stock by Category</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Category</th>
                    <th className="text-right px-4 py-2.5">Pieces</th>
                    <th className="text-right px-4 py-2.5">Net Wt</th>
                    <th className="text-right px-4 py-2.5">Selling Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {invReports.byCategory.map((c: any) => (
                    <tr key={c.category_name}>
                      <td className="px-4 py-2.5 font-semibold">{c.category_name}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{c.pieces}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatGm(c.net_weight)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINR(c.selling_value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Stock by Metal, Purity & Branch</div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Metal / Purity</th>
                    <th className="text-right px-4 py-2.5">Pieces</th>
                    <th className="text-right px-4 py-2.5">Fine Wt</th>
                    <th className="text-right px-4 py-2.5">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {invReports.byMetalPurity.map((m: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-semibold">{m.metal_name} · {m.purity_code}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{m.pieces}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatGm(m.fine_weight)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINR(m.selling_value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-5 py-2.5 bg-[#FAF8F4] dark:bg-[#1C2029] border-y border-[#E6E0D4] dark:border-[#282C38] font-semibold text-xs">Branch Stock Summary</div>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {invReports.byBranch.map((b: any) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2 font-medium">{b.branch_name}</td>
                      <td className="px-4 py-2 text-right font-mono">{b.available_pieces} Avl / {b.sold_pieces} Sold</td>
                      <td className="px-4 py-2 text-right font-mono">{formatGm(b.active_net_weight)}</td>
                      <td className="px-4 py-2 text-right font-mono font-semibold">{formatINR(b.active_value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: STOCK MOVEMENT LEDGER */}
      {tab === 'ledger' && data && (
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
              <tr>
                <th className="text-left px-4 py-3">Date</th>
                <th className="text-left px-4 py-3">Layer / Txn Type</th>
                <th className="text-left px-4 py-3">Item & Reference</th>
                <th className="text-left px-4 py-3">Branch</th>
                <th className="text-right px-4 py-3">Weight Delta</th>
                <th className="text-right px-4 py-3">Value Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {data.transactions.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(t.created_at)}</td>
                  <td className="px-4 py-3">
                    {t.layer_type} · <span className="font-semibold">{t.txn_type}</span>
                  </td>
                  <td className="px-4 py-3">
                    {t.item_name} <span className="text-[#686259] dark:text-[#A39B8F]">({t.reference_id})</span>
                  </td>
                  <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">{t.branch_name}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <span className={t.weight_delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                      {t.weight_delta > 0 ? `+${t.weight_delta}` : t.weight_delta} g
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                    {formatINR(t.value_delta)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* STOCK ADJUSTMENT / LIFECYCLE MODAL */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleAdjustment} className="bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-md w-full p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Stock Adjustment</h3>
              <button type="button" onClick={() => setAdjustTarget(null)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[#686259] dark:text-[#A39B8F] font-medium">{adjustTarget.label}</p>
            {adjustTarget.layerType === 'Piece' ? (
              <div>
                <label className="block font-semibold mb-1">New Lifecycle Status</label>
                <select value={adjustAction} onChange={(e) => setAdjustAction(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                  <option value="Damaged">Damaged</option>
                  <option value="Melted">Melted (Refinery)</option>
                  <option value="Scrap">Scrap</option>
                  <option value="Lost">Lost / Missing</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Available">Available</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold mb-1">
                  Weight Delta in grams (Available: {adjustTarget.currentWeight}g, use negative to deduct)
                </label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="e.g. -5.250 or +10.000"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2 font-mono"
                />
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">Mandatory Audit Reason *</label>
              <input
                type="text"
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Reason for adjustment..."
                className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] dark:bg-[#1C2029] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-4 py-2 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
                Confirm Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {reportPreview && <PrintableReportModal report={reportPreview} onClose={() => setReportPreview(null)} />}
      {pieceCameraOpen && (
        <BarcodeScannerModal
          title="Scan Ornament 3-Digit Barcode / HUID"
          onDetected={(rawCode) => {
            const code = extractLookupCodeFromScan(rawCode);
            setPieceCameraOpen(false);
            setPieceBarcodeInput(code);
            handlePieceBarcodeLookup(code);
          }}
          onClose={() => setPieceCameraOpen(false)}
        />
      )}
      {tagPrintOrnament && (
        <PrintableOrnamentTagModal
          ornament={tagPrintOrnament.ornament}
          bom={tagPrintOrnament.bom}
          company={masters?.company}
          initialLayout="jewellery-tag"
          onPrinted={() => loadAll().catch(() => {})}
          onClose={() => setTagPrintOrnament(null)}
        />
      )}
    </div>
  );
}
