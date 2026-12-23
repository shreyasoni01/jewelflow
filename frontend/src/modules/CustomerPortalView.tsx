import React, { useEffect, useRef, useState } from 'react';
import { Award, Gem, Heart, LogOut, Upload, ArrowLeft, Bell, BookOpen, UserCheck, FileText, CheckCheck, Sun, Moon, Calendar, MessageSquare, Star, KeyRound, Eye, EyeOff } from 'lucide-react';
import { ApiError, apiFetch, formatDate, formatGm, formatINR, formatINRDecimal } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PrintableInvoiceModal, { PrintableInvoiceDetail } from '../components/PrintableInvoiceModal';
import { PrintableCertificateModal } from '../components/PrintableDocumentModals';
import ExportToolbar from '../components/ExportToolbar';
import PrintableReportModal, { PrintableReportPayload } from '../components/PrintableReportModal';
import { downloadReportPdf } from '../lib/pdfGenerator';
import { downloadCsv, downloadReportExcel } from '../lib/excelGenerator';

export default function CustomerPortalView({ onBackToERP }: { onBackToERP?: () => void }) {
  const { user, logout, changePassword, notify } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [tab, setTab] = useState<'vault' | 'bills' | 'schemes' | 'repairs' | 'ledger' | 'wishlist' | 'docs' | 'visits' | 'notifications'>('vault');
  const [vault, setVault] = useState<any | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const initialLoadStartedRef = useRef(false);
  const [activeCert, setActiveCert] = useState<any | null>(null);
  const [activeBill, setActiveBill] = useState<PrintableInvoiceDetail | null>(null);
  const [reportModal, setReportModal] = useState<PrintableReportPayload | null>(null);
  const [docType, setDocType] = useState('PAN Card');
  const [docNumber, setDocNumber] = useState('');

  // Change Password modal state
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNextPwd, setShowNextPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  // Feedback form state
  const [fbRating, setFbRating] = useState(5);
  const [fbCategory, setFbCategory] = useState('Showroom Experience');
  const [fbComments, setFbComments] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  // Editable Profile state
  const [profName, setProfName] = useState('');
  const [profEmail, setProfEmail] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profCity, setProfCity] = useState('');
  const [profState, setProfState] = useState('');
  const [profPan, setProfPan] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadVault = async () => {
    setVaultError(null);
    const res = await apiFetch<any>('/api/portal/vault');
    setVault(res);
    setProfName(res.profile?.full_name || '');
    setProfEmail(res.profile?.email || '');
    setProfAddress(res.profile?.address || '');
    setProfCity(res.profile?.city || '');
    setProfState(res.profile?.state || '');
    setProfPan(res.profile?.pan || '');
  };

  useEffect(() => {
    if (initialLoadStartedRef.current) return;
    initialLoadStartedRef.current = true;
    loadVault().catch((e) => {
      const msg = e instanceof Error ? e.message : 'Unable to load Jewellery Vault';
      const isMissingProfile =
        (e instanceof ApiError && e.status === 404) ||
        /customer profile not found/i.test(msg);
      if (isMissingProfile) {
        setVault({ empty: true, profile: null });
        setVaultError(null);
        return;
      }
      setVaultError(msg);
      notify('error', 'Vault Load Error', msg);
    });
  }, []);

  const openPwdModal = () => {
    setCurPwd('');
    setNextPwd('');
    setConfirmPwd('');
    setPwdError('');
    setShowCurPwd(false);
    setShowNextPwd(false);
    setShowConfirmPwd(false);
    setPwdModalOpen(true);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    if (!curPwd) {
      setPwdError('Current password is required.');
      return;
    }
    if (nextPwd.length < 6) {
      setPwdError('New password must be at least 6 characters long.');
      return;
    }
    if (nextPwd !== confirmPwd) {
      setPwdError('New password and confirm password do not match.');
      return;
    }
    if (curPwd === nextPwd) {
      setPwdError('New password must be different from your current password.');
      return;
    }
    setPwdBusy(true);
    try {
      const res = await changePassword(curPwd, nextPwd, confirmPwd);
      notify('success', 'Password Updated', res.message);
      setCurPwd('');
      setNextPwd('');
      setConfirmPwd('');
      setPwdModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update password';
      setPwdError(msg);
      notify('error', 'Password Update Failed', msg);
    } finally {
      setPwdBusy(false);
    }
  };

  const openBillDetail = async (invId: number) => {
    try {
      const res = await apiFetch<any>(`/api/portal/invoices/${invId}`);
      setActiveBill({
        company: vault?.company || null,
        invoice: {
          ...res.invoice,
          customer_name: res.invoice.customer_name || vault?.profile?.full_name,
          customer_mobile: res.invoice.customer_mobile || vault?.profile?.mobile,
          customer_address: res.invoice.customer_address || vault?.profile?.address,
        },
        items: res.items || [],
        payments: res.payments || [],
        oldGoldExchanges: res.oldGoldExchanges || [],
        savingAdjustments: res.savingAdjustments || [],
      });
    } catch (err) {
      notify('error', 'Unable to Load Bill', err instanceof Error ? err.message : 'Error');
    }
  };

  const toggleWishlist = async (ornamentId: number) => {
    const res = await apiFetch<{ saved: boolean }>('/api/portal/wishlist', {
      method: 'POST',
      body: JSON.stringify({ ornamentId }),
    });
    notify('success', res.saved ? 'Added to Wishlist' : 'Removed from Wishlist');
    await loadVault();
  };

  const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPan = profPan.trim().toUpperCase();
    if (cleanedPan && !PAN_REGEX.test(cleanedPan)) {
      notify('error', 'Invalid PAN Format', 'PAN must match standard Indian format e.g. ABCDE1234F.');
      return;
    }
    setSavingProfile(true);
    try {
      await apiFetch('/api/portal/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profName,
          email: profEmail,
          address: profAddress,
          city: profCity,
          state: profState,
          pan: cleanedPan,
        }),
      });
      notify('success', 'Profile Updated');
      await loadVault();
    } catch (err) {
      notify('error', 'Profile Save Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDocUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      await apiFetch('/api/portal/documents', { method: 'POST', body: fd });
      notify('success', 'Document Uploaded Securely');
      setDocNumber('');
      form.reset();
      await loadVault();
    } catch (err) {
      notify('error', 'Upload Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const markNotifRead = async (id: number) => {
    await apiFetch(`/api/portal/notifications/${id}/read`, { method: 'PATCH' });
    await loadVault();
  };

  const markAllNotifRead = async () => {
    await apiFetch('/api/portal/notifications/read-all', { method: 'POST', body: JSON.stringify({}) });
    notify('success', 'All Alerts Marked Read');
    await loadVault();
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbComments.trim()) return;
    setSubmittingFb(true);
    try {
      await apiFetch('/api/portal/feedback', {
        method: 'POST',
        body: JSON.stringify({ rating: fbRating, category: fbCategory, comments: fbComments.trim() }),
      });
      notify('success', 'Thank You for Your Feedback', 'Our showroom manager will review your response.');
      setFbComments('');
      setFbRating(5);
      await loadVault();
    } catch (err) {
      notify('error', 'Feedback Submit Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmittingFb(false);
    }
  };

  if (vaultError) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <Gem className="w-8 h-8 text-[#B68938]" />
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Customer Jewellery Vault</h2>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-1">{vaultError}</p>
        </div>
        <div className="flex items-center gap-2">
          {onBackToERP ? (
            <button onClick={onBackToERP} className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer">
              Back to Staff ERP
            </button>
          ) : (
            <button onClick={logout} className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer">
              Return to Sign In
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!vault) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] flex items-center justify-center text-xs text-[#686259] dark:text-[#A39B8F]">
        Loading your Jewellery Vault...
      </div>
    );
  }

  if (vault.empty || !vault.profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <Gem className="w-8 h-8 text-[#B68938]" />
        <div className="max-w-md space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Customer Jewellery Vault</h2>
          <p className="text-xs text-[#686259] dark:text-[#A39B8F]">
            No customer profiles exist in the database yet. Create a customer in CRM &amp; Ledgers or POS Billing to preview their Customer Vault.
          </p>
        </div>
        {onBackToERP ? (
          <button onClick={onBackToERP} className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer">
            Back to Staff ERP
          </button>
        ) : (
          <button onClick={logout} className="rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-4 py-2 text-xs font-semibold cursor-pointer">
            Sign Out
          </button>
        )}
      </div>
    );
  }

  const unreadCount = vault.summary?.unreadNotifications || 0;

  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] text-[#1C1917] dark:text-[#F3EFE6]">
      {/* Customer Top Header (Strict 3-zone contract) */}
      <header className="no-print bg-[#12141A] text-white border-b border-white/10 px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <Gem className="w-5 h-5 text-[#C99E4C]" />
          <span className="font-display text-2xl font-semibold tracking-wide">JewelFlow Vault</span>
        </div>

        <nav className="hidden lg:flex items-center gap-4 text-xs font-medium text-[#D6CFC2]">
          {[
            { k: 'vault', l: 'My Jewellery' },
            { k: 'bills', l: 'Bills & Quotes' },
            { k: 'schemes', l: 'Schemes' },
            { k: 'repairs', l: 'Repairs' },
            { k: 'ledger', l: 'My Ledger' },
            { k: 'wishlist', l: 'Wishlist' },
            { k: 'docs', l: 'Profile & KYC' },
            { k: 'visits', l: 'Visits & Feedback' },
            { k: 'notifications', l: `Alerts${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
          ].map((n) => (
            <button
              key={n.k}
              onClick={() => setTab(n.k as typeof tab)}
              className={`whitespace-nowrap shrink-0 pb-1 transition-colors cursor-pointer ${
                tab === n.k ? 'text-[#E8C882] border-b border-[#C99E4C]' : 'hover:text-white'
              }`}
            >
              {n.l}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-[#D6CFC2] hover:text-white border border-white/10 cursor-pointer"
            title={isDark ? 'Switch to Ivory Light Mode' : 'Switch to Obsidian Dark Mode'}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {isDark ? <Sun className="w-4 h-4 text-[#E8C882]" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setTab('notifications')}
            className="relative p-2 rounded-lg text-[#D6CFC2] hover:text-white cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C99E4C] text-[#12141A] text-[10px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
          {onBackToERP ? (
            <button
              onClick={onBackToERP}
              className="flex items-center gap-1.5 rounded-lg border border-[#C99E4C]/50 px-3 py-1.5 text-xs font-semibold text-[#E8C882] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Staff ERP
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {user?.accountType === 'customer' && (
                <button
                  type="button"
                  onClick={openPwdModal}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#D6CFC2] hover:text-white hover:border-[#C99E4C] cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#E8C882]" /> Change Password
                </button>
              )}
              <button
                onClick={logout}
                className="rounded-lg border border-[#C99E4C]/50 px-3 py-1.5 text-xs font-semibold text-[#E8C882] cursor-pointer whitespace-nowrap"
              >
                Staff Login
              </button>
              <button
                onClick={logout}
                className="p-2 rounded-lg text-[#B5AEA2] hover:text-white cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Tab Bar */}
      <div className="lg:hidden flex overflow-x-auto gap-2 px-4 py-2.5 bg-white dark:bg-[#151820] border-b border-[#E6E0D4] dark:border-[#282C38]">
        {[
          { k: 'vault', l: 'Jewellery' },
          { k: 'bills', l: 'Bills' },
          { k: 'schemes', l: 'Schemes' },
          { k: 'repairs', l: 'Repairs' },
          { k: 'ledger', l: 'Ledger' },
          { k: 'wishlist', l: 'Wishlist' },
          { k: 'docs', l: 'Profile & KYC' },
          { k: 'visits', l: 'Visits & Feedback' },
          { k: 'notifications', l: `Alerts (${unreadCount})` },
        ].map((item) => (
          <button
            key={item.k}
            onClick={() => setTab(item.k as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
              tab === item.k ? 'bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A]' : 'text-[#686259] dark:text-[#A39B8F]'
            }`}
          >
            {item.l}
          </button>
        ))}
      </div>

      <main className="max-w-6xl mx-auto p-6 lg:p-10 space-y-8">
        {/* Welcome Hero Summary */}
        <section className="rounded-2xl bg-[#12141A] text-white p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-2">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#C99E4C]">
              Personal Jewellery Vault · {vault.profile.customer_code}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold">
              Welcome, {vault.profile.full_name}
            </h1>
            <p className="text-xs text-[#D6CFC2]">
              {vault.company.name} · Loyalty Points: <strong className="font-mono">{vault.profile.loyalty_points}</strong> · Advance Balance:{' '}
              <strong className="font-mono text-[#E8C882]">{formatINR(vault.profile.advance_balance)}</strong>
              {vault.profile.outstanding_balance > 0 && (
                <>
                  {' '}· Balance Due: <strong className="font-mono text-amber-300">{formatINR(vault.profile.outstanding_balance)}</strong>
                </>
              )}
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-white/15 pt-4 lg:pt-0 lg:pl-6">
            <div>
              <p className="text-[11px] text-[#A8A095]">Owned Pieces</p>
              <p className="font-mono text-2xl font-semibold tabular-nums">{vault.summary.totalItems}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#A8A095]">Gold Weight</p>
              <p className="font-mono text-2xl font-semibold tabular-nums">{vault.summary.totalGoldGm.toFixed(2)}g</p>
            </div>
            <div>
              <p className="text-[11px] text-[#A8A095]">Vault Value</p>
              <p className="font-mono text-xl font-semibold text-[#E8C882] tabular-nums">
                {formatINR(vault.summary.totalVaultValue)}
              </p>
            </div>
          </div>
        </section>

        {/* MY JEWELLERY VAULT */}
        {tab === 'vault' && (
          <div className="space-y-8">
            {(vault.vaultItems || []).length > 0 && (
              <div>
                <h2 className="font-display text-2xl font-semibold mb-4">My Personal Jewellery Vault</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {vault.vaultItems.map((v: any) => (
                    <div key={v.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden flex flex-col">
                      <div className="flex flex-col sm:flex-row">
                        {v.photo_url ? (
                          <img
                            src={v.photo_url}
                            alt={v.item_name}
                            referrerPolicy="no-referrer"
                            className="w-full sm:w-40 h-44 sm:h-auto object-cover bg-[#FAF8F4] dark:bg-[#1C2029]"
                          />
                        ) : (
                          <div className="w-full sm:w-40 h-44 sm:h-auto bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                        )}
                        <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 text-xs">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882]">
                                {v.vault_code} · {v.purity_name || 'Standard'} {v.metal_name}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] text-[10px] font-semibold">
                                {v.ownership_status}
                              </span>
                            </div>
                            <h3 className="font-display text-lg font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-0.5">{v.item_name}</h3>
                            <p className="text-[#686259] dark:text-[#A39B8F] font-mono mt-1 tabular-nums">
                              Net {formatGm(v.net_weight)} {v.size ? `· Size ${v.size}` : ''} · HUID {v.huid || 'Pending'}
                            </p>
                            <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                              Source: {v.source_type}{v.invoice_no ? ` · Inv ${v.invoice_no}` : v.order_no ? ` · Order ${v.order_no}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
                            <span className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Recorded Value</span>
                            <span className="font-mono font-bold text-sm tabular-nums">{formatINR(v.purchase_value)}</span>
                          </div>
                        </div>
                      </div>
                      {(v.transactions || []).length > 0 && (
                        <div className="px-4 py-3 bg-[#FAF8F4] dark:bg-[#1A1D26] border-t border-[#E6E0D4] dark:border-[#282C38] space-y-1.5 text-[11px]">
                          <p className="font-semibold uppercase tracking-wider text-[10px] text-[#8F6824] dark:text-[#E8C882]">
                            Vault Piece History
                          </p>
                          {v.transactions.slice(0, 4).map((t: any) => (
                            <div key={t.id} className="flex items-start justify-between gap-3">
                              <div>
                                <span className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{t.event_type}</span>
                                {t.reference_no && <span className="ml-1.5 font-mono text-[#686259] dark:text-[#A39B8F]">({t.reference_no})</span>}
                                {t.notes && <p className="text-[#686259] dark:text-[#A39B8F]">{t.notes}</p>}
                              </div>
                              <div className="text-right font-mono shrink-0">
                                <div>{formatDate(t.event_date)}</div>
                                {Number(t.amount || 0) > 0 && <div className="text-[#8F6824] dark:text-[#E8C882]">{formatINR(t.amount)}</div>}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h2 className="font-display text-2xl font-semibold mb-4">Your Acquired Jewellery & Passports</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {vault.jewellery.map((item: any) => {
                  const cert = vault.certificates.find((c: any) => c.ornament_code === item.ornament_code);
                  return (
                    <div key={`${item.item_id || item.id}-${item.invoice_no}`} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden flex flex-col sm:flex-row">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full sm:w-44 h-48 sm:h-auto object-cover"
                        />
                      ) : (
                        <div className="w-full sm:w-44 h-48 sm:h-auto bg-[#FAF8F4] dark:bg-[#1C2029] shrink-0" aria-label="No image uploaded" />
                      )}
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-3 text-xs">
                        <div>
                          <p className="text-[11px] text-[#8F6824] dark:text-[#E8C882] font-semibold">
                            {item.ornament_code} · {item.purity_code} {item.metal_name} · HUID {item.huid || 'Pending'}
                            {Number(item.is_non_stock) === 1 && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px]">
                                MTO · {item.order_status || 'Ordered'}
                              </span>
                            )}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#F3EFE6] mt-0.5">{item.name}</h3>
                          <p className="text-[#686259] dark:text-[#A39B8F] font-mono mt-1 tabular-nums">
                            Net {formatGm(item.net_weight)} · HSN {item.hsn_code || '7113'} · Invoice {item.invoice_no}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#E6E0D4] dark:border-[#282C38]">
                          <span className="font-mono font-bold text-sm">{formatINR(item.purchase_value)}</span>
                          {cert && (
                            <button
                              onClick={() => setActiveCert(cert)}
                              className="flex items-center gap-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5 text-[#C99E4C] dark:text-[#12141A]" /> Digital Certificate
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Curated Showroom Pieces */}
            <div>
              <h2 className="font-display text-2xl font-semibold mb-4">Curated Showroom Additions</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {vault.showroomCatalog.map((orn: any) => {
                  const isSaved = vault.wishlist.some((w: any) => w.ornament_id === orn.id);
                  return (
                    <div key={orn.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                      {orn.image_url ? (
                        <img
                          src={orn.image_url}
                          alt={orn.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-48 object-cover"
                        />
                      ) : (
                        <div className="w-full h-48 bg-[#FAF8F4] dark:bg-[#1C2029]" aria-label="No image uploaded" />
                      )}
                      <div className="p-4 text-xs space-y-2">
                        <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">
                          {orn.category_name} · {orn.purity_code} · {formatGm(orn.net_weight)}
                        </p>
                        <p className="font-display text-lg font-semibold">{orn.name}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono font-bold text-sm">{formatINR(orn.selling_price)}</span>
                          <button
                            onClick={() => toggleWishlist(orn.id)}
                            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              isSaved ? 'border-[#B68938] bg-[#F5EFE2] dark:bg-[#C99E4C]/15 text-[#8F6824] dark:text-[#E8C882]' : 'border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]'
                            }`}
                          >
                            <Heart className="w-3.5 h-3.5" /> {isSaved ? 'Saved' : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* MY BILLS, QUOTATIONS & OLD GOLD */}
        {tab === 'bills' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#B68938]" /> Tax Invoices & Purchase History
                </span>
                <ExportToolbar
                  compact
                  onPrint={() =>
                    setReportModal({
                      company: vault.company || null,
                      title: 'Customer Purchase & Invoice History',
                      subtitle: `${vault.profile.full_name} (${vault.profile.customer_code})`,
                      columns: [
                        { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.2 },
                        { key: 'invoice_date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
                        { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
                        { key: 'total_amount', header: 'Total', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
                        { key: 'paid_amount', header: 'Paid', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
                        { key: 'balance_amount', header: 'Outstanding', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
                        { key: 'status', header: 'Status', widthWeight: 0.8 },
                      ],
                      rows: vault.invoices || [],
                      filename: `My_Invoices_${vault.profile.customer_code}`,
                    })
                  }
                  onPdf={() =>
                    downloadReportPdf({
                      company: vault.company || null,
                      title: 'Customer Purchase & Invoice History',
                      subtitle: `${vault.profile.full_name} (${vault.profile.customer_code})`,
                      columns: [
                        { key: 'invoice_no', header: 'Invoice #', widthWeight: 1.2 },
                        { key: 'invoice_date', header: 'Date', widthWeight: 0.9 },
                        { key: 'branch_name', header: 'Branch', widthWeight: 1.2 },
                        { key: 'total_amount', header: 'Total', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
                        { key: 'paid_amount', header: 'Paid', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
                        { key: 'balance_amount', header: 'Outstanding', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
                        { key: 'status', header: 'Status', widthWeight: 0.8 },
                      ],
                      rows: vault.invoices || [],
                      filename: `My_Invoices_${vault.profile.customer_code}`,
                    })
                  }
                  onExcel={() =>
                    downloadReportExcel(`My_Invoices_${vault.profile.customer_code}`, [
                      {
                        name: 'Invoices',
                        title: `Tax Invoices — ${vault.profile.full_name}`,
                        columns: [
                          { key: 'invoice_no', header: 'Invoice #' },
                          { key: 'invoice_date', header: 'Date' },
                          { key: 'branch_name', header: 'Branch' },
                          { key: 'total_amount', header: 'Total', align: 'right', format: (v) => Number(v || 0) },
                          { key: 'paid_amount', header: 'Paid', align: 'right', format: (v) => Number(v || 0) },
                          { key: 'balance_amount', header: 'Outstanding', align: 'right', format: (v) => Number(v || 0) },
                          { key: 'status', header: 'Status' },
                        ],
                        rows: vault.invoices || [],
                      },
                    ])
                  }
                  onCsv={() =>
                    downloadCsv(
                      `My_Invoices_${vault.profile.customer_code}`,
                      ['Invoice #', 'Date', 'Branch', 'Total', 'Paid', 'Outstanding', 'Status'],
                      (vault.invoices || []).map((inv: any) => [inv.invoice_no, inv.invoice_date, inv.branch_name, inv.total_amount, inv.paid_amount, inv.balance_amount, inv.status])
                    )
                  }
                />
              </div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-3">Invoice #</th>
                    <th className="text-left px-4 py-3">Date & Branch</th>
                    <th className="text-right px-4 py-3">Invoice Total</th>
                    <th className="text-right px-4 py-3">Paid</th>
                    <th className="text-right px-4 py-3">Outstanding</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-right px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {vault.invoices.map((inv: any) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{inv.invoice_no}</td>
                      <td className="px-4 py-3">
                        {formatDate(inv.invoice_date)} · {inv.branch_name}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{formatINR(inv.total_amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatINR(inv.paid_amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-400">{formatINR(inv.balance_amount)}</td>
                      <td className="px-4 py-3">{inv.status}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openBillDetail(inv.id)}
                          className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 font-semibold hover:border-[#B68938] cursor-pointer"
                        >
                          Print / PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {vault.quotations?.length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Saved Price Quotations</div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Quote #</th>
                      <th className="text-left px-4 py-2.5">Valid Until</th>
                      <th className="text-right px-4 py-2.5">Total</th>
                      <th className="text-left px-4 py-2.5">Status</th>
                      <th className="text-left px-4 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {vault.quotations.map((q: any) => (
                      <tr key={q.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{q.quotation_no}</td>
                        <td className="px-4 py-2.5">{formatDate(q.valid_until)}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINR(q.total_amount)}</td>
                        <td className="px-4 py-2.5 font-semibold">{q.status}</td>
                        <td className="px-4 py-2.5 text-[#686259] dark:text-[#A39B8F]">{q.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {vault.oldGoldExchanges?.length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Old Gold Exchange Credits</div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Exchange #</th>
                      <th className="text-left px-4 py-2.5">Description</th>
                      <th className="text-right px-4 py-2.5">Net / Fine Wt</th>
                      <th className="text-right px-4 py-2.5">Credit Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {vault.oldGoldExchanges.map((og: any) => (
                      <tr key={og.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold">{og.exchange_no}</td>
                        <td className="px-4 py-2.5">{og.item_description} ({og.purity_label})</td>
                        <td className="px-4 py-2.5 text-right font-mono">{og.net_weight}g → {og.fine_gold_gm}g</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatINR(og.final_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MY SCHEMES */}
        {tab === 'schemes' && (
          <div className="space-y-4">
            {vault.schemes.map((s: any) => (
              <div key={s.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
                <div className="flex justify-between">
                  <div>
                    <h3 className="font-display text-xl font-semibold">{s.scheme_name}</h3>
                    <p className="text-[#686259] dark:text-[#A39B8F]">
                      {s.enrollment_no} · Paid {s.installments_paid}/{s.duration_months} installments · Bonus Earned {formatINR(s.bonus_earned)} · Status: <strong>{s.status}</strong>
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="font-bold text-sm">{formatINR(s.total_paid)}</p>
                    <p className="text-[#686259] dark:text-[#A39B8F]">Matures {formatDate(s.maturity_date)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {s.installments.map((inst: any) => (
                    <div
                      key={inst.id}
                      className={`rounded border p-2 text-[11px] ${
                        inst.status === 'Paid' ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25' : 'border-[#E6E0D4] dark:border-[#282C38]'
                      }`}
                    >
                      <p className="font-semibold">Month {inst.installment_no}</p>
                      <p className="font-mono">{formatINR(inst.amount)}</p>
                      <p className={inst.status === 'Paid' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-[#686259] dark:text-[#A39B8F]'}>
                        {inst.status}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {(vault.savingAccounts || []).length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
                <h3 className="font-display text-lg font-semibold">Monthly Jewellery Saving Accounts</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {vault.savingAccounts.map((sa: any) => (
                    <div key={sa.id} className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1A1D26] p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{sa.account_no}</span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] text-[10px] font-semibold">
                          {sa.status}
                        </span>
                      </div>
                      <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{sa.scheme_name}</p>
                      <div className="flex justify-between text-[11px] font-mono pt-1 border-t border-[#E6E0D4] dark:border-[#282C38]">
                        <span>Deposited: {formatINR(sa.total_deposited)}</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">Avail: {formatINR(sa.available_balance)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(vault.jewelleryOrders || []).length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4 text-xs">
                <h3 className="font-display text-lg font-semibold">Custom Jewellery Orders (Made-to-Order)</h3>
                <div className="space-y-3">
                  {vault.jewelleryOrders.map((ord: any) => {
                    const settled = Number(ord.old_gold_adjusted || 0) + Number(ord.saving_adjusted || 0) + Number(ord.advance_paid || 0);
                    return (
                      <div key={ord.id} className="rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1A1D26] p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {ord.photo_url && (
                              <img
                                src={ord.photo_url}
                                alt={ord.item_name}
                                referrerPolicy="no-referrer"
                                className="w-14 h-14 rounded-lg object-cover border border-[#E6E0D4] dark:border-[#282C38] shrink-0"
                              />
                            )}
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-[#8F6824] dark:text-[#E8C882]">{ord.order_no}</span>
                                <span className="px-2 py-0.5 rounded border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[10px] font-semibold">
                                  {ord.status}
                                </span>
                                {ord.karigar_name && (
                                  <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                    Karigar: {ord.karigar_name}{ord.karigar_job_no ? ` (${ord.karigar_job_no})` : ''}
                                  </span>
                                )}
                                {ord.final_invoice_no && (
                                  <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                    Inv: {ord.final_invoice_no}
                                  </span>
                                )}
                              </div>
                              <p className="font-display text-base font-semibold mt-0.5">{ord.item_name}</p>
                              <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] font-mono tabular-nums">
                                {ord.metal_name} · {ord.purity_name} · Net {Number(ord.net_weight || 0).toFixed(3)}g
                                {ord.size ? ` · Size ${ord.size}` : ''}
                                {(Number(ord.wastage_percent || 0) > 0 || Number(ord.wastage_charge || 0) > 0) &&
                                  ` · Wastage ${Number(ord.wastage_percent || 0)}% (${formatINR(ord.wastage_charge || 0)})`}
                              </p>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-4 text-right font-mono tabular-nums shrink-0">
                            <div>
                              <p className="text-[10px] text-[#686259] dark:text-[#A39B8F]">Est. Total</p>
                              <p className="font-semibold">{formatINR(ord.total_amount)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#686259] dark:text-[#A39B8F]">Paid / Adj.</p>
                              <p className="text-emerald-700 dark:text-emerald-400 font-semibold">{formatINR(settled)}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#686259] dark:text-[#A39B8F]">Balance</p>
                              <p className="font-bold">{formatINR(ord.remaining_balance)}</p>
                            </div>
                          </div>
                        </div>

                        {(ord.history || []).length > 0 && (
                          <div className="pt-2 border-t border-[#E6E0D4] dark:border-[#282C38] space-y-1 text-[11px]">
                            <p className="font-semibold text-[10px] uppercase tracking-wider text-[#686259] dark:text-[#A39B8F]">
                              Order Modification & Status History
                            </p>
                            {ord.history.slice(0, 4).map((h: any) => (
                              <div key={h.id} className="flex items-center justify-between gap-2 text-[#686259] dark:text-[#A39B8F]">
                                <span>
                                  <strong className="text-[#1C1917] dark:text-[#F3EFE6]">{h.action_type}:</strong> {h.summary}
                                </span>
                                <span className="font-mono shrink-0">{h.created_at?.slice(0, 10)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MY REPAIRS */}
        {tab === 'repairs' && (
          <div className="space-y-4">
            {vault.repairs.map((r: any) => {
              const steps = ['Received', 'Inspection', 'Estimate', 'Approved', 'In Repair', 'Quality Check', 'Ready', 'Delivered'];
              const currentIdx = steps.indexOf(r.status);
              return (
                <div key={r.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4 text-xs">
                  <div className="flex justify-between">
                    <div>
                      <p className="font-mono text-[#8F6824] dark:text-[#E8C882] font-semibold">{r.repair_no}</p>
                      <h3 className="font-display text-xl font-semibold">{r.ornament_name}</h3>
                      <p className="text-[#686259] dark:text-[#A39B8F]">{r.problem_description}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{r.status}</p>
                      <p className="text-[#686259] dark:text-[#A39B8F]">Est: {formatINR(r.estimated_cost)} {r.final_charges > 0 ? `· Final: ${formatINR(r.final_charges)}` : ''}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {steps.map((st, idx) => (
                      <div
                        key={st}
                        className={`text-center py-1.5 px-1 rounded text-[10px] font-semibold ${
                          idx <= currentIdx ? 'bg-[#12141A] dark:bg-[#C99E4C] text-[#E8C882] dark:text-[#12141A]' : 'bg-[#EFECE5] dark:bg-[#1C2029] text-[#686259] dark:text-[#A39B8F]'
                        }`}
                      >
                        {st}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MY LEDGER & METAL LEDGER */}
        {tab === 'ledger' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#B68938]" /> Account Statement (Financial Ledger)
                </span>
                <ExportToolbar
                  compact
                  onPrint={() =>
                    setReportModal({
                      company: vault.company || null,
                      title: 'Customer Account Statement',
                      subtitle: `${vault.profile.full_name} (${vault.profile.customer_code})`,
                      columns: [
                        { key: 'date', header: 'Date', widthWeight: 0.9, pdfFormat: (v) => formatDate(String(v || '')) },
                        { key: 'particular', header: 'Particular', widthWeight: 2.0 },
                        { key: 'ref', header: 'Reference', widthWeight: 1.1 },
                        { key: 'debit', header: 'Debit', align: 'right', widthWeight: 1.0, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
                        { key: 'credit', header: 'Credit', align: 'right', widthWeight: 1.0, pdfFormat: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—'), excelFormat: (v) => Number(v || 0) },
                        { key: 'balance', header: 'Balance', align: 'right', widthWeight: 1.1, pdfFormat: (v) => formatINRDecimal(Number(v || 0)), excelFormat: (v) => Number(v || 0) },
                      ],
                      rows: vault.ledger || [],
                      filename: `Account_Statement_${vault.profile.customer_code}`,
                    })
                  }
                  onPdf={() =>
                    downloadReportPdf({
                      company: vault.company || null,
                      title: 'Customer Account Statement',
                      subtitle: `${vault.profile.full_name} (${vault.profile.customer_code})`,
                      columns: [
                        { key: 'date', header: 'Date', widthWeight: 0.9 },
                        { key: 'particular', header: 'Particular', widthWeight: 2.0 },
                        { key: 'ref', header: 'Reference', widthWeight: 1.1 },
                        { key: 'debit', header: 'Debit', align: 'right', widthWeight: 1.0, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
                        { key: 'credit', header: 'Credit', align: 'right', widthWeight: 1.0, format: (v) => (Number(v) > 0 ? formatINRDecimal(Number(v)) : '—') },
                        { key: 'balance', header: 'Balance', align: 'right', widthWeight: 1.1, format: (v) => formatINRDecimal(Number(v || 0)) },
                      ],
                      rows: vault.ledger || [],
                      filename: `Account_Statement_${vault.profile.customer_code}`,
                    })
                  }
                  onExcel={() =>
                    downloadReportExcel(`Account_Statement_${vault.profile.customer_code}`, [
                      {
                        name: 'Financial Ledger',
                        title: `Account Statement — ${vault.profile.full_name}`,
                        columns: [
                          { key: 'date', header: 'Date' },
                          { key: 'particular', header: 'Particular' },
                          { key: 'ref', header: 'Reference' },
                          { key: 'debit', header: 'Debit', align: 'right', format: (v) => Number(v || 0) },
                          { key: 'credit', header: 'Credit', align: 'right', format: (v) => Number(v || 0) },
                          { key: 'balance', header: 'Running Balance', align: 'right', format: (v) => Number(v || 0) },
                        ],
                        rows: vault.ledger || [],
                      },
                    ])
                  }
                  onCsv={() =>
                    downloadCsv(
                      `Account_Statement_${vault.profile.customer_code}`,
                      ['Date', 'Particular', 'Reference', 'Debit', 'Credit', 'Balance'],
                      (vault.ledger || []).map((r: any) => [r.date, r.particular, r.ref, r.debit || 0, r.credit || 0, r.balance || 0])
                    )
                  }
                />
              </div>
              <table className="w-full text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Date</th>
                    <th className="text-left px-4 py-2.5">Particular</th>
                    <th className="text-left px-4 py-2.5">Reference</th>
                    <th className="text-right px-4 py-2.5">Debit</th>
                    <th className="text-right px-4 py-2.5">Credit</th>
                    <th className="text-right px-4 py-2.5">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {vault.ledger?.map((row: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(row.date)}</td>
                      <td className="px-4 py-2.5">{row.particular}</td>
                      <td className="px-4 py-2.5 font-mono text-[#8F6824] dark:text-[#E8C882]">{row.ref}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.debit > 0 ? formatINR(row.debit) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{row.credit > 0 ? formatINR(row.credit) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatINR(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {vault.metalLedger?.length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E6E0D4] dark:border-[#282C38] font-semibold text-sm">Metal Ledger Entries</div>
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#1C2029] border-b border-[#E6E0D4] dark:border-[#282C38] text-[#686259] dark:text-[#A39B8F]">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Metal / Purity</th>
                      <th className="text-left px-4 py-2.5">Particular</th>
                      <th className="text-right px-4 py-2.5">Fine In (g)</th>
                      <th className="text-right px-4 py-2.5">Fine Out (g)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {vault.metalLedger.map((ml: any) => (
                      <tr key={ml.id}>
                        <td className="px-4 py-2.5 font-mono text-[#686259] dark:text-[#A39B8F]">{formatDate(ml.txn_date)}</td>
                        <td className="px-4 py-2.5">{ml.metal_name} {ml.purity_code}</td>
                        <td className="px-4 py-2.5">{ml.particular}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{ml.fine_weight_in || '—'}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">{ml.fine_weight_out || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MY WISHLIST */}
        {tab === 'wishlist' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {vault.wishlist.map((w: any) => (
              <div key={w.id} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
                {w.image_url ? (
                  <img
                    src={w.image_url}
                    alt={w.ornament_name}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="w-full h-44 bg-[#FAF8F4] dark:bg-[#1C2029]" aria-label="No image uploaded" />
                )}
                <div className="p-4 text-xs space-y-2">
                  <p className="font-mono text-[11px] text-[#686259] dark:text-[#A39B8F]">
                    {w.ornament_code} · {w.purity_code}
                  </p>
                  <p className="font-display text-lg font-semibold">{w.ornament_name}</p>
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold">{formatINR(w.selling_price)}</span>
                    <button
                      onClick={() => toggleWishlist(w.ornament_id)}
                      className="text-red-700 dark:text-red-400 font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* PROFILE EDIT + KYC & DESIGN DOCUMENTS */}
        {tab === 'docs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveProfile} className="lg:col-span-6 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#B68938]" /> Personal Profile & Address
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name</label>
                  <input type="text" value={profName} onChange={(e) => setProfName(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input type="email" value={profEmail} onChange={(e) => setProfEmail(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Street Address</label>
                  <input type="text" value={profAddress} onChange={(e) => setProfAddress(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">City</label>
                  <input type="text" value={profCity} onChange={(e) => setProfCity(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">State</label>
                  <input type="text" value={profState} onChange={(e) => setProfState(e.target.value)} className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2" />
                </div>
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold">PAN Card Number</label>
                    {vault.profile?.pan_masked && (
                      <span className="text-[11px] font-mono text-[#686259] dark:text-[#A39B8F]">
                        Masked: {vault.profile.pan_masked}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="ABCDE1234F"
                    value={profPan}
                    onChange={(e) => setProfPan(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono uppercase"
                  />
                </div>
              </div>
              <button type="submit" disabled={savingProfile} className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer">
                {savingProfile ? 'Saving...' : 'Save Profile Changes'}
              </button>
              {user?.accountType === 'customer' && (
                <div className="pt-3 border-t border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Vault Password Security</p>
                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Update your Customer Vault login password anytime.</p>
                  </div>
                  <button
                    type="button"
                    onClick={openPwdModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68938] px-3 py-2 font-semibold text-[#8F6824] dark:text-[#E8C882] hover:bg-[#FAF6EE] dark:hover:bg-[#1C2029] cursor-pointer shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Change Password
                  </button>
                </div>
              )}
            </form>

            <div className="lg:col-span-6 space-y-5">
              <form onSubmit={handleDocUpload} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#B68938]" /> Upload KYC / Design Reference
                </h3>
                <select
                  name="docType"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                >
                  <option value="PAN Card">PAN Card (Mandatory &gt; ₹2L)</option>
                  <option value="Address Proof">Address Proof</option>
                  <option value="Design Reference">Custom Design Reference</option>
                </select>
                <input
                  type="text"
                  name="docNumber"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Document / PAN Number"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 font-mono"
                />
                <input
                  type="file"
                  name="file"
                  required
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
                <button type="submit" className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer">
                  Submit Securely
                </button>
              </form>

              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold">Submitted Documents</h3>
                {vault.documents.length === 0 ? (
                  <p className="text-[#686259] dark:text-[#A39B8F]">No documents uploaded yet.</p>
                ) : (
                  vault.documents.map((d: any) => (
                    <div key={d.id} className="flex justify-between border-t border-[#E6E0D4] dark:border-[#282C38] pt-2.5">
                      <span>
                        <strong>{d.doc_type}</strong> {d.doc_number && `(${d.doc_number})`}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{d.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* SHOWROOM APPOINTMENTS & FEEDBACK */}
        {tab === 'visits' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
            <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#B68938]" /> Showroom Appointments & Visits
              </h3>
              {!vault.appointments || vault.appointments.length === 0 ? (
                <p className="text-[#686259] dark:text-[#A39B8F]">No showroom appointments scheduled yet.</p>
              ) : (
                <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                  {vault.appointments.map((apt: any) => (
                    <div key={apt.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{apt.purpose}</p>
                        <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">
                          {formatDate(apt.appointment_date)} {apt.time_slot || apt.appointment_time ? `at ${apt.time_slot || apt.appointment_time}` : ''} · {apt.branch_name}
                        </p>
                        {apt.notes && <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-1">{apt.notes}</p>}
                      </div>
                      <span className="font-semibold text-[#8F6824] dark:text-[#E8C882] shrink-0">{apt.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 space-y-5">
              <form onSubmit={handleSubmitFeedback} className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#B68938]" /> Share Showroom Feedback
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Category</label>
                    <select
                      value={fbCategory}
                      onChange={(e) => setFbCategory(e.target.value)}
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-3 py-2"
                    >
                      <option value="Showroom Experience">Showroom Experience</option>
                      <option value="Jewellery Craftsmanship">Jewellery Craftsmanship</option>
                      <option value="Billing & Service">Billing &amp; Service</option>
                      <option value="Custom Order">Custom Order</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Rating</label>
                    <div className="flex items-center gap-1.5 pt-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFbRating(star)}
                          className="cursor-pointer"
                          title={`${star} Star`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= fbRating ? 'fill-[#C99E4C] text-[#C99E4C]' : 'text-[#A39B8F]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <textarea
                  rows={3}
                  required
                  value={fbComments}
                  onChange={(e) => setFbComments(e.target.value)}
                  placeholder="Tell us about your showroom consultation, craftsmanship, or delivery experience..."
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={submittingFb}
                  className="w-full rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submittingFb ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </form>

              <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] p-5 space-y-3">
                <h3 className="text-sm font-semibold">Your Previous Feedback</h3>
                {!vault.feedback || vault.feedback.length === 0 ? (
                  <p className="text-[#686259] dark:text-[#A39B8F]">No feedback submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {vault.feedback.map((fb: any) => (
                      <div key={fb.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{fb.category} · {fb.rating}/5 ★</span>
                          <span className="text-[11px] font-semibold text-[#8F6824] dark:text-[#E8C882]">{fb.status}</span>
                        </div>
                        <p className="text-[#686259] dark:text-[#A39B8F]">{fb.comments}</p>
                        {fb.staff_reply && (
                          <p className="rounded bg-[#FAF8F4] dark:bg-[#1C2029] border border-[#E6E0D4] dark:border-[#282C38] px-3 py-2 text-[11px]">
                            <strong className="text-[#8F6824] dark:text-[#E8C882]">Manager Reply:</strong> {fb.staff_reply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CUSTOMER NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="rounded-xl bg-white dark:bg-[#151820] border border-[#E6E0D4] dark:border-[#282C38] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
              <span className="text-sm font-semibold flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#B68938]" /> Alerts & Notifications
              </span>
              {unreadCount > 0 && (
                <button
                  onClick={markAllNotifRead}
                  className="flex items-center gap-1 text-xs font-semibold text-[#8F6824] dark:text-[#E8C882] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
                </button>
              )}
            </div>
            <div className="divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
              {vault.notifications?.map((n: any) => (
                <div key={n.id} className={`p-4 flex items-start justify-between gap-4 text-xs ${n.is_read ? '' : 'bg-[#FAF8F4] dark:bg-[#1C2029]'}`}>
                  <div>
                    <p className="font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
                      {n.title} {!n.is_read && <span className="ml-2 text-[10px] text-[#8F6824] dark:text-[#E8C882] font-bold">NEW</span>}
                    </p>
                    <p className="text-[#686259] dark:text-[#A39B8F] mt-0.5">{n.message}</p>
                    <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] font-mono mt-1">{n.created_at}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      onClick={() => markNotifRead(n.id)}
                      className="rounded border border-[#E6E0D4] dark:border-[#282C38] px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Printable Tax Invoice Modal (A4 / 80mm / 58mm + Vector PDF) */}
      {activeBill && (
        <PrintableInvoiceModal detail={activeBill} onClose={() => setActiveBill(null)} />
      )}

      {/* Printable Digital Certificate Modal (Print + Vector PDF) */}
      {activeCert && (
        <PrintableCertificateModal
          certificate={activeCert}
          company={vault.company}
          qrDataUrl={activeCert.qrDataUrl}
          onClose={() => setActiveCert(null)}
        />
      )}

      {reportModal && <PrintableReportModal report={reportModal} onClose={() => setReportModal(null)} />}

      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Change Vault Password</h3>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                  Account: {vault.profile.full_name} ({vault.profile.mobile})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="text-xs text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            {pwdError && (
              <div className="mb-3 rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {pwdError}
              </div>
            )}
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurPwd ? 'text' : 'password'}
                    required
                    value={curPwd}
                    onChange={(e) => setCurPwd(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] px-3 py-2 pr-9 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#686259] dark:text-[#A39B8F]"
                    aria-label="Toggle current password visibility"
                  >
                    {showCurPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1">New Password (min 6 chars)</label>
                <div className="relative">
                  <input
                    type={showNextPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={nextPwd}
                    onChange={(e) => setNextPwd(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] px-3 py-2 pr-9 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNextPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#686259] dark:text-[#A39B8F]"
                    aria-label="Toggle new password visibility"
                  >
                    {showNextPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] px-3 py-2 pr-9 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#686259] dark:text-[#A39B8F]"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="px-4 py-2 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {pwdBusy ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
