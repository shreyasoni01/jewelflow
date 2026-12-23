import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  QrCode,
  Camera,
  ImagePlus,
  X,
  Printer,
  CheckCircle2,
  RotateCcw,
  Edit3,
  Trash2,
  Star,
  Eye,
  Archive,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { OrnamentRecord } from '../types/erp';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { PrintableOrnamentTagModal } from '../components/PrintableDocumentModals';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { extractLookupCodeFromScan, hasVerifiedHuid, OrnamentLabelLayout } from '../lib/barcodeGenerator';

const ORNAMENT_STATUSES = [
  'Purchased',
  'Available',
  'Reserved',
  'Sold',
  'Transferred',
  'Hallmarking',
  'Repair',
  'Returned',
  'Exchanged',
  'Melted',
  'Scrap',
  'Damaged',
  'Lost',
  'Archived',
];

const IMAGE_TYPES = ['Front', 'Back', 'Side', 'Close-up', 'Hallmark', 'HUID', 'Certificate', 'Stone'];

interface OrnamentDetailPayload {
  ornament: OrnamentRecord & { supplier_name?: string; bis_center?: string };
  components: Array<{
    id: number;
    material_type: string;
    material_name: string;
    quantity: number;
    weight: number;
    unit: string;
    rate: number;
    amount: number;
    notes: string;
  }>;
  images: Array<{ id: number; image_type: string; file_path: string; is_primary: number }>;
  timeline: Array<{
    id: number;
    event_type: string;
    title: string;
    description: string;
    branch_name?: string;
    created_by: string;
    created_at: string;
  }>;
  qrToken?: string;
  qrDataUrl: string;
  archivedWarning?: string | null;
  transactions?: {
    canViewFinancials: boolean;
    salesInvoices: Array<{
      id: number;
      invoice_no: string;
      invoice_date: string;
      status: string;
      net_weight: number;
      quantity: number;
      line_total?: number;
    }>;
    purchases: Array<{
      id: number;
      purchase_no: string;
      purchase_date: string;
      status: string;
      gross_weight: number;
      net_weight: number;
      total_amount: number;
    }>;
    stockMovements: Array<{
      id: number;
      txn_type: string;
      qty_delta: number;
      weight_delta: number;
      reference_type: string;
      reference_id: string;
      notes: string;
      created_by: string;
      created_at: string;
      value_delta?: number;
    }>;
  };
}

export default function OrnamentsView({
  initialFocusId,
  initialQrCode,
  onQrHandled,
}: {
  initialFocusId?: number | null;
  initialQrCode?: string | null;
  onQrHandled?: () => void;
}) {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [rows, setRows] = useState<OrnamentRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [metalId, setMetalId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Detail Drawer & Batch Label Printing
  const [detail, setDetail] = useState<OrnamentDetailPayload | null>(null);
  const [tagPreviewMode, setTagPreviewMode] = useState<OrnamentLabelLayout | null>(null);
  const [selectedLabelIds, setSelectedLabelIds] = useState<number[]>([]);
  const [batchTagModalOpen, setBatchTagModalOpen] = useState(false);
  const [reportPreview, setReportPreview] = useState<PrintableReportPayload | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [imgType, setImgType] = useState('Close-up');
  const [imgPrimary, setImgPrimary] = useState(false);

  // Safe Delete / Archive Confirmation State
  const [deleteTarget, setDeleteTarget] = useState<OrnamentRecord | null>(null);
  const [deleteUsage, setDeleteUsage] = useState<{
    ornament: {
      id: number;
      ornamentCode: string;
      name: string;
      barcode: string;
      huid: string | null;
      status: string;
      isArchived: boolean;
    };
    canDelete: boolean;
    isArchived: boolean;
    linkedCount: number;
    links: Array<{ key: string; label: string; count: number }>;
  } | null>(null);
  const [deleteLoadingUsage, setDeleteLoadingUsage] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteBusyRef = useRef(false);
  const [deleteError, setDeleteError] = useState('');

  // Approved showroom rates for auto-filling Metal Rate
  const [approvedRates, setApprovedRates] = useState<Array<{ purity_id: number; purity_code: string; rate_per_gram: number }>>([]);
  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  // Barcode Lookup & Next 3-digit Barcode Capacity
  const [barcodeQuickInput, setBarcodeQuickInput] = useState('');
  const [barcodeQuickError, setBarcodeQuickError] = useState('');
  const [nextBarcodeMeta, setNextBarcodeMeta] = useState<{
    nextBarcode: string | null;
    usedCount: number;
    remainingCount: number;
    maxCapacity: number;
    exhausted: boolean;
    warning?: string | null;
  } | null>(null);

  // Edit Ornament Metadata (All 15 billing fields + Ornament Type, Size, Rack/Bin, Warehouse, HUID, Barcode/SKU, Status)
  const [editMetaOpen, setEditMetaOpen] = useState(false);
  const [metaForm, setMetaForm] = useState({
    name: '',
    categoryId: '',
    ornamentType: '',
    metalId: '',
    purityId: '',
    size: '',
    quantity: '1',
    grossWeight: '',
    netWeight: '',
    metalRate: '',
    metalAmount: '',
    stoneCost: '0',
    makingPerGm: '0',
    makingCost: '0',
    hallmarkCharge: '0',
    otherCost: '0',
    itemDiscount: '0',
    wastagePercent: '0',
    remarks: '',
    stockLocation: '',
    warehouseId: '',
    huid: '',
    barcode: '',
    sku: '',
    status: 'Available',
    sellingPrice: '',
  });

  // Add BOM Component Form
  const [showAddBom, setShowAddBom] = useState(false);
  const [bomForm, setBomForm] = useState({
    materialType: 'Stone',
    materialName: '',
    quantity: '1',
    weight: '',
    unit: 'ct',
    rate: '',
    amount: '',
    notes: '',
  });

  // Barcode / QR Lookup modal
  const [scanCode, setScanCode] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<null | 'create_huid' | 'lookup'>(null);

  // Visual Search modal
  const [visualOpen, setVisualOpen] = useState(false);
  const [visualKeyword, setVisualKeyword] = useState('');
  const [visualCategory, setVisualCategory] = useState('');
  const [visualMatches, setVisualMatches] = useState<OrnamentRecord[] | null>(null);
  const [visualNote, setVisualNote] = useState('');

  // Create Ornament modal (15 required bill columns + Ornament Type, Wastage %, HUID, 3-Digit Barcode/SKU, Vault, Location, Photo Upload)
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('');
  const [newOrnamentType, setNewOrnamentType] = useState('');
  const [newMetal, setNewMetal] = useState('1');
  const [newPurity, setNewPurity] = useState('2');
  const [newQty, setNewQty] = useState('1');
  const [newGross, setNewGross] = useState('');
  const [newNet, setNewNet] = useState('');
  const [newMetalRate, setNewMetalRate] = useState('');
  const [newMetalRs, setNewMetalRs] = useState('');
  const [newWastagePercent, setNewWastagePercent] = useState('0');
  const [newStoneCost, setNewStoneCost] = useState('0');
  const [newMakingPerGm, setNewMakingPerGm] = useState('0');
  const [newMaking, setNewMaking] = useState('0');
  const [newHallmark, setNewHallmark] = useState('0');
  const [newExtraCharge, setNewExtraCharge] = useState('0');
  const [newItemDiscount, setNewItemDiscount] = useState('0');
  const [newRemarks, setNewRemarks] = useState('');
  const [newHuid, setNewHuid] = useState('');
  const [newBarcode, setNewBarcode] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newSize, setNewSize] = useState('');
  const [newPhotoFile, setNewPhotoFile] = useState<File | null>(null);
  const [newPhotoPreview, setNewPhotoPreview] = useState<string | null>(null);
  const [newLocation, setNewLocation] = useState('Main Showcase A-1');
  const [newWarehouseId, setNewWarehouseId] = useState('');
  const [saving, setSaving] = useState(false);

  const getDropdownGroup = (groupKey: string) =>
    (masters?.dropdownOptions || []).filter((opt) => opt.group_key === groupKey && Number(opt.is_active) === 1);
  const ornamentTypeOptions = getDropdownGroup('ornament_type');
  const sizeDropdownOptions = getDropdownGroup('size');
  const activeStatusOptions = (() => {
    const opts = getDropdownGroup('ornament_status').map((o) => o.label);
    return opts.length > 0 ? opts : ORNAMENT_STATUSES;
  })();

  const validateImageFile = (file: File): string | null => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      return 'Only JPG, PNG, or WebP ornament images are supported.';
    }
    if (file.size > 5 * 1024 * 1024) {
      return 'Ornament photo must be 5 MB or smaller.';
    }
    return null;
  };

  const resolveRateForPurity = (purityIdStr: string): number => {
    const pid = Number(purityIdStr);
    const byId = approvedRates.find((r) => Number(r.purity_id) === pid)?.rate_per_gram;
    if (byId && byId > 0) return Number(byId);
    const purityMeta = masters?.purities.find((p) => p.id === pid);
    const purityCode = purityMeta?.code;
    if (purityCode) {
      const byCode = approvedRates.find((r) => r.purity_code === purityCode)?.rate_per_gram;
      if (byCode && byCode > 0) return Number(byCode);
      const isSilver = purityCode.toUpperCase().endsWith('S');
      const baseRate = Number(
        approvedRates.find((r) => r.purity_code === (isSilver ? '999S' : '24K'))?.rate_per_gram || 0
      );
      if (baseRate > 0 && purityMeta?.fineness) {
        return Math.round(baseRate * Number(purityMeta.fineness) * 100) / 100;
      }
    }
    return 0;
  };

  useEffect(() => {
    setApprovedRates([]);
  }, []);

  const openCreateModal = async () => {
    const defMetal = masters?.metals[0] ? String(masters.metals[0].id) : '1';
    const defPurityObj =
      masters?.purities.find((p) => String(p.metal_id) === defMetal && p.code === '22K') ||
      masters?.purities.find((p) => String(p.metal_id) === defMetal);
    const defPurity = defPurityObj ? String(defPurityObj.id) : '2';
    const defRate = resolveRateForPurity(defPurity);
    setNewName('');
    setNewCat('');
    setNewOrnamentType('');
    setNewMetal(defMetal);
    setNewPurity(defPurity);
    setNewQty('1');
    setNewGross('');
    setNewNet('');
    setNewMetalRate(String(defRate));
    setNewMetalRs('0');
    setNewWastagePercent('0');
    setNewStoneCost('0');
    setNewMakingPerGm('0');
    setNewMaking('0');
    setNewHallmark('0');
    setNewExtraCharge('0');
    setNewItemDiscount('0');
    setNewRemarks('');
    setNewHuid('');
    setNewBarcode('');
    setNewSku('');
    setNewSize('');
    if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
    setNewPhotoFile(null);
    setNewPhotoPreview(null);
    setNewWarehouseId('');
    setNewLocation('Main Showcase A-1');
    setCreateOpen(true);
    try {
      const nextInfo = await apiFetch<{
        nextBarcode: string | null;
        usedCount: number;
        remainingCount: number;
        maxCapacity: number;
        exhausted: boolean;
        warning?: string | null;
      }>('/api/ornaments/next-barcode');
      setNextBarcodeMeta(nextInfo);
      if (nextInfo.nextBarcode) {
        setNewBarcode(nextInfo.nextBarcode);
      }
    } catch {
      setNextBarcodeMeta(null);
    }
  };

  const loadOrnaments = async (targetPage = page) => {
    const params = new URLSearchParams({ page: String(targetPage), limit: '15' });
    if (search.trim()) params.set('search', search.trim());
    if (categoryId) params.set('categoryId', categoryId);
    if (metalId) params.set('metalId', metalId);
    if (statusFilter) params.set('status', statusFilter);
    if (selectedBranchId) params.set('branchId', String(selectedBranchId));

    const res = await apiFetch<{
      data: OrnamentRecord[];
      pagination: { page: number; total: number; totalPages: number };
    }>(`/api/ornaments?${params.toString()}`);

    setRows(res.data);
    setTotalCount(res.pagination.total);
    setTotalPages(res.pagination.totalPages);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      loadOrnaments(page).catch((e) => notify('error', 'Failed to load ornaments', e.message));
    }, 150);
    return () => clearTimeout(t);
  }, [page, search, categoryId, metalId, statusFilter, selectedBranchId]);

  const openDetail = async (id: number, autoEdit = false) => {
    try {
      const res = await apiFetch<OrnamentDetailPayload>(`/api/ornaments/${id}`);
      setDetail(res);
      setEditMetaOpen(autoEdit && can('update'));
      setShowAddBom(false);
      const qty = Math.max(1, Number(res.ornament.quantity ?? 1));
      const mRate = Number(res.ornament.metal_rate || res.ornament.current_metal_rate || 0);
      const mAmt = Number(res.ornament.metal_amount || 0) || round2(Number(res.ornament.net_weight || 0) * qty * mRate);
      setMetaForm({
        name: res.ornament.name || '',
        categoryId: String(res.ornament.category_id || ''),
        ornamentType: res.ornament.ornament_type || '',
        metalId: String(res.ornament.metal_id || ''),
        purityId: String(res.ornament.purity_id || ''),
        size: res.ornament.size || '',
        quantity: String(qty),
        grossWeight: String(res.ornament.gross_weight ?? ''),
        netWeight: String(res.ornament.net_weight ?? ''),
        metalRate: String(mRate),
        metalAmount: String(mAmt),
        stoneCost: String(res.ornament.stone_cost ?? 0),
        makingPerGm: String(res.ornament.making_per_gm ?? 0),
        makingCost: String(res.ornament.making_cost ?? 0),
        hallmarkCharge: String(res.ornament.hallmark_charge ?? 0),
        otherCost: String(res.ornament.other_cost ?? 0),
        itemDiscount: String(res.ornament.item_discount ?? 0),
        wastagePercent: String(res.ornament.wastage_percent ?? 0),
        remarks: res.ornament.remarks || '',
        stockLocation: res.ornament.stock_location || '',
        warehouseId: res.ornament.warehouse_id ? String(res.ornament.warehouse_id) : '',
        huid: res.ornament.huid || '',
        barcode: res.ornament.barcode || '',
        sku: res.ornament.sku || '',
        status: res.ornament.status || 'Available',
        sellingPrice: String(res.ornament.selling_price ?? ''),
      });
    } catch (err) {
      notify('error', 'Load Detail Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const openDeleteDialog = async (orn: OrnamentRecord) => {
    setDeleteTarget(orn);
    setDeleteUsage(null);
    setDeleteError('');
    setDeleteLoadingUsage(true);
    try {
      const usage = await apiFetch<{
        ornament: {
          id: number;
          ornamentCode: string;
          name: string;
          barcode: string;
          huid: string | null;
          status: string;
          isArchived: boolean;
        };
        canDelete: boolean;
        isArchived: boolean;
        linkedCount: number;
        links: Array<{ key: string; label: string; count: number }>;
      }>(`/api/ornaments/${orn.id}/usage`);
      setDeleteUsage(usage);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to check linked transaction records.');
    } finally {
      setDeleteLoadingUsage(false);
    }
  };

  const closeDeleteDialog = () => {
    if (deleteBusy || deleteBusyRef.current) return;
    setDeleteTarget(null);
    setDeleteUsage(null);
    setDeleteError('');
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteTarget || deleteBusyRef.current) return;
    deleteBusyRef.current = true;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const res = await apiFetch<{ message?: string }>(`/api/ornaments/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const removedId = deleteTarget.id;
      const removedName = deleteTarget.name;
      setSelectedLabelIds((prev) => prev.filter((id) => id !== removedId));
      if (detail?.ornament.id === removedId) {
        setDetail(null);
      }
      setDeleteTarget(null);
      setDeleteUsage(null);
      notify('success', 'Ornament Deleted', res.message || `${removedName} was permanently deleted.`);
      await loadOrnaments(page);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete ornament.';
      setDeleteError(msg);
      notify('error', 'Delete Failed', msg);
    } finally {
      deleteBusyRef.current = false;
      setDeleteBusy(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!deleteTarget || deleteBusyRef.current) return;
    deleteBusyRef.current = true;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const res = await apiFetch<{ message?: string }>(`/api/ornaments/${deleteTarget.id}/archive`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Archived via Ornament Management safe delete dialog' }),
      });
      const archivedId = deleteTarget.id;
      const archivedName = deleteTarget.name;
      setSelectedLabelIds((prev) => prev.filter((id) => id !== archivedId));
      if (detail?.ornament.id === archivedId) {
        setDetail(null);
      }
      setDeleteTarget(null);
      setDeleteUsage(null);
      notify('success', 'Ornament Archived', res.message || `${archivedName} archived safely. Historical records remain intact.`);
      await loadOrnaments(page);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to archive ornament.';
      setDeleteError(msg);
      notify('error', 'Archive Failed', msg);
    } finally {
      deleteBusyRef.current = false;
      setDeleteBusy(false);
    }
  };

  useEffect(() => {
    if (initialFocusId) {
      openDetail(initialFocusId);
    }
  }, [initialFocusId]);

  useEffect(() => {
    if (initialQrCode) {
      lookupOrnamentByCode(initialQrCode, true).finally(() => {
        onQrHandled?.();
      });
    }
  }, [initialQrCode]);

  const lookupOrnamentByCode = async (code: string, inline = false) => {
    const cleaned = extractLookupCodeFromScan(code);
    if (!cleaned) return;
    if (inline) setBarcodeQuickError('');
    try {
      const res = await apiFetch<OrnamentDetailPayload>(`/api/ornaments/lookup/${encodeURIComponent(cleaned)}`);
      setDetail(res);
      setScanOpen(false);
      setScanCode('');
      if (inline) {
        setBarcodeQuickError('');
        notify(
          res.archivedWarning ? 'info' : 'success',
          res.archivedWarning ? `Archived Ornament Opened` : `QR / ID ${res.ornament.qr_token || res.ornament.barcode || cleaned} Matched`,
          res.archivedWarning || res.ornament.name
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : `No ornament found matching QR code / barcode "${cleaned}"`;
      if (inline) setBarcodeQuickError(msg);
      notify('error', 'QR / Barcode Lookup Failed', msg);
    }
  };

  const handleBarcodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupOrnamentByCode(scanCode);
  };

  const handleQuickBarcodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupOrnamentByCode(barcodeQuickInput, true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!detail || !file) return;
    const errMsg = validateImageFile(file);
    if (errMsg) {
      notify('error', 'Invalid Photo', errMsg);
      return;
    }
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('imageType', imgType);
      fd.append('isPrimary', String(imgPrimary));
      await apiFetch(`/api/ornaments/${detail.ornament.id}/images`, { method: 'POST', body: fd });
      notify('success', 'Photo Uploaded', `Saved as ${imgType}${imgPrimary ? ' (Primary)' : ''}.`);
      setImgPrimary(false);
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Upload Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSetPrimaryImage = async (imageId: number) => {
    if (!detail) return;
    try {
      await apiFetch(`/api/ornaments/${detail.ornament.id}/images/${imageId}/primary`, { method: 'PATCH' });
      notify('success', 'Primary Photo Updated');
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Action Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    if (!detail) return;
    try {
      await apiFetch(`/api/ornaments/${detail.ornament.id}/images/${imageId}`, { method: 'DELETE' });
      notify('success', 'Photo Removed');
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Remove Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const recalcMetaTotals = (next: typeof metaForm, recalcMetalRs = true, recalcMakingFromPerGm = false) => {
    const qty = Math.max(1, Number(next.quantity || 1));
    const nw = Math.max(0, Number(next.netWeight || 0));
    const mr = Math.max(0, Number(next.metalRate || 0));
    const mAmt = recalcMetalRs ? round2(nw * qty * mr) : round2(Math.max(0, Number(next.metalAmount || 0)));
    const mp = Math.max(0, Number(next.makingPerGm || 0));
    const nextMaking = recalcMakingFromPerGm || (recalcMetalRs && mp > 0)
      ? String(round2(nw * qty * mp))
      : next.makingCost;
    const wp = Math.max(0, Number(next.wastagePercent || 0));
    const wstAmt = wp > 0 ? round2((mAmt * wp) / 100) : 0;
    const sp = round2(
      Math.max(
        0,
        mAmt +
          wstAmt +
          Math.max(0, Number(next.stoneCost || 0)) +
          Math.max(0, Number(nextMaking || 0)) +
          Math.max(0, Number(next.hallmarkCharge || 0)) +
          Math.max(0, Number(next.otherCost || 0)) -
          Math.max(0, Number(next.itemDiscount || 0))
      )
    );
    return {
      ...next,
      metalAmount: recalcMetalRs ? String(mAmt) : next.metalAmount,
      makingCost: nextMaking,
      sellingPrice: String(sp),
    };
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const gw = Number(metaForm.grossWeight);
    const nw = Number(metaForm.netWeight);
    const qty = Math.max(1, Math.round(Number(metaForm.quantity || 1)));
    if (!metaForm.name.trim()) {
      notify('error', 'Item Name Required', 'Please enter the item name.');
      return;
    }
    if (!Number.isFinite(gw) || gw <= 0 || !Number.isFinite(nw) || nw <= 0) {
      notify('error', 'Invalid Weight', 'Gross Weight and Net Weight must be greater than 0.');
      return;
    }
    if (nw > gw + 0.001) {
      notify('error', 'Invalid Weight', 'Net Weight cannot exceed Gross Weight.');
      return;
    }
    try {
      await apiFetch(`/api/ornaments/${detail.ornament.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: metaForm.name.trim(),
          categoryId: metaForm.categoryId ? Number(metaForm.categoryId) : undefined,
          ornamentType: metaForm.ornamentType.trim() || null,
          metalId: metaForm.metalId ? Number(metaForm.metalId) : undefined,
          purityId: metaForm.purityId ? Number(metaForm.purityId) : undefined,
          size: metaForm.size.trim() || null,
          quantity: qty,
          grossWeight: gw,
          netWeight: nw,
          metalRate: metaForm.metalRate !== '' ? Number(metaForm.metalRate) : undefined,
          metalAmount: metaForm.metalAmount !== '' ? Number(metaForm.metalAmount) : undefined,
          stoneCost: metaForm.stoneCost !== '' ? Number(metaForm.stoneCost) : 0,
          makingPerGm: metaForm.makingPerGm !== '' ? Number(metaForm.makingPerGm) : 0,
          makingCost: metaForm.makingCost !== '' ? Number(metaForm.makingCost) : 0,
          hallmarkCharge: metaForm.hallmarkCharge !== '' ? Number(metaForm.hallmarkCharge) : 0,
          otherCost: metaForm.otherCost !== '' ? Number(metaForm.otherCost) : 0,
          itemDiscount: metaForm.itemDiscount !== '' ? Number(metaForm.itemDiscount) : 0,
          wastagePercent: metaForm.wastagePercent !== '' ? Number(metaForm.wastagePercent) : 0,
          remarks: metaForm.remarks.trim(),
          stockLocation: metaForm.stockLocation,
          warehouseId: metaForm.warehouseId ? Number(metaForm.warehouseId) : null,
          huid: metaForm.huid ? metaForm.huid.toUpperCase() : null,
          barcode: metaForm.barcode.trim() || null,
          sku: metaForm.sku.trim() ? metaForm.sku.trim().toUpperCase() : null,
          status: metaForm.status || undefined,
          sellingPrice: metaForm.sellingPrice !== '' ? Number(metaForm.sellingPrice) : undefined,
        }),
      });
      notify('success', 'Ornament Details Updated');
      setEditMetaOpen(false);
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleAddBomComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !bomForm.materialName) return;
    try {
      await apiFetch(`/api/ornaments/${detail.ornament.id}/components`, {
        method: 'POST',
        body: JSON.stringify({
          materialType: bomForm.materialType,
          materialName: bomForm.materialName,
          quantity: Number(bomForm.quantity || 1),
          weight: Number(bomForm.weight || 0),
          unit: bomForm.unit,
          rate: Number(bomForm.rate || 0),
          amount: bomForm.amount !== '' ? Number(bomForm.amount) : undefined,
          notes: bomForm.notes,
        }),
      });
      notify('success', 'BOM Component Added', 'Cost & provenance timeline updated.');
      setShowAddBom(false);
      setBomForm({ materialType: 'Stone', materialName: '', quantity: '1', weight: '', unit: 'ct', rate: '', amount: '', notes: '' });
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Add BOM Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!detail) return;
    try {
      await apiFetch(`/api/ornaments/${detail.ornament.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, notes: `Updated via Ornament Master` }),
      });
      notify('success', 'Status Updated', `${detail.ornament.ornament_code} → ${newStatus}`);
      await openDetail(detail.ornament.id);
      await loadOrnaments(page);
    } catch (err) {
      notify('error', 'Status Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const qty = Math.max(1, Math.round(Number(newQty || 1)));
    const gw = Number(newGross);
    const nw = Number(newNet || newGross);
    const mRate = Number(newMetalRate || 0);
    const mAmt = newMetalRs.trim() !== '' && Number.isFinite(Number(newMetalRs))
      ? round2(Number(newMetalRs))
      : round2(nw * qty * mRate);
    const wp = round2(Number(newWastagePercent || 0));
    const sc = round2(Number(newStoneCost || 0));
    const mp = round2(Number(newMakingPerGm || 0));
    const mc = round2(Number(newMaking || 0));
    const hc = round2(Number(newHallmark || 0));
    const ec = round2(Number(newExtraCharge || 0));
    const disc = round2(Number(newItemDiscount || 0));

    if (!trimmedName || !newCat || !newMetal || !newPurity) {
      notify('error', 'Required Fields Missing', 'Item Name, Category, Metal Type, and Purity are required.');
      return;
    }
    if (!Number.isFinite(gw) || gw <= 0 || !Number.isFinite(nw) || nw <= 0) {
      notify('error', 'Invalid Weight', 'Gross Weight and Net Weight must be greater than 0.');
      return;
    }
    if (nw > gw + 0.001) {
      notify('error', 'Invalid Weight', 'Net Weight cannot exceed Gross Weight.');
      return;
    }
    if ([mRate, mAmt, wp, sc, mc, hc, ec, disc].some((v) => !Number.isFinite(v) || v < 0)) {
      notify('error', 'Invalid Amounts', 'Metal rate, wastage %, charges, and discount must be non-negative numbers.');
      return;
    }

    const wastageAmt = wp > 0 ? round2((mAmt * wp) / 100) : 0;
    const computedSelling = round2(Math.max(0, mAmt + wastageAmt + sc + mc + hc + ec - disc));

    setSaving(true);
    try {
      const created = await apiFetch<OrnamentRecord>('/api/ornaments', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmedName,
          categoryId: Number(newCat),
          ornamentType: newOrnamentType.trim() || null,
          metalId: Number(newMetal),
          purityId: Number(newPurity),
          size: newSize.trim() || null,
          quantity: qty,
          grossWeight: gw,
          netWeight: nw,
          metalRate: mRate,
          metalAmount: mAmt,
          stoneCost: sc,
          makingPerGm: mp,
          makingCost: mc,
          hallmarkCharge: hc,
          otherCost: ec,
          itemDiscount: disc,
          wastagePercent: wp,
          remarks: newRemarks.trim() || null,
          sellingPrice: computedSelling,
          huid: newHuid.trim() ? newHuid.trim().toUpperCase() : null,
          barcode: newBarcode.trim() || null,
          sku: newSku.trim() ? newSku.trim().toUpperCase() : null,
          hasPendingUpload: Boolean(newPhotoFile),
          branchId: selectedBranchId || 1,
          warehouseId: newWarehouseId ? Number(newWarehouseId) : undefined,
          stockLocation: newLocation.trim() || 'Main Showcase A-1',
        }),
      });
      if (newPhotoFile) {
        try {
          const fd = new FormData();
          fd.append('image', newPhotoFile);
          fd.append('imageType', 'Front');
          fd.append('isPrimary', 'true');
          await apiFetch(`/api/ornaments/${created.id}/images`, { method: 'POST', body: fd });
        } catch (uploadErr) {
          notify(
            'info',
            'Ornament Tagged (Photo Retry Needed)',
            uploadErr instanceof Error ? uploadErr.message : 'Photo upload failed; you can upload inside the ornament detail view.'
          );
        }
      }
      if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
      setNewPhotoFile(null);
      setNewPhotoPreview(null);
      notify('success', 'Ornament Tagged', `${created.ornament_code} added to inventory & BOM.`);
      setCreateOpen(false);
      await loadOrnaments(1);
      await openDetail(created.id);
    } catch (err) {
      notify('error', 'Create Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleVisualSearch = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      const res = await apiFetch<{ matches: OrnamentRecord[]; note: string }>('/api/ornaments/visual-search', {
        method: 'POST',
        body: fd,
      });
      setVisualMatches(res.matches);
      setVisualNote(res.note);
    } catch (err) {
      notify('error', 'Visual Search Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const branchWarehouses = masters?.warehouses.filter((w) => !selectedBranchId || w.branch_id === selectedBranchId) || [];

  const buildOrnamentsReport = (): PrintableReportPayload => {
    const activeFilters = [
      search ? `Search: ${search}` : '',
      categoryId ? `Category: ${masters?.categories.find((c) => String(c.id) === categoryId)?.name || categoryId}` : '',
      metalId ? `Metal: ${masters?.metals.find((m) => String(m.id) === metalId)?.name || metalId}` : '',
      statusFilter ? `Status: ${statusFilter}` : '',
    ].filter(Boolean).join(' · ') || 'All Ornaments (Current Page)';
    const sumGross = rows.reduce((s, r) => s + Number(r.gross_weight || 0), 0);
    const sumNet = rows.reduce((s, r) => s + Number(r.net_weight || 0), 0);
    const sumPrice = rows.reduce((s, r) => s + Number(r.selling_price || 0), 0);

    return {
      company: masters?.company,
      title: 'Ornament Catalog & Stock Register',
      subtitle: `Page ${page} of ${totalPages} (${totalCount} total items)`,
      branchLabel: selectedBranchId ? masters?.branches.find((b) => b.id === selectedBranchId)?.name : 'All Branches',
      filtersSummary: activeFilters,
      orientation: 'landscape',
      filename: 'Ornament_Catalog',
      kpis: [
        { label: 'Rows Shown', value: String(rows.length) },
        { label: 'Total Catalog', value: String(totalCount) },
        { label: 'Gross Wt (Page)', value: formatGm(sumGross) },
        { label: 'Selling Value (Page)', value: formatINR(sumPrice) },
      ],
      columns: [
        { key: 'name', header: 'Item Name', widthWeight: 1.8 },
        { key: 'category_name', header: 'Category', widthWeight: 1.0 },
        { key: 'size', header: 'Size', widthWeight: 0.65, pdfFormat: (v) => String(v || '—'), excelFormat: (v) => String(v || '') },
        { key: 'metal_name', header: 'Metal Type', widthWeight: 0.7 },
        { key: 'purity_code', header: 'Purity', widthWeight: 0.6 },
        { key: 'quantity', header: 'Qty', align: 'right', widthWeight: 0.45, pdfFormat: (v) => String(v ?? 1), excelFormat: (v) => Number(v ?? 1) },
        { key: 'gross_weight', header: 'Gross Wt', align: 'right', widthWeight: 0.75, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
        { key: 'net_weight', header: 'Net Wt', align: 'right', widthWeight: 0.75, pdfFormat: (v) => Number(v || 0).toFixed(3), excelFormat: (v) => Number(v || 0) },
        { key: 'metal_rate', header: 'Metal Rate', align: 'right', widthWeight: 0.85, pdfFormat: (v, r) => formatINRDecimal(Number(v || r.current_metal_rate || 0)), excelFormat: (v, r) => Number(v || r.current_metal_rate || 0) },
        { key: 'metal_amount', header: 'Metal Rs.', align: 'right', widthWeight: 0.95, pdfFormat: (v, r) => formatINRDecimal(Number(v || round2(Number(r.net_weight || 0) * Number(r.quantity || 1) * Number(r.metal_rate || r.current_metal_rate || 0)))), excelFormat: (v, r) => Number(v || round2(Number(r.net_weight || 0) * Number(r.quantity || 1) * Number(r.metal_rate || r.current_metal_rate || 0))) },
        { key: 'stone_cost', header: 'Stone Chg', align: 'right', widthWeight: 0.75, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'making_per_gm', header: 'Making/g', align: 'right', widthWeight: 0.7, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'making_cost', header: 'Making Chg', align: 'right', widthWeight: 0.8, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'hallmark_charge', header: 'Hallmark', align: 'right', widthWeight: 0.7, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'other_cost', header: 'Extra Chg', align: 'right', widthWeight: 0.7, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'item_discount', header: 'Item Disc', align: 'right', widthWeight: 0.7, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'selling_price', header: 'Selling Price', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'remarks', header: 'Remarks', widthWeight: 1.0, pdfFormat: (v) => String(v || '—'), excelFormat: (v) => String(v || '') },
      ],
      rows,
      totalsRow: {
        name: `TOTAL (${rows.length} Ornaments)`,
        quantity: String(rows.reduce((s, r) => s + Number(r.quantity ?? 1), 0)),
        gross_weight: sumGross.toFixed(3),
        net_weight: sumNet.toFixed(3),
        selling_price: formatINRDecimal(sumPrice),
      },
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Ornament Master &amp; BOM
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            {totalCount} catalogued ornaments · HUID verification, multi-image gallery, QR tagging, and timeline provenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportToolbar
            compact
            onPrint={() => setReportPreview(buildOrnamentsReport())}
            onPdf={() => {
              const rep = buildOrnamentsReport();
              downloadReportPdf({
                ...rep,
                columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, widthWeight: c.widthWeight, format: c.pdfFormat })),
              });
            }}
            onExcel={() => {
              const rep = buildOrnamentsReport();
              downloadReportExcel(rep.filename, [
                {
                  name: 'Ornaments',
                  title: `${masters?.company?.legal_name || masters?.company?.name || 'Bansi Jewellers'} — ${rep.title}`,
                  subtitle: rep.filtersSummary,
                  columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat })),
                  rows: rep.rows,
                  totalsRow: rep.totalsRow,
                },
              ]);
            }}
            onCsv={() => {
              const rep = buildOrnamentsReport();
              downloadCsv(
                rep.filename,
                rep.columns.map((c) => c.header),
                rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : r[c.key] ?? '')))
              );
            }}
          />
          {selectedLabelIds.length > 0 && (
            <button
              type="button"
              onClick={() => setBatchTagModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#9E752E] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print {selectedLabelIds.length} Label{selectedLabelIds.length === 1 ? '' : 's'}
            </button>
          )}
          <button
            onClick={() => setScanOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2 text-xs font-semibold hover:border-[#B68938] cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5 text-[#B68938]" />
            Scan QR / Barcode / HUID
          </button>
          <button
            onClick={() => setVisualOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2 text-xs font-semibold hover:border-[#B68938] cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-[#B68938]" />
            Visual Design Search
          </button>
          {can('create') && (
            <button
              onClick={openCreateModal}
              className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold hover:bg-[#232732] dark:hover:bg-[#E8C882] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tag New Ornament
            </button>
          )}
        </div>
      </div>

      {/* Filters & 3-Digit Barcode Search Toolbar */}
      <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-3">
        <form onSubmit={handleQuickBarcodeLookup} className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#EFEAE0] dark:border-[#252A36]">
          <div className="relative flex-1 min-w-[230px]">
            <QrCode className="w-3.5 h-3.5 text-[#B68938] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={barcodeQuickInput}
              onChange={(e) => {
                setBarcodeQuickInput(e.target.value);
                if (barcodeQuickError) setBarcodeQuickError('');
              }}
              placeholder="Scan QR Code (JF-...), 3-digit ID (e.g. 001), or HUID..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#B68938]/50 bg-[#FAF8F4] dark:bg-[#1C2029] text-xs font-mono focus:border-[#B68938] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            Find by QR / ID
          </button>
          <button
            type="button"
            onClick={() => setCameraTarget('lookup')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#B68938] px-3 py-2 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" /> Scan
          </button>
          {barcodeQuickError && (
            <span className="text-xs font-semibold text-red-700 dark:text-red-400">
              {barcodeQuickError}
            </span>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#686259] dark:text-[#A39B8F] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by code, name, barcode, HUID, SKU..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-xs focus:border-[#B68938] focus:outline-none"
          />
        </div>

        <select
          value={categoryId}
          onChange={(e) => {
            setPage(1);
            setCategoryId(e.target.value);
          }}
          className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
        >
          <option value="">All Categories</option>
          {masters?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={metalId}
          onChange={(e) => {
            setPage(1);
            setMetalId(e.target.value);
          }}
          className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
        >
          <option value="">All Metals</option>
          {masters?.metals.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          {activeStatusOptions.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        {(search || categoryId || metalId || statusFilter) && (
          <button
            onClick={() => {
              setSearch('');
              setCategoryId('');
              setMetalId('');
              setStatusFilter('');
              setPage(1);
            }}
            className="flex items-center gap-1 text-xs font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline px-2 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
        </div>
      </div>

      {/* Ornaments Table */}
      <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
              <tr>
                <th className="w-9 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    aria-label="Select all ornaments for label printing"
                    checked={rows.length > 0 && rows.every((r) => selectedLabelIds.includes(r.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedLabelIds((prev) => Array.from(new Set([...prev, ...rows.map((r) => r.id)])));
                      } else {
                        const pageIds = new Set(rows.map((r) => r.id));
                        setSelectedLabelIds((prev) => prev.filter((id) => !pageIds.has(id)));
                      }
                    }}
                    className="accent-[#B68938] cursor-pointer"
                  />
                </th>
                <th className="text-left px-4 py-3 font-semibold">Ornament</th>
                <th className="text-left px-3 py-3 font-semibold">Metal / Purity</th>
                <th className="text-right px-3 py-3 font-semibold">Qty</th>
                <th className="text-left px-3 py-3 font-semibold">HUID / Barcode</th>
                <th className="text-right px-3 py-3 font-semibold">Gross / Net Wt</th>
                <th className="text-right px-3 py-3 font-semibold">Metal Rate / Rs.</th>
                <th className="text-right px-3 py-3 font-semibold">Charges / Disc</th>
                <th className="text-right px-3 py-3 font-semibold">Selling Price</th>
                <th className="text-left px-4 py-3 font-semibold">Branch & Status</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[#686259] dark:text-[#A39B8F]">
                    No records found. Add your first record.
                  </td>
                </tr>
              ) : (
                rows.map((o) => {
                  const qty = Math.max(1, Number(o.quantity ?? 1));
                  const mRate = Number(o.metal_rate || o.current_metal_rate || 0);
                  const mAmt = Number(o.metal_amount || 0) || round2(Number(o.net_weight || 0) * qty * mRate);
                  const totalCharges = Number(o.stone_cost || 0) + Number(o.making_cost || 0) + Number(o.hallmark_charge || 0) + Number(o.other_cost || 0);
                  const disc = Number(o.item_discount || 0);
                  const isChecked = selectedLabelIds.includes(o.id);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => openDetail(o.id)}
                      className="hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] cursor-pointer transition-colors"
                    >
                      <td
                        className="px-3 py-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Select ${o.name} for label printing`}
                          onChange={(e) => {
                            setSelectedLabelIds((prev) =>
                              e.target.checked
                                ? Array.from(new Set([...prev, o.id]))
                                : prev.filter((id) => id !== o.id)
                            );
                          }}
                          className="accent-[#B68938] cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {o.primary_image ? (
                            <img
                              src={o.primary_image}
                              alt={o.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-md object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6] truncate">{o.name}</p>
                            <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                              {o.ornament_code} · {o.category_name}
                              {o.size ? ` · Size ${o.size}` : ''}
                            </p>
                            {o.remarks && (
                              <p className="text-[10px] italic text-[#8F6824] dark:text-[#E8C882] truncate max-w-[220px]" title={o.remarks}>
                                {o.remarks}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div>{o.metal_name} · {o.purity_code}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{qty}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#686259] dark:text-[#A39B8F] whitespace-nowrap">
                        <div>HUID: {o.huid || 'Pending'}</div>
                        <div>{o.barcode}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div>{formatGm(o.gross_weight)}</div>
                        <div className="text-[#686259] dark:text-[#A39B8F]">Net {formatGm(o.net_weight)}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[11px] text-[#8F6824] dark:text-[#E8C882]">{mRate > 0 ? `${formatINRDecimal(mRate)}/g` : '—'}</div>
                        <div className="text-[11px]">{mAmt > 0 ? formatINR(mAmt) : '—'}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[11px]">+{formatINR(totalCharges)}</div>
                        <div className="text-[10px] text-[#686259] dark:text-[#A39B8F]">
                          Mk {formatINR(Number(o.making_cost || 0))}
                          {Number(o.making_per_gm || 0) > 0 ? ` (${formatINRDecimal(Number(o.making_per_gm))}/g)` : ''}
                          {' · '}Stn {formatINR(Number(o.stone_cost || 0))}
                          {Number(o.hallmark_charge || 0) > 0 ? ` · HM ${formatINR(Number(o.hallmark_charge))}` : ''}
                          {Number(o.other_cost || 0) > 0 ? ` · Ext ${formatINR(Number(o.other_cost))}` : ''}
                        </div>
                        {disc > 0 && (
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400">Disc -{formatINR(disc)}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {formatINR(o.selling_price)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-[#1C1917] dark:text-[#F3EFE6]">{o.branch_name}</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            o.status === 'Available'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : o.status === 'Sold' || o.status === 'Archived'
                              ? 'text-[#686259] dark:text-[#A39B8F]'
                              : o.status === 'Damaged' || o.status === 'Lost' || o.status === 'Scrap'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {o.status}
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(o.id, false)}
                            title="View Ornament Details"
                            aria-label={`View ${o.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1 text-[11px] font-medium text-[#1C1917] dark:text-[#F3EFE6] hover:border-[#B68938] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          {can('update') && (
                            <button
                              type="button"
                              onClick={() => openDetail(o.id, true)}
                              title="Edit Ornament Specs"
                              aria-label={`Edit ${o.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1 text-[11px] font-medium text-[#8F6824] dark:text-[#E8C882] hover:border-[#B68938] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          {can('delete') && (
                            <button
                              type="button"
                              onClick={() => openDeleteDialog(o)}
                              title="Delete or Archive Ornament"
                              aria-label={`Delete ${o.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-700 bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-red-700 active:bg-red-800 dark:border-red-500 dark:bg-red-600 dark:hover:bg-red-500 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-white" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server-side Pagination */}
        <div className="px-4 py-3 border-t border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between text-xs text-[#686259] dark:text-[#A39B8F]">
          <span>
            Page {page} of {totalPages} ({totalCount} total items)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Ornament Detail Modal / Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/55 flex justify-end">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] w-full max-w-3xl h-full overflow-y-auto p-6 sm:p-8 shadow-2xl space-y-6 border-l border-[#E6E0D4] dark:border-[#282C38]">
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E0D4] dark:border-[#282C38] pb-4">
              <div>
                <p className="text-xs text-[#8F6824] dark:text-[#E8C882] font-semibold">
                  {detail.ornament.ornament_code} · {detail.ornament.sku} · {detail.ornament.status}
                </p>
                <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-0.5">
                  {detail.ornament.name}
                </h2>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {can('update') && (
                  <button
                    onClick={() => setEditMetaOpen((v) => !v)}
                    className="no-print flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 text-xs font-medium hover:border-[#B68938] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Specs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTagPreviewMode('jewellery-tag')}
                  className="no-print flex items-center gap-1.5 rounded-lg bg-[#B68938] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#9E752E] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Jewellery Label
                </button>
                <button
                  type="button"
                  disabled={!hasVerifiedHuid(detail.ornament)}
                  title={
                    hasVerifiedHuid(detail.ornament)
                      ? 'Print BIS HUID Label'
                      : 'Enter and save a verified BIS HUID first'
                  }
                  onClick={() => setTagPreviewMode('huid')}
                  className="no-print flex items-center gap-1.5 rounded-lg border border-[#B68938]/50 bg-[#F5EFE2]/60 dark:bg-[#C99E4C]/15 text-[#8F6824] dark:text-[#E8C882] px-2.5 py-1.5 text-xs font-semibold hover:border-[#B68938] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Print HUID Label
                </button>
                <button
                  type="button"
                  onClick={() => setTagPreviewMode('barcode')}
                  className="no-print flex items-center gap-1.5 rounded-lg border border-[#B68938]/50 bg-[#F5EFE2]/60 dark:bg-[#C99E4C]/15 text-[#8F6824] dark:text-[#E8C882] px-2.5 py-1.5 text-xs font-semibold hover:border-[#B68938] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Barcode Label
                </button>
                <button
                  type="button"
                  disabled={!hasVerifiedHuid(detail.ornament)}
                  title={
                    hasVerifiedHuid(detail.ornament)
                      ? 'Print Combined HUID + Barcode Label'
                      : 'Enter and save a verified BIS HUID first'
                  }
                  onClick={() => setTagPreviewMode('both')}
                  className="no-print flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Both Labels
                </button>
                {can('delete') && (
                  <button
                    type="button"
                    onClick={() => openDeleteDialog(detail.ornament)}
                    className="no-print flex items-center gap-1.5 rounded-lg border border-red-700 bg-red-600 text-white px-3 py-1.5 text-xs font-semibold shadow-xs hover:bg-red-700 active:bg-red-800 dark:border-red-500 dark:bg-red-600 dark:hover:bg-red-500 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-white" />
                    Delete / Archive
                  </button>
                )}
                <button
                  onClick={() => setDetail(null)}
                  className="no-print p-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {editMetaOpen && (
              <form
                onSubmit={handleSaveMeta}
                className="no-print rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
              >
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    value={metaForm.name}
                    onChange={(e) => setMetaForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    required
                    value={metaForm.categoryId}
                    onChange={(e) => setMetaForm((p) => ({ ...p, categoryId: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  >
                    {masters?.categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Ornament Type</label>
                  <input
                    type="text"
                    list="jf-ornament-type-list"
                    value={metaForm.ornamentType}
                    onChange={(e) => setMetaForm((p) => ({ ...p, ornamentType: e.target.value }))}
                    placeholder="e.g. Ring / Chain / Bangle"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metal Type *</label>
                  <select
                    value={metaForm.metalId}
                    onChange={(e) => {
                      const nextMetal = e.target.value;
                      const firstPurity = masters?.purities.find((pr) => String(pr.metal_id) === nextMetal);
                      const nextPurity = firstPurity ? String(firstPurity.id) : metaForm.purityId;
                      const nextRate = String(resolveRateForPurity(nextPurity));
                      setMetaForm((p) => recalcMetaTotals({ ...p, metalId: nextMetal, purityId: nextPurity, metalRate: nextRate }, true));
                    }}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  >
                    {masters?.metals.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Purity *</label>
                  <select
                    value={metaForm.purityId}
                    onChange={(e) => {
                      const nextPurity = e.target.value;
                      const nextRate = String(resolveRateForPurity(nextPurity));
                      setMetaForm((p) => recalcMetaTotals({ ...p, purityId: nextPurity, metalRate: nextRate }, true));
                    }}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  >
                    {masters?.purities
                      .filter((pr) => !metaForm.metalId || String(pr.metal_id) === metaForm.metalId)
                      .map((pr) => (
                        <option key={pr.id} value={pr.id}>{pr.code}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={metaForm.quantity}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, quantity: e.target.value }, true))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Gross Weight (g) *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={metaForm.grossWeight}
                    onChange={(e) => setMetaForm((p) => ({ ...p, grossWeight: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Net Weight (g) *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={metaForm.netWeight}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, netWeight: e.target.value }, true))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metal Rate (₹/g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={metaForm.metalRate}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, metalRate: e.target.value }, true))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metal Rs. (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.metalAmount}
                    onChange={(e) => {
                      const val = e.target.value;
                      const denom = Number(metaForm.netWeight || 0) * Math.max(1, Number(metaForm.quantity || 1));
                      const nextRate = denom > 0 && val !== '' ? String(round2(Number(val) / denom)) : metaForm.metalRate;
                      setMetaForm((p) => recalcMetaTotals({ ...p, metalAmount: val, metalRate: nextRate }, false));
                    }}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stone Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.stoneCost}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, stoneCost: e.target.value }, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Making Charge per Gram (₹/g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.makingPerGm}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, makingPerGm: e.target.value }, false, true))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Total Making Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.makingCost}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, makingCost: e.target.value, makingPerGm: '0' }, false, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                  {Number(metaForm.makingPerGm || 0) > 0 && (
                    <p className="text-[10px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {Number(metaForm.netWeight || 0)}g × {Math.max(1, Number(metaForm.quantity || 1))} × ₹{Number(metaForm.makingPerGm || 0)}/g
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">Hallmark Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.hallmarkCharge}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, hallmarkCharge: e.target.value }, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Extra Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.otherCost}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, otherCost: e.target.value }, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Item Discount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.itemDiscount}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, itemDiscount: e.target.value }, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Selling Price (₹, Taxable)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metaForm.sellingPrice}
                    onChange={(e) => setMetaForm((p) => ({ ...p, sellingPrice: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">BIS HUID (6-char)</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={metaForm.huid}
                    onChange={(e) => setMetaForm((p) => ({ ...p, huid: e.target.value.toUpperCase() }))}
                    placeholder="e.g. A7K29P"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vault / Warehouse</label>
                  <select
                    value={metaForm.warehouseId}
                    onChange={(e) => setMetaForm((p) => ({ ...p, warehouseId: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  >
                    <option value="">Default Branch Vault</option>
                    {masters?.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.branch_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Showcase / Rack Location</label>
                  <input
                    type="text"
                    value={metaForm.stockLocation}
                    onChange={(e) => setMetaForm((p) => ({ ...p, stockLocation: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Wastage (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={metaForm.wastagePercent}
                    onChange={(e) => setMetaForm((p) => recalcMetaTotals({ ...p, wastagePercent: e.target.value }, false))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-semibold mb-1">3-Digit Barcode</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={metaForm.barcode}
                    onChange={(e) => setMetaForm((p) => ({ ...p, barcode: e.target.value }))}
                    placeholder="e.g. 001"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-semibold mb-1">SKU</label>
                  <input
                    type="text"
                    value={metaForm.sku}
                    onChange={(e) => setMetaForm((p) => ({ ...p, sku: e.target.value.toUpperCase() }))}
                    placeholder="JF-22K-001"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={metaForm.status}
                    onChange={(e) => setMetaForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  >
                    {activeStatusOptions.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-semibold mb-1">Size</label>
                  <input
                    type="text"
                    list="jf-size-options-list"
                    value={metaForm.size}
                    onChange={(e) => setMetaForm((p) => ({ ...p, size: e.target.value }))}
                    placeholder="Enter actual size (leave blank if N/A)"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Remarks</label>
                  <textarea
                    rows={2}
                    value={metaForm.remarks}
                    onChange={(e) => setMetaForm((p) => ({ ...p, remarks: e.target.value }))}
                    placeholder="Design notes, stone specs, order remarks..."
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditMetaOpen(false)}
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-1.5 font-semibold cursor-pointer"
                  >
                    Save Updates
                  </button>
                </div>
              </form>
            )}

            {/* Gallery + QR Tag */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
              <div className="sm:col-span-8 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {detail.images.map((img) => (
                    <div key={img.id} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden bg-[#FAF8F4] dark:bg-[#1C2029]">
                      <img
                        src={img.file_path}
                        alt={img.image_type}
                        referrerPolicy="no-referrer"
                        className="w-full h-40 object-cover"
                      />
                      <div className="px-2.5 py-1.5 text-[11px] text-[#686259] dark:text-[#A39B8F] flex items-center justify-between gap-2">
                        <span className="truncate">{img.image_type}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {img.is_primary === 1 ? (
                            <span className="text-[#8F6824] dark:text-[#E8C882] font-semibold">Primary</span>
                          ) : (
                            can('update') && (
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryImage(img.id)}
                                title="Set as primary ornament photo"
                                className="no-print inline-flex items-center gap-0.5 text-[10px] font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                              >
                                <Star className="w-3 h-3" /> Set Primary
                              </button>
                            )
                          )}
                          {can('update') && detail.images.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteImage(img.id)}
                              title="Remove photo"
                              className="no-print text-red-600 dark:text-red-400 hover:opacity-80 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {can('update') && (
                  <div className="no-print flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={imgType}
                      onChange={(e) => setImgType(e.target.value)}
                      className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 text-xs"
                    >
                      {IMAGE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1.5 text-xs text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={imgPrimary}
                        onChange={(e) => setImgPrimary(e.target.checked)}
                        className="accent-[#B68938]"
                      />
                      Primary
                    </label>
                    <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#B68938] px-3.5 py-1.5 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] cursor-pointer hover:bg-[#F5EFE2]/50 dark:hover:bg-[#1C2029]">
                      <ImagePlus className="w-4 h-4" />
                      <span>{uploadingImg ? 'Uploading...' : `Upload ${imgType} Photo (JPG/PNG/WebP ≤5MB)`}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageUpload} className="hidden" />
                    </label>
                  </div>
                )}
              </div>

              <div className="sm:col-span-4 rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-4 flex flex-col items-center text-center justify-between gap-2">
                <img src={detail.qrDataUrl} alt="Ornament QR Code" className="w-32 h-32 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white p-1" />
                <div className="space-y-1 text-xs w-full">
                  <p className="font-mono font-bold text-[#1F6FA8] text-[11px] break-all">
                    {detail.ornament.qr_token || detail.qrToken || detail.ornament.barcode}
                  </p>
                  <p className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                    ID: {detail.ornament.barcode} · HUID: {detail.ornament.huid || 'Pending Assay'}
                  </p>
                  <p className="font-mono font-bold text-base text-[#1C1917] dark:text-[#F3EFE6] pt-0.5">
                    {formatINR(detail.ornament.selling_price)}
                  </p>
                  {(detail.ornament.qr_token || detail.qrToken) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const tok = String(detail.ornament.qr_token || detail.qrToken || '').trim();
                        const link = `${window.location.origin}/?qr=${encodeURIComponent(tok)}`;
                        try {
                          await navigator.clipboard.writeText(link);
                          notify('success', 'QR Link Copied', `Mobile / ERP lookup link copied for ${tok}.`);
                        } catch {
                          notify('info', 'QR Identifier', tok);
                        }
                      }}
                      className="no-print mt-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#1F6FA8]/40 bg-white dark:bg-[#151820] px-2.5 py-1 text-[10px] font-semibold text-[#1F6FA8] hover:bg-[#EEF5FB] dark:hover:bg-[#1E2430] cursor-pointer"
                    >
                      <QrCode className="w-3 h-3" /> Copy QR Link
                    </button>
                  )}
                </div>
              </div>
            </div>

            {detail.archivedWarning && (
              <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{detail.archivedWarning}</span>
              </div>
            )}

            {/* All 15 Ornament & Billing Specifications */}
            {(() => {
              const o = detail.ornament;
              const qty = Math.max(1, Number(o.quantity ?? 1));
              const mRate = Number(o.metal_rate || o.current_metal_rate || 0);
              const mAmt = Number(o.metal_amount || 0) || round2(Number(o.net_weight || 0) * qty * mRate);
              return (
                <div className="rounded-xl border border-[#E6E0D4] dark:border-[#282C38] p-4 text-xs space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Category / Type</span>
                      <p className="font-semibold mt-0.5">
                        {o.category_name}{o.ornament_type ? ` (${o.ornament_type})` : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Metal / Purity</span>
                      <p className="font-semibold mt-0.5">{o.metal_name} · {o.purity_code}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Quantity / Size</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">
                        {qty}
                        {o.size ? ` · Size ${o.size}` : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Location</span>
                      <p className="font-semibold mt-0.5">{o.stock_location}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Gross Weight</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatGm(o.gross_weight)}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Net Weight</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatGm(o.net_weight)}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Metal Rate</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums text-[#8F6824] dark:text-[#E8C882]">
                        {formatINRDecimal(mRate)}/g
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Metal Rs.</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatINRDecimal(mAmt)}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Stone Charge</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatINRDecimal(Number(o.stone_cost || 0))}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Making Charge per Gram</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">
                        {Number(o.making_per_gm || 0) > 0 ? `${formatINRDecimal(Number(o.making_per_gm))}/g` : '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Total Making Charge</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatINRDecimal(Number(o.making_cost || 0))}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Hallmark Charge</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatINRDecimal(Number(o.hallmark_charge || 0))}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Extra Charge</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatINRDecimal(Number(o.other_cost || 0))}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Item Discount</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums text-emerald-700 dark:text-emerald-400">
                        {Number(o.item_discount || 0) > 0 ? `-${formatINRDecimal(Number(o.item_discount))}` : '₹0.00'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Wastage (%)</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">
                        {Number(o.wastage_percent || 0).toFixed(1)}%
                        {Number(o.wastage_percent || 0) > 0 && mAmt > 0 ? ` (${formatINRDecimal(round2((mAmt * Number(o.wastage_percent)) / 100))})` : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Fine Weight</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums">{formatGm(o.fine_weight)}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Selling Price (Pre-GST)</span>
                      <p className="font-mono font-bold mt-0.5 tabular-nums">{formatINRDecimal(o.selling_price)}</p>
                    </div>
                    <div>
                      <span className="text-[#686259] dark:text-[#A39B8F]">Est. Incl. 3% GST</span>
                      <p className="font-mono font-semibold mt-0.5 tabular-nums text-[#8F6824] dark:text-[#E8C882]">
                        {formatINRDecimal(round2(Number(o.selling_price || 0) * 1.03))}
                      </p>
                    </div>
                  </div>
                  {o.remarks && (
                    <div className="pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
                      <span className="text-[#686259] dark:text-[#A39B8F]">Remarks: </span>
                      <span className="font-medium text-[#1C1917] dark:text-[#F3EFE6]">{o.remarks}</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Bill of Materials (BOM) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
                  Bill of Materials (BOM) · Total Cost {formatINR(detail.ornament.total_cost)}
                </h3>
                {can('update') && (
                  <button
                    type="button"
                    onClick={() => setShowAddBom((v) => !v)}
                    className="no-print text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add BOM Component
                  </button>
                )}
              </div>

              <div className="mb-3 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-2.5 flex items-center gap-3 text-xs">
                {detail.images?.[0]?.file_path || detail.ornament.primary_image ? (
                  <img
                    src={detail.images?.[0]?.file_path || detail.ornament.primary_image || undefined}
                    alt={detail.ornament.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-md object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] shrink-0" aria-label="No image uploaded" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6] truncate">
                    {detail.ornament.ornament_code} · {detail.ornament.name}
                  </p>
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] font-mono tabular-nums">
                    {detail.ornament.metal_name} {detail.ornament.purity_code} · Net {formatGm(detail.ornament.net_weight)}
                    {Number(detail.ornament.wastage_percent || 0) > 0 ? ` · Wastage ${Number(detail.ornament.wastage_percent).toFixed(1)}%` : ''}
                    {detail.ornament.huid ? ` · HUID ${detail.ornament.huid}` : ''}
                  </p>
                </div>
              </div>

              {showAddBom && (
                <form
                  onSubmit={handleAddBomComponent}
                  className="no-print rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3 mb-3 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs"
                >
                  <select
                    value={bomForm.materialType}
                    onChange={(e) => setBomForm((p) => ({ ...p, materialType: e.target.value }))}
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5"
                  >
                    <option value="Metal">Metal</option>
                    <option value="Stone">Stone</option>
                    <option value="Labour">Labour</option>
                    <option value="Other">Other</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={bomForm.materialName}
                    onChange={(e) => setBomForm((p) => ({ ...p, materialName: e.target.value }))}
                    placeholder="Material Name *"
                    className="sm:col-span-2 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.001"
                    value={bomForm.weight}
                    onChange={(e) => setBomForm((p) => ({ ...p, weight: e.target.value }))}
                    placeholder="Wt / Qty"
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    value={bomForm.rate}
                    onChange={(e) => setBomForm((p) => ({ ...p, rate: e.target.value }))}
                    placeholder="Rate ₹"
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 font-semibold cursor-pointer"
                  >
                    Add Row
                  </button>
                </form>
              )}

              <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-left px-3 py-2">Component</th>
                      <th className="text-right px-3 py-2">Qty / Wt</th>
                      <th className="text-right px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {detail.components.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2 font-medium">{c.material_type}</td>
                        <td className="px-3 py-2">
                          <div>{c.material_name}</div>
                          {c.notes && <div className="text-[11px] text-[#686259] dark:text-[#A39B8F]">{c.notes}</div>}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {c.weight} {c.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {formatINR(c.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Lifecycle Status Actions */}
            {can('update') && (
              <div className="no-print flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-[#686259] dark:text-[#A39B8F] mr-1">Transition Status:</span>
                {activeStatusOptions.map((st) => (
                  <button
                    key={st}
                    onClick={() => handleStatusChange(st)}
                    disabled={detail.ornament.status === st}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      detail.ornament.status === st
                        ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                        : 'border-[#E6E0D4] dark:border-[#282C38] hover:border-[#B68938]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            {/* Linked Transactions (Permission-Gated) */}
            {detail.transactions && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
                  Transaction History
                </h3>
                {detail.transactions.salesInvoices.length === 0 &&
                detail.transactions.purchases.length === 0 &&
                detail.transactions.stockMovements.length === 0 ? (
                  <p className="text-xs text-[#686259] dark:text-[#A39B8F]">No linked transactions recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {detail.transactions.salesInvoices.length > 0 && (
                      <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Sales Invoices</p>
                        {detail.transactions.salesInvoices.map((inv) => (
                          <div key={`si-${inv.id}`} className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-[#EFEAE0] dark:border-[#252A36] pt-1">
                            <span className="font-mono font-semibold">{inv.invoice_no}</span>
                            <span>{formatDate(inv.invoice_date)} · {inv.status}</span>
                            <span className="font-mono">{formatGm(inv.net_weight)}</span>
                            {detail.transactions?.canViewFinancials && inv.line_total !== undefined && (
                              <span className="font-mono font-semibold">{formatINR(inv.line_total)}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.transactions.canViewFinancials && detail.transactions.purchases.length > 0 && (
                      <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Purchases</p>
                        {detail.transactions.purchases.map((pur) => (
                          <div key={`pu-${pur.id}`} className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-[#EFEAE0] dark:border-[#252A36] pt-1">
                            <span className="font-mono font-semibold">{pur.purchase_no}</span>
                            <span>{formatDate(pur.purchase_date)} · {pur.status}</span>
                            <span className="font-mono">{formatGm(pur.net_weight)}</span>
                            <span className="font-mono font-semibold">{formatINR(pur.total_amount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.transactions.stockMovements.length > 0 && (
                      <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-3 space-y-1.5">
                        <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Stock Movements</p>
                        {detail.transactions.stockMovements.slice(0, 8).map((mv) => (
                          <div key={`st-${mv.id}`} className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-[#EFEAE0] dark:border-[#252A36] pt-1">
                            <span className="font-mono font-semibold">{mv.txn_type}</span>
                            <span>{mv.reference_id} · {formatDate(mv.created_at)}</span>
                            <span className="font-mono">{mv.qty_delta > 0 ? `+${mv.qty_delta}` : mv.qty_delta} pcs / {formatGm(mv.weight_delta)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Ornament History Timeline */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#686259] dark:text-[#A39B8F] mb-3">
                Ornament Provenance Timeline
              </h3>
              <div className="space-y-3 border-l border-[#E6E0D4] dark:border-[#282C38] pl-4 ml-2">
                {detail.timeline.map((ev) => (
                  <div key={ev.id} className="relative">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#B68938] bg-white dark:bg-[#151820] absolute -left-[23px] top-0.5" />
                    <div className="flex items-center justify-between text-[11px] text-[#686259] dark:text-[#A39B8F]">
                      <span>
                        {ev.event_type} · {ev.created_by}
                      </span>
                      <span>{formatDate(ev.created_at)}</span>
                    </div>
                    <p className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{ev.title}</p>
                    <p className="text-xs text-[#686259] dark:text-[#A39B8F]">{ev.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Barcode / QR Lookup Modal */}
      {scanOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] rounded-xl border border-[#E6E0D4] dark:border-[#282C38] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">Barcode / HUID Lookup</h3>
              <button onClick={() => setScanOpen(false)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
              Scan with handheld barcode scanner or enter Ornament Code / 3-digit Barcode / 6-character BIS HUID.
            </p>
            <form onSubmit={handleBarcodeLookup} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder="Enter 3-digit barcode, ornament code, or BIS HUID"
                  className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3.5 py-2.5 text-sm font-mono focus:border-[#B68938] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCameraTarget('lookup')}
                  title="Scan Barcode / HUID with Camera"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68938] px-3 py-2 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" /> Camera
                </button>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 text-xs font-semibold cursor-pointer"
              >
                Locate Ornament & Provenance
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Visual Design Search Modal */}
      {visualOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] rounded-xl border border-[#E6E0D4] dark:border-[#282C38] max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-3">
              <div>
                <h3 className="font-display text-2xl font-semibold">Visual Jewellery Search</h3>
                <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
                  Upload a customer reference image and match against showroom inventory attributes.
                </p>
              </div>
              <button onClick={() => setVisualOpen(false)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVisualSearch} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="file"
                name="image"
                accept="image/*"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 text-xs"
              />
              <select
                name="categoryId"
                value={visualCategory}
                onChange={(e) => setVisualCategory(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
              >
                <option value="">All Categories</option>
                {masters?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  name="keyword"
                  value={visualKeyword}
                  onChange={(e) => setVisualKeyword(e.target.value)}
                  placeholder="Design keyword (e.g. Kundan, Solitaire)"
                  className="flex-1 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Search
                </button>
              </div>
            </form>

            {visualNote && (
              <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] px-3.5 py-2.5 text-xs text-[#686259] dark:text-[#A39B8F]">
                {visualNote}
              </div>
            )}

            {visualMatches && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {visualMatches.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setVisualOpen(false);
                      openDetail(m.id);
                    }}
                    className="text-left rounded-lg border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden hover:border-[#B68938] cursor-pointer"
                  >
                    {m.primary_image ? (
                      <img
                        src={m.primary_image}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-36 object-cover"
                      />
                    ) : (
                      <div className="w-full h-36 bg-[#FAF8F4] dark:bg-[#1C2029]" aria-label="No image uploaded" />
                    )}
                    <div className="p-3 text-xs">
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                        {m.ornament_code} · {m.purity_code} · {m.status}
                      </p>
                      <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6] truncate">{m.name}</p>
                      <p className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882] mt-1">{formatINR(m.selling_price)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Ornament Modal — All 15 Required Bill Columns + HUID, Vault & Rack */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] rounded-xl border border-[#E6E0D4] dark:border-[#282C38] max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-3">
              <div>
                <h3 className="font-display text-2xl font-semibold">Tag New Ornament</h3>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                  Enter complete billing &amp; hallmark specifications to auto-generate SKU, barcode, QR tag &amp; BOM.
                </p>
              </div>
              <button onClick={() => setCreateOpen(false)} className="text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              {nextBarcodeMeta?.exhausted && (
                <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/35 px-3 py-2 text-xs text-red-800 dark:text-red-200 font-semibold">
                  {nextBarcodeMeta.warning ||
                    'All 3-digit internal barcode numbers (001–999) are currently assigned. Free or archive unused ornaments before creating a new auto-numbered tag.'}
                </div>
              )}

              {/* Row 1: Item Name, Category & Ornament Type */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Royal Polki Bridal Necklace"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    required
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  >
                    <option value="">Select Category</option>
                    {masters?.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Ornament Type</label>
                  <input
                    type="text"
                    list="jf-ornament-type-list"
                    value={newOrnamentType}
                    onChange={(e) => setNewOrnamentType(e.target.value)}
                    placeholder="e.g. Ring / Chain / Set"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  />
                </div>
              </div>

              {/* Row 2: Metal Type, Purity, Quantity, Size (Optional) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Metal Type *</label>
                  <select
                    required
                    value={newMetal}
                    onChange={(e) => {
                      const mId = e.target.value;
                      setNewMetal(mId);
                      const first = masters?.purities.find((p) => String(p.metal_id) === mId);
                      if (first) {
                        const pId = String(first.id);
                        setNewPurity(pId);
                        const r = resolveRateForPurity(pId);
                        setNewMetalRate(String(r));
                        setNewMetalRs(String(round2(Number(newNet || 0) * Math.max(1, Number(newQty || 1)) * r)));
                      }
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  >
                    {masters?.metals.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Purity *</label>
                  <select
                    required
                    value={newPurity}
                    onChange={(e) => {
                      const pId = e.target.value;
                      setNewPurity(pId);
                      const r = resolveRateForPurity(pId);
                      setNewMetalRate(String(r));
                      setNewMetalRs(String(round2(Number(newNet || 0) * Math.max(1, Number(newQty || 1)) * r)));
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  >
                    {masters?.purities
                      .filter((p) => String(p.metal_id) === newMetal)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newQty}
                    onChange={(e) => {
                      const qStr = e.target.value;
                      setNewQty(qStr);
                      const qNum = Math.max(1, Number(qStr || 1));
                      setNewMetalRs(String(round2(Number(newNet || 0) * qNum * Number(newMetalRate || 0))));
                      if (Number(newMakingPerGm || 0) > 0) {
                        setNewMaking(String(round2(Number(newNet || 0) * qNum * Number(newMakingPerGm || 0))));
                      }
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Size</label>
                  <input
                    type="text"
                    list="jf-size-options-list"
                    value={newSize}
                    onChange={(e) => setNewSize(e.target.value)}
                    placeholder="Enter actual size (leave blank if N/A)"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                  />
                </div>
              </div>

              {/* Row 3: Gross Weight, Net Weight, Metal Rate, Metal Rs. */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Gross Weight (g) *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={newGross}
                    onChange={(e) => {
                      const gStr = e.target.value;
                      setNewGross(gStr);
                      setNewNet(gStr);
                      const qNum = Math.max(1, Number(newQty || 1));
                      setNewMetalRs(String(round2(Number(gStr || 0) * qNum * Number(newMetalRate || 0))));
                      if (Number(newMakingPerGm || 0) > 0) {
                        setNewMaking(String(round2(Number(gStr || 0) * qNum * Number(newMakingPerGm || 0))));
                      }
                    }}
                    placeholder="0.000"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Net Weight (g) *</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={newNet}
                    onChange={(e) => {
                      const nStr = e.target.value;
                      setNewNet(nStr);
                      const qNum = Math.max(1, Number(newQty || 1));
                      setNewMetalRs(String(round2(Number(nStr || 0) * qNum * Number(newMetalRate || 0))));
                      if (Number(newMakingPerGm || 0) > 0) {
                        setNewMaking(String(round2(Number(nStr || 0) * qNum * Number(newMakingPerGm || 0))));
                      }
                    }}
                    placeholder="0.000"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metal Rate (₹/g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newMetalRate}
                    onChange={(e) => {
                      const rStr = e.target.value;
                      setNewMetalRate(rStr);
                      setNewMetalRs(String(round2(Number(newNet || 0) * Math.max(1, Number(newQty || 1)) * Number(rStr || 0))));
                    }}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metal Rs. (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newMetalRs}
                    onChange={(e) => {
                      const rsStr = e.target.value;
                      setNewMetalRs(rsStr);
                      const denom = Number(newNet || 0) * Math.max(1, Number(newQty || 1));
                      if (denom > 0 && rsStr !== '' && Number.isFinite(Number(rsStr))) {
                        setNewMetalRate(String(round2(Number(rsStr) / denom)));
                      }
                    }}
                    placeholder="Net Wt × Rate"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] px-3 py-2 font-mono font-semibold"
                  />
                </div>
              </div>

              {/* Row 4: Wastage (%), Stone Charge, Making / Gm, Making Charge, Hallmark Charge, Extra Charge, Item Discount */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Wastage (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={newWastagePercent}
                    onChange={(e) => setNewWastagePercent(e.target.value)}
                    placeholder="0.0"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stone Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newStoneCost}
                    onChange={(e) => setNewStoneCost(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Making Charge per Gram (₹/g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newMakingPerGm}
                    onChange={(e) => {
                      const mpStr = e.target.value;
                      setNewMakingPerGm(mpStr);
                      const mpNum = Math.max(0, Number(mpStr || 0));
                      const qNum = Math.max(1, Number(newQty || 1));
                      setNewMaking(String(round2(Number(newNet || 0) * qNum * mpNum)));
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Total Making Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newMaking}
                    onChange={(e) => {
                      setNewMaking(e.target.value);
                      setNewMakingPerGm('0');
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                  {Number(newMakingPerGm || 0) > 0 && (
                    <p className="text-[10px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {Number(newNet || 0)}g × {Math.max(1, Number(newQty || 1))} × ₹{Number(newMakingPerGm || 0)}/g
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">Hallmark Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newHallmark}
                    onChange={(e) => setNewHallmark(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Extra Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newExtraCharge}
                    onChange={(e) => setNewExtraCharge(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Item Discount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newItemDiscount}
                    onChange={(e) => setNewItemDiscount(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono"
                  />
                </div>
              </div>

              {/* Row 5: Remarks textarea */}
              <div>
                <label className="block font-semibold mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  placeholder="Optional design notes, stone details, purity remarks, or customer tags..."
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                />
              </div>

              {/* Row 6: BIS HUID, Barcode/Scanner, SKU, Vault / Warehouse & Showcase / Rack Location */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[#E6E0D4] dark:border-[#282C38]">
                <div>
                  <label className="block font-semibold mb-1">BIS HUID (Optional)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={6}
                      value={newHuid}
                      onChange={(e) => setNewHuid(e.target.value.toUpperCase())}
                      placeholder="e.g. A7K29P"
                      className="flex-1 min-w-0 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => setCameraTarget('create_huid')}
                      title="Scan HUID with Camera"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#B68938] px-2.5 py-2 text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Scan
                    </button>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-semibold">3-Digit Barcode (Auto / Editable)</label>
                    {nextBarcodeMeta && (
                      <span className="text-[10px] font-mono text-[#8F6824] dark:text-[#E8C882]">
                        {nextBarcodeMeta.usedCount}/999 used
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={24}
                    value={newBarcode}
                    onChange={(e) => setNewBarcode(e.target.value)}
                    placeholder={nextBarcodeMeta?.nextBarcode ? `Auto: ${nextBarcodeMeta.nextBarcode}` : '001 (auto-generated)'}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">SKU Code (Optional)</label>
                  <input
                    type="text"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value.toUpperCase())}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vault / Warehouse</label>
                  <select
                    value={newWarehouseId}
                    onChange={(e) => setNewWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
                  >
                    <option value="">Default Branch Vault</option>
                    {branchWarehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Showcase / Rack Location</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                  />
                </div>
              </div>

              {/* Row 7: Upload Ornament Photo from Local Computer */}
              <div className="rounded-xl border border-dashed border-[#B68938]/70 bg-[#FAF8F4]/70 dark:bg-[#1C2029]/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {newPhotoPreview ? (
                    <img
                      src={newPhotoPreview}
                      alt="Ornament preview"
                      className="w-14 h-14 rounded-lg object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-[#EFECE5] dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-center shrink-0">
                      <ImagePlus className="w-5 h-5 text-[#8F6824] dark:text-[#E8C882]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      Ornament Photo (Optional)
                    </p>
                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] truncate">
                      {newPhotoFile ? `${newPhotoFile.name} (${(newPhotoFile.size / 1024).toFixed(0)} KB)` : 'Upload JPG, PNG, or WebP (max 5 MB) from your computer.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {newPhotoFile && (
                    <button
                      type="button"
                      onClick={() => {
                        if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
                        setNewPhotoFile(null);
                        setNewPhotoPreview(null);
                      }}
                      className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-[11px] font-medium hover:text-red-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68938] bg-white dark:bg-[#151820] px-3 py-1.5 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#F5EFE2] dark:hover:bg-[#1C2029] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{newPhotoFile ? 'Change Photo' : 'Choose Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const errMsg = validateImageFile(file);
                        if (errMsg) {
                          notify('error', 'Invalid Photo', errMsg);
                          return;
                        }
                        if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
                        setNewPhotoFile(file);
                        setNewPhotoPreview(URL.createObjectURL(file));
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Live Pricing Calculation Summary (zero double-counting) */}
              {(() => {
                const qty = Math.max(1, Number(newQty || 1));
                const mRs = newMetalRs.trim() !== '' && Number.isFinite(Number(newMetalRs))
                  ? round2(Math.max(0, Number(newMetalRs)))
                  : round2(Math.max(0, Number(newNet || 0)) * qty * Math.max(0, Number(newMetalRate || 0)));
                const wp = round2(Math.max(0, Number(newWastagePercent || 0)));
                const wastageAmt = wp > 0 ? round2((mRs * wp) / 100) : 0;
                const sc = round2(Math.max(0, Number(newStoneCost || 0)));
                const mc = round2(Math.max(0, Number(newMaking || 0)));
                const hc = round2(Math.max(0, Number(newHallmark || 0)));
                const ec = round2(Math.max(0, Number(newExtraCharge || 0)));
                const disc = round2(Math.max(0, Number(newItemDiscount || 0)));
                const selling = round2(Math.max(0, mRs + wastageAmt + sc + mc + hc + ec - disc));
                const gst3 = round2(selling * 0.03);
                const finalInclGst = round2(selling + gst3);
                return (
                  <div className="rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3.5 font-mono text-[11px] space-y-1.5">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[#686259] dark:text-[#A39B8F]">
                      <span>Metal Rs.: {formatINRDecimal(mRs)}</span>
                      {wp > 0 && <span>+ Wastage ({wp}%): {formatINRDecimal(wastageAmt)}</span>}
                      <span>+ Stone: {formatINRDecimal(sc)}</span>
                      <span>+ Making: {formatINRDecimal(mc)}</span>
                      <span>+ Hallmark: {formatINRDecimal(hc)}</span>
                      <span>+ Extra: {formatINRDecimal(ec)}</span>
                      {disc > 0 && <span className="text-emerald-700 dark:text-emerald-400">- Disc: {formatINRDecimal(disc)}</span>}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E6E0D4] dark:border-[#282C38]">
                      <span className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                        Selling Price (Taxable): {formatINRDecimal(selling)}
                      </span>
                      <span className="font-bold text-[#8F6824] dark:text-[#E8C882]">
                        Est. Final Incl. 3% GST ({formatINRDecimal(gst3)}): {formatINRDecimal(finalInclGst)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Generate SKU & Tag'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportPreview && <PrintableReportModal report={reportPreview} onClose={() => setReportPreview(null)} />}
      {cameraTarget && (
        <BarcodeScannerModal
          title={cameraTarget === 'create_huid' ? 'Scan BIS HUID Label' : 'Camera Barcode & HUID Lookup'}
          onDetected={(rawCode) => {
            const code = extractLookupCodeFromScan(rawCode);
            const target = cameraTarget;
            setCameraTarget(null);
            if (target === 'create_huid') {
              const cleaned = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
              setNewHuid(cleaned);
              notify('success', 'HUID Scanned', cleaned);
            } else {
              setScanCode(code);
              lookupOrnamentByCode(code);
            }
          }}
          onClose={() => setCameraTarget(null)}
        />
      )}
      {tagPreviewMode && detail && (
        <PrintableOrnamentTagModal
          ornament={detail.ornament}
          bom={detail.components.map((c) => ({
            id: c.id,
            component_type: c.material_type,
            description: c.material_name,
            quantity: c.quantity,
            weight_gm: c.weight,
            cost: c.amount,
          }))}
          company={masters?.company}
          initialLayout={tagPreviewMode}
          onPrinted={() => {
            openDetail(detail.ornament.id).catch(() => {});
            loadOrnaments(page).catch(() => {});
          }}
          onClose={() => setTagPreviewMode(null)}
        />
      )}
      {batchTagModalOpen && selectedLabelIds.length > 0 && (() => {
        const batchOrns = rows.filter((r) => selectedLabelIds.includes(r.id));
        if (batchOrns.length === 0) return null;
        return (
          <PrintableOrnamentTagModal
            ornament={batchOrns[0]}
            ornaments={batchOrns}
            company={masters?.company}
            initialLayout="jewellery-tag"
            onPrinted={() => {
              loadOrnaments(page).catch(() => {});
            }}
            onClose={() => setBatchTagModalOpen(false)}
          />
        );
      })()}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="jf-delete-ornament-title"
        >
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] rounded-xl border border-[#E6E0D4] dark:border-[#282C38] max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="jf-delete-ornament-title" className="font-display text-xl font-semibold">
                    Confirm Ornament Removal
                  </h3>
                  <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">
                    Review the ornament details and linked transaction history before proceeding.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={closeDeleteDialog}
                className="text-[#686259] dark:text-[#A39B8F] cursor-pointer disabled:opacity-40"
                aria-label="Close Delete Confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">Ornament Name</span>
                <span className="font-semibold text-right">{deleteTarget.name}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">Ornament ID</span>
                <span className="font-mono font-semibold">#{deleteTarget.id}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">Ornament Code</span>
                <span className="font-mono font-semibold">{deleteTarget.ornament_code}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">Barcode</span>
                <span className="font-mono font-bold text-[#8F6824] dark:text-[#E8C882]">{deleteTarget.barcode || '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">BIS HUID</span>
                <span className="font-mono font-semibold">{deleteTarget.huid || 'Not Set'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#686259] dark:text-[#A39B8F]">Current Status</span>
                <span className="font-semibold">{deleteTarget.status}</span>
              </div>
            </div>

            {deleteLoadingUsage ? (
              <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3.5 py-3 text-xs text-[#686259] dark:text-[#A39B8F]">
                Checking linked invoices, purchases, stock movements and hallmark records...
              </div>
            ) : deleteUsage ? (
              deleteUsage.canDelete ? (
                <div className="rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-3.5 text-xs text-red-900 dark:text-red-200 space-y-1">
                  <p className="font-semibold">No linked invoices, purchases or stock movements found.</p>
                  <p>
                    You may permanently delete this unused ornament. Its 3-digit barcode ({deleteTarget.barcode}) will be freed for reuse. This action cannot be undone.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-xs text-amber-950 dark:text-amber-200 space-y-2">
                  <p className="font-semibold">
                    Permanent deletion blocked to protect historical ERP records.
                  </p>
                  <p>
                    This ornament is linked to historical activity ({deleteUsage.linkedCount} linked record{deleteUsage.linkedCount === 1 ? '' : 's'} / status: {deleteUsage.ornament?.status || deleteTarget.status}). Historical invoices, sales, purchases and stock ledgers must not be deleted.
                  </p>
                  {deleteUsage.links.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                      {deleteUsage.links.map((lnk) => (
                        <li key={lnk.key}>
                          {lnk.label}: <span className="font-mono font-semibold">{lnk.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="pt-1 font-medium">
                    Use <strong>Archive / Deactivate</strong> instead to remove it from active showroom lists while preserving barcode uniqueness and all historical records.
                  </p>
                </div>
              )
            ) : null}

            {deleteError && (
              <div className="rounded-lg border border-red-400 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {deleteError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={closeDeleteDialog}
                className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              {deleteUsage && !deleteUsage.isArchived && (
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={handleConfirmArchive}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-500 bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {deleteBusy ? 'Archiving...' : 'Archive / Deactivate'}
                </button>
              )}
              {deleteUsage?.canDelete && (
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={handleConfirmPermanentDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-700 bg-red-600 text-white text-xs font-semibold shadow-xs hover:bg-red-700 active:bg-red-800 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5 text-white" />
                  {deleteBusy ? 'Deleting...' : 'Delete Permanently'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <datalist id="jf-ornament-type-list">
        {ornamentTypeOptions.map((opt) => (
          <option key={opt.id} value={opt.label} />
        ))}
      </datalist>
      <datalist id="jf-size-options-list">
        {sizeDropdownOptions.map((opt) => (
          <option key={opt.id} value={opt.label} />
        ))}
      </datalist>
    </div>
  );
}
