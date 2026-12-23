/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Gem, ArrowLeft, Download, Printer } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import LoginView from './components/LoginView';
import ERPLayout, { ERPModuleKey } from './components/ERPLayout';
import DashboardView from './modules/DashboardView';
import OrnamentsView from './modules/OrnamentsView';
import InventoryView from './modules/InventoryView';
import SalesPOSView from './modules/SalesPOSView';
import OperationsView from './modules/OperationsView';
import CRMView from './modules/CRMView';
import CustomerSavingsView from './modules/CustomerSavingsView';
import AccountingView from './modules/AccountingView';
import MastersView from './modules/MastersView';
import CustomerPortalView from './modules/CustomerPortalView';
import { apiFetch, formatDate, formatGm } from './lib/api';
import { downloadCertificatePdf } from './lib/pdfGenerator';

function PublicCertificateView({ certNo, onClose }: { certNo: string; onClose: () => void }) {
  const [payload, setPayload] = useState<{
    company: { name: string; legal_name: string; gstin: string; address: string; phone: string };
    certificate: {
      certificate_no: string;
      issued_date: string;
      verification_hash: string;
      status: string;
      ornament_code: string;
      ornament_name: string;
      design_number: string;
      gross_weight: number;
      net_weight: number;
      stone_weight: number;
      huid: string;
      bis_center: string;
      hallmark_date: string;
      metal_name: string;
      purity_code: string;
      purity_name: string;
      category_name: string;
      invoice_no: string;
      invoice_date: string;
      image_url: string | null;
    };
    qrDataUrl: string;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<NonNullable<typeof payload>>(`/api/portal/verify-certificate/${encodeURIComponent(certNo)}`)
      .then(setPayload)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to verify certificate'));
  }, [certNo]);

  return (
    <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] text-[#1C1917] dark:text-[#F3EFE6] p-6 lg:p-12 flex flex-col items-center justify-center">
      <div className="jf-print-sheet max-w-2xl w-full bg-white dark:bg-[#151820] rounded-2xl border-2 border-[#B68938] p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E0D4] dark:border-[#282C38]">
          <div className="flex items-center gap-2.5">
            <Award className="w-6 h-6 text-[#B68938]" />
            <div>
              <h1 className="font-display text-2xl font-semibold">Digital Certificate Verification</h1>
              <p className="text-xs text-[#686259] dark:text-[#A39B8F]">BIS Hallmark &amp; Provenance Registry</p>
            </div>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {payload && (
              <>
                <button
                  type="button"
                  onClick={() => downloadCertificatePdf({ company: payload.company, certificate: payload.certificate })}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68938] bg-[#FAF6EE] dark:bg-[#1C2029] text-[#8F6824] dark:text-[#E8C882] text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-xs font-medium hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to App
            </button>
          </div>
        </div>

        {error ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-red-700">{error}</p>
            <p className="text-xs text-[#686259] mt-1">Verify the certificate number or scan QR again.</p>
          </div>
        ) : !payload ? (
          <div className="py-10 text-center text-xs text-[#686259]">Verifying provenance hash...</div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Verified Authentic · {payload.certificate.status}</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-6 items-start">
              {payload.certificate.image_url && (
                <img
                  src={payload.certificate.image_url}
                  alt={payload.certificate.ornament_name}
                  className="w-32 h-32 rounded-xl object-cover border border-[#E6E0D4] shrink-0"
                />
              )}
              <div className="flex-1 space-y-2 text-xs">
                <p className="font-display text-2xl font-semibold text-[#1C1917]">
                  {payload.certificate.ornament_name}
                </p>
                <p className="font-mono text-[#8F6824]">
                  {payload.certificate.certificate_no} · {payload.certificate.ornament_code}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div>
                    <span className="text-[#686259] block">Metal & Purity</span>
                    <span className="font-semibold">
                      {payload.certificate.metal_name} {payload.certificate.purity_code}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">BIS HUID</span>
                    <span className="font-mono font-semibold">{payload.certificate.huid || 'Pending'}</span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">Gross / Net Wt</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatGm(payload.certificate.gross_weight)} / {formatGm(payload.certificate.net_weight)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#686259] block">Issued Date</span>
                    <span className="font-semibold">{formatDate(payload.certificate.issued_date)}</span>
                  </div>
                </div>
              </div>
              <img
                src={payload.qrDataUrl}
                alt="Certificate QR"
                className="w-24 h-24 rounded-lg border border-[#E6E0D4] shrink-0"
              />
            </div>

            <div className="pt-4 border-t border-[#E6E0D4] flex flex-wrap justify-between gap-2 text-[11px] text-[#686259]">
              <span>Issued by {payload.company?.legal_name || payload.company?.name}</span>
              <span className="font-mono">Hash: {payload.certificate.verification_hash}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AppRouter() {
  const { user, loading } = useAuth();
  const [activeModule, setActiveModule] = useState<ERPModuleKey>('dashboard');
  const [focusId, setFocusId] = useState<number | null>(null);
  const [pendingQrCode, setPendingQrCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('qr');
    if (!raw) return null;
    const trimmed = raw.trim().toUpperCase();
    return /^[A-Z0-9_-]{3,40}$/.test(trimmed) ? trimmed : null;
  });
  const [verifyCertNo, setVerifyCertNo] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('verify');
  });

  useEffect(() => {
    if (user && user.accountType === 'staff' && pendingQrCode) {
      setActiveModule('ornaments');
      if (typeof window !== 'undefined' && window.location.search.includes('qr=')) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('qr');
        window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}`);
      }
    }
  }, [user, pendingQrCode]);

  if (verifyCertNo) {
    return (
      <PublicCertificateView
        certNo={verifyCertNo}
        onClose={() => {
          setVerifyCertNo(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0F14] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#12141A] border border-[#C99E4C]/40 flex items-center justify-center text-[#C99E4C]">
          <Gem className="w-5 h-5" />
        </div>
        <p className="text-xs text-[#686259] dark:text-[#A39B8F] tracking-wide">Loading JewelFlow Workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (user.accountType === 'customer') {
    return <CustomerPortalView />;
  }

  const handleSelectModule = (mod: ERPModuleKey, targetId?: number) => {
    setFocusId(targetId ?? null);
    setActiveModule(mod);
  };

  if (activeModule === 'customer-preview') {
    return <CustomerPortalView onBackToERP={() => handleSelectModule('dashboard')} />;
  }

  return (
    <ERPLayout activeModule={activeModule} onSelectModule={handleSelectModule}>
      {activeModule === 'dashboard' && <DashboardView onNavigate={handleSelectModule} />}
      {activeModule === 'ornaments' && (
        <OrnamentsView
          initialFocusId={focusId}
          initialQrCode={pendingQrCode}
          onQrHandled={() => setPendingQrCode(null)}
        />
      )}
      {activeModule === 'inventory' && <InventoryView />}
      {activeModule === 'pos' && <SalesPOSView initialInvoiceId={focusId} />}
      {activeModule === 'operations' && <OperationsView />}
      {activeModule === 'crm' && <CRMView initialCustomerId={focusId} />}
      {activeModule === 'savings' && <CustomerSavingsView />}
      {activeModule === 'accounting' && <AccountingView />}
      {activeModule === 'masters' && <MastersView />}
    </ERPLayout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
