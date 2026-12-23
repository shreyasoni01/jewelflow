import React, { useEffect, useRef, useState } from 'react';
import {
  UserPlus,
  Search,
  PhoneCall,
  CreditCard,
  BookOpen,
  Edit3,
  Plus,
  X,
  Scale,
  CalendarClock,
  MessageSquareHeart,
  Target,
  FileUp,
  Star,
  ArrowRightCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Camera,
  Lock,
  History,
} from 'lucide-react';
import { apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { PrintableSlipModal, PrintableSlipPayload } from '../components/PrintableDocumentModals';
import { downloadReportPdf, downloadSlipPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export default function CRMView({ initialCustomerId }: { initialCustomerId?: number | null }) {
  const { masters, selectedBranchId, can, notify } = useAuth();
  const [tab, setTab] = useState<'customers' | 'vault' | 'suppliers' | 'metal-ledger' | 'leads' | 'appointments' | 'feedback'>('customers');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [metalLedger, setMetalLedger] = useState<any[]>([]);
  const [metalEntityFilter, setMetalEntityFilter] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [leadStatusFilter, setLeadStatusFilter] = useState('');
  const [appointments, setAppointments] = useState<any[]>([]);
  const [feedbackList, setFeedbackList] = useState<any[]>([]);

  // Customer 360°
  const [selected360, setSelected360] = useState<any | null>(null);
  const [active360CustomerId, setActive360CustomerId] = useState<number | null>(null);
  const [loading360, setLoading360] = useState(false);
  const [error360, setError360] = useState<{ id: number; message: string } | null>(null);
  const [detail360Tab, setDetail360Tab] = useState<
    'invoices' | 'orders' | 'savings' | 'vault' | 'old-gold' | 'repairs' | 'quotations' | 'schemes'
  >('invoices');
  const latest360ReqRef = useRef(0);
  const [showFullPan, setShowFullPan] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [intType, setIntType] = useState('Follow-up');
  const [intSubject, setIntSubject] = useState('');
  const [intNotes, setIntNotes] = useState('');
  const [intFollowUpDate, setIntFollowUpDate] = useState(new Date().toISOString().slice(0, 10));
  const [intFollowUpTime, setIntFollowUpTime] = useState('11:00');
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editNoteForm, setEditNoteForm] = useState({
    interactionType: 'Follow-up',
    subject: '',
    notes: '',
    followUpDate: '',
    followUpTime: '',
  });
  const [updatingNote, setUpdatingNote] = useState(false);
  const [docType, setDocType] = useState('PAN Card');
  const [docNumber, setDocNumber] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Edit Customer Form
  const [editingCust, setEditingCust] = useState(false);
  const [ecForm, setEcForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    address: '',
    city: '',
    state: '',
    pan: '',
    clearPan: false,
    gstin: '',
    aadhaar: '',
    clearAadhaar: false,
  });

  // New Customer Form
  const [showNewCust, setShowNewCust] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newCity, setNewCity] = useState('Jamnagar');
  const [newPan, setNewPan] = useState('');
  const [newAadhaar, setNewAadhaar] = useState('');

  // Customer Vault (Client-Owned Pieces — Strictly Separate from Showroom Stock)
  const [vaultItems, setVaultItems] = useState<any[]>([]);
  const [vaultSummary, setVaultSummary] = useState({
    totalItems: 0,
    inVaultCount: 0,
    inRepairCount: 0,
    exchangedCount: 0,
    totalNetWeight: 0,
    totalPurchaseValue: 0,
  });
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultCustFilter, setVaultCustFilter] = useState('');
  const [vaultStatusFilter, setVaultStatusFilter] = useState('');
  const [vaultMetalFilter, setVaultMetalFilter] = useState('');
  const [selectedVaultDetail, setSelectedVaultDetail] = useState<{ item: any; transactions: any[] } | null>(null);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [showAddVaultModal, setShowAddVaultModal] = useState(false);
  const [showEditVaultModal, setShowEditVaultModal] = useState(false);
  const [editingVaultSaving, setEditingVaultSaving] = useState(false);
  const [editVaultForm, setEditVaultForm] = useState({
    id: 0,
    itemName: '',
    categoryName: 'Necklaces',
    metalName: 'Gold',
    purityName: '22K',
    huid: '',
    size: '',
    grossWeight: '',
    netWeight: '',
    stoneWeight: '0',
    purchaseInvoiceNo: '',
    purchaseDate: '',
    purchaseValue: '',
    ownershipStatus: 'In Customer Vault',
    notes: '',
  });
  const [vaultSaving, setVaultSaving] = useState(false);
  const [vaultPhotoFile, setVaultPhotoFile] = useState<File | null>(null);
  const [vaultUploadingPhoto, setVaultUploadingPhoto] = useState(false);
  const [vaultForm, setVaultForm] = useState({
    customerId: '',
    itemName: '',
    categoryName: 'Necklaces',
    metalName: 'Gold',
    purityName: '22K',
    huid: '',
    size: '',
    grossWeight: '',
    netWeight: '',
    stoneWeight: '0',
    purchaseInvoiceNo: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    purchaseValue: '',
    ownershipStatus: 'In Customer Vault',
    sourceType: 'Customer Owned Deposit',
    notes: '',
  });
  const [vaultEventForm, setVaultEventForm] = useState({
    eventType: 'Repair Intake',
    eventDate: new Date().toISOString().slice(0, 10),
    referenceNo: '',
    amount: '',
    notes: '',
  });
  const [savingVaultEvent, setSavingVaultEvent] = useState(false);

  // Supplier Add / Edit / Ledger / Payment
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<number | null>(null);
  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    mobile: '',
    email: '',
    gstin: '',
    city: '',
    state: 'Gujarat',
  });
  const [supplierLedger, setSupplierLedger] = useState<{ supplier: any; ledger: any[] } | null>(null);
  const [supPayAmount, setSupPayAmount] = useState('');
  const [supPayMode, setSupPayMode] = useState('Bank');

  // Leads Form
  const [leadForm, setLeadForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    source: 'Walk-in',
    interestCategory: 'Bridal Gold',
    estimatedBudget: '',
    followUpDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });

  // Appointment Form
  const [apptForm, setApptForm] = useState({
    customerId: '',
    visitorName: '',
    visitorMobile: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    timeSlot: '11:30 AM',
    purpose: 'Bridal Jewellery Consultation',
    notes: '',
  });

  // Feedback replies
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [reportModal, setReportModal] = useState<PrintableReportPayload | null>(null);
  const [slipModal, setSlipModal] = useState<PrintableSlipPayload | null>(null);

  const loadData = async () => {
    const qp = new URLSearchParams();
    if (search) qp.set('search', search);
    if (cityFilter) qp.set('city', cityFilter);
    if (balanceFilter) qp.set('balanceType', balanceFilter);
    const qs = qp.toString();

    const [cRes, sRes, mlRes, ldRes, apRes, fbRes] = await Promise.all([
      apiFetch<{ customers: any[] }>(`/api/crm/customers${qs ? `?${qs}` : ''}`),
      apiFetch<{ suppliers: any[] }>('/api/crm/suppliers'),
      apiFetch<{ entries: any[] }>(`/api/crm/metal-ledger${metalEntityFilter ? `?entityType=${metalEntityFilter}` : ''}`),
      apiFetch<{ leads: any[] }>(`/api/crm/leads${leadStatusFilter ? `?status=${encodeURIComponent(leadStatusFilter)}` : ''}`),
      apiFetch<{ appointments: any[] }>('/api/crm/appointments'),
      apiFetch<{ feedback: any[] }>('/api/crm/feedback'),
    ]);
    setCustomers(cRes.customers);
    setSuppliers(sRes.suppliers);
    setMetalLedger(mlRes.entries);
    setLeads(ldRes.leads);
    setAppointments(apRes.appointments);
    setFeedbackList(fbRes.feedback);
  };

  const loadVault = async () => {
    setVaultLoading(true);
    setVaultError(null);
    try {
      const vp = new URLSearchParams();
      if (vaultSearch.trim()) vp.set('q', vaultSearch.trim());
      if (vaultCustFilter) vp.set('customerId', vaultCustFilter);
      if (vaultStatusFilter) vp.set('ownershipStatus', vaultStatusFilter);
      if (vaultMetalFilter) vp.set('metal', vaultMetalFilter);
      const vRes = await apiFetch<{ items: any[]; summary: typeof vaultSummary }>(
        `/api/crm/vault${vp.toString() ? `?${vp.toString()}` : ''}`
      );
      setVaultItems(vRes.items || []);
      if (vRes.summary) setVaultSummary(vRes.summary);
      if (vRes.items?.length) {
        const keep = selectedVaultDetail && vRes.items.some((x) => x.id === selectedVaultDetail.item.id);
        if (!keep) {
          const det = await apiFetch<{ item: any; transactions: any[] }>(`/api/crm/vault/${vRes.items[0].id}`);
          setSelectedVaultDetail(det);
        }
      } else {
        setSelectedVaultDetail(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load customer vault records.';
      setVaultError(msg);
      throw err;
    } finally {
      setVaultLoading(false);
    }
  };

  useEffect(() => {
    loadData().catch((e) => notify('error', 'CRM Load Error', e.message));
  }, [search, cityFilter, balanceFilter, metalEntityFilter, leadStatusFilter]);

  useEffect(() => {
    if (tab === 'vault') {
      loadVault().catch((e) => notify('error', 'Vault Load Error', e.message));
    }
  }, [tab, vaultSearch, vaultCustFilter, vaultStatusFilter, vaultMetalFilter]);

  const openCustomer360 = async (id: number) => {
    const reqId = ++latest360ReqRef.current;
    setActive360CustomerId(id);
    setLoading360(true);
    setError360(null);
    try {
      const res = await apiFetch<any>(`/api/crm/customers/${id}/360`);
      if (reqId !== latest360ReqRef.current) return;
      setSelected360(res);
      setShowFullPan(false);
      setEditingCust(false);
      setEditingNoteId(null);
    } catch (err) {
      if (reqId !== latest360ReqRef.current) return;
      const msg = err instanceof Error ? err.message : 'Unable to load full Customer 360° profile.';
      setError360({ id, message: msg });
      notify('error', 'Customer 360 Error', msg);
    } finally {
      if (reqId === latest360ReqRef.current) {
        setLoading360(false);
      }
    }
  };

  useEffect(() => {
    if (initialCustomerId) {
      void openCustomer360(initialCustomerId);
    } else if (customers[0] && !selected360 && !active360CustomerId) {
      void openCustomer360(customers[0].id);
    }
  }, [initialCustomerId, customers[0]?.id]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPan = newPan.replace(/\s+/g, '').toUpperCase().trim();
    if (cleanPan && !PAN_REGEX.test(cleanPan)) {
      notify('error', 'Invalid PAN Card Number', 'Enter a valid 10-character Indian PAN (e.g., ABCDE1234F).');
      return;
    }
    const cleanAadhaar = newAadhaar.replace(/[\s-]+/g, '').trim();
    if (cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) {
      notify('error', 'Invalid Aadhaar Number', 'Aadhaar number must be exactly 12 numeric digits.');
      return;
    }
    try {
      const created = await apiFetch<any>('/api/crm/customers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newName.trim(),
          mobile: newMobile.trim(),
          email: newEmail.trim() || null,
          address: newAddress.trim() || null,
          city: newCity.trim() || 'Jamnagar',
          pan: cleanPan || null,
          aadhaar: cleanAadhaar || null,
        }),
      });
      notify('success', 'Customer Registered', created.customer_code);
      setShowNewCust(false);
      setNewName('');
      setNewMobile('');
      setNewEmail('');
      setNewAddress('');
      setNewPan('');
      setNewAadhaar('');
      await loadData();
      await openCustomer360(created.id);
    } catch (err) {
      notify('error', 'Create Customer Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const startEditCustomer = () => {
    if (!selected360) return;
    const c = selected360.customer;
    setEcForm({
      fullName: c.full_name || '',
      mobile: c.mobile || '',
      email: c.email || '',
      address: c.address || '',
      city: c.city || '',
      state: c.state || '',
      pan: c.canViewFullPan ? (c.full_pan || c.pan || '') : '',
      clearPan: false,
      gstin: c.gstin || '',
      aadhaar: '',
      clearAadhaar: false,
    });
    setEditingCust(true);
  };

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected360) return;
    const cleanPan = ecForm.pan.replace(/\s+/g, '').toUpperCase().trim();
    if (!ecForm.clearPan && cleanPan && !PAN_REGEX.test(cleanPan)) {
      notify('error', 'Invalid PAN Card Number', 'Enter a valid 10-character Indian PAN (e.g., ABCDE1234F).');
      return;
    }
    const cleanAadhaar = ecForm.aadhaar.replace(/[\s-]+/g, '').trim();
    if (!ecForm.clearAadhaar && cleanAadhaar && !/^\d{12}$/.test(cleanAadhaar)) {
      notify('error', 'Invalid Aadhaar Number', 'Aadhaar number must be exactly 12 numeric digits.');
      return;
    }
    const payload: Record<string, unknown> = {
      fullName: ecForm.fullName.trim(),
      mobile: ecForm.mobile.trim(),
      email: ecForm.email.trim() || null,
      address: ecForm.address.trim() || null,
      city: ecForm.city.trim() || null,
      state: ecForm.state.trim() || null,
      gstin: ecForm.gstin.trim() || null,
    };
    if (ecForm.clearPan) {
      payload.pan = null;
    } else if (cleanPan) {
      payload.pan = cleanPan;
    }
    if (ecForm.clearAadhaar) {
      payload.aadhaar = null;
    } else if (cleanAadhaar) {
      payload.aadhaar = cleanAadhaar;
    }
    try {
      await apiFetch(`/api/crm/customers/${selected360.customer.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      notify('success', 'Customer Profile Updated');
      setEditingCust(false);
      await loadData();
      await openCustomer360(selected360.customer.id);
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleUploadCustomerDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selected360 || !e.target.files?.[0]) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', e.target.files[0]);
      fd.append('docType', docType);
      fd.append('docNumber', docNumber);
      fd.append('status', 'Verified');
      await apiFetch(`/api/crm/customers/${selected360.customer.id}/documents`, {
        method: 'POST',
        body: fd,
      });
      notify('success', 'KYC Document Uploaded', `${docType} stored on customer vault.`);
      setDocNumber('');
      await openCustomer360(selected360.customer.id);
    } catch (err) {
      notify('error', 'Upload Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected360 || !payAmount) return;
    try {
      await apiFetch('/api/sales/payments', {
        method: 'POST',
        body: JSON.stringify({
          partyType: 'Customer',
          partyId: selected360.customer.id,
          paymentDirection: 'In',
          paymentMode: payMode,
          amount: Number(payAmount),
          notes: 'Customer ledger payment receipt',
        }),
      });
      notify('success', 'Receipt Posted', 'Customer balance & double-entry ledger updated.');
      setPayAmount('');
      await loadData();
      await openCustomer360(selected360.customer.id);
    } catch (err) {
      notify('error', 'Receipt Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const formatDateTime = (raw?: string | null) => {
    if (!raw) return '—';
    const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected360) return;
    const trimmed = intSubject.trim();
    if (!trimmed) {
      notify('error', 'Note Required', 'Please enter a follow-up note before saving.');
      return;
    }
    setSavingNote(true);
    try {
      await apiFetch(`/api/crm/customers/${selected360.customer.id}/interactions`, {
        method: 'POST',
        body: JSON.stringify({
          interactionType: intType,
          subject: trimmed,
          notes: intNotes.trim() || trimmed,
          followUpDate: intFollowUpDate || null,
          followUpTime: intFollowUpTime || null,
        }),
      });
      notify('success', 'Private Follow-up Saved', `Recorded for ${selected360.customer.full_name}.`);
      setIntSubject('');
      setIntNotes('');
      await openCustomer360(selected360.customer.id);
    } catch (err) {
      notify('error', 'Failed to Save Note', err instanceof Error ? err.message : 'Unable to save follow-up note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveEditInteraction = async (e: React.FormEvent, interactionId: number) => {
    e.preventDefault();
    if (!selected360) return;
    const trimmed = editNoteForm.subject.trim();
    if (!trimmed) {
      notify('error', 'Note Required', 'Follow-up note cannot be empty.');
      return;
    }
    setUpdatingNote(true);
    try {
      await apiFetch(`/api/crm/customers/${selected360.customer.id}/interactions/${interactionId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          interactionType: editNoteForm.interactionType,
          subject: trimmed,
          notes: editNoteForm.notes.trim() || trimmed,
          followUpDate: editNoteForm.followUpDate || null,
          followUpTime: editNoteForm.followUpTime || null,
        }),
      });
      notify('success', 'Follow-up Note Updated');
      setEditingNoteId(null);
      await openCustomer360(selected360.customer.id);
    } catch (err) {
      notify('error', 'Update Note Failed', err instanceof Error ? err.message : 'Unable to update follow-up note.');
    } finally {
      setUpdatingNote(false);
    }
  };

  const openVaultItemDetail = async (id: number) => {
    try {
      const det = await apiFetch<{ item: any; transactions: any[] }>(`/api/crm/vault/${id}`);
      setSelectedVaultDetail(det);
    } catch (err) {
      notify('error', 'Vault Item Error', err instanceof Error ? err.message : 'Unable to load vault item');
    }
  };

  const handleCreateVaultItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultForm.customerId || !vaultForm.itemName.trim()) {
      notify('error', 'Required Fields', 'Select customer and enter jewellery item name.');
      return;
    }
    setVaultSaving(true);
    try {
      const res = await apiFetch<{ item: any; transactions: any[] }>('/api/crm/vault', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(vaultForm.customerId),
          itemName: vaultForm.itemName.trim(),
          categoryName: vaultForm.categoryName,
          metalName: vaultForm.metalName,
          purityName: vaultForm.purityName,
          huid: vaultForm.huid.trim() || null,
          size: vaultForm.size.trim() || null,
          grossWeight: Number(vaultForm.grossWeight || 0),
          netWeight: Number(vaultForm.netWeight || vaultForm.grossWeight || 0),
          stoneWeight: Number(vaultForm.stoneWeight || 0),
          purchaseInvoiceNo: vaultForm.purchaseInvoiceNo.trim() || null,
          purchaseDate: vaultForm.purchaseDate || null,
          purchaseValue: Number(vaultForm.purchaseValue || 0),
          ownershipStatus: vaultForm.ownershipStatus,
          sourceType: vaultForm.sourceType,
          notes: vaultForm.notes.trim() || null,
        }),
      });
      if (vaultPhotoFile && res.item?.id) {
        const fd = new FormData();
        fd.append('image', vaultPhotoFile);
        await apiFetch(`/api/crm/vault/${res.item.id}/photo`, { method: 'POST', body: fd });
      }
      notify('success', 'Added to Customer Vault', `${res.item.vault_code} — ${res.item.item_name}`);
      setShowAddVaultModal(false);
      setVaultPhotoFile(null);
      setVaultForm({
        customerId: customers[0]?.id ? String(customers[0].id) : '',
        itemName: '',
        categoryName: 'Necklaces',
        metalName: 'Gold',
        purityName: '22K',
        huid: '',
        size: '',
        grossWeight: '',
        netWeight: '',
        stoneWeight: '0',
        purchaseInvoiceNo: '',
        purchaseDate: new Date().toISOString().slice(0, 10),
        purchaseValue: '',
        ownershipStatus: 'In Customer Vault',
        sourceType: 'Customer Owned Deposit',
        notes: '',
      });
      await loadVault();
      await openVaultItemDetail(res.item.id);
    } catch (err) {
      notify('error', 'Vault Add Failed', err instanceof Error ? err.message : 'Unable to save vault item');
    } finally {
      setVaultSaving(false);
    }
  };

  const handleUploadVaultPhoto = async (vaultId: number, file: File) => {
    setVaultUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      await apiFetch(`/api/crm/vault/${vaultId}/photo`, { method: 'POST', body: fd });
      notify('success', 'Vault Piece Photo Updated');
      await Promise.all([loadVault(), openVaultItemDetail(vaultId)]);
    } catch (err) {
      notify('error', 'Photo Upload Failed', err instanceof Error ? err.message : 'Unable to upload photo');
    } finally {
      setVaultUploadingPhoto(false);
    }
  };

  const handleLogVaultEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVaultDetail) return;
    setSavingVaultEvent(true);
    try {
      const res = await apiFetch<{ item: any; transactions: any[] }>(
        `/api/crm/vault/${selectedVaultDetail.item.id}/transactions`,
        {
          method: 'POST',
          body: JSON.stringify({
            eventType: vaultEventForm.eventType,
            eventDate: vaultEventForm.eventDate,
            referenceNo: vaultEventForm.referenceNo.trim() || null,
            amount: Number(vaultEventForm.amount || 0),
            notes: vaultEventForm.notes.trim(),
          }),
        }
      );
      setSelectedVaultDetail(res);
      setVaultEventForm({
        eventType: 'Repair Intake',
        eventDate: new Date().toISOString().slice(0, 10),
        referenceNo: '',
        amount: '',
        notes: '',
      });
      notify('success', 'Vault History Event Logged', `${res.item.vault_code} -> ${res.item.ownership_status}`);
      await loadVault();
    } catch (err) {
      notify('error', 'Event Failed', err instanceof Error ? err.message : 'Unable to log vault event');
    } finally {
      setSavingVaultEvent(false);
    }
  };

  const startEditVaultItem = (item: any) => {
    setEditVaultForm({
      id: item.id,
      itemName: item.item_name || '',
      categoryName: item.category_name || 'Necklaces',
      metalName: item.metal_name || 'Gold',
      purityName: item.purity_name || '22K',
      huid: item.huid || '',
      size: item.size || '',
      grossWeight: String(item.gross_weight ?? ''),
      netWeight: String(item.net_weight ?? ''),
      stoneWeight: String(item.stone_weight ?? '0'),
      purchaseInvoiceNo: item.purchase_invoice_no || '',
      purchaseDate: item.purchase_date || '',
      purchaseValue: String(item.purchase_value ?? ''),
      ownershipStatus: item.ownership_status || 'In Customer Vault',
      notes: item.notes || '',
    });
    setShowEditVaultModal(true);
  };

  const handleUpdateVaultItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editVaultForm.id || !editVaultForm.itemName.trim()) {
      notify('error', 'Required Fields', 'Jewellery piece name is required.');
      return;
    }
    setEditingVaultSaving(true);
    try {
      const updated = await apiFetch<{ item: any; transactions: any[] }>(`/api/crm/vault/${editVaultForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          itemName: editVaultForm.itemName.trim(),
          categoryName: editVaultForm.categoryName.trim() || 'Ornament',
          metalName: editVaultForm.metalName,
          purityName: editVaultForm.purityName,
          huid: editVaultForm.huid.trim() || null,
          size: editVaultForm.size.trim() || null,
          grossWeight: Number(editVaultForm.grossWeight || 0),
          netWeight: Number(editVaultForm.netWeight || editVaultForm.grossWeight || 0),
          stoneWeight: Number(editVaultForm.stoneWeight || 0),
          purchaseInvoiceNo: editVaultForm.purchaseInvoiceNo.trim() || null,
          purchaseDate: editVaultForm.purchaseDate || null,
          purchaseValue: Number(editVaultForm.purchaseValue || 0),
          ownershipStatus: editVaultForm.ownershipStatus,
          notes: editVaultForm.notes.trim() || null,
        }),
      });
      setSelectedVaultDetail(updated);
      setShowEditVaultModal(false);
      notify('success', 'Vault Piece Updated', `${updated.item.vault_code} saved.`);
      await loadVault();
    } catch (err) {
      notify('error', 'Vault Update Failed', err instanceof Error ? err.message : 'Unable to update vault piece');
    } finally {
      setEditingVaultSaving(false);
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSupplierId) {
        await apiFetch(`/api/crm/suppliers/${editingSupplierId}`, {
          method: 'PATCH',
          body: JSON.stringify(supForm),
        });
        notify('success', 'Supplier Updated');
      } else {
        await apiFetch('/api/crm/suppliers', {
          method: 'POST',
          body: JSON.stringify(supForm),
        });
        notify('success', 'Supplier Created');
      }
      setShowSupplierForm(false);
      setEditingSupplierId(null);
      setSupForm({ name: '', contactPerson: '', mobile: '', email: '', gstin: '', city: '', state: 'Gujarat' });
      await loadData();
    } catch (err) {
      notify('error', 'Supplier Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const openSupplierLedger = async (id: number) => {
    try {
      const res = await apiFetch<{ supplier: any; ledger: any[] }>(`/api/crm/suppliers/${id}/ledger`);
      setSupplierLedger(res);
    } catch (err) {
      notify('error', 'Ledger Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierLedger || !supPayAmount) return;
    try {
      await apiFetch('/api/sales/payments', {
        method: 'POST',
        body: JSON.stringify({
          partyType: 'Supplier',
          partyId: supplierLedger.supplier.id,
          paymentDirection: 'Out',
          paymentMode: supPayMode,
          amount: Number(supPayAmount),
          notes: `Supplier payment to ${supplierLedger.supplier.name}`,
        }),
      });
      notify('success', 'Supplier Payment Posted', 'Payables and accounting journal updated.');
      setSupPayAmount('');
      await loadData();
      await openSupplierLedger(supplierLedger.supplier.id);
    } catch (err) {
      notify('error', 'Payment Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...leadForm,
          branchId: selectedBranchId || 1,
          estimatedBudget: Number(leadForm.estimatedBudget || 0),
        }),
      });
      notify('success', 'Lead Added to Pipeline');
      setLeadForm({
        fullName: '',
        mobile: '',
        email: '',
        source: 'Walk-in',
        interestCategory: 'Bridal Gold',
        estimatedBudget: '',
        followUpDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        notes: '',
      });
      await loadData();
    } catch (err) {
      notify('error', 'Create Lead Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleUpdateLeadStatus = async (leadId: number, status: string) => {
    try {
      await apiFetch(`/api/crm/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `Lead marked ${status}`);
      await loadData();
    } catch (err) {
      notify('error', 'Lead Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleConvertLead = async (leadId: number) => {
    try {
      const res = await apiFetch<{ customer: any }>(`/api/crm/leads/${leadId}/convert`, { method: 'POST' });
      notify('success', 'Lead Converted to Customer', `${res.customer.customer_code} (${res.customer.full_name})`);
      await loadData();
      setTab('customers');
      await openCustomer360(res.customer.id);
    } catch (err) {
      notify('error', 'Conversion Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/appointments', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranchId || 1,
          customerId: apptForm.customerId ? Number(apptForm.customerId) : undefined,
          visitorName: apptForm.visitorName || undefined,
          visitorMobile: apptForm.visitorMobile || undefined,
          appointmentDate: apptForm.appointmentDate,
          timeSlot: apptForm.timeSlot,
          purpose: apptForm.purpose,
          notes: apptForm.notes,
        }),
      });
      notify('success', 'Appointment Scheduled');
      setApptForm({
        customerId: '',
        visitorName: '',
        visitorMobile: '',
        appointmentDate: new Date().toISOString().slice(0, 10),
        timeSlot: '11:30 AM',
        purpose: 'Bridal Jewellery Consultation',
        notes: '',
      });
      await loadData();
    } catch (err) {
      notify('error', 'Appointment Error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleUpdateAppointment = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/crm/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('success', `Appointment ${status}`);
      await loadData();
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReplyFeedback = async (id: number) => {
    try {
      await apiFetch(`/api/crm/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Reviewed', staffReply: replyDrafts[id] || 'Thank you for your valued feedback!' }),
      });
      notify('success', 'Feedback Marked Reviewed');
      setReplyDrafts((p) => ({ ...p, [id]: '' }));
      await loadData();
    } catch (err) {
      notify('error', 'Feedback Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const uniqueCities = Array.from(new Set(customers.map((c) => c.city).filter(Boolean)));
  const branchLabel = selectedBranchId
    ? masters?.branches?.find((b) => String(b.id) === String(selectedBranchId))?.name || `Branch #${selectedBranchId}`
    : 'All Branches';

  const buildActiveCrmReport = (): PrintableReportPayload => {
    const company = masters?.company || null;
    if (tab === 'suppliers') {
      const totPayable = suppliers.reduce((s, x) => s + Number(x.payable_balance || 0), 0);
      const totMetal = suppliers.reduce((s, x) => s + Number(x.metal_payable_gm || 0), 0);
      return {
        company,
        title: 'Supplier & Bullion Vendor Directory',
        subtitle: 'Registered suppliers with cash & fine metal payables',
        branchLabel,
        kpis: [
          { label: 'Total Suppliers', value: String(suppliers.length) },
          { label: 'Metal Payable', value: formatGm(totMetal) },
          { label: 'Cash Payable', value: formatINRDecimal(totPayable) },
        ],
        columns: [
          { key: 'supplier_code', header: 'Code', widthWeight: 0.9 },
          { key: 'name', header: 'Supplier Name', widthWeight: 1.8 },
          { key: 'contact_person', header: 'Contact', widthWeight: 1.2 },
          { key: 'mobile', header: 'Mobile', widthWeight: 1.1 },
          { key: 'gstin', header: 'GSTIN', widthWeight: 1.2 },
          { key: 'city', header: 'City', widthWeight: 0.9 },
          { key: 'metal_payable_gm', header: 'Metal (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatGm(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'payable_balance', header: 'Cash Payable', align: 'right', widthWeight: 1.2, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows: suppliers,
        totalsRow: {
          supplier_code: 'TOTAL',
          name: `${suppliers.length} suppliers`,
          metal_payable_gm: Number(totMetal.toFixed(3)),
          payable_balance: Number(totPayable.toFixed(2)),
        },
        filename: 'JewelFlow_Suppliers_Directory',
      };
    }

    if (tab === 'metal-ledger') {
      return {
        company,
        title: 'Party Fine Metal Ledger',
        subtitle: 'Gold & Silver fine-weight balance movements across parties',
        branchLabel,
        filtersSummary: metalEntityFilter ? `Party Type: ${metalEntityFilter}` : 'All Party Types',
        columns: [
          { key: 'txn_date', header: 'Date', widthWeight: 0.9 },
          { key: 'entity_name', header: 'Party', widthWeight: 1.5 },
          { key: 'entity_type', header: 'Type', widthWeight: 0.9 },
          { key: 'metal_purity', header: 'Metal / Purity', widthWeight: 1.1, pdfFormat: (_, r) => `${r.metal_name || ''} ${r.purity_code || ''}`, excelFormat: (_, r) => `${r.metal_name || ''} ${r.purity_code || ''}` },
          { key: 'particular', header: 'Particular', widthWeight: 1.8, pdfFormat: (_, r) => `${r.particular || ''} (${r.reference_id || ''})`, excelFormat: (_, r) => `${r.particular || ''} (${r.reference_id || ''})` },
          { key: 'fine_weight_in', header: 'Fine In (g)', align: 'right', widthWeight: 0.9, excelFormat: (v) => Number(v || 0) },
          { key: 'fine_weight_out', header: 'Fine Out (g)', align: 'right', widthWeight: 0.9, excelFormat: (v) => Number(v || 0) },
          { key: 'fine_balance', header: 'Balance (g)', align: 'right', widthWeight: 1.0, pdfFormat: (v) => formatGm(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        ],
        rows: metalLedger,
        filename: 'JewelFlow_Party_Metal_Ledger',
      };
    }

    if (tab === 'leads') {
      return {
        company,
        title: 'Bridal & Jewellery Leads Pipeline',
        subtitle: 'Enquiries, budgets, follow-up schedule, and conversion status',
        branchLabel,
        filtersSummary: leadStatusFilter ? `Status: ${leadStatusFilter}` : 'All Lead Statuses',
        columns: [
          { key: 'lead_no', header: 'Lead #', widthWeight: 1.0 },
          { key: 'full_name', header: 'Prospect', widthWeight: 1.4 },
          { key: 'mobile', header: 'Mobile', widthWeight: 1.0 },
          { key: 'source', header: 'Source', widthWeight: 0.9 },
          { key: 'interest_category', header: 'Interest', widthWeight: 1.2 },
          { key: 'estimated_budget', header: 'Est. Budget', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'follow_up_date', header: 'Follow-up', widthWeight: 0.9 },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: leads,
        filename: 'JewelFlow_Leads_Pipeline',
      };
    }

    if (tab === 'appointments') {
      return {
        company,
        title: 'Showroom Appointments Register',
        subtitle: 'Scheduled client visits, stylists, and consultation purposes',
        branchLabel,
        columns: [
          { key: 'appointment_no', header: 'Appt #', widthWeight: 1.0 },
          { key: 'visitor_name', header: 'Visitor', widthWeight: 1.4 },
          { key: 'visitor_mobile', header: 'Mobile', widthWeight: 1.0 },
          { key: 'appointment_date', header: 'Date', widthWeight: 0.9 },
          { key: 'time_slot', header: 'Slot', widthWeight: 0.8 },
          { key: 'purpose', header: 'Purpose', widthWeight: 1.6 },
          { key: 'stylist_name', header: 'Stylist', widthWeight: 1.1 },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: appointments,
        filename: 'JewelFlow_Appointments',
      };
    }

    if (tab === 'feedback') {
      return {
        company,
        title: 'Customer Feedback & Satisfaction Register',
        subtitle: 'Showroom ratings, review comments, and manager responses',
        branchLabel,
        columns: [
          { key: 'customer_name', header: 'Customer', widthWeight: 1.4 },
          { key: 'category', header: 'Category', widthWeight: 1.2 },
          { key: 'rating', header: 'Rating', align: 'right', widthWeight: 0.7, pdfFormat: (v) => `${v}/5`, excelFormat: (v) => Number(v || 0) },
          { key: 'comments', header: 'Comments', widthWeight: 2.2 },
          { key: 'staff_reply', header: 'Manager Reply', widthWeight: 1.6 },
          { key: 'status', header: 'Status', widthWeight: 0.9 },
        ],
        rows: feedbackList,
        filename: 'JewelFlow_Customer_Feedback',
      };
    }

    if (tab === 'vault') {
      return {
        company,
        title: 'Customer Vault — Client-Owned Jewellery',
        subtitle: 'Personal & purchased client pieces stored separately from showroom inventory',
        branchLabel,
        filtersSummary: [
          vaultStatusFilter ? `Status: ${vaultStatusFilter}` : null,
          vaultMetalFilter ? `Metal: ${vaultMetalFilter}` : null,
          vaultSearch ? `Search: "${vaultSearch}"` : null,
        ].filter(Boolean).join(' | ') || 'All Customer Vault Pieces',
        kpis: [
          { label: 'Total Vault Pieces', value: String(vaultSummary.totalItems || vaultItems.length) },
          { label: 'In Customer Vault', value: String(vaultSummary.inVaultCount || 0) },
          { label: 'In Showroom Repair', value: String(vaultSummary.inRepairCount || 0) },
          { label: 'Total Net Wt', value: formatGm(vaultSummary.totalNetWeight || 0) },
        ],
        columns: [
          { key: 'vault_code', header: 'Vault Code', widthWeight: 1.0 },
          { key: 'customer_name', header: 'Customer', widthWeight: 1.4 },
          { key: 'item_name', header: 'Jewellery Piece', widthWeight: 1.7 },
          { key: 'metal_purity', header: 'Metal / Purity', widthWeight: 1.0, pdfFormat: (_, r) => `${r.metal_name || ''} ${r.purity_name || ''}`, excelFormat: (_, r) => `${r.metal_name || ''} ${r.purity_name || ''}` },
          { key: 'huid', header: 'HUID', widthWeight: 0.9 },
          { key: 'net_weight', header: 'Net Wt (g)', align: 'right', widthWeight: 0.9, pdfFormat: (v) => formatGm(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'purchase_invoice_no', header: 'Invoice Ref', widthWeight: 1.0 },
          { key: 'ownership_status', header: 'Status', widthWeight: 1.1 },
        ],
        rows: vaultItems,
        filename: 'JewelFlow_Customer_Vault',
      };
    }

    const totDue = customers.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0);
    const totAdv = customers.reduce((s, c) => s + Number(c.advance_balance || 0), 0);
    return {
      company,
      title: 'Customer Directory & Receivable Balances',
      subtitle: 'Registered showroom clients with loyalty, advance, and receivable due',
      branchLabel,
      filtersSummary: [search ? `Search: "${search}"` : null, cityFilter ? `City: ${cityFilter}` : null, balanceFilter ? `Balance: ${balanceFilter}` : null]
        .filter(Boolean)
        .join(' | ') || 'All Customers',
      kpis: [
        { label: 'Total Customers', value: String(customers.length) },
        { label: 'Total Advance Credit', value: formatINRDecimal(totAdv) },
        { label: 'Total Receivable Due', value: formatINRDecimal(totDue) },
      ],
      columns: [
        { key: 'customer_code', header: 'Code', widthWeight: 0.9 },
        { key: 'full_name', header: 'Customer Name', widthWeight: 1.6 },
        { key: 'mobile', header: 'Mobile', widthWeight: 1.0 },
        { key: 'city', header: 'City', widthWeight: 0.9 },
        { key: 'loyalty_points', header: 'Loyalty', align: 'right', widthWeight: 0.7, excelFormat: (v) => Number(v || 0) },
        { key: 'advance_balance', header: 'Advance', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
        { key: 'outstanding_balance', header: 'Due Balance', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
      ],
      rows: customers,
      totalsRow: {
        customer_code: 'TOTAL',
        full_name: `${customers.length} customers`,
        advance_balance: Number(totAdv.toFixed(2)),
        outstanding_balance: Number(totDue.toFixed(2)),
      },
      filename: 'JewelFlow_Customers_Directory',
    };
  };

  const handleExportActiveCsv = () => {
    const rep = buildActiveCrmReport();
    downloadCsv(
      rep.filename,
      rep.columns.map((c) => c.header),
      rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
    );
  };

  const handleExportActiveExcel = () => {
    const rep = buildActiveCrmReport();
    downloadReportExcel(rep.filename, [
      {
        name: rep.title.slice(0, 28),
        title: rep.title,
        subtitle: [rep.subtitle, rep.filtersSummary].filter(Boolean).join(' | '),
        columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
        rows: rep.rows,
        totalsRow: rep.totalsRow,
      },
    ]);
  };

  const buildCustomer360Slip = (): PrintableSlipPayload | null => {
    if (!selected360) return null;
    const c = selected360.customer;
    const ledger = selected360.ledger || [];
    return {
      company: masters?.company || null,
      docType: 'CUSTOMER ACCOUNT STATEMENT',
      docNo: c.customer_code,
      docDate: new Date().toISOString().slice(0, 10),
      partyTitle: 'Customer',
      partyName: c.full_name,
      partySub: `${c.mobile || ''} · ${c.address || ''} ${c.city || ''}`,
      metaPairs: [
        { label: 'PAN / GSTIN', value: `${c.pan_masked || '—'} / ${c.gstin || 'URD'}` },
        { label: 'Loyalty Points', value: String(c.loyalty_points || 0) },
        { label: 'Gold / Silver', value: `${formatGm(selected360.stats.goldPurchasedGm)} / ${formatGm(selected360.stats.silverPurchasedGm)}` },
        { label: 'Total Purchases', value: formatINRDecimal(selected360.stats.totalSpent) },
      ],
      columns: [
        { key: 'date', header: 'Date', widthWeight: 1.0, format: (v) => formatDate(String(v || '')) },
        { key: 'particular', header: 'Particular', widthWeight: 2.3 },
        { key: 'debit', header: 'Debit', align: 'right', widthWeight: 1.1, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'credit', header: 'Credit', align: 'right', widthWeight: 1.1, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'balance', header: 'Balance', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: ledger,
      excelColumns: [
        { key: 'date', header: 'Date' },
        { key: 'particular', header: 'Particular' },
        { key: 'debit', header: 'Debit', align: 'right', format: (v) => Number(v || 0) },
        { key: 'credit', header: 'Credit', align: 'right', format: (v) => Number(v || 0) },
        { key: 'balance', header: 'Balance', align: 'right', format: (v) => Number(v || 0) },
      ],
      summaryRows: [
        { label: 'Advance Balance', value: formatINRDecimal(c.advance_balance || 0) },
        { label: 'Outstanding Receivable Due', value: formatINRDecimal(c.outstanding_balance || 0), bold: true },
      ],
      filename: `Customer_Statement_${c.customer_code}`,
    };
  };

  const buildSupplierLedgerSlip = (): PrintableSlipPayload | null => {
    if (!supplierLedger) return null;
    const s = supplierLedger.supplier;
    return {
      company: masters?.company || null,
      docType: 'SUPPLIER PAYABLE LEDGER',
      docNo: s.supplier_code,
      docDate: new Date().toISOString().slice(0, 10),
      partyTitle: 'Supplier',
      partyName: s.name,
      partySub: `${s.contact_person || ''} · ${s.mobile || ''} · GSTIN ${s.gstin || '—'}`,
      metaPairs: [
        { label: 'City / State', value: `${s.city || ''}, ${s.state || ''}` },
        { label: 'Metal Payable', value: formatGm(s.metal_payable_gm || 0) },
      ],
      columns: [
        { key: 'date', header: 'Date', widthWeight: 1.0, format: (v) => formatDate(String(v || '')) },
        { key: 'particular', header: 'Particular', widthWeight: 2.3 },
        { key: 'credit', header: 'Purchase Cr', align: 'right', widthWeight: 1.1, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'debit', header: 'Paid / Ret Dr', align: 'right', widthWeight: 1.1, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
        { key: 'balance', header: 'Payable Bal', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
      ],
      rows: supplierLedger.ledger || [],
      excelColumns: [
        { key: 'date', header: 'Date' },
        { key: 'particular', header: 'Particular' },
        { key: 'credit', header: 'Purchase Cr', align: 'right', format: (v) => Number(v || 0) },
        { key: 'debit', header: 'Paid / Ret Dr', align: 'right', format: (v) => Number(v || 0) },
        { key: 'balance', header: 'Payable Bal', align: 'right', format: (v) => Number(v || 0) },
      ],
      summaryRows: [
        { label: 'Metal Payable', value: formatGm(s.metal_payable_gm || 0) },
        { label: 'Net Cash Payable Balance', value: formatINRDecimal(s.payable_balance || 0), bold: true },
      ],
      filename: `Supplier_Ledger_${s.supplier_code}`,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Customer 360°, Leads, Appointments & Suppliers
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            Client KYC & ledgers, bridal leads pipeline, showroom appointments, customer feedback, and metal balances.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          <ExportToolbar
            onPrint={() => setReportModal(buildActiveCrmReport())}
            onPdf={() => downloadReportPdf(buildActiveCrmReport())}
            onExcel={handleExportActiveExcel}
            onCsv={handleExportActiveCsv}
          />
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'customers', l: 'Customers 360°' },
              { k: 'vault', l: 'Customer Vault' },
              { k: 'leads', l: `Leads (${leads.filter((l) => l.status !== 'Converted').length})` },
              { k: 'appointments', l: 'Appointments' },
              { k: 'feedback', l: 'Feedback' },
              { k: 'suppliers', l: 'Suppliers' },
              { k: 'metal-ledger', l: 'Metal Ledger' },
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

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Customer Directory */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#686259] dark:text-[#A39B8F] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, mobile, code, city, or Aadhaar..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-xs"
                />
              </div>
              <button
                onClick={() => setShowNewCust((v) => !v)}
                className="flex items-center gap-1 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-2 text-xs font-semibold cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
              >
                <option value="">All Cities</option>
                {uniqueCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
              >
                <option value="">All Balances</option>
                <option value="receivable">Receivable Due &gt; 0</option>
                <option value="advance">Advance Credit &gt; 0</option>
              </select>
            </div>

            {showNewCust && (
              <form
                onSubmit={handleCreateCustomer}
                className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold">New Customer Registration</p>
                  <button type="button" onClick={() => setShowNewCust(false)} className="text-[#686259] cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Name *"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                />
                <input
                  type="tel"
                  required
                  value={newMobile}
                  onChange={(e) => setNewMobile(e.target.value)}
                  placeholder="Mobile Number *"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Email"
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="City"
                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                  />
                </div>
                <textarea
                  rows={2}
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Complete Address (Street, Area, Landmark, Pincode)"
                  className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 resize-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      maxLength={10}
                      value={newPan}
                      onChange={(e) => setNewPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="PAN Card (e.g. ABCDE1234F)"
                      className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 font-mono uppercase"
                    />
                    {newPan && !PAN_REGEX.test(newPan) && (
                      <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">Format: 5 letters, 4 digits, 1 letter</p>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={14}
                    value={newAadhaar}
                    onChange={(e) => setNewAadhaar(e.target.value.replace(/[^\d\s-]/g, ''))}
                    placeholder="Aadhaar (12 digits, optional)"
                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2 font-semibold cursor-pointer"
                >
                  Save Customer
                </button>
              </form>
            )}

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    void openCustomer360(c.id);
                  }}
                  className={`w-full text-left p-3.5 hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] transition-colors cursor-pointer ${
                    (active360CustomerId ?? selected360?.customer.id) === c.id ? 'bg-[#F5EFE2]/60 dark:bg-[#1C2029]' : ''
                  }`}
                >
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{c.full_name}</span>
                    <span className="font-mono text-[#686259] dark:text-[#A39B8F]">{c.customer_code}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#686259] dark:text-[#A39B8F] mt-1 gap-2">
                    <span className="truncate">
                      {c.mobile} · {c.city}
                      {c.pan_masked ? ` · PAN ${c.pan_masked}` : ''}
                      {c.aadhaar_masked ? ` · UID ${c.aadhaar_masked}` : ''}
                    </span>
                    {c.outstanding_balance > 0 && (
                      <span className="font-mono text-red-700 dark:text-red-400 font-semibold shrink-0">
                        Due {formatINR(c.outstanding_balance)}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Customer 360° Panel */}
          <div className="lg:col-span-8 space-y-5">
            {loading360 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-5 py-4 text-xs text-[#686259] dark:text-[#A39B8F] flex items-center justify-between">
                <span>Loading complete Customer 360° profile, invoices, savings, vault &amp; ledgers...</span>
                <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">Fetching</span>
              </div>
            )}

            {error360 && (
              <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 px-5 py-4 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-red-800 dark:text-red-300">Unable to load Customer 360° details</p>
                  <p className="text-red-700 dark:text-red-400 mt-0.5">{error360.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void openCustomer360(error360.id);
                  }}
                  className="rounded-lg bg-red-700 hover:bg-red-800 text-white px-3.5 py-1.5 font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {!loading360 && !error360 && !selected360 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-10 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
                Select a customer from the directory to view complete Customer 360° KYC, invoices, savings, orders, vault pieces, and ledgers.
              </div>
            )}

            {selected360 && (
            <div className="space-y-5">
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4">
                <div className="flex flex-wrap justify-between gap-4 border-b border-[#E6E0D4] dark:border-[#282C38] pb-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#8F6824] dark:text-[#E8C882] font-semibold">
                      {selected360.customer.customer_code} · Loyalty {selected360.customer.loyalty_points} pts
                    </p>
                    <h2 className="font-display text-2xl font-semibold mt-0.5">
                      {selected360.customer.full_name}
                    </h2>
                    <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {selected360.customer.mobile} · {selected360.customer.email || 'No email'}
                    </p>
                    <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {[selected360.customer.address, selected360.customer.city, selected360.customer.state].filter(Boolean).join(', ') || 'No address saved'}
                    </p>
                  </div>
                  <div className="text-right text-xs font-mono space-y-1 shrink-0">
                    <div className="flex items-center justify-end gap-1.5">
                      <span>
                        PAN:{' '}
                        {showFullPan && selected360.customer.canViewFullPan
                          ? selected360.customer.full_pan || selected360.customer.pan || '—'
                          : selected360.customer.pan_masked || '—'}
                      </span>
                      {selected360.customer.canViewFullPan && (selected360.customer.full_pan || selected360.customer.pan_masked) && (
                        <button
                          type="button"
                          onClick={() => setShowFullPan((v) => !v)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#E6E0D4] dark:border-[#282C38] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:border-[#B68938] cursor-pointer"
                          title="Authorized staff PAN view toggle"
                        >
                          {showFullPan ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {showFullPan ? 'Hide' : 'Show'}
                        </button>
                      )}
                    </div>
                    <p className="text-[#686259] dark:text-[#A39B8F]">GSTIN: {selected360.customer.gstin || 'URD'}</p>
                    <p className="text-[#686259] dark:text-[#A39B8F]">Aadhaar: {selected360.customer.aadhaar_masked || '—'}</p>
                    {can('update') && (
                      <button
                        type="button"
                        onClick={startEditCustomer}
                        className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 font-sans text-[11px] font-semibold hover:border-[#B68938] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Edit Profile
                      </button>
                    )}
                  </div>
                </div>

                {editingCust && (
                  <form
                    onSubmit={handleUpdateCustomer}
                    className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs"
                  >
                    <input type="text" required value={ecForm.fullName} onChange={(e) => setEcForm({ ...ecForm, fullName: e.target.value })} placeholder="Full Name *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                    <input type="tel" required value={ecForm.mobile} onChange={(e) => setEcForm({ ...ecForm, mobile: e.target.value })} placeholder="Mobile *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                    <input type="email" value={ecForm.email} onChange={(e) => setEcForm({ ...ecForm, email: e.target.value })} placeholder="Email" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                    <input type="text" value={ecForm.address} onChange={(e) => setEcForm({ ...ecForm, address: e.target.value })} placeholder="Complete Address" className="sm:col-span-2 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                    <input type="text" value={ecForm.city} onChange={(e) => setEcForm({ ...ecForm, city: e.target.value })} placeholder="City" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5" />
                    <input
                      type="text"
                      maxLength={10}
                      disabled={ecForm.clearPan}
                      value={ecForm.pan}
                      onChange={(e) => setEcForm({ ...ecForm, pan: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                      placeholder={selected360.customer.pan_masked ? `PAN (Saved: ${selected360.customer.pan_masked})` : 'PAN Card (ABCDE1234F)'}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono uppercase disabled:opacity-50"
                    />
                    <input type="text" value={ecForm.gstin} onChange={(e) => setEcForm({ ...ecForm, gstin: e.target.value.toUpperCase() })} placeholder="GSTIN" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono uppercase" />
                    <input
                      type="text"
                      maxLength={14}
                      disabled={ecForm.clearAadhaar}
                      value={ecForm.aadhaar}
                      onChange={(e) => setEcForm({ ...ecForm, aadhaar: e.target.value.replace(/[^\d\s-]/g, '') })}
                      placeholder={selected360.customer.aadhaar_masked ? `New Aadhaar (Saved: ${selected360.customer.aadhaar_masked})` : 'Aadhaar (12 digits, optional)'}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono disabled:opacity-50"
                    />
                    {selected360.customer.pan_masked && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[#686259] dark:text-[#A39B8F] cursor-pointer px-1">
                        <input
                          type="checkbox"
                          checked={ecForm.clearPan}
                          onChange={(e) => setEcForm({ ...ecForm, clearPan: e.target.checked, pan: e.target.checked ? '' : ecForm.pan })}
                        />
                        Remove PAN
                      </label>
                    )}
                    {selected360.customer.aadhaar_masked && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[#686259] dark:text-[#A39B8F] cursor-pointer px-1">
                        <input
                          type="checkbox"
                          checked={ecForm.clearAadhaar}
                          onChange={(e) =>
                            setEcForm({
                              ...ecForm,
                              clearAadhaar: e.target.checked,
                              aadhaar: e.target.checked ? '' : ecForm.aadhaar,
                            })
                          }
                        />
                        Remove Aadhaar
                      </label>
                    )}
                    <div className="sm:col-span-3 flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingCust(false)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-1.5 cursor-pointer">
                        Cancel
                      </button>
                      <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-1.5 font-semibold cursor-pointer">
                        Save Changes
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <span className="text-[#686259] dark:text-[#A39B8F]">Total Purchases</span>
                    <p className="font-mono font-bold text-sm mt-0.5">{formatINR(selected360.stats.totalSpent)}</p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <span className="text-[#686259] dark:text-[#A39B8F]">Gold / Silver Bought</span>
                    <p className="font-mono font-bold text-sm mt-0.5">
                      {formatGm(selected360.stats.goldPurchasedGm)} / {formatGm(selected360.stats.silverPurchasedGm)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <span className="text-[#686259] dark:text-[#A39B8F]">Advance Balance</span>
                    <p className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {formatINR(selected360.customer.advance_balance)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <span className="text-[#686259] dark:text-[#A39B8F]">Outstanding Due</span>
                    <p className="font-mono font-bold text-sm text-red-700 dark:text-red-400 mt-0.5">
                      {formatINR(selected360.customer.outstanding_balance)}
                    </p>
                  </div>
                </div>

                {/* Separate Action Cards: Collect Payment Receipt & Log Follow-up / Note */}
                <div className="space-y-4 pt-2">
                  {/* Collect Payment Receipt Card */}
                  <form
                    onSubmit={handleCollectPayment}
                    className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] p-4 space-y-2.5 text-xs overflow-hidden"
                  >
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6] flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#B68938] shrink-0" />
                      <span>Collect Payment Receipt</span>
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
                      <select
                        value={payMode}
                        onChange={(e) => setPayMode(e.target.value)}
                        className="shrink-0 sm:w-28 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 text-xs focus:border-[#B68938] focus:outline-none"
                      >
                        <option value="UPI">UPI</option>
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                        <option value="Bank">Bank</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="Enter receipt amount (₹)"
                        className="flex-1 min-w-0 w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2 font-mono text-xs focus:border-[#B68938] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="shrink-0 sm:w-auto w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-5 py-2 font-semibold hover:bg-[#232732] dark:hover:bg-[#E8C882] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Receive
                      </button>
                    </div>
                  </form>

                  {/* Log Follow-up / Note Card + Persisted History (Strictly Internal & Private) */}
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/50 dark:bg-[#1C2029]/40 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PhoneCall className="w-3.5 h-3.5 text-[#B68938] shrink-0" />
                        <h4 className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                          Log Customer Follow-up &amp; Notes
                        </h4>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#686259] dark:text-[#A39B8F]">
                          <Lock className="w-3 h-3 text-[#B68938]" /> Internal Only (Never printed on customer bills/PDFs)
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-[#686259] dark:text-[#A39B8F]">
                        {(selected360.interactions || []).length} saved
                      </span>
                    </div>

                    <form onSubmit={handleAddInteraction} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Type</label>
                        <select
                          value={intType}
                          onChange={(e) => setIntType(e.target.value)}
                          className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-2 text-xs"
                        >
                          <option value="Follow-up">Follow-up</option>
                          <option value="Call">Call</option>
                          <option value="Visit">Showroom Visit</option>
                          <option value="Reminder">Reminder</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Follow-up Date</label>
                        <input
                          type="date"
                          value={intFollowUpDate}
                          onChange={(e) => setIntFollowUpDate(e.target.value)}
                          className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-2 font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Time</label>
                        <input
                          type="time"
                          value={intFollowUpTime}
                          onChange={(e) => setIntFollowUpTime(e.target.value)}
                          className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-2 font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] font-medium text-[#686259] dark:text-[#A39B8F] mb-1">Subject / Summary *</label>
                        <input
                          type="text"
                          required
                          value={intSubject}
                          onChange={(e) => setIntSubject(e.target.value)}
                          placeholder="e.g., Bridal bangle selection follow-up"
                          className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-9">
                        <input
                          type="text"
                          value={intNotes}
                          onChange={(e) => setIntNotes(e.target.value)}
                          placeholder="Detailed private staff notes (preferred design, budget, next action)..."
                          className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={savingNote}
                          className="w-full rounded-lg bg-[#B68938] hover:bg-[#9C732C] text-white px-4 py-2 font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {savingNote ? 'Saving...' : 'Save Note'}
                        </button>
                      </div>
                    </form>

                    {(selected360.interactions || []).length === 0 ? (
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] pt-1">
                        No follow-up notes logged yet for this customer.
                      </p>
                    ) : (
                      <div className="space-y-2 pt-2 border-t border-[#E6E0D4] dark:border-[#282C38] max-h-64 overflow-y-auto pr-0.5">
                        {(selected360.interactions || []).map((note: any) => (
                          <div
                            key={note.id}
                            className="rounded-md border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] p-3 space-y-2"
                          >
                            {editingNoteId === note.id ? (
                              <form
                                onSubmit={(e) => handleSaveEditInteraction(e, note.id)}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                              >
                                <div className="sm:col-span-3">
                                  <select
                                    value={editNoteForm.interactionType}
                                    onChange={(e) => setEditNoteForm((p) => ({ ...p, interactionType: e.target.value }))}
                                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5 text-xs"
                                  >
                                    <option value="Follow-up">Follow-up</option>
                                    <option value="Call">Call</option>
                                    <option value="Visit">Showroom Visit</option>
                                    <option value="Reminder">Reminder</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-3">
                                  <input
                                    type="date"
                                    value={editNoteForm.followUpDate}
                                    onChange={(e) => setEditNoteForm((p) => ({ ...p, followUpDate: e.target.value }))}
                                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5 font-mono text-xs"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <input
                                    type="time"
                                    value={editNoteForm.followUpTime}
                                    onChange={(e) => setEditNoteForm((p) => ({ ...p, followUpTime: e.target.value }))}
                                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1.5 font-mono text-xs"
                                  />
                                </div>
                                <div className="sm:col-span-4 flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingNoteId(null)}
                                    className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={updatingNote}
                                    className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {updatingNote ? 'Saving...' : 'Update'}
                                  </button>
                                </div>
                                <div className="sm:col-span-6">
                                  <input
                                    type="text"
                                    required
                                    value={editNoteForm.subject}
                                    onChange={(e) => setEditNoteForm((p) => ({ ...p, subject: e.target.value }))}
                                    placeholder="Subject *"
                                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                                <div className="sm:col-span-6">
                                  <input
                                    type="text"
                                    value={editNoteForm.notes}
                                    onChange={(e) => setEditNoteForm((p) => ({ ...p, notes: e.target.value }))}
                                    placeholder="Private notes"
                                    className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              </form>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="font-semibold text-[#8F6824] dark:text-[#E8C882] uppercase tracking-wide">
                                      {note.interaction_type || 'Note'}
                                    </span>
                                    {(note.follow_up_date || note.follow_up_time) && (
                                      <span className="font-mono text-[#686259] dark:text-[#A39B8F]">
                                        · Follow-up: {note.follow_up_date ? formatDate(note.follow_up_date) : 'Scheduled'}{' '}
                                        {note.follow_up_time || ''}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-medium text-[#1C1917] dark:text-[#F3EFE6] break-words">
                                    {note.subject || note.notes}
                                  </p>
                                  {note.notes && note.subject && note.notes.trim() !== note.subject.trim() && (
                                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] break-words">
                                      {note.notes}
                                    </p>
                                  )}
                                </div>
                                <div className="shrink-0 flex sm:flex-col items-end justify-between gap-1 text-[10px] font-mono text-[#686259] dark:text-[#A39B8F] sm:text-right">
                                  <div>
                                    <div>{formatDateTime(note.created_at)}</div>
                                    {note.created_by && <div>by {note.created_by}</div>}
                                    {note.updated_by && <div className="text-[#8F6824] dark:text-[#E8C882]">Edited by {note.updated_by}</div>}
                                  </div>
                                  {can('update') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingNoteId(note.id);
                                        setEditNoteForm({
                                          interactionType: note.interaction_type || 'Follow-up',
                                          subject: note.subject || '',
                                          notes: note.notes || '',
                                          followUpDate: note.follow_up_date || '',
                                          followUpTime: note.follow_up_time || '',
                                        });
                                      }}
                                      className="font-sans text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* KYC Documents Upload & Vault */}
                <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold flex items-center gap-1.5">
                      <FileUp className="w-3.5 h-3.5 text-[#B68938]" /> Customer KYC &amp; Reference Documents ({(selected360.documents || []).length})
                    </p>
                    {can('create') && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={docType}
                          onChange={(e) => setDocType(e.target.value)}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1"
                        >
                          <option value="PAN Card">PAN Card</option>
                          <option value="Aadhaar KYC">Aadhaar KYC</option>
                          <option value="Passport">Passport</option>
                          <option value="Form 60">Form 60</option>
                        </select>
                        <input
                          type="text"
                          value={docNumber}
                          onChange={(e) => setDocNumber(e.target.value)}
                          placeholder="Doc No (e.g. ABCDE1234F)"
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono w-36"
                        />
                        <label className="inline-flex items-center gap-1 rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-2.5 py-1 font-semibold cursor-pointer">
                          <FileUp className="w-3 h-3" />
                          <span>{uploadingDoc ? 'Uploading...' : 'Upload'}</span>
                          <input type="file" onChange={handleUploadCustomerDoc} className="hidden" />
                        </label>
                      </div>
                    )}
                  </div>
                  {(selected360.documents || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selected360.documents.map((doc: any) => (
                        <div key={doc.id} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] px-3 py-2">
                          <div>
                            <p className="font-semibold">{doc.doc_type}</p>
                            <p className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                              {doc.doc_number || 'Attached'} · {doc.status}
                            </p>
                          </div>
                          {doc.file_path && (
                            <a
                              href={doc.file_path}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#8F6824] dark:text-[#E8C882] font-semibold hover:underline"
                            >
                              View
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Linked Saving Accounts, Custom Orders & Customer Vault Summary */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/50 dark:bg-[#1C2029]/40 p-3.5 space-y-2">
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      Monthly Savings ({(selected360.savingAccounts || []).length})
                    </p>
                    {(selected360.savingAccounts || []).length === 0 ? (
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">No saving accounts.</p>
                    ) : (
                      (selected360.savingAccounts || []).slice(0, 3).map((sa: any) => (
                        <div key={sa.id} className="flex justify-between gap-2 text-[11px]">
                          <span className="font-mono truncate">{sa.account_no}</span>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatINRDecimal(sa.available_balance)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/50 dark:bg-[#1C2029]/40 p-3.5 space-y-2">
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      Custom Orders ({(selected360.jewelleryOrders || []).length})
                    </p>
                    {(selected360.jewelleryOrders || []).length === 0 ? (
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">No custom jewellery orders.</p>
                    ) : (
                      (selected360.jewelleryOrders || []).slice(0, 3).map((ord: any) => (
                        <div key={ord.id} className="flex justify-between gap-2 text-[11px]">
                          <span className="truncate">{ord.order_no} · {ord.item_name}</span>
                          <span className="font-semibold text-[#8F6824] dark:text-[#E8C882] shrink-0">{ord.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/50 dark:bg-[#1C2029]/40 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                        Customer Vault ({(selected360.vaultItems || []).length})
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setVaultCustFilter(String(selected360.customer.id));
                          setTab('vault');
                        }}
                        className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                      >
                        Open Vault
                      </button>
                    </div>
                    {(selected360.vaultItems || []).length === 0 ? (
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">No pieces in vault yet.</p>
                    ) : (
                      (selected360.vaultItems || []).slice(0, 3).map((vi: any) => (
                        <div key={vi.id} className="flex justify-between gap-2 text-[11px]">
                          <span className="truncate">{vi.vault_code} · {vi.item_name}</span>
                          <span className="font-mono shrink-0">{formatGm(vi.net_weight)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Complete Customer 360° Activity Tabs (Invoices, Orders, Savings, Vault, Old Gold, Repairs, Quotes, Schemes) */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden text-xs">
                <div className="px-4 pt-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap gap-4 overflow-x-auto">
                  {[
                    { id: 'invoices', label: `Invoices (${(selected360.invoices || []).length})` },
                    { id: 'orders', label: `Custom Orders (${(selected360.jewelleryOrders || []).length})` },
                    { id: 'savings', label: `Savings (${(selected360.savingAccounts || []).length})` },
                    { id: 'vault', label: `Vault (${(selected360.vaultItems || []).length})` },
                    { id: 'old-gold', label: `Old Gold (${(selected360.oldGold || []).length})` },
                    { id: 'repairs', label: `Repairs (${(selected360.repairs || []).length})` },
                    { id: 'quotations', label: `Quotations (${(selected360.quotations || []).length})` },
                    { id: 'schemes', label: `Schemes (${(selected360.schemes || []).length})` },
                  ].map((dt) => (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => setDetail360Tab(dt.id as any)}
                      className={`pb-2.5 border-b-2 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        detail360Tab === dt.id
                          ? 'border-[#B68938] text-[#8F6824] dark:text-[#E8C882]'
                          : 'border-transparent text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6]'
                      }`}
                    >
                      {dt.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 overflow-x-auto">
                  {detail360Tab === 'invoices' && (
                    (selected360.invoices || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No sales invoices recorded for this customer yet.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Invoice #</th>
                            <th className="text-left py-2 pr-3">Date</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2 pr-3">Total</th>
                            <th className="text-right py-2 pr-3">Paid</th>
                            <th className="text-right py-2">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.invoices.map((inv: any) => (
                            <tr key={inv.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{inv.invoice_no}</td>
                              <td className="py-2 pr-3 font-mono">{formatDate(inv.invoice_date)}</td>
                              <td className="py-2 pr-3">{inv.status}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatINRDecimal(inv.total_amount)}</td>
                              <td className="py-2 pr-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatINRDecimal(inv.paid_amount)}</td>
                              <td className="py-2 text-right font-mono">{formatINRDecimal(inv.balance_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'orders' && (
                    (selected360.jewelleryOrders || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No custom jewellery orders for this customer.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Order #</th>
                            <th className="text-left py-2 pr-3">Item</th>
                            <th className="text-left py-2 pr-3">Purity / Wt</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2 pr-3">Total</th>
                            <th className="text-right py-2">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.jewelleryOrders.map((ord: any) => (
                            <tr key={ord.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{ord.order_no}</td>
                              <td className="py-2 pr-3">{ord.item_name}{ord.final_invoice_no ? ` (${ord.final_invoice_no})` : ''}</td>
                              <td className="py-2 pr-3 font-mono">{ord.metal_name} {ord.purity_name} · {formatGm(ord.net_weight)}</td>
                              <td className="py-2 pr-3">{ord.status}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatINRDecimal(ord.total_amount)}</td>
                              <td className="py-2 text-right font-mono">{formatINRDecimal(ord.remaining_balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'savings' && (
                    (selected360.savingAccounts || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No monthly saving accounts linked.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Account #</th>
                            <th className="text-left py-2 pr-3">Plan</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2 pr-3">Deposited</th>
                            <th className="text-right py-2 pr-3">Adjusted</th>
                            <th className="text-right py-2">Available</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.savingAccounts.map((sa: any) => (
                            <tr key={sa.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{sa.account_no}</td>
                              <td className="py-2 pr-3">{sa.scheme_name}</td>
                              <td className="py-2 pr-3">{sa.status}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatINRDecimal(sa.total_deposited)}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatINRDecimal(sa.total_adjusted)}</td>
                              <td className="py-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatINRDecimal(sa.available_balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'vault' && (
                    (selected360.vaultItems || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No client-owned jewellery pieces recorded in Customer Vault yet.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Vault Code</th>
                            <th className="text-left py-2 pr-3">Item</th>
                            <th className="text-left py-2 pr-3">Purity / HUID</th>
                            <th className="text-right py-2 pr-3">Net Wt</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.vaultItems.map((vi: any) => (
                            <tr key={vi.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{vi.vault_code}</td>
                              <td className="py-2 pr-3">{vi.item_name}</td>
                              <td className="py-2 pr-3 font-mono">{vi.metal_name} {vi.purity_name}{vi.huid ? ` · ${vi.huid}` : ''}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatGm(vi.net_weight)}</td>
                              <td className="py-2 pr-3">{vi.ownership_status}</td>
                              <td className="py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVaultCustFilter(String(selected360.customer.id));
                                    setTab('vault');
                                    void openVaultItemDetail(vi.id);
                                  }}
                                  className="text-[#8F6824] dark:text-[#E8C882] font-semibold hover:underline cursor-pointer"
                                >
                                  Inspect
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'old-gold' && (
                    (selected360.oldGold || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No old gold exchanges recorded.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Exchange #</th>
                            <th className="text-left py-2 pr-3">Item</th>
                            <th className="text-left py-2 pr-3">Purity</th>
                            <th className="text-right py-2 pr-3">Net / Fine Wt</th>
                            <th className="text-right py-2">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.oldGold.map((og: any) => (
                            <tr key={og.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{og.exchange_no}</td>
                              <td className="py-2 pr-3">{og.item_description}</td>
                              <td className="py-2 pr-3 font-mono">{og.purity_label || `${og.purity_percent}%`}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatGm(og.net_weight)} / {formatGm(og.fine_gold_gm)}</td>
                              <td className="py-2 text-right font-mono font-semibold">{formatINRDecimal(og.final_value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'repairs' && (
                    (selected360.repairs || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No repair jobs recorded.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Repair #</th>
                            <th className="text-left py-2 pr-3">Ornament</th>
                            <th className="text-left py-2 pr-3">Expected</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2">Charges</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.repairs.map((rp: any) => (
                            <tr key={rp.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{rp.repair_no}</td>
                              <td className="py-2 pr-3">{rp.ornament_name}</td>
                              <td className="py-2 pr-3 font-mono">{formatDate(rp.expected_date)}</td>
                              <td className="py-2 pr-3">{rp.status}</td>
                              <td className="py-2 text-right font-mono">{formatINRDecimal(rp.final_charges || rp.estimated_cost)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'quotations' && (
                    (selected360.quotations || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No showroom quotations recorded.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Quote #</th>
                            <th className="text-left py-2 pr-3">Date</th>
                            <th className="text-left py-2 pr-3">Valid Until</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.quotations.map((qtn: any) => (
                            <tr key={qtn.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{qtn.quote_no}</td>
                              <td className="py-2 pr-3 font-mono">{formatDate(qtn.quote_date)}</td>
                              <td className="py-2 pr-3 font-mono">{formatDate(qtn.valid_until)}</td>
                              <td className="py-2 pr-3">{qtn.status}</td>
                              <td className="py-2 text-right font-mono">{formatINRDecimal(qtn.total_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}

                  {detail360Tab === 'schemes' && (
                    (selected360.schemes || []).length === 0 ? (
                      <p className="text-[#686259] dark:text-[#A39B8F] py-2">No legacy gold schemes enrolled.</p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="text-[#686259] dark:text-[#A39B8F] border-b border-[#E6E0D4] dark:border-[#282C38]">
                          <tr>
                            <th className="text-left py-2 pr-3">Enrollment #</th>
                            <th className="text-left py-2 pr-3">Scheme</th>
                            <th className="text-left py-2 pr-3">Status</th>
                            <th className="text-right py-2 pr-3">Monthly</th>
                            <th className="text-right py-2">Paid</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                          {selected360.schemes.map((sc: any) => (
                            <tr key={sc.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{sc.enrollment_no}</td>
                              <td className="py-2 pr-3">{sc.scheme_name}</td>
                              <td className="py-2 pr-3">{sc.status}</td>
                              <td className="py-2 pr-3 text-right font-mono">{formatINRDecimal(sc.monthly_amount)}</td>
                              <td className="py-2 text-right font-mono">{formatINRDecimal(sc.total_paid)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}
                </div>
              </div>

              {/* Financial Ledger */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-[#B68938]" /> Customer Financial Ledger
                  </span>
                  <ExportToolbar
                    compact
                    onPrint={() => {
                      const slip = buildCustomer360Slip();
                      if (slip) setSlipModal(slip);
                    }}
                    onPdf={() => {
                      const slip = buildCustomer360Slip();
                      if (slip) downloadSlipPdf(slip);
                    }}
                    onExcel={() => {
                      const c = selected360.customer;
                      downloadReportExcel(`Customer_Statement_${c.customer_code}`, [
                        {
                          name: 'Financial Ledger',
                          title: `${c.full_name} (${c.customer_code}) — Financial Account Statement`,
                          columns: [
                            { key: 'date', header: 'Date' },
                            { key: 'particular', header: 'Particular' },
                            { key: 'debit', header: 'Debit', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'credit', header: 'Credit', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'balance', header: 'Balance', align: 'right', format: (v) => Number(v || 0) },
                          ],
                          rows: selected360.ledger || [],
                        },
                        {
                          name: 'Metal Ledger',
                          title: `${c.full_name} — Fine Metal Ledger`,
                          columns: [
                            { key: 'txn_date', header: 'Date' },
                            { key: 'metal_name', header: 'Metal' },
                            { key: 'purity_code', header: 'Purity' },
                            { key: 'particular', header: 'Particular' },
                            { key: 'fine_weight_in', header: 'Fine In (g)', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'fine_weight_out', header: 'Fine Out (g)', align: 'right', format: (v) => Number(v || 0) },
                            { key: 'fine_balance', header: 'Balance (g)', align: 'right', format: (v) => Number(v || 0) },
                          ],
                          rows: selected360.metalLedger || [],
                        },
                      ]);
                    }}
                    onCsv={() => {
                      const c = selected360.customer;
                      downloadCsv(
                        `Customer_Statement_${c.customer_code}`,
                        ['Date', 'Particular', 'Debit', 'Credit', 'Balance'],
                        (selected360.ledger || []).map((r: any) => [r.date, r.particular, r.debit || 0, r.credit || 0, r.balance || 0])
                      );
                    }}
                  />
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Particular</th>
                      <th className="text-right px-4 py-2.5">Debit</th>
                      <th className="text-right px-4 py-2.5">Credit</th>
                      <th className="text-right px-4 py-2.5">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {selected360.ledger.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-4 text-center text-[#686259] dark:text-[#A39B8F]">
                          No ledger postings yet.
                        </td>
                      </tr>
                    ) : (
                      selected360.ledger.map((row: any, i: number) => (
                        <tr key={i}>
                          <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(row.date)}</td>
                          <td className="px-4 py-2.5">{row.particular}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {row.debit > 0 ? formatINR(row.debit) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {row.credit > 0 ? formatINR(row.credit) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatINR(row.balance)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Customer Metal Ledger */}
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] text-xs font-semibold flex items-center gap-2">
                  <Scale className="w-3.5 h-3.5 text-[#B68938]" /> Customer Metal Ledger ({(selected360.metalLedger || []).length})
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Metal</th>
                      <th className="text-left px-4 py-2.5">Particular</th>
                      <th className="text-right px-4 py-2.5">Fine In (g)</th>
                      <th className="text-right px-4 py-2.5">Fine Out (g)</th>
                      <th className="text-right px-4 py-2.5">Fine Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {(selected360.metalLedger || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-4 text-center text-[#686259] dark:text-[#A39B8F]">
                          No metal ledger movements for this customer.
                        </td>
                      </tr>
                    ) : (
                      selected360.metalLedger.map((ml: any) => (
                        <tr key={ml.id}>
                          <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(ml.txn_date)}</td>
                          <td className="px-4 py-2.5">{ml.metal_name} {ml.purity_code}</td>
                          <td className="px-4 py-2.5">{ml.particular} ({ml.reference_id})</td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{ml.fine_weight_in || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">{ml.fine_weight_out || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatGm(ml.fine_balance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* CUSTOMER VAULT TAB (Strictly Isolated from Showroom Stock) */}
      {tab === 'vault' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2 text-[#1C1917] dark:text-[#F3EFE6]">
                <ShieldCheck className="w-4 h-4 text-[#B68938]" /> Customer Vault — Client-Owned Jewellery
              </h2>
              <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                Auto-synced with billed showroom sales &amp; delivered custom orders. Strictly separate from showroom stock inventory.
              </p>
            </div>
            {can('create') && (
              <button
                type="button"
                onClick={() => {
                  setVaultForm((p) => ({
                    ...p,
                    customerId: vaultCustFilter || (customers[0]?.id ? String(customers[0].id) : ''),
                  }));
                  setShowAddVaultModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add Customer Vault Piece
              </button>
            )}
          </div>

          {vaultError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 px-5 py-3.5 text-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-red-800 dark:text-red-300">Customer Vault could not be loaded</p>
                <p className="text-red-700 dark:text-red-400 mt-0.5">{vaultError}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  loadVault().catch((e) => notify('error', 'Vault Load Error', e.message));
                }}
                className="rounded-lg bg-red-700 hover:bg-red-800 text-white px-3.5 py-1.5 font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {vaultLoading && (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] px-4 py-2.5 text-xs text-[#686259] dark:text-[#A39B8F]">
              Loading Customer Vault items...
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <span className="text-[#686259] dark:text-[#A39B8F]">Vault Pieces</span>
              <p className="font-mono font-bold text-lg mt-1">{vaultSummary.totalItems}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <span className="text-[#686259] dark:text-[#A39B8F]">In Customer Vault</span>
              <p className="font-mono font-bold text-lg text-emerald-700 dark:text-emerald-400 mt-1">{vaultSummary.inVaultCount}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <span className="text-[#686259] dark:text-[#A39B8F]">In Showroom Repair</span>
              <p className="font-mono font-bold text-lg text-amber-700 dark:text-amber-400 mt-1">{vaultSummary.inRepairCount}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <span className="text-[#686259] dark:text-[#A39B8F]">Total Net Weight</span>
              <p className="font-mono font-bold text-lg mt-1">{formatGm(vaultSummary.totalNetWeight)}</p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4">
              <span className="text-[#686259] dark:text-[#A39B8F]">Recorded Valuation</span>
              <p className="font-mono font-bold text-lg text-[#8F6824] dark:text-[#E8C882] mt-1">{formatINR(vaultSummary.totalPurchaseValue)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="relative col-span-2">
                  <Search className="w-3.5 h-3.5 text-[#686259] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={vaultSearch}
                    onChange={(e) => setVaultSearch(e.target.value)}
                    placeholder="Search vault code, item, HUID, invoice #, customer..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820]"
                  />
                </div>
                <select
                  value={vaultCustFilter}
                  onChange={(e) => setVaultCustFilter(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                >
                  <option value="">All Customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name}</option>
                  ))}
                </select>
                <select
                  value={vaultStatusFilter}
                  onChange={(e) => setVaultStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                >
                  <option value="">All Statuses</option>
                  <option value="In Customer Vault">In Customer Vault</option>
                  <option value="In Showroom for Repair">In Showroom for Repair</option>
                  <option value="Exchanged">Exchanged</option>
                  <option value="Transferred Ownership">Transferred Ownership</option>
                  <option value="Released">Released</option>
                </select>
                <select
                  value={vaultMetalFilter}
                  onChange={(e) => setVaultMetalFilter(e.target.value)}
                  className="col-span-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                >
                  <option value="">All Metals</option>
                  <option value="Gold">Gold</option>
                  <option value="Silver">Silver</option>
                  <option value="Platinum">Platinum</option>
                </select>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38] max-h-[600px] overflow-y-auto">
                {vaultItems.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
                    No customer vault pieces match these filters.
                  </p>
                ) : (
                  vaultItems.map((vi) => (
                    <button
                      key={vi.id}
                      type="button"
                      onClick={() => openVaultItemDetail(vi.id)}
                      className={`w-full text-left p-3.5 hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] transition-colors cursor-pointer flex gap-3 items-start ${
                        selectedVaultDetail?.item?.id === vi.id ? 'bg-[#F5EFE2]/60 dark:bg-[#1C2029]' : ''
                      }`}
                    >
                      {vi.photo_url ? (
                        <img
                          src={vi.photo_url}
                          alt={vi.item_name}
                          className="w-12 h-12 rounded-lg object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-center text-[#B68938] shrink-0">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="font-semibold truncate">{vi.item_name}</span>
                          <span className="font-mono text-[#8F6824] dark:text-[#E8C882] shrink-0">{vi.vault_code}</span>
                        </div>
                        <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] truncate mt-0.5">
                          {vi.customer_name} · {vi.metal_name} {vi.purity_name} · {formatGm(vi.net_weight)}
                        </p>
                        <div className="flex justify-between text-[10px] mt-1">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{vi.ownership_status}</span>
                          {vi.purchase_invoice_no && <span className="font-mono text-[#686259]">Inv: {vi.purchase_invoice_no}</span>}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              {selectedVaultDetail ? (
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E0D4] dark:border-[#282C38] pb-4">
                    <div className="flex items-start gap-3">
                      {selectedVaultDetail.item.photo_url ? (
                        <img
                          src={selectedVaultDetail.item.photo_url}
                          alt={selectedVaultDetail.item.item_name}
                          className="w-20 h-20 rounded-xl object-cover border border-[#E6E0D4] dark:border-[#282C38]"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-xl bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-center text-[#B68938]">
                          <ShieldCheck className="w-7 h-7" />
                        </div>
                      )}
                      <div>
                        <p className="font-mono font-bold text-[#8F6824] dark:text-[#E8C882]">
                          {selectedVaultDetail.item.vault_code} · {selectedVaultDetail.item.source_type}
                        </p>
                        <h3 className="font-display text-xl font-semibold mt-0.5">{selectedVaultDetail.item.item_name}</h3>
                        <p className="text-[#686259] dark:text-[#A39B8F]">
                          Owner: <strong>{selectedVaultDetail.item.customer_name}</strong> ({selectedVaultDetail.item.customer_mobile})
                        </p>
                      </div>
                    </div>
                    <div className="text-right space-y-1.5">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {selectedVaultDetail.item.ownership_status}
                      </p>
                      {can('update') && (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditVaultItem(selectedVaultDetail.item)}
                            className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 font-semibold hover:border-[#B68938] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit Piece
                          </button>
                          <label className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 font-semibold hover:border-[#B68938] cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            <span>{vaultUploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadVaultPhoto(selectedVaultDetail.item.id, file);
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <div>
                      <span className="text-[#686259] block">Metal / Purity</span>
                      <span className="font-semibold">{selectedVaultDetail.item.metal_name} {selectedVaultDetail.item.purity_name}</span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">Gross / Net Wt</span>
                      <span className="font-mono font-semibold">
                        {formatGm(selectedVaultDetail.item.gross_weight)} / {formatGm(selectedVaultDetail.item.net_weight)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">HUID / Size</span>
                      <span className="font-mono font-semibold">
                        {selectedVaultDetail.item.huid || '—'} · {selectedVaultDetail.item.size || 'Std'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#686259] block">Purchase Ref / Value</span>
                      <span className="font-mono font-semibold">
                        {selectedVaultDetail.item.purchase_invoice_no || 'Personal'} · {formatINRDecimal(selectedVaultDetail.item.purchase_value)}
                      </span>
                    </div>
                  </div>

                  {can('create') && (
                    <form
                      onSubmit={handleLogVaultEvent}
                      className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4]/50 dark:bg-[#1C2029]/40 p-3.5 space-y-2.5"
                    >
                      <p className="font-semibold">Log Vault Event (Repair / Exchange / Transfer / Valuation)</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <select
                          value={vaultEventForm.eventType}
                          onChange={(e) => setVaultEventForm((p) => ({ ...p, eventType: e.target.value }))}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5"
                        >
                          <option value="Repair Intake">Repair Intake</option>
                          <option value="Repair Completed">Repair Completed</option>
                          <option value="Exchange">Exchange</option>
                          <option value="Ownership Transfer">Ownership Transfer</option>
                          <option value="Valuation">Valuation</option>
                          <option value="Release">Release</option>
                        </select>
                        <input
                          type="date"
                          value={vaultEventForm.eventDate}
                          onChange={(e) => setVaultEventForm((p) => ({ ...p, eventDate: e.target.value }))}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono"
                        />
                        <input
                          type="text"
                          value={vaultEventForm.referenceNo}
                          onChange={(e) => setVaultEventForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="Ref / Job / Inv #"
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vaultEventForm.amount}
                          onChange={(e) => setVaultEventForm((p) => ({ ...p, amount: e.target.value }))}
                          placeholder="Amount / Value ₹"
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2 py-1.5 font-mono"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={vaultEventForm.notes}
                          onChange={(e) => setVaultEventForm((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Event details (polish, clasp repair, buyback reference, family transfer)..."
                          className="flex-1 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5"
                        />
                        <button
                          type="submit"
                          disabled={savingVaultEvent}
                          className="rounded bg-[#B68938] text-white px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {savingVaultEvent ? 'Logging...' : 'Log Event'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2">
                    <h4 className="font-semibold flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#B68938]" /> Custody, Repair &amp; Valuation History ({selectedVaultDetail.transactions.length})
                    </h4>
                    <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38] border border-[#E6E0D4] dark:border-[#282C38] rounded-lg">
                      {selectedVaultDetail.transactions.map((vt) => (
                        <div key={vt.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">
                              {vt.event_type}{' '}
                              {vt.reference_no && <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">({vt.reference_no})</span>}
                            </p>
                            {vt.notes && <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">{vt.notes}</p>}
                          </div>
                          <div className="text-right font-mono text-[11px]">
                            {Number(vt.amount || 0) > 0 && <div className="font-semibold">{formatINRDecimal(vt.amount)}</div>}
                            <div className="text-[#686259]">{formatDate(vt.event_date)} · {vt.created_by}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-10 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
                  Select a customer vault piece on the left to inspect provenance, photo, and repair/exchange history.
                </div>
              )}
            </div>
          </div>

          {showAddVaultModal && (
            <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
              <form
                onSubmit={handleCreateVaultItem}
                className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold">Add Jewellery to Customer Vault</h3>
                  <button type="button" onClick={() => setShowAddVaultModal(false)} className="text-[#686259] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Customer *</label>
                    <select
                      required
                      value={vaultForm.customerId}
                      onChange={(e) => setVaultForm((p) => ({ ...p, customerId: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="">Select Customer</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>{c.full_name} ({c.mobile})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Jewellery Piece Name *</label>
                    <input
                      required
                      value={vaultForm.itemName}
                      onChange={(e) => setVaultForm((p) => ({ ...p, itemName: e.target.value }))}
                      placeholder="e.g., Family Bridal Kundan Necklace"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Metal</label>
                    <select
                      value={vaultForm.metalName}
                      onChange={(e) => setVaultForm((p) => ({ ...p, metalName: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                      <option value="Platinum">Platinum</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Purity</label>
                    <select
                      value={vaultForm.purityName}
                      onChange={(e) => setVaultForm((p) => ({ ...p, purityName: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="24K">24K</option>
                      <option value="22K">22K</option>
                      <option value="20K">20K</option>
                      <option value="18K">18K</option>
                      <option value="999S">999S</option>
                      <option value="925S">925S</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Gross Weight (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={vaultForm.grossWeight}
                      onChange={(e) => setVaultForm((p) => ({ ...p, grossWeight: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Net Weight (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={vaultForm.netWeight}
                      onChange={(e) => setVaultForm((p) => ({ ...p, netWeight: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">HUID / Hallmark</label>
                    <input
                      value={vaultForm.huid}
                      onChange={(e) => setVaultForm((p) => ({ ...p, huid: e.target.value.toUpperCase() }))}
                      placeholder="Optional HUID"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Size / Measurement</label>
                    <input
                      value={vaultForm.size}
                      onChange={(e) => setVaultForm((p) => ({ ...p, size: e.target.value }))}
                      placeholder="e.g., 2.4 Anna / 18 inch"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Source / Ownership Status</label>
                    <select
                      value={vaultForm.ownershipStatus}
                      onChange={(e) => setVaultForm((p) => ({ ...p, ownershipStatus: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="In Customer Vault">In Customer Vault</option>
                      <option value="In Showroom for Repair">In Showroom for Repair</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Estimated / Purchase Value (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={vaultForm.purchaseValue}
                      onChange={(e) => setVaultForm((p) => ({ ...p, purchaseValue: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Invoice Ref (Optional)</label>
                    <input
                      value={vaultForm.purchaseInvoiceNo}
                      onChange={(e) => setVaultForm((p) => ({ ...p, purchaseInvoiceNo: e.target.value }))}
                      placeholder="INV-2026-..."
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Piece Photo (Optional)</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setVaultPhotoFile(e.target.files?.[0] || null)}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">Notes</label>
                    <input
                      value={vaultForm.notes}
                      onChange={(e) => setVaultForm((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Custody or repair intake notes"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddVaultModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={vaultSaving}
                    className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {vaultSaving ? 'Saving...' : 'Save to Customer Vault'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {showEditVaultModal && (
            <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
              <form
                onSubmit={handleUpdateVaultItem}
                className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-6 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold">Edit Customer Vault Piece</h3>
                  <button type="button" onClick={() => setShowEditVaultModal(false)} className="text-[#686259] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">Jewellery Piece Name *</label>
                    <input
                      required
                      value={editVaultForm.itemName}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, itemName: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Metal</label>
                    <select
                      value={editVaultForm.metalName}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, metalName: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                      <option value="Platinum">Platinum</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Purity</label>
                    <select
                      value={editVaultForm.purityName}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, purityName: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="24K">24K</option>
                      <option value="22K">22K</option>
                      <option value="20K">20K</option>
                      <option value="18K">18K</option>
                      <option value="999S">999S</option>
                      <option value="925S">925S</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Gross Weight (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={editVaultForm.grossWeight}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, grossWeight: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Net Weight (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={editVaultForm.netWeight}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, netWeight: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">HUID / Hallmark</label>
                    <input
                      value={editVaultForm.huid}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, huid: e.target.value.toUpperCase() }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Size / Measurement</label>
                    <input
                      value={editVaultForm.size}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, size: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Ownership Status</label>
                    <select
                      value={editVaultForm.ownershipStatus}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, ownershipStatus: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    >
                      <option value="In Customer Vault">In Customer Vault</option>
                      <option value="In Showroom for Repair">In Showroom for Repair</option>
                      <option value="Exchanged">Exchanged</option>
                      <option value="Transferred Ownership">Transferred Ownership</option>
                      <option value="Released">Released</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Estimated / Purchase Value (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editVaultForm.purchaseValue}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, purchaseValue: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">Notes</label>
                    <input
                      value={editVaultForm.notes}
                      onChange={(e) => setEditVaultForm((p) => ({ ...p, notes: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEditVaultModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editingVaultSaving}
                    className="px-4 py-2 rounded-lg bg-[#B68938] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {editingVaultSaving ? 'Saving...' : 'Update Vault Piece'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* LEADS PIPELINE */}
      {tab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateLead}
            className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Target className="w-4 h-4 text-[#B68938]" /> Add Jewellery Lead / Enquiry
            </h2>
            <input
              type="text"
              required
              value={leadForm.fullName}
              onChange={(e) => setLeadForm((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="Prospect Full Name *"
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <input
              type="tel"
              required
              value={leadForm.mobile}
              onChange={(e) => setLeadForm((p) => ({ ...p, mobile: e.target.value }))}
              placeholder="Mobile Number *"
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={leadForm.source}
                onChange={(e) => setLeadForm((p) => ({ ...p, source: e.target.value }))}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-2"
              >
                <option value="Walk-in">Walk-in</option>
                <option value="Instagram">Instagram</option>
                <option value="Website">Website</option>
                <option value="Referral">Referral</option>
              </select>
              <input
                type="text"
                value={leadForm.interestCategory}
                onChange={(e) => setLeadForm((p) => ({ ...p, interestCategory: e.target.value }))}
                placeholder="Interest (e.g. Bridal)"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={leadForm.estimatedBudget}
                onChange={(e) => setLeadForm((p) => ({ ...p, estimatedBudget: e.target.value }))}
                placeholder="Est. Budget ₹"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono"
              />
              <input
                type="date"
                value={leadForm.followUpDate}
                onChange={(e) => setLeadForm((p) => ({ ...p, followUpDate: e.target.value }))}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
              />
            </div>
            <input
              type="text"
              value={leadForm.notes}
              onChange={(e) => setLeadForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Design preference / notes"
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer"
            >
              Create Lead
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap gap-2">
              {['', 'New', 'Contacted', 'Qualified', 'Converted', 'Lost'].map((st) => (
                <button
                  key={st}
                  onClick={() => setLeadStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    leadStatusFilter === st
                      ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                      : 'bg-white dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38]'
                  }`}
                >
                  {st || 'All Leads'}
                </button>
              ))}
            </div>
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {leads.map((ld) => (
                <div key={ld.id} className="p-4 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">{ld.lead_no}</span> · {ld.full_name} ({ld.mobile})
                    </p>
                    <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                      {ld.source} · {ld.interest_category} · Budget {formatINR(ld.estimated_budget)} · Follow-up {ld.follow_up_date || '—'}
                    </p>
                    {ld.notes && <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">{ld.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={ld.status}
                      disabled={ld.status === 'Converted'}
                      onChange={(e) => handleUpdateLeadStatus(ld.id, e.target.value)}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 font-semibold"
                    >
                      {['New', 'Contacted', 'Qualified', 'Converted', 'Lost'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {ld.status !== 'Converted' ? (
                      <button
                        type="button"
                        onClick={() => handleConvertLead(ld.id)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 text-white px-3 py-1.5 font-semibold cursor-pointer"
                      >
                        <ArrowRightCircle className="w-3.5 h-3.5" /> Convert
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        {ld.converted_customer_code || 'Converted'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SHOWROOM APPOINTMENTS */}
      {tab === 'appointments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateAppointment}
            className="lg:col-span-4 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#B68938]" /> Book Showroom Appointment
            </h2>
            <select
              value={apptForm.customerId}
              onChange={(e) => setApptForm((p) => ({ ...p, customerId: e.target.value }))}
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
            >
              <option value="">Walk-in / New Visitor</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.mobile})
                </option>
              ))}
            </select>
            {!apptForm.customerId && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={apptForm.visitorName}
                  onChange={(e) => setApptForm((p) => ({ ...p, visitorName: e.target.value }))}
                  placeholder="Visitor Name *"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
                />
                <input
                  type="tel"
                  required
                  value={apptForm.visitorMobile}
                  onChange={(e) => setApptForm((p) => ({ ...p, visitorMobile: e.target.value }))}
                  placeholder="Mobile *"
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={apptForm.appointmentDate}
                onChange={(e) => setApptForm((p) => ({ ...p, appointmentDate: e.target.value }))}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
              />
              <input
                type="text"
                value={apptForm.timeSlot}
                onChange={(e) => setApptForm((p) => ({ ...p, timeSlot: e.target.value }))}
                placeholder="11:30 AM"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2"
              />
            </div>
            <input
              type="text"
              value={apptForm.purpose}
              onChange={(e) => setApptForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="Purpose (Bridal, Solitaire Viewing, Valuation)"
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer"
            >
              Schedule Appointment
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
            {appointments.map((a) => (
              <div key={a.id} className="p-4 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    <span className="font-mono text-[#8F6824] dark:text-[#E8C882]">{a.appointment_no}</span> · {a.visitor_name} ({a.visitor_mobile})
                  </p>
                  <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                    {formatDate(a.appointment_date)} at {a.time_slot} · {a.purpose} · Stylist: {a.stylist_name}
                  </p>
                </div>
                <select
                  value={a.status}
                  onChange={(e) => handleUpdateAppointment(a.id, e.target.value)}
                  className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 font-semibold"
                >
                  {['Scheduled', 'Completed', 'Cancelled', 'No-Show'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CUSTOMER FEEDBACK */}
      {tab === 'feedback' && (
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
          {feedbackList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#686259] dark:text-[#A39B8F]">
              No customer feedback entries yet.
            </div>
          ) : (
            feedbackList.map((fb) => (
              <div key={fb.id} className="p-5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquareHeart className="w-4 h-4 text-[#B68938]" />
                    <span className="font-semibold">{fb.customer_name}</span>
                    <span className="text-[#686259] dark:text-[#A39B8F]">· {fb.category}</span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-amber-600 dark:text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" /> {fb.rating}/5
                    </span>
                  </div>
                  <span
                    className={`font-semibold ${
                      fb.status === 'Reviewed' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {fb.status}
                  </span>
                </div>
                <p className="text-[#1C1917] dark:text-[#F3EFE6]">{fb.comments}</p>
                {fb.staff_reply && (
                  <p className="rounded bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 text-[#686259] dark:text-[#A39B8F]">
                    Staff Reply: {fb.staff_reply}
                  </p>
                )}
                {fb.status !== 'Reviewed' && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[fb.id] || ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [fb.id]: e.target.value }))}
                      placeholder="Write staff response..."
                      className="flex-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyFeedback(fb.id)}
                      className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 font-semibold cursor-pointer"
                    >
                      Reply & Mark Reviewed
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingSupplierId(null);
                setSupForm({ name: '', contactPerson: '', mobile: '', email: '', gstin: '', city: '', state: 'Gujarat' });
                setShowSupplierForm((v) => !v);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Supplier
            </button>
          </div>

          {showSupplierForm && (
            <form
              onSubmit={handleSaveSupplier}
              className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <input type="text" required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Supplier / Bullion Name *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              <input type="text" value={supForm.contactPerson} onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })} placeholder="Contact Person" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              <input type="tel" required value={supForm.mobile} onChange={(e) => setSupForm({ ...supForm, mobile: e.target.value })} placeholder="Mobile *" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              <input type="text" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} placeholder="GSTIN" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
              <input type="text" value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} placeholder="City" className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              <div className="flex gap-2">
                <button type="submit" className="flex-1 rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2 font-semibold cursor-pointer">
                  {editingSupplierId ? 'Update Supplier' : 'Save Supplier'}
                </button>
                <button type="button" onClick={() => setShowSupplierForm(false)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 cursor-pointer">
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Code & Supplier</th>
                  <th className="text-left px-4 py-3">Contact & GSTIN</th>
                  <th className="text-left px-4 py-3">City</th>
                  <th className="text-right px-4 py-3">Metal Payable</th>
                  <th className="text-right px-4 py-3">Cash Payable</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{s.name}</div>
                      <div className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">{s.supplier_code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        {s.contact_person} · {s.mobile}
                      </div>
                      <div className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">GSTIN: {s.gstin}</div>
                    </td>
                    <td className="px-4 py-3">{s.city}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatGm(s.metal_payable_gm)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatINR(s.payable_balance)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openSupplierLedger(s.id)}
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 font-semibold hover:border-[#B68938] cursor-pointer"
                      >
                        Ledger & Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplierId(s.id);
                          setSupForm({
                            name: s.name || '',
                            contactPerson: s.contact_person || '',
                            mobile: s.mobile || '',
                            email: s.email || '',
                            gstin: s.gstin || '',
                            city: s.city || '',
                            state: s.state || 'Gujarat',
                          });
                          setShowSupplierForm(true);
                        }}
                        className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Supplier Ledger & Payment Modal */}
      {supplierLedger && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] border border-[#E6E0D4] dark:border-[#282C38] rounded-xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-[#8F6824] dark:text-[#E8C882]">{supplierLedger.supplier.supplier_code}</p>
                <h3 className="font-display text-2xl font-semibold">{supplierLedger.supplier.name} — Payable Ledger</h3>
              </div>
              <div className="flex items-center gap-2">
                <ExportToolbar
                  compact
                  onPrint={() => {
                    const slip = buildSupplierLedgerSlip();
                    if (slip) setSlipModal(slip);
                  }}
                  onPdf={() => {
                    const slip = buildSupplierLedgerSlip();
                    if (slip) downloadSlipPdf(slip);
                  }}
                  onExcel={() => {
                    const slip = buildSupplierLedgerSlip();
                    if (!slip) return;
                    downloadReportExcel(slip.filename || 'Supplier_Ledger', [
                      {
                        name: 'Payable Ledger',
                        title: `${slip.partyName} (${slip.docNo}) — Payable Ledger`,
                        columns: slip.excelColumns || [],
                        rows: slip.rows || [],
                      },
                    ]);
                  }}
                  onCsv={() => {
                    const s = supplierLedger.supplier;
                    downloadCsv(
                      `Supplier_Ledger_${s.supplier_code}`,
                      ['Date', 'Particular', 'Purchase Cr', 'Paid / Ret Dr', 'Payable Bal'],
                      (supplierLedger.ledger || []).map((r: any) => [r.date, r.particular, r.credit || 0, r.debit || 0, r.balance || 0])
                    );
                  }}
                />
                <button onClick={() => setSupplierLedger(null)} className="text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handlePaySupplier} className="px-6 py-3 bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold">
                Payable Balance: <strong className="font-mono text-amber-800 dark:text-amber-400">{formatINR(supplierLedger.supplier.payable_balance)}</strong>
              </span>
              <select value={supPayMode} onChange={(e) => setSupPayMode(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                <option value="Bank">Bank / NEFT</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
              </select>
              <input type="number" required value={supPayAmount} onChange={(e) => setSupPayAmount(e.target.value)} placeholder="Pay Amount ₹" className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5 font-mono w-36" />
              <button type="submit" className="rounded bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-1.5 font-semibold cursor-pointer">
                Record Payment Out
              </button>
            </form>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Date</th>
                    <th className="text-left px-4 py-2.5">Particular</th>
                    <th className="text-right px-4 py-2.5">Purchase Cr</th>
                    <th className="text-right px-4 py-2.5">Paid / Ret Dr</th>
                    <th className="text-right px-4 py-2.5">Payable Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {supplierLedger.ledger.map((row, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(row.date)}</td>
                      <td className="px-4 py-2.5">{row.particular}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.credit > 0 ? formatINR(row.credit) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{row.debit > 0 ? formatINR(row.debit) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINR(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'metal-ledger' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            {['', 'Customer', 'Supplier', 'Karigar'].map((et) => (
              <button
                key={et}
                onClick={() => setMetalEntityFilter(et)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  metalEntityFilter === et
                    ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                    : 'bg-white dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38]'
                }`}
              >
                {et || 'All Parties'}
              </button>
            ))}
          </div>
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Party</th>
                  <th className="text-left px-4 py-3">Metal / Purity</th>
                  <th className="text-left px-4 py-3">Particular</th>
                  <th className="text-right px-4 py-3">Fine In (g)</th>
                  <th className="text-right px-4 py-3">Fine Out (g)</th>
                  <th className="text-right px-4 py-3">Fine Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {metalLedger.map((ml) => (
                  <tr key={ml.id}>
                    <td className="px-4 py-3 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(ml.txn_date)}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{ml.entity_name}</span> · {ml.entity_type}
                    </td>
                    <td className="px-4 py-3">
                      {ml.metal_name} {ml.purity_code}
                    </td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">
                      {ml.particular} ({ml.reference_id})
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{ml.fine_weight_in || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-400">{ml.fine_weight_out || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatGm(ml.fine_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {reportModal && <PrintableReportModal report={reportModal} onClose={() => setReportModal(null)} />}
      {slipModal && <PrintableSlipModal slip={slipModal} onClose={() => setSlipModal(null)} />}
    </div>
  );
}
