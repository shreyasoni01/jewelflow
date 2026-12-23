import React, { useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  Download,
  Settings,
  ShieldCheck,
  Edit2,
  Save,
  KeyRound,
  ArrowUp,
  ArrowDown,
  Trash2,
  ListFilter,
  AlertTriangle,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiFetch, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';
import { BJ_LOGO_URL, resolveCompanyLogoUrl } from '../lib/branding';
import type { DropdownOptionRecord } from '../types/erp';

const ALL_PERMS = ['view', 'create', 'update', 'delete', 'approve', 'print', 'export'];

const DROPDOWN_GROUPS: Array<{ key: string; label: string; hint: string }> = [
  { key: 'category', label: 'Categories', hint: 'Ornament categories linked to Categories & POS' },
  { key: 'ornament_type', label: 'Ornament Types', hint: 'Jewelry sub-styles shown on tags & ornament form' },
  { key: 'metal_type', label: 'Metal Types', hint: 'Gold, Silver, Platinum, Mixed metal types' },
  { key: 'purity', label: 'Purities', hint: '22K, 18K, 24K, 925 Sterling, etc.' },
  { key: 'item_type', label: 'Item Types', hint: 'Ring, Chain, Bangle, Necklace, etc.' },
  { key: 'size', label: 'Sizes', hint: 'Ring sizes, bangle diameters, chain lengths' },
  { key: 'hsn_code', label: 'HSN Codes', hint: 'GST HSN codes with default tax percentage' },
  { key: 'charge_type', label: 'Charge Types', hint: 'Making & ancillary billing charge types' },
  { key: 'ornament_status', label: 'Ornament Statuses', hint: 'Stock lifecycle statuses for pieces' },
];

interface DemoDataStatusSummary {
  demoOrnamentsTotal: number;
  demoOrnamentsProtected: number;
  demoOrnamentsRemovable: number;
  demoCustomersTotal: number;
  demoCustomersProtected: number;
  demoCustomersRemovable: number;
  crmLeadsCount: number;
  crmAppointmentsCount: number;
  feedbackCount: number;
  customerNotifsCount: number;
  demoRatesCount?: number;
  demoOpeningBalancesCount?: number;
  totalRemovableCount: number;
  items?: {
    ornaments: Array<{ id: number; sku: string; item_name: string; protected_by_history: number }>;
    customers: Array<{ id: number; customer_code: string; full_name: string; mobile: string; protected_by_history: number }>;
    crmLeads: Array<{ id: number; lead_no: string; full_name: string; mobile: string }>;
    crmAppointments: Array<{ id: number; appointment_no: string; visitor_name: string; appointment_date: string }>;
    seededAccounts: Array<{ id: number; code: string; name: string; opening_balance: number }>;
    demoRatesCount: number;
  };
}

export default function MastersView() {
  const { user, masters, refreshMasters, can, notify } = useAuth();
  const [exportingSql, setExportingSql] = useState(false);
  const [tab, setTab] = useState<'branches' | 'categories' | 'stones' | 'taxes' | 'dropdowns' | 'users' | 'catalog' | 'settings'>('branches');

  // Add Branch / Category / Stone
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [hsn, setHsn] = useState('7113');

  // Catalog Master forms (Brand / Design / Unit / HSN / Warehouse Location)
  const [catalogType, setCatalogType] = useState<'brand' | 'design' | 'unit' | 'hsn' | 'location'>('brand');
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catExtra, setCatExtra] = useState('');
  const [catWarehouseId, setCatWarehouseId] = useState('1');

  // Edit Branch
  const [editBranchId, setEditBranchId] = useState<number | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchCity, setEditBranchCity] = useState('');
  const [editBranchPhone, setEditBranchPhone] = useState('');

  // Add Tax Config
  const [taxName, setTaxName] = useState('');
  const [taxHsn, setTaxHsn] = useState('7113');
  const [cgstRate, setCgstRate] = useState('1.5');
  const [sgstRate, setSgstRate] = useState('1.5');
  const [igstRate, setIgstRate] = useState('3.0');
  const [cessRate, setCessRate] = useState('0');
  const [editTaxId, setEditTaxId] = useState<number | null>(null);
  const [editTaxForm, setEditTaxForm] = useState({ cgst_rate: '1.5', sgst_rate: '1.5', igst_rate: '3.0', cess_rate: '0' });

  // Create Staff User
  const [uFullName, setUFullName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uBranchId, setUBranchId] = useState('1');
  const [uRoleId, setURoleId] = useState('3');
  const [uPassword, setUPassword] = useState('');
  const [resetPasswords, setResetPasswords] = useState<Record<number, string>>({});

  // Role Permissions state
  const [rolePermsMap, setRolePermsMap] = useState<Record<number, string[]>>({});

  // System Settings & Company Profile state
  const [compForm, setCompForm] = useState<Record<string, string>>({});
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [reportModal, setReportModal] = useState<PrintableReportPayload | null>(null);

  // Dropdown Options management state
  const [dropdownGroup, setDropdownGroup] = useState<string>('category');
  const [dropdownSearch, setDropdownSearch] = useState('');
  const [newOptLabel, setNewOptLabel] = useState('');
  const [newOptCode, setNewOptCode] = useState('');
  const [newOptHsn, setNewOptHsn] = useState('7113');
  const [newOptMakingVal, setNewOptMakingVal] = useState('650');
  const [newOptFineness, setNewOptFineness] = useState('0.916');
  const [newOptGstRate, setNewOptGstRate] = useState('3');
  const [editOptId, setEditOptId] = useState<number | null>(null);
  const [editOptLabel, setEditOptLabel] = useState('');
  const [editOptCode, setEditOptCode] = useState('');
  const [dropdownError, setDropdownError] = useState<string | null>(null);
  const [savingDropdown, setSavingDropdown] = useState(false);

  // Owner Demo Data Management state
  const [demoStatus, setDemoStatus] = useState<DemoDataStatusSummary | null>(null);
  const [loadingDemoStatus, setLoadingDemoStatus] = useState(false);
  const [demoConfirmText, setDemoConfirmText] = useState('');
  const [clearingDemo, setClearingDemo] = useState(false);
  const [demoResultMsg, setDemoResultMsg] = useState<string | null>(null);
  const [demoBackupCreated, setDemoBackupCreated] = useState(false);
  const [demoAckReviewed, setDemoAckReviewed] = useState(false);
  const [clearSeededRates, setClearSeededRates] = useState(true);
  const [resetSeededOpeningBalances, setResetSeededOpeningBalances] = useState(true);
  const [showDemoPreview, setShowDemoPreview] = useState(true);

  useEffect(() => {
    if (!masters) return;
    setCompForm({
      name: masters.company.name || '',
      legal_name: masters.company.legal_name || '',
      gstin: masters.company.gstin || '',
      pan: masters.company.pan || '',
      hm_license_no: masters.company.hm_license_no || '799027908',
      phone: masters.company.phone || '',
      email: masters.company.email || '',
      address: masters.company.address || '',
      logo_url: resolveCompanyLogoUrl(masters.company),
    });
    setSettingsForm({ ...(masters.settings || {}) });
    const nextMap: Record<number, string[]> = {};
    for (const r of masters.roles) {
      try {
        nextMap[r.id] = JSON.parse(r.permissions_json);
      } catch {
        nextMap[r.id] = [];
      }
    }
    setRolePermsMap(nextMap);
  }, [masters]);

  if (!masters) return null;

  const addMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (tab === 'branches') {
        await apiFetch('/api/masters/branches', {
          method: 'POST',
          body: JSON.stringify({ code, name, city }),
        });
      } else if (tab === 'categories') {
        await apiFetch('/api/masters/categories', {
          method: 'POST',
          body: JSON.stringify({ code, name, hsn_code: hsn }),
        });
      } else if (tab === 'stones') {
        await apiFetch('/api/masters/stones', {
          method: 'POST',
          body: JSON.stringify({ code, name, default_rate: Number(city || 5000) }),
        });
      }
      notify('success', 'Master Record Added');
      setCode('');
      setName('');
      setCity('');
      await refreshMasters();
    } catch (err) {
      notify('error', 'Add Master Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSaveBranch = async (id: number) => {
    try {
      await apiFetch(`/api/masters/branches/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editBranchName, city: editBranchCity, phone: editBranchPhone }),
      });
      notify('success', 'Branch Updated');
      setEditBranchId(null);
      await refreshMasters();
    } catch (err) {
      notify('error', 'Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleAddTax = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/masters/taxes', {
        method: 'POST',
        body: JSON.stringify({
          name: taxName,
          tax_type: 'GST',
          hsn_code: taxHsn,
          cgst_rate: Number(cgstRate),
          sgst_rate: Number(sgstRate),
          igst_rate: Number(igstRate),
          cess_rate: Number(cessRate || 0),
        }),
      });
      notify('success', 'Tax Configuration Added');
      setTaxName('');
      setCessRate('0');
      await refreshMasters();
    } catch (err) {
      notify('error', 'Tax Add Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSaveTax = async (id: number) => {
    try {
      await apiFetch(`/api/masters/taxes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          cgst_rate: Number(editTaxForm.cgst_rate),
          sgst_rate: Number(editTaxForm.sgst_rate),
          igst_rate: Number(editTaxForm.igst_rate),
          cess_rate: Number(editTaxForm.cess_rate || 0),
        }),
      });
      notify('success', 'Tax Slab Updated');
      setEditTaxId(null);
      await refreshMasters();
    } catch (err) {
      notify('error', 'Tax Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/masters/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: uFullName,
          username: uUsername,
          email: uEmail,
          phone: uPhone,
          branchId: Number(uBranchId),
          roleId: Number(uRoleId),
          password: uPassword,
        }),
      });
      notify('success', 'Staff User Created', `${uUsername} can now sign in.`);
      setUFullName('');
      setUUsername('');
      setUEmail('');
      setUPhone('');
      await refreshMasters();
    } catch (err) {
      notify('error', 'Create User Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleUpdateUser = async (userId: number, patch: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/masters/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('success', 'User Access Updated');
      setResetPasswords((p) => ({ ...p, [userId]: '' }));
      await refreshMasters();
    } catch (err) {
      notify('error', 'Update User Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSaveRolePerms = async (roleId: number) => {
    try {
      await apiFetch(`/api/masters/roles/${roleId}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: rolePermsMap[roleId] || [] }),
      });
      notify('success', 'Role Permissions Saved');
      await refreshMasters();
    } catch (err) {
      notify('error', 'Save Role Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiFetch('/api/masters/settings', {
        method: 'PUT',
        body: JSON.stringify({ company: compForm, settings: settingsForm }),
      });
      notify('success', 'System Settings Saved', 'Company profile, GST & invoice defaults persisted to database.');
      await refreshMasters();
    } catch (err) {
      notify('error', 'Settings Save Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const snap = await apiFetch<Record<string, unknown>>('/api/masters/backup');
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jewelflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setDemoBackupCreated(true);
      notify('success', 'Backup Snapshot Downloaded');
    } catch (err) {
      notify('error', 'Backup Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDownloadSqlBackup = async () => {
    setExportingSql(true);
    try {
      const res = await apiFetch<{ filename: string; tableCount: number; rowCount: number; sql: string }>(
        '/api/masters/backup-sql'
      );
      const blob = new Blob([res.sql], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || 'exported.sql';
      a.click();
      URL.revokeObjectURL(url);
      setDemoBackupCreated(true);
      notify(
        'success',
        'exported.sql Downloaded',
        `${res.tableCount} tables & ${res.rowCount} rows ready for XAMPP phpMyAdmin import.`
      );
    } catch (err) {
      notify('error', 'SQL Export Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setExportingSql(false);
    }
  };

  const toggleStatus = async (table: string, id: number) => {
    await apiFetch(`/api/masters/${table}/${id}/toggle`, { method: 'PATCH' });
    await refreshMasters();
    notify('info', 'Master Status Updated');
  };

  const loadDemoStatus = async () => {
    if (user?.roleCode !== 'OWNER') return;
    setLoadingDemoStatus(true);
    try {
      const data = await apiFetch<DemoDataStatusSummary>('/api/masters/demo-data/status');
      setDemoStatus(data);
    } catch (err) {
      notify('error', 'Failed to inspect demo data', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoadingDemoStatus(false);
    }
  };

  useEffect(() => {
    if (tab === 'settings' && user?.roleCode === 'OWNER') {
      void loadDemoStatus();
    }
  }, [tab, user?.roleCode]);

  const handleClearDemoData = async () => {
    if (!demoBackupCreated) {
      notify('error', 'Backup Required', 'Please download a JSON or SQL backup snapshot first before removing demo records.');
      return;
    }
    if (!demoAckReviewed) {
      notify('error', 'Review Confirmation Required', 'Please confirm you have reviewed the itemized cleanup list.');
      return;
    }
    if (demoConfirmText.trim().toUpperCase() !== 'CLEAR DEMO DATA') {
      notify('error', 'Confirmation required', 'Please type CLEAR DEMO DATA exactly before clearing.');
      return;
    }
    setClearingDemo(true);
    setDemoResultMsg(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        deleted: {
          ornaments: number;
          customers: number;
          crmLeads: number;
          crmAppointments: number;
          customerFeedback: number;
          customerNotifications: number;
          seededRates?: number;
          resetOpeningBalances?: number;
        };
        preservedProtected: {
          ornamentsLinkedToTransactions: number;
          customersLinkedToTransactions: number;
        };
        message: string;
      }>('/api/masters/demo-data/clear', {
        method: 'POST',
        body: JSON.stringify({
          confirmText: demoConfirmText.trim(),
          clearSeededRates,
          resetSeededOpeningBalances,
        }),
      });
      const del = res.deleted;
      const summary = `Removed ${del.ornaments} ornaments, ${del.customers} customers, ${del.crmLeads} leads, ${del.crmAppointments} appointments, ${del.seededRates || 0} seeded rates, and reset ${del.resetOpeningBalances || 0} seeded balances. Protected historical records kept: ${res.preservedProtected.ornamentsLinkedToTransactions} ornaments, ${res.preservedProtected.customersLinkedToTransactions} customers.`;
      setDemoResultMsg(summary);
      setDemoConfirmText('');
      setDemoAckReviewed(false);
      notify('success', 'Demo & Sample Data Cleaned', summary);
      await refreshMasters();
      await loadDemoStatus();
    } catch (err) {
      notify('error', 'Demo Cleanup Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setClearingDemo(false);
    }
  };

  const handleAddDropdownOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOptLabel.trim()) return;
    setSavingDropdown(true);
    setDropdownError(null);
    try {
      const meta: Record<string, unknown> = {};
      if (dropdownGroup === 'category') {
        meta.hsn_code = newOptHsn.trim() || '7113';
        meta.default_making_value = Number(newOptMakingVal || 650);
      } else if (dropdownGroup === 'purity') {
        meta.fineness = Number(newOptFineness || 0.916);
      } else if (dropdownGroup === 'hsn_code') {
        meta.hsn_code = newOptCode.trim() || newOptLabel.trim().split(/[\s—-]/)[0];
        meta.gst_rate = Number(newOptGstRate || 3);
      }
      await apiFetch('/api/masters/dropdowns', {
        method: 'POST',
        body: JSON.stringify({
          groupKey: dropdownGroup,
          code: newOptCode.trim() || undefined,
          label: newOptLabel.trim(),
          meta,
        }),
      });
      notify('success', 'Dropdown Option Added', `"${newOptLabel.trim()}" added to ${dropdownGroup}.`);
      setNewOptLabel('');
      setNewOptCode('');
      await refreshMasters();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add option';
      setDropdownError(msg);
      notify('error', 'Add Option Failed', msg);
    } finally {
      setSavingDropdown(false);
    }
  };

  const handleSaveDropdownEdit = async (opt: DropdownOptionRecord) => {
    if (!editOptLabel.trim()) return;
    setSavingDropdown(true);
    setDropdownError(null);
    try {
      await apiFetch(`/api/masters/dropdowns/${opt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          code: editOptCode.trim(),
          label: editOptLabel.trim(),
        }),
      });
      notify('success', 'Dropdown Option Updated');
      setEditOptId(null);
      await refreshMasters();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update option';
      setDropdownError(msg);
      notify('error', 'Update Option Failed', msg);
    } finally {
      setSavingDropdown(false);
    }
  };

  const handleToggleDropdownOption = async (opt: DropdownOptionRecord) => {
    setDropdownError(null);
    try {
      await apiFetch(`/api/masters/dropdowns/${opt.id}/toggle`, { method: 'PATCH' });
      notify('info', opt.is_active ? 'Option Deactivated' : 'Option Activated', `${opt.label} status updated.`);
      await refreshMasters();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Toggle failed';
      setDropdownError(msg);
      notify('error', 'Status Change Failed', msg);
    }
  };

  const handleMoveDropdownOption = async (groupRows: DropdownOptionRecord[], index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= groupRows.length) return;
    const reordered = [...groupRows];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setDropdownError(null);
    try {
      await apiFetch('/api/masters/dropdowns/reorder', {
        method: 'PATCH',
        body: JSON.stringify({
          groupKey: dropdownGroup,
          orderedIds: reordered.map((r) => r.id),
        }),
      });
      await refreshMasters();
      notify('success', 'Order Updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reorder failed';
      setDropdownError(msg);
      notify('error', 'Reorder Failed', msg);
    }
  };

  const handleDeleteDropdownOption = async (opt: DropdownOptionRecord) => {
    setDropdownError(null);
    try {
      await apiFetch(`/api/masters/dropdowns/${opt.id}`, { method: 'DELETE' });
      notify('success', 'Dropdown Option Deleted', `"${opt.label}" removed permanently.`);
      await refreshMasters();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete blocked';
      setDropdownError(msg);
      notify('error', 'Delete Blocked', msg);
    }
  };

  const buildActiveMasterReport = (): PrintableReportPayload => {
    const company = masters.company || null;
    if (tab === 'categories') {
      return {
        company,
        title: 'Jewellery Categories & HSN Master',
        subtitle: 'Registered ornament categories, HSN codes, and default making configs',
        columns: [
          { key: 'code', header: 'Code', widthWeight: 0.9 },
          { key: 'name', header: 'Category Name', widthWeight: 1.8 },
          { key: 'hsn_code', header: 'HSN Code', widthWeight: 0.9 },
          { key: 'default_making_value', header: 'Default Making', align: 'right', widthWeight: 1.2, pdfFormat: (v, r) => `${formatINRDecimal(Number(v || 0))} (${r.default_making_type || ''})`, excelFormat: (v) => Number(v || 0) },
          { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Inactive'), excelFormat: (v) => (v ? 'Active' : 'Inactive') },
        ],
        rows: masters.categories,
        filename: 'JewelFlow_Master_Categories',
      };
    }
    if (tab === 'stones') {
      return {
        company,
        title: 'Stones & Diamond Grades Master',
        subtitle: 'Gemstone & diamond varieties with shape, color, grade, and default carat rate',
        columns: [
          { key: 'code', header: 'Code', widthWeight: 0.9 },
          { key: 'name', header: 'Stone Name', widthWeight: 1.6 },
          { key: 'shape', header: 'Shape', widthWeight: 0.9 },
          { key: 'color', header: 'Color', widthWeight: 0.8 },
          { key: 'grade', header: 'Grade', widthWeight: 0.8 },
          { key: 'default_rate', header: 'Rate (Rs/ct)', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
          { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Inactive'), excelFormat: (v) => (v ? 'Active' : 'Inactive') },
        ],
        rows: masters.stones,
        filename: 'JewelFlow_Master_Stones',
      };
    }
    if (tab === 'taxes') {
      return {
        company,
        title: 'GST & Tax Slabs Configuration',
        subtitle: 'Active CGST, SGST, IGST, and Cess rates mapped to HSN codes',
        columns: [
          { key: 'name', header: 'Tax Slab Name', widthWeight: 1.8 },
          { key: 'hsn_code', header: 'HSN', widthWeight: 0.8 },
          { key: 'cgst_rate', header: 'CGST %', align: 'right', widthWeight: 0.8, pdfFormat: (v) => `${v}%`, excelFormat: (v) => Number(v || 0) },
          { key: 'sgst_rate', header: 'SGST %', align: 'right', widthWeight: 0.8, pdfFormat: (v) => `${v}%`, excelFormat: (v) => Number(v || 0) },
          { key: 'igst_rate', header: 'IGST %', align: 'right', widthWeight: 0.8, pdfFormat: (v) => `${v}%`, excelFormat: (v) => Number(v || 0) },
          { key: 'effective_from', header: 'Effective From', widthWeight: 1.0 },
          { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Inactive'), excelFormat: (v) => (v ? 'Active' : 'Inactive') },
        ],
        rows: masters.taxes,
        filename: 'JewelFlow_Tax_Configs',
      };
    }
    if (tab === 'users') {
      return {
        company,
        title: 'Staff Users & Branch Access Directory',
        subtitle: 'Showroom ERP users, assigned roles, and branch scopes',
        columns: [
          { key: 'full_name', header: 'Staff Member', widthWeight: 1.5 },
          { key: 'username', header: 'Username', widthWeight: 1.1 },
          { key: 'email', header: 'Email', widthWeight: 1.6 },
          { key: 'role_name', header: 'Role', widthWeight: 1.1 },
          { key: 'branch_name', header: 'Branch', widthWeight: 1.3 },
          { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Disabled'), excelFormat: (v) => (v ? 'Active' : 'Disabled') },
        ],
        rows: masters.users,
        filename: 'JewelFlow_Staff_Users',
      };
    }
    if (tab === 'catalog') {
      const catRows = [
        ...(masters.brands || []).map((b) => ({ type: 'Brand', code: b.code, name: b.name, info: b.origin_city || 'India', active: b.is_active ? 'Active' : 'Inactive' })),
        ...(masters.designs || []).map((d) => ({ type: 'Design', code: d.code, name: d.name, info: d.collection_name || 'Standard', active: d.is_active ? 'Active' : 'Inactive' })),
        ...(masters.hsnMaster || []).map((h) => ({ type: 'HSN', code: h.hsn_code, name: h.description, info: `${h.default_igst_rate}% GST`, active: 'Active' })),
      ];
      return {
        company,
        title: 'Catalog Masters (Brands, Designs & HSN)',
        subtitle: 'Consolidated showroom brand, design collection, and HSN directory',
        columns: [
          { key: 'type', header: 'Master Type', widthWeight: 0.9 },
          { key: 'code', header: 'Code', widthWeight: 1.0 },
          { key: 'name', header: 'Name / Description', widthWeight: 2.2 },
          { key: 'info', header: 'Collection / Attribute', widthWeight: 1.4 },
          { key: 'active', header: 'Status', widthWeight: 0.8 },
        ],
        rows: catRows,
        filename: 'JewelFlow_Catalog_Masters',
      };
    }
    if (tab === 'dropdowns') {
      const grpRows = (masters.dropdownOptions || []).filter((o) => o.group_key === dropdownGroup);
      return {
        company,
        title: `Dropdown Options Master — ${DROPDOWN_GROUPS.find((g) => g.key === dropdownGroup)?.label || dropdownGroup}`,
        subtitle: 'Configurable showroom dropdown values synced across Ornaments, POS & Non-Stock billing',
        columns: [
          { key: 'display_order', header: 'Order', align: 'right', widthWeight: 0.6 },
          { key: 'code', header: 'Code', widthWeight: 1.0 },
          { key: 'label', header: 'Option Label', widthWeight: 2.0 },
          { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Inactive'), excelFormat: (v) => (v ? 'Active' : 'Inactive') },
        ],
        rows: grpRows,
        filename: `JewelFlow_Dropdown_${dropdownGroup}`,
      };
    }
    if (tab === 'settings') {
      const setRows = Object.entries(settingsForm).map(([k, v]) => ({ key: k, value: v }));
      return {
        company,
        title: 'ERP System & Invoice Configuration',
        subtitle: `${compForm.legal_name || compForm.name} · GSTIN ${compForm.gstin || '-'}`,
        columns: [
          { key: 'key', header: 'Setting Key', widthWeight: 1.6 },
          { key: 'value', header: 'Configured Value', widthWeight: 2.0 },
        ],
        rows: setRows,
        filename: 'JewelFlow_System_Settings',
      };
    }
    return {
      company,
      title: 'Branches & Vaults Master Directory',
      subtitle: 'Active showroom locations, cities, states, and contact numbers',
      columns: [
        { key: 'code', header: 'Code', widthWeight: 0.9 },
        { key: 'name', header: 'Branch Name', widthWeight: 1.8 },
        { key: 'city', header: 'City', widthWeight: 1.0 },
        { key: 'state', header: 'State', widthWeight: 1.0 },
        { key: 'phone', header: 'Phone', widthWeight: 1.1 },
        { key: 'is_active', header: 'Status', widthWeight: 0.8, pdfFormat: (v) => (v ? 'Active' : 'Inactive'), excelFormat: (v) => (v ? 'Active' : 'Inactive') },
      ],
      rows: masters.branches,
      filename: 'JewelFlow_Branches_Master',
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
            Centralized Masters, RBAC & Settings
          </h1>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">
            {masters.company.legal_name} · GSTIN {masters.company.gstin} · HM License No. {masters.company.hm_license_no || '799027908'}
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          <ExportToolbar
            compact
            onPrint={() => setReportModal(buildActiveMasterReport())}
            onPdf={() => downloadReportPdf(buildActiveMasterReport())}
            onExcel={() => {
              const rep = buildActiveMasterReport();
              downloadReportExcel(rep.filename, [
                {
                  name: rep.title.slice(0, 28),
                  title: rep.title,
                  subtitle: rep.subtitle,
                  columns: rep.columns.map((c) => ({ key: c.key, header: c.header, align: c.align, format: c.excelFormat || c.pdfFormat })),
                  rows: rep.rows,
                },
              ]);
            }}
            onCsv={() => {
              const rep = buildActiveMasterReport();
              downloadCsv(
                rep.filename,
                rep.columns.map((c) => c.header),
                rep.rows.map((r) => rep.columns.map((c) => (c.excelFormat ? c.excelFormat(r[c.key], r) : c.pdfFormat ? c.pdfFormat(r[c.key], r) : r[c.key] ?? '')))
              );
            }}
          />
          <div className="flex flex-wrap gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C2029] rounded-lg">
            {[
              { k: 'branches', l: 'Branches & Vaults' },
              { k: 'categories', l: 'Categories & HSN' },
              { k: 'stones', l: 'Stones & Grades' },
              { k: 'taxes', l: 'Tax Configs' },
              { k: 'dropdowns', l: 'Dropdown Options' },
              { k: 'catalog', l: 'Catalog & Numbering' },
              { k: 'users', l: 'Users & Roles' },
              { k: 'settings', l: 'System Settings' },
            ].map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k as typeof tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  tab === t.k ? 'bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm' : 'text-[#686259] dark:text-[#A39B8F]'
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {can('create') && (tab === 'branches' || tab === 'categories' || tab === 'stones') && (
        <form onSubmit={addMaster} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap gap-3 items-end text-xs">
          <div>
            <label className="block font-semibold mb-1">Code *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. BR-BLR"
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block font-semibold mb-1">Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tab === 'branches' ? 'Showroom Name' : 'Master Name'}
              className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
            />
          </div>
          {tab === 'branches' && (
            <div>
              <label className="block font-semibold mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
              />
            </div>
          )}
          {tab === 'categories' && (
            <div>
              <label className="block font-semibold mb-1">HSN Code</label>
              <input
                type="text"
                value={hsn}
                onChange={(e) => setHsn(e.target.value)}
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono w-28"
              />
            </div>
          )}
          {tab === 'stones' && (
            <div>
              <label className="block font-semibold mb-1">Default Rate (₹/ct)</label>
              <input
                type="number"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="15000"
                className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono w-32"
              />
            </div>
          )}
          <button type="submit" className="flex items-center gap-1 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      )}

      {can('create') && tab === 'taxes' && (
        <form onSubmit={handleAddTax} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 flex flex-wrap gap-3 items-end text-xs">
          <div className="flex-1 min-w-[180px]">
            <label className="block font-semibold mb-1">Tax Slab Name *</label>
            <input type="text" required value={taxName} onChange={(e) => setTaxName(e.target.value)} placeholder="e.g. GST 3% Bullion" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">HSN *</label>
            <input type="text" required value={taxHsn} onChange={(e) => setTaxHsn(e.target.value)} className="w-24 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">CGST %</label>
            <input type="number" step="0.1" value={cgstRate} onChange={(e) => setCgstRate(e.target.value)} className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">SGST %</label>
            <input type="number" step="0.1" value={sgstRate} onChange={(e) => setSgstRate(e.target.value)} className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">IGST %</label>
            <input type="number" step="0.1" value={igstRate} onChange={(e) => setIgstRate(e.target.value)} className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">CESS %</label>
            <input type="number" step="0.1" value={cessRate} onChange={(e) => setCessRate(e.target.value)} className="w-20 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2 py-2 font-mono" />
          </div>
          <button type="submit" className="flex items-center gap-1 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Tax Config
          </button>
        </form>
      )}

      {/* BRANCHES, CATEGORIES, STONES, TAXES TABLES */}
      {(tab === 'branches' || tab === 'categories' || tab === 'stones' || tab === 'taxes') && (
        <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
          {tab === 'branches' && (
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Code</th>
                  <th className="text-left px-4 py-3">Branch Name</th>
                  <th className="text-left px-4 py-3">City / State</th>
                  <th className="text-left px-4 py-3">Phone</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {masters.branches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{b.code}</td>
                    <td className="px-4 py-3 font-medium">
                      {editBranchId === b.id ? (
                        <input value={editBranchName} onChange={(e) => setEditBranchName(e.target.value)} className="rounded border border-[#E6E0D4] px-2 py-1 w-full" />
                      ) : (
                        <span className="flex items-center gap-2">
                          <Building2 className="w-3.5 h-3.5 text-[#B68938]" /> {b.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">
                      {editBranchId === b.id ? (
                        <input value={editBranchCity} onChange={(e) => setEditBranchCity(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1" />
                      ) : (
                        `${b.city}, ${b.state}`
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {editBranchId === b.id ? (
                        <input value={editBranchPhone} onChange={(e) => setEditBranchPhone(e.target.value)} className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1" />
                      ) : (
                        b.phone
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus('branches', b.id)} className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer">
                        {b.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {can('update') &&
                        (editBranchId === b.id ? (
                          <button onClick={() => handleSaveBranch(b.id)} className="text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer">
                            Save
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setEditBranchId(b.id);
                              setEditBranchName(b.name);
                              setEditBranchCity(b.city || '');
                              setEditBranchPhone(b.phone || '');
                            }}
                            className="inline-flex items-center gap-1 text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" /> Edit
                          </button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'categories' && (
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Code</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-left px-4 py-3">HSN</th>
                  <th className="text-right px-4 py-3">Default Making</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {masters.categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                    <td className="px-4 py-3 font-medium">{c.name}</td>
                    <td className="px-4 py-3 font-mono">{c.hsn_code}</td>
                    <td className="px-4 py-3 text-right font-mono">
                      ₹{c.default_making_value} ({c.default_making_type})
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus('categories', c.id)} className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer">
                        {c.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'stones' && (
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Code</th>
                  <th className="text-left px-4 py-3">Stone Name</th>
                  <th className="text-left px-4 py-3">Shape / Color / Grade</th>
                  <th className="text-right px-4 py-3">Rate (₹/ct)</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {masters.stones.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{s.code}</td>
                    <td className="px-4 py-3 font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-[#686259] dark:text-[#A39B8F]">
                      {s.shape} · {s.color} · {s.grade}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">₹{s.default_rate.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus('stones', s.id)} className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer">
                        {s.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'taxes' && (
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Tax Name</th>
                  <th className="text-left px-4 py-3">HSN</th>
                  <th className="text-right px-4 py-3">CGST</th>
                  <th className="text-right px-4 py-3">SGST</th>
                  <th className="text-right px-4 py-3">IGST</th>
                  <th className="text-right px-4 py-3">CESS</th>
                  <th className="text-left px-4 py-3">Effective From</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {masters.taxes.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-semibold">{t.name}</td>
                    <td className="px-4 py-3 font-mono">{t.hsn_code}</td>
                    <td className="px-4 py-3 text-right font-mono">
                      {editTaxId === t.id ? (
                        <input type="number" step="0.1" value={editTaxForm.cgst_rate} onChange={(e) => setEditTaxForm((p) => ({ ...p, cgst_rate: e.target.value }))} className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] px-1.5 py-0.5 text-right font-mono" />
                      ) : (
                        `${t.cgst_rate}%`
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {editTaxId === t.id ? (
                        <input type="number" step="0.1" value={editTaxForm.sgst_rate} onChange={(e) => setEditTaxForm((p) => ({ ...p, sgst_rate: e.target.value }))} className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] px-1.5 py-0.5 text-right font-mono" />
                      ) : (
                        `${t.sgst_rate}%`
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {editTaxId === t.id ? (
                        <input type="number" step="0.1" value={editTaxForm.igst_rate} onChange={(e) => setEditTaxForm((p) => ({ ...p, igst_rate: e.target.value }))} className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] px-1.5 py-0.5 text-right font-mono" />
                      ) : (
                        `${t.igst_rate}%`
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {editTaxId === t.id ? (
                        <input type="number" step="0.1" value={editTaxForm.cess_rate} onChange={(e) => setEditTaxForm((p) => ({ ...p, cess_rate: e.target.value }))} className="w-16 rounded border border-[#E6E0D4] dark:border-[#282C38] px-1.5 py-0.5 text-right font-mono" />
                      ) : (
                        `${t.cess_rate ?? 0}%`
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#686259] dark:text-[#A39B8F]">{t.effective_from}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus('tax_configs', t.id)} className="text-[#8F6824] dark:text-[#E8C882] font-semibold cursor-pointer">
                        {t.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {can('update') &&
                        (editTaxId === t.id ? (
                          <button onClick={() => handleSaveTax(t.id)} className="text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer">
                            Save
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setEditTaxId(t.id);
                              setEditTaxForm({
                                cgst_rate: String(t.cgst_rate),
                                sgst_rate: String(t.sgst_rate),
                                igst_rate: String(t.igst_rate),
                                cess_rate: String(t.cess_rate ?? 0),
                              });
                            }}
                            className="inline-flex items-center gap-1 text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" /> Edit
                          </button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* USERS & ROLE PERMISSIONS RBAC */}
      {tab === 'users' && (
        <div className="space-y-6">
          {can('approve') && (
            <form onSubmit={handleCreateUser} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#B68938]" /> Create Staff User Account
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <input type="text" required value={uFullName} onChange={(e) => setUFullName(e.target.value)} placeholder="Full Name *" className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                <input type="text" required value={uUsername} onChange={(e) => setUUsername(e.target.value)} placeholder="Username *" className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                <input type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="Email *" className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                <input type="tel" value={uPhone} onChange={(e) => setUPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                <select value={uBranchId} onChange={(e) => setUBranchId(e.target.value)} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                  {masters.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <select value={uRoleId} onChange={(e) => setURoleId(e.target.value)} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                  {masters.roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <input type="password" required minLength={6} value={uPassword} onChange={(e) => setUPassword(e.target.value)} placeholder="Password (min 6 chars)" className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                <button type="submit" className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold cursor-pointer">
                  Create Staff User
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                <tr>
                  <th className="text-left px-4 py-3">Staff Member</th>
                  <th className="text-left px-4 py-3">Username / Email</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">Assigned Branch</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Password Reset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                {masters.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold">{u.full_name}</td>
                    <td className="px-4 py-3 font-mono text-[#686259] dark:text-[#A39B8F]">
                      {u.username} · {u.email}
                    </td>
                    <td className="px-4 py-3">
                      {can('approve') ? (
                        <select
                          value={u.role_id}
                          onChange={(e) => handleUpdateUser(u.id, { roleId: Number(e.target.value) })}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1"
                        >
                          {masters.roles.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      ) : (
                        u.role_name
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {can('approve') ? (
                        <select
                          value={u.branch_id}
                          onChange={(e) => handleUpdateUser(u.id, { branchId: Number(e.target.value) })}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2 py-1"
                        >
                          {masters.branches.map((b) => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                        </select>
                      ) : (
                        u.branch_name
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        disabled={!can('approve')}
                        onClick={() => handleUpdateUser(u.id, { isActive: !u.is_active })}
                        className={`font-semibold cursor-pointer ${u.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {can('approve') && (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="password"
                            value={resetPasswords[u.id] || ''}
                            onChange={(e) => setResetPasswords((p) => ({ ...p, [u.id]: e.target.value }))}
                            placeholder="New pwd"
                            className="w-24 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1"
                          />
                          <button
                            onClick={() => {
                              if ((resetPasswords[u.id] || '').length >= 6) {
                                handleUpdateUser(u.id, { newPassword: resetPasswords[u.id] });
                              } else {
                                notify('error', 'Min 6 characters required');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 hover:border-[#B68938] cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" /> Reset
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Role Permissions Matrix */}
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B68938]" /> Role Permission Matrix (RBAC)
            </h2>
            <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38] text-xs">
              {masters.roles.map((r) => {
                const perms = rolePermsMap[r.id] || [];
                return (
                  <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-[200px]">
                      <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{r.name} ({r.code})</p>
                      <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">{r.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {ALL_PERMS.map((perm) => (
                        <label key={perm} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!can('approve')}
                            checked={perms.includes(perm)}
                            onChange={(e) => {
                              setRolePermsMap((prev) => {
                                const cur = prev[r.id] || [];
                                return {
                                  ...prev,
                                  [r.id]: e.target.checked ? [...cur, perm] : cur.filter((x) => x !== perm),
                                };
                              });
                            }}
                            className="accent-[#B68938]"
                          />
                          <span className="capitalize">{perm}</span>
                        </label>
                      ))}
                    </div>
                    {can('approve') && (
                      <button
                        onClick={() => handleSaveRolePerms(r.id)}
                        className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
                      >
                        Save Role
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CATALOG MASTERS & NUMBERING */}
      {tab === 'catalog' && (
        <div className="space-y-6 text-xs">
          {can('create') && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  if (catalogType === 'brand') {
                    await apiFetch('/api/masters/brands', { method: 'POST', body: JSON.stringify({ code: catCode, name: catName, origin_city: catExtra }) });
                  } else if (catalogType === 'design') {
                    await apiFetch('/api/masters/designs', { method: 'POST', body: JSON.stringify({ code: catCode, name: catName, collection_name: catExtra }) });
                  } else if (catalogType === 'unit') {
                    await apiFetch('/api/masters/units', { method: 'POST', body: JSON.stringify({ code: catCode, name: catName, symbol: catExtra || catCode.toLowerCase() }) });
                  } else if (catalogType === 'hsn') {
                    await apiFetch('/api/masters/hsn', { method: 'POST', body: JSON.stringify({ hsn_code: catCode, description: catName, default_igst_rate: Number(catExtra || 3) }) });
                  } else if (catalogType === 'location') {
                    await apiFetch('/api/masters/warehouse-locations', { method: 'POST', body: JSON.stringify({ warehouse_id: Number(catWarehouseId), code: catCode, name: catName, security_zone: catExtra || 'Vault-A' }) });
                  }
                  notify('success', 'Catalog Master Created');
                  setCatCode('');
                  setCatName('');
                  setCatExtra('');
                  await refreshMasters();
                } catch (err) {
                  notify('error', 'Add Failed', err instanceof Error ? err.message : 'Error');
                }
              }}
              className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block font-semibold mb-1">Master Type</label>
                <select value={catalogType} onChange={(e) => setCatalogType(e.target.value as typeof catalogType)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                  <option value="brand">Brand Master</option>
                  <option value="design">Design Master</option>
                  <option value="unit">Unit Master</option>
                  <option value="hsn">HSN Master</option>
                  <option value="location">Warehouse Location</option>
                </select>
              </div>
              {catalogType === 'location' && (
                <div>
                  <label className="block font-semibold mb-1">Warehouse</label>
                  <select value={catWarehouseId} onChange={(e) => setCatWarehouseId(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                    {masters.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">{catalogType === 'hsn' ? 'HSN Code' : 'Code'}</label>
                <input required value={catCode} onChange={(e) => setCatCode(e.target.value)} placeholder="Code" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
              </div>
              <div className={catalogType === 'location' ? 'md:col-span-1' : 'md:col-span-2'}>
                <label className="block font-semibold mb-1">{catalogType === 'hsn' ? 'Description' : 'Name'}</label>
                <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Name / Description" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {catalogType === 'brand' ? 'Origin City' : catalogType === 'design' ? 'Collection' : catalogType === 'unit' ? 'Symbol' : catalogType === 'hsn' ? 'IGST %' : 'Security Zone'}
                </label>
                <input value={catExtra} onChange={(e) => setCatExtra(e.target.value)} placeholder="Optional" className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
              </div>
              <button type="submit" className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add Master
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
              <h3 className="text-sm font-semibold mb-3">Brands ({masters.brands?.length || 0}) &amp; Designs ({masters.designs?.length || 0})</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(masters.brands || []).map((b) => (
                  <div key={b.id} className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-2">
                    <div>
                      <span className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882] mr-2">{b.code}</span>
                      <span className="font-semibold">{b.name}</span>
                      <span className="text-[#686259] dark:text-[#A39B8F] ml-2">({b.origin_city || 'India'})</span>
                    </div>
                    <button onClick={() => toggleStatus('brand_master', b.id)} className="px-2 py-0.5 rounded border border-[#E6E0D4] dark:border-[#282C38] text-[11px] cursor-pointer">
                      {b.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                ))}
                {(masters.designs || []).map((d) => (
                  <div key={d.id} className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-2">
                    <div>
                      <span className="font-mono font-semibold mr-2">{d.code}</span>
                      <span className="font-semibold">{d.name}</span>
                      <span className="text-[#686259] dark:text-[#A39B8F] ml-2">· {d.collection_name}</span>
                    </div>
                    <button onClick={() => toggleStatus('design_master', d.id)} className="px-2 py-0.5 rounded border border-[#E6E0D4] dark:border-[#282C38] text-[11px] cursor-pointer">
                      {d.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
              <h3 className="text-sm font-semibold mb-3">Units, HSN Codes &amp; Vault Locations</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(masters.units || []).map((u) => (
                  <div key={u.id} className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-2">
                    <span><strong className="font-mono">{u.code}</strong> · {u.name} ({u.symbol})</span>
                    <span className="text-[#686259] dark:text-[#A39B8F] font-mono">×{u.conversion_factor}</span>
                  </div>
                ))}
                {(masters.hsnMaster || []).map((h) => (
                  <div key={h.id} className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-2">
                    <span className="truncate pr-2"><strong className="font-mono">{h.hsn_code}</strong> · {h.description}</span>
                    <span className="font-mono shrink-0">{h.default_igst_rate}% GST</span>
                  </div>
                ))}
                {(masters.warehouseLocations || []).map((wl) => (
                  <div key={wl.id} className="flex items-center justify-between border-b border-[#E6E0D4] dark:border-[#282C38] pb-2">
                    <span><strong className="font-mono">{wl.code}</strong> · {wl.name}</span>
                    <span className="text-[#686259] dark:text-[#A39B8F]">{wl.security_zone}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5">
              <h3 className="text-sm font-semibold mb-3">Document Numbering Sequences &amp; BIS Hallmark Centres</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                {(masters.numberingSequences || []).map((seq) => (
                  <div key={seq.id} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] p-3">
                    <p className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F]">{seq.module_code}</p>
                    <p className="font-mono text-sm font-bold text-[#1C1917] dark:text-[#F3EFE6] mt-0.5">
                      {seq.prefix}{String(seq.next_number).padStart(seq.padding, '0')}
                    </p>
                    <p className="text-[11px] text-[#8F6824] dark:text-[#E8C882] mt-0.5">FY {seq.financial_year}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DROPDOWN OPTIONS MANAGEMENT */}
      {tab === 'dropdowns' && (() => {
        const allOptions = masters.dropdownOptions || [];
        const activeGroupMeta = DROPDOWN_GROUPS.find((g) => g.key === dropdownGroup) || DROPDOWN_GROUPS[0];
        const groupRows = allOptions
          .filter((o) => o.group_key === dropdownGroup)
          .sort((a, b) => Number(a.display_order || 0) - Number(b.display_order || 0) || a.id - b.id);
        const searchTerm = dropdownSearch.trim().toLowerCase();
        const filteredRows = searchTerm
          ? groupRows.filter((o) => o.label.toLowerCase().includes(searchTerm) || String(o.code || '').toLowerCase().includes(searchTerm))
          : groupRows;

        return (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <ListFilter className="w-4 h-4 text-[#B68938]" /> Editable Dropdown Options Manager
                  </h2>
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                    {activeGroupMeta.hint}. Changes immediately update Ornament Master, POS Billing, Non-Stock &amp; Cart Edit dropdowns.
                  </p>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8A8275] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={dropdownSearch}
                    onChange={(e) => setDropdownSearch(e.target.value)}
                    placeholder="Filter options by code or label..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] text-xs w-64"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DROPDOWN_GROUPS.map((g) => {
                  const cnt = allOptions.filter((o) => o.group_key === g.key).length;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => {
                        setDropdownGroup(g.key);
                        setDropdownError(null);
                        setEditOptId(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        dropdownGroup === g.key
                          ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] border-[#12141A] dark:border-[#C99E4C]'
                          : 'bg-[#FAF8F4] dark:bg-[#1C2029] border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F] hover:border-[#B68938]'
                      }`}
                    >
                      {g.label} <span className="opacity-70 font-mono">({cnt})</span>
                    </button>
                  );
                })}
              </div>

              {dropdownError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{dropdownError}</span>
                </div>
              )}

              {can('create') && (
                <form onSubmit={handleAddDropdownOption} className="pt-2 border-t border-[#E6E0D4] dark:border-[#282C38] flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Code</label>
                    <input
                      type="text"
                      value={newOptCode}
                      onChange={(e) => setNewOptCode(e.target.value)}
                      placeholder="Auto / Code"
                      className="w-32 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono uppercase"
                    />
                  </div>
                  <div className="flex-1 min-w-[200px]">
                    <label className="block font-semibold mb-1">Option Label ({activeGroupMeta.label}) *</label>
                    <input
                      type="text"
                      required
                      value={newOptLabel}
                      onChange={(e) => setNewOptLabel(e.target.value)}
                      placeholder={`Enter new ${activeGroupMeta.label.toLowerCase()} option...`}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                    />
                  </div>
                  {dropdownGroup === 'category' && (
                    <>
                      <div>
                        <label className="block font-semibold mb-1">HSN</label>
                        <input value={newOptHsn} onChange={(e) => setNewOptHsn(e.target.value)} className="w-24 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Making ₹/g</label>
                        <input type="number" value={newOptMakingVal} onChange={(e) => setNewOptMakingVal(e.target.value)} className="w-24 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
                      </div>
                    </>
                  )}
                  {dropdownGroup === 'purity' && (
                    <div>
                      <label className="block font-semibold mb-1">Fineness (0-1)</label>
                      <input type="number" step="0.001" min="0.01" max="1" value={newOptFineness} onChange={(e) => setNewOptFineness(e.target.value)} className="w-28 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
                    </div>
                  )}
                  {dropdownGroup === 'hsn_code' && (
                    <div>
                      <label className="block font-semibold mb-1">Default GST %</label>
                      <input type="number" step="0.1" value={newOptGstRate} onChange={(e) => setNewOptGstRate(e.target.value)} className="w-24 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-2 font-mono" />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={savingDropdown}
                    className="flex items-center gap-1 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Option
                  </button>
                </form>
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-3 w-20">Order</th>
                    <th className="text-left px-4 py-3 w-36">Code</th>
                    <th className="text-left px-4 py-3">Label</th>
                    <th className="text-left px-4 py-3 w-28">Origin</th>
                    <th className="text-left px-4 py-3 w-28">Status</th>
                    <th className="text-right px-4 py-3 w-48">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#8A8275]">
                        No options found in {activeGroupMeta.label}.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((opt) => {
                      const groupIdx = groupRows.findIndex((r) => r.id === opt.id);
                      const isEditing = editOptId === opt.id;
                      return (
                        <tr key={opt.id} className={!opt.is_active ? 'opacity-60' : ''}>
                          <td className="px-4 py-2.5 font-mono">
                            <div className="inline-flex items-center gap-1">
                              <span className="w-6 text-[#8A8275]">#{opt.display_order}</span>
                              {can('update') && !searchTerm && (
                                <>
                                  <button
                                    type="button"
                                    disabled={groupIdx <= 0}
                                    onClick={() => handleMoveDropdownOption(groupRows, groupIdx, -1)}
                                    title="Move up"
                                    className="p-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={groupIdx < 0 || groupIdx >= groupRows.length - 1}
                                    onClick={() => handleMoveDropdownOption(groupRows, groupIdx, 1)}
                                    title="Move down"
                                    className="p-1 rounded border border-[#E6E0D4] dark:border-[#282C38] disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono font-semibold">
                            {isEditing ? (
                              <input
                                value={editOptCode}
                                onChange={(e) => setEditOptCode(e.target.value)}
                                className="w-28 rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1 font-mono uppercase"
                              />
                            ) : (
                              opt.code || '-'
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-medium">
                            {isEditing ? (
                              <input
                                value={editOptLabel}
                                onChange={(e) => setEditOptLabel(e.target.value)}
                                className="w-full rounded border border-[#E6E0D4] dark:border-[#282C38] px-2 py-1"
                              />
                            ) : (
                              <span>{opt.label}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {opt.is_system ? (
                              <span className="px-2 py-0.5 rounded bg-[#FAF6EE] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] text-[10px] font-semibold text-[#8F6824] dark:text-[#E8C882]">
                                System
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Custom
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              disabled={!can('update')}
                              onClick={() => handleToggleDropdownOption(opt)}
                              className={`font-semibold cursor-pointer ${
                                opt.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#8A8275]'
                              }`}
                            >
                              {opt.is_active ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              {can('update') &&
                                (isEditing ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={savingDropdown}
                                      onClick={() => handleSaveDropdownEdit(opt)}
                                      className="text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditOptId(null)}
                                      className="text-[#8A8275] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditOptId(opt.id);
                                      setEditOptCode(opt.code || '');
                                      setEditOptLabel(opt.label);
                                    }}
                                    className="inline-flex items-center gap-1 text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-[#F3EFE6] cursor-pointer"
                                  >
                                    <Edit2 className="w-3 h-3" /> Edit
                                  </button>
                                ))}
                              {can('delete') && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDropdownOption(opt)}
                                  title="Delete unused option (blocked if referenced in invoices or ornaments)"
                                  className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Delete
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
          </div>
        );
      })()}

      {/* SYSTEM SETTINGS & BACKUP */}
      {tab === 'settings' && (
        <div className="space-y-6 text-xs">
          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#B68938]" /> Company Legal &amp; GST Profile
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Display Name</label>
                  <input value={compForm.name || ''} onChange={(e) => setCompForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Legal Entity Name</label>
                  <input value={compForm.legal_name || ''} onChange={(e) => setCompForm((p) => ({ ...p, legal_name: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">GSTIN</label>
                  <input value={compForm.gstin || ''} onChange={(e) => setCompForm((p) => ({ ...p, gstin: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">PAN</label>
                  <input value={compForm.pan || ''} onChange={(e) => setCompForm((p) => ({ ...p, pan: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">HM License No.</label>
                  <input value={compForm.hm_license_no || ''} onChange={(e) => setCompForm((p) => ({ ...p, hm_license_no: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone</label>
                  <input value={compForm.phone || ''} onChange={(e) => setCompForm((p) => ({ ...p, phone: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input value={compForm.email || ''} onChange={(e) => setCompForm((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Registered Address</label>
                  <input value={compForm.address || ''} onChange={(e) => setCompForm((p) => ({ ...p, address: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div className="col-span-2 flex items-center gap-3 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                  <img
                    src={compForm.logo_url || BJ_LOGO_URL}
                    alt="Bansi Jewellers BJ Monogram"
                    className="w-12 h-12 rounded-lg object-contain bg-white border border-[#C99E4C] p-0.5 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <label className="block font-semibold mb-1">Showroom Monogram Logo Path</label>
                    <input
                      value={compForm.logo_url || BJ_LOGO_URL}
                      onChange={(e) => setCompForm((p) => ({ ...p, logo_url: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#B68938]" /> Invoice, GST, Rate Defaults &amp; Backup
                </h2>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] text-[#8F6824] dark:text-[#E8C882]">
                  {(() => {
                    const invSeq = masters?.numberingSequences?.find((s) => s.module_code === 'SALES_INVOICE');
                    const pad = Math.max(1, Number(invSeq?.padding || 4));
                    const prefix = settingsForm.invoice_prefix || invSeq?.prefix || 'INV-2026-';
                    const nextNum = settingsForm.invoice_next_number || String(invSeq?.next_number || '1001');
                    return `Next: ${prefix}${String(nextNum).padStart(pad, '0')}`;
                  })()}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Invoice Prefix</label>
                  <input value={settingsForm.invoice_prefix || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, invoice_prefix: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Next Invoice Sequence</label>
                  <input value={settingsForm.invoice_next_number || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, invoice_next_number: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">GST Pricing Mode</label>
                  <select value={settingsForm.gst_pricing_mode || 'exclusive'} onChange={(e) => setSettingsForm((p) => ({ ...p, gst_pricing_mode: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                    <option value="exclusive">Tax Exclusive (+3% GST)</option>
                    <option value="inclusive">Tax Inclusive (GST Back-Calculated)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Default Calculation Method</label>
                  <select value={settingsForm.default_calc_method || 'METHOD_A'} onChange={(e) => setSettingsForm((p) => ({ ...p, default_calc_method: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2">
                    <option value="METHOD_A">Method A — Detailed</option>
                    <option value="METHOD_B">Method B — Per Gram</option>
                    <option value="METHOD_C">Method C — Percentage</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Default Making (₹/gm)</label>
                  <input value={settingsForm.default_making_per_gm || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, default_making_per_gm: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Default Wastage (%)</label>
                  <input value={settingsForm.default_wastage_percent || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, default_wastage_percent: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Discount Without Approval (%)</label>
                  <input value={settingsForm.max_discount_percent || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, max_discount_percent: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Auto-Backup Schedule</label>
                  <input value={settingsForm.auto_backup_schedule || ''} onChange={(e) => setSettingsForm((p) => ({ ...p, auto_backup_schedule: e.target.value }))} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {can('update') && (
                  <button type="submit" disabled={savingSettings} className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2.5 font-semibold cursor-pointer">
                    <Save className="w-3.5 h-3.5" /> {savingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-4 py-2.5 font-semibold hover:border-[#B68938] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#B68938]" /> Export JSON Backup Snapshot
                </button>
                {user?.roleCode === 'OWNER' && (
                  <button
                    type="button"
                    disabled={exportingSql}
                    onClick={handleDownloadSqlBackup}
                    className="flex items-center gap-1.5 rounded-lg border border-[#B68938] bg-[#FAF6EE] dark:bg-[#1C2029] text-[#8F6824] dark:text-[#E8C882] px-4 py-2.5 font-semibold hover:bg-[#F5EFE2] dark:hover:bg-[#242936] disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> {exportingSql ? 'Exporting SQL...' : 'Download exported.sql (XAMPP)'}
                  </button>
                )}
              </div>
            </div>
          </form>

          {user?.roleCode === 'OWNER' && (
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-amber-300 dark:border-amber-800/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4" /> Demo &amp; Sample Data Management (Owner Only)
                  </h2>
                  <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                    Fresh launches do not seed fake rates, opening balances, customers, leads, or ornaments automatically. Review any legacy demo items below, export a backup first, and safely remove only unreferenced sample data while protecting all historical invoices, ledgers, savings, and linked records.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDemoPreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
                  >
                    {showDemoPreview ? 'Hide Itemized List' : 'Review Itemized List'}
                  </button>
                  <button
                    type="button"
                    onClick={loadDemoStatus}
                    disabled={loadingDemoStatus}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingDemoStatus ? 'animate-spin' : ''}`} /> Refresh Counts
                  </button>
                </div>
              </div>

              {demoStatus && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Removable Ornaments</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.demoOrnamentsRemovable}</p>
                    <p className="text-[10px] text-[#8A8275]">Protected: {demoStatus.demoOrnamentsProtected}</p>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Removable Customers</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.demoCustomersRemovable}</p>
                    <p className="text-[10px] text-[#8A8275]">Protected: {demoStatus.demoCustomersProtected}</p>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Sample Leads</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.crmLeadsCount}</p>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Sample Appts / Alerts</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.crmAppointmentsCount + demoStatus.feedbackCount + demoStatus.customerNotifsCount}</p>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Seeded IBJA Rates</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.demoRatesCount ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3">
                    <p className="text-[10px] uppercase text-[#686259] dark:text-[#A39B8F]">Seeded Balances</p>
                    <p className="font-mono text-base font-bold mt-0.5">{demoStatus.demoOpeningBalancesCount ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3">
                    <p className="text-[10px] uppercase text-amber-800 dark:text-amber-300">Total Removable</p>
                    <p className="font-mono text-base font-bold text-amber-900 dark:text-amber-200 mt-0.5">{demoStatus.totalRemovableCount}</p>
                  </div>
                </div>
              )}

              {showDemoPreview && demoStatus?.items && (
                <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[11px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
                      Itemized Cleanup Preview
                    </span>
                    <span className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                      Protected records linked to historical invoices, repairs, savings, or journals are never deleted.
                    </span>
                  </div>
                  {demoStatus.totalRemovableCount === 0 &&
                  demoStatus.items.ornaments.length === 0 &&
                  demoStatus.items.customers.length === 0 ? (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium py-1">
                      Workspace is clean — no legacy sample/demo records detected.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      {demoStatus.items.ornaments.map((o) => (
                        <div key={`orn-${o.id}`} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span className="truncate">Ornament: <span className="font-mono font-semibold">{o.sku}</span> — {o.item_name}</span>
                          <span className={`ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold ${o.protected_by_history ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                            {o.protected_by_history ? 'Protected' : 'Removable'}
                          </span>
                        </div>
                      ))}
                      {demoStatus.items.customers.map((c) => (
                        <div key={`cust-${c.id}`} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span className="truncate">Customer: <span className="font-mono font-semibold">{c.customer_code}</span> — {c.full_name} ({c.mobile})</span>
                          <span className={`ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold ${c.protected_by_history ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                            {c.protected_by_history ? 'Protected' : 'Removable'}
                          </span>
                        </div>
                      ))}
                      {demoStatus.items.crmLeads.map((l) => (
                        <div key={`lead-${l.id}`} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span className="truncate">Lead: <span className="font-mono font-semibold">{l.lead_no}</span> — {l.full_name}</span>
                          <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Removable</span>
                        </div>
                      ))}
                      {demoStatus.items.crmAppointments.map((a) => (
                        <div key={`appt-${a.id}`} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span className="truncate">Appointment: <span className="font-mono font-semibold">{a.appointment_no}</span> — {a.visitor_name}</span>
                          <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Removable</span>
                        </div>
                      ))}
                      {demoStatus.items.seededAccounts.map((acc) => (
                        <div key={`acc-${acc.id}`} className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span className="truncate">Ledger: <span className="font-mono font-semibold">{acc.code}</span> {acc.name} ({formatINRDecimal(acc.opening_balance)})</span>
                          <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Reset to ₹0</span>
                        </div>
                      ))}
                      {(demoStatus.items.demoRatesCount || 0) > 0 && (
                        <div className="flex items-center justify-between rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-2.5 py-1.5">
                          <span>Seeded IBJA Morning Fix sample rates ({demoStatus.items.demoRatesCount} rows)</span>
                          <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Removable</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {demoResultMsg && (
                <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-emerald-800 dark:text-emerald-300">
                  {demoResultMsg}
                </div>
              )}

              <div className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      Step 1: Export Database Backup Before Cleanup (Required)
                    </p>
                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                      Download either a JSON snapshot or full SQL backup before deleting unreferenced sample records.
                    </p>
                  </div>
                  {demoBackupCreated ? (
                    <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                      Backup Created
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold text-[11px]">
                      Backup Pending
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-1.5 font-semibold hover:border-[#B68938] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#B68938]" /> Download JSON Backup
                  </button>
                  <button
                    type="button"
                    disabled={exportingSql}
                    onClick={handleDownloadSqlBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68938] bg-white dark:bg-[#151820] text-[#8F6824] dark:text-[#E8C882] px-3 py-1.5 font-semibold hover:bg-[#FAF6EE] dark:hover:bg-[#242936] disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> {exportingSql ? 'Exporting SQL...' : 'Download Full SQL Backup'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                  Step 2: Select Cleanup Scope &amp; Confirm Permanently
                </p>
                <div className="flex flex-wrap gap-4 text-[11px]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearSeededRates}
                      onChange={(e) => setClearSeededRates(e.target.checked)}
                      className="accent-[#B68938]"
                    />
                    <span>Remove seeded IBJA sample rates</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resetSeededOpeningBalances}
                      onChange={(e) => setResetSeededOpeningBalances(e.target.checked)}
                      className="accent-[#B68938]"
                    />
                    <span>Reset unreferenced seeded ledger opening balances to ₹0</span>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-[11px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demoAckReviewed}
                    onChange={(e) => setDemoAckReviewed(e.target.checked)}
                    className="accent-[#B68938]"
                  />
                  <span>I have exported a database backup and reviewed the itemized cleanup list above.</span>
                </label>
              </div>

              <div className="flex flex-wrap items-end gap-3 pt-1">
                <div className="flex-1 min-w-[240px]">
                  <label className="block font-semibold mb-1">
                    Type <span className="font-mono text-red-600 dark:text-red-400">CLEAR DEMO DATA</span> to confirm removal of unreferenced demo records
                  </label>
                  <input
                    type="text"
                    value={demoConfirmText}
                    onChange={(e) => setDemoConfirmText(e.target.value)}
                    placeholder="CLEAR DEMO DATA"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono uppercase"
                  />
                </div>
                <button
                  type="button"
                  disabled={
                    clearingDemo ||
                    !demoBackupCreated ||
                    !demoAckReviewed ||
                    demoConfirmText.trim().toUpperCase() !== 'CLEAR DEMO DATA'
                  }
                  onClick={handleClearDemoData}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 text-white px-4 py-2 font-semibold hover:bg-red-700 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {clearingDemo ? 'Clearing...' : 'Clear Unreferenced Demo Data'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {reportModal && <PrintableReportModal report={reportModal} onClose={() => setReportModal(null)} />}
    </div>
  );
}
