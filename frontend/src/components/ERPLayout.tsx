import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Gem,
  Layers,
  ShoppingBag,
  Hammer,
  Users,
  BookOpen,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  LogOut,
  Shield,
  ChevronLeft,
  ChevronRight,
  Vault,
  Sun,
  Moon,
  KeyRound,
  PiggyBank,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PWAInstallButton, OfflineIndicator } from './PWAComponents';
import { apiFetch, formatINR } from '../lib/api';

export type ERPModuleKey =
  | 'dashboard'
  | 'ornaments'
  | 'inventory'
  | 'pos'
  | 'operations'
  | 'crm'
  | 'savings'
  | 'accounting'
  | 'masters'
  | 'customer-preview';

interface ERPLayoutProps {
  activeModule: ERPModuleKey;
  onSelectModule: (mod: ERPModuleKey, focusId?: number) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ key: ERPModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'pos', label: 'Sales & POS Billing', icon: ShoppingBag },
  { key: 'ornaments', label: 'Ornament Master', icon: Gem },
  { key: 'inventory', label: '4-Layer Inventory', icon: Layers },
  { key: 'operations', label: 'Purchase, Karigar & Repairs', icon: Hammer },
  { key: 'crm', label: 'CRM & Ledgers', icon: Users },
  { key: 'savings', label: 'Customer Savings', icon: PiggyBank },
  { key: 'accounting', label: 'Accounting, GST & Reports', icon: BookOpen },
  { key: 'masters', label: 'Masters & Branches', icon: Settings },
  { key: 'customer-preview', label: 'Customer Vault Preview', icon: Vault },
];

export default function ERPLayout({ activeModule, onSelectModule, children }: ERPLayoutProps) {
  const { user, masters, selectedBranchId, setSelectedBranchId, logout, changePassword, notify } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNextPwd, setShowNextPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  // Global Smart Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    ornaments: Array<{ id: number; ornament_code: string; name: string; purity_code: string; selling_price: number; status: string }>;
    customers: Array<{ id: number; customer_code: string; full_name: string; mobile: string; outstanding_balance: number }>;
    invoices: Array<{ id: number; invoice_no: string; customer_name: string; total_amount: number }>;
    repairs: Array<{ id: number; repair_no: string; ornament_name: string; status: string }>;
  } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Notifications drawer
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Array<{ id: number; title: string; message: string; priority: string; is_read: number; link_path: string; created_at: string }>>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = () => {
    apiFetch<{ notifications: typeof notifications; unreadCount: number }>('/api/accounting/notifications')
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
        setNotifError(null);
      })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : 'Unable to load notifications';
        setNotifError(msg);
      });
  };

  useEffect(() => {
    loadNotifications();
  }, [activeModule]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<typeof searchResults>(`/api/accounting/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          setSearchResults(res);
          setSearchOpen(true);
        })
        .catch((e) => {
          console.warn('Smart search failed:', e instanceof Error ? e.message : 'Error');
        });
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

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

  const markRead = async (id: number, linkPath?: string) => {
    await apiFetch(`/api/accounting/notifications/${id}/read`, { method: 'PATCH' });
    loadNotifications();
    setNotifOpen(false);
    if (linkPath === '/karigar') onSelectModule('operations');
    else if (linkPath === '/inventory') onSelectModule('inventory');
    else if (linkPath === '/hallmark') onSelectModule('operations');
  };

  const activeNav = NAV_ITEMS.find((n) => n.key === activeModule);

  return (
    <div className="min-h-screen flex bg-[#FAF8F4] dark:bg-[#0D0F14] text-[#1C1917] dark:text-[#F3EFE6]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden no-print"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Obsidian Charcoal Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#12141A] text-[#E7E2D8] flex flex-col transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-md border border-[#C99E4C]/50 bg-[#1B1E26] flex items-center justify-center text-[#C99E4C] shrink-0">
              <Gem className="w-4 h-4" />
            </div>
            {!collapsed && (
              <span className="font-display text-xl font-semibold tracking-wide text-white whitespace-nowrap">
                JewelFlow
              </span>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-md text-[#A8A095] hover:text-white hover:bg-white/10"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#A8A095] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  onSelectModule(item.key);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#C99E4C]/18 text-[#E8C882]'
                    : 'text-[#B5AEA2] hover:text-white hover:bg-white/5'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#C99E4C]' : ''}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          {!collapsed && (
            <div className="px-2 py-1.5 rounded-md bg-white/5">
              <p className="text-xs font-semibold text-white truncate">{user?.fullName}</p>
              <p className="text-[11px] text-[#A8A095] truncate">{user?.roleName}</p>
            </div>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#C99E4C]/40 text-xs font-medium text-[#E8C882] hover:bg-[#C99E4C]/10 transition-colors cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="whitespace-nowrap">Switch Account</span>}
          </button>
          <button
            onClick={openPwdModal}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs text-[#B5AEA2] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Change Password</span>}
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs text-[#B5AEA2] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-[#FFFFFF]/95 dark:bg-[#151820]/95 backdrop-blur border-b border-[#E6E0D4] dark:border-[#282C38] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] text-[#1C1917] dark:text-[#F3EFE6]"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#686259] dark:text-[#A39B8F] whitespace-nowrap overflow-hidden">
              <span className="font-medium text-[#1C1917] dark:text-[#F3EFE6]">Bansi Jewellers</span>
              <span>/</span>
              <span className="truncate font-semibold text-[#8F6824] dark:text-[#E8C882]">{activeNav?.label}</span>
            </div>
          </div>

          {/* Global Smart Search */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-4 h-4 text-[#686259] dark:text-[#A39B8F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => searchResults && setSearchOpen(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Smart Search: "22K rings under 2 lakh", HUID, Customer...'
              className="w-full pl-9 pr-8 py-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-[#FAF8F4] dark:bg-[#1C2029] text-xs text-[#1C1917] dark:text-[#F3EFE6] focus:bg-white dark:focus:bg-[#151820] focus:border-[#B68938] focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchOpen && searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] shadow-xl p-3 max-h-96 overflow-y-auto z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E6E0D4] dark:border-[#282C38]">
                  <span className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F]">Smart Search Results</span>
                  <button onClick={() => setSearchOpen(false)} className="text-[11px] text-[#8F6824] dark:text-[#E8C882]">
                    Close
                  </button>
                </div>
                {searchResults.ornaments.length > 0 && (
                  <div className="mb-3">
                    <p className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F] mb-1">Ornaments</p>
                    {searchResults.ornaments.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectModule('ornaments', o.id);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] flex items-center justify-between text-xs"
                      >
                        <span className="truncate font-medium">
                          {o.ornament_code} · {o.name} ({o.purity_code})
                        </span>
                        <span className="font-mono tabular-nums text-[#8F6824] dark:text-[#E8C882] shrink-0 ml-2">
                          {formatINR(o.selling_price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.customers.length > 0 && (
                  <div className="mb-3">
                    <p className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F] mb-1">Customers</p>
                    {searchResults.customers.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectModule('crm', c.id);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] flex items-center justify-between text-xs"
                      >
                        <span>
                          {c.full_name} · {c.mobile}
                        </span>
                        {c.outstanding_balance > 0 && (
                          <span className="font-mono text-red-700 dark:text-red-400">Due {formatINR(c.outstanding_balance)}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.invoices.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold text-[#686259] dark:text-[#A39B8F] mb-1">Invoices</p>
                    {searchResults.invoices.map((inv) => (
                      <button
                        key={inv.id}
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectModule('pos', inv.id);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] flex items-center justify-between text-xs"
                      >
                        <span>
                          {inv.invoice_no} · {inv.customer_name}
                        </span>
                        <span className="font-mono">{formatINR(inv.total_amount)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.ornaments.length === 0 &&
                  searchResults.customers.length === 0 &&
                  searchResults.invoices.length === 0 && (
                    <p className="text-xs text-[#686259] dark:text-[#A39B8F] py-2">No matching records found.</p>
                  )}
              </div>
            )}
          </div>

          {/* Right Action Controls: Branch Selector + PWA Install + Theme Toggle + Notifications */}
          <div className="flex items-center gap-2.5 shrink-0">
            <select
              value={selectedBranchId ?? ''}
              onChange={(e) => setSelectedBranchId(e.target.value ? Number(e.target.value) : null)}
              className="rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F3EFE6] focus:border-[#B68938] focus:outline-none"
            >
              <option value="">All Branches</option>
              {masters?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Bansi Jewellers – {b.name}
                </option>
              ))}
            </select>

            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Ivory Gold Light Mode' : 'Switch to Obsidian Dark Mode'}
              className="p-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#E8C882] hover:border-[#B68938] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] hover:border-[#B68938] transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#B68938] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E6E0D4] dark:border-[#282C38] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Smart Alerts ({unreadCount} unread)</span>
                    <button
                      onClick={async () => {
                        await apiFetch('/api/accounting/notifications/read-all', { method: 'POST' });
                        loadNotifications();
                      }}
                      className="text-[11px] font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E6E0D4] dark:divide-[#282C38]">
                    {notifError ? (
                      <p className="p-4 text-xs text-red-700 dark:text-red-300">Error loading notifications: {notifError}</p>
                    ) : notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#686259] dark:text-[#A39B8F]">No notifications.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => markRead(n.id, n.link_path)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FAF8F4] dark:hover:bg-[#1C2029] transition-colors ${
                            n.is_read ? 'opacity-65' : 'bg-[#F5EFE2]/35 dark:bg-[#C99E4C]/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#686259] dark:text-[#A39B8F] mb-0.5">
                            <span className={n.priority === 'High' ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-[#8F6824] dark:text-[#E8C882] font-semibold'}>
                              {n.priority} Priority
                            </span>
                            <span>{n.created_at.slice(0, 10)}</span>
                          </div>
                          <p className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6]">{n.title}</p>
                          <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md rounded-xl border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">Change Account Password</h3>
                <p className="text-[11px] text-[#686259] dark:text-[#A39B8F] mt-0.5">
                  Signed in as {user?.fullName} ({user?.username})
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
      <OfflineIndicator />
    </div>
  );
}
