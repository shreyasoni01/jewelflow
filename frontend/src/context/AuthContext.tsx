import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';
import { AuthUser, MastersData, ToastMessage } from '../types/erp';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  masters: MastersData | null;
  selectedBranchId: number | null;
  setSelectedBranchId: (id: number | null) => void;
  loginStaff: (identifier: string, password: string, rememberMe?: boolean) => Promise<void>;
  loginCustomer: (identifier: string, password: string, rememberMe?: boolean) => Promise<void>;
  registerAccount: (payload: {
    fullName: string;
    email: string;
    mobile?: string;
    username?: string;
    password: string;
    accountType: 'staff' | 'customer';
  }) => Promise<void>;
  forgotPassword: (identifier: string, accountType: 'staff' | 'customer') => Promise<{ message: string; devResetCode?: string }>;
  resetPassword: (payload: { identifier: string; resetCode: string; newPassword: string; accountType: 'staff' | 'customer' }) => Promise<{ message: string }>;
  changePassword: (currentPassword: string, newPassword: string, confirmPassword?: string) => Promise<{ message: string }>;
  sendCustomerOtp: (identifier: string) => Promise<{ message: string; devOtp?: string }>;
  verifyCustomerOtp: (identifier: string, otp: string, rememberMe?: boolean) => Promise<void>;
  logout: () => void;
  refreshMasters: () => Promise<void>;
  can: (perm: string) => boolean;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [masters, setMasters] = useState<MastersData | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const refreshMasters = useCallback(async () => {
    try {
      const data = await apiFetch<MastersData>('/api/masters/all');
      setMasters(data);
    } catch {
      // Customer accounts do not load staff masters
    }
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setMasters(null);
      setSelectedBranchId(null);
      notify('info', 'Session Expired', 'Please sign in again to continue.');
    };
    window.addEventListener('jewelflow:unauthorized', onUnauthorized);
    return () => window.removeEventListener('jewelflow:unauthorized', onUnauthorized);
  }, [notify]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        if (res.user.accountType === 'staff') {
          return refreshMasters();
        }
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setLoading(false));
  }, [refreshMasters]);

  const handleAuthSuccess = useCallback(
    async (res: { token: string; user: AuthUser }) => {
      setStoredToken(res.token);
      setUser(res.user);
      if (res.user.accountType === 'staff') {
        await refreshMasters();
      } else {
        setMasters(null);
      }
      notify('success', `Welcome, ${res.user.fullName}`, res.user.roleName);
    },
    [notify, refreshMasters]
  );

  const loginStaff = async (identifier: string, password: string, rememberMe = true) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, rememberMe }),
    });
    await handleAuthSuccess(res);
  };

  const loginCustomer = async (identifier: string, password: string, rememberMe = true) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/customer-login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, rememberMe }),
    });
    await handleAuthSuccess(res);
  };

  const registerAccount = async (payload: {
    fullName: string;
    email: string;
    mobile?: string;
    username?: string;
    password: string;
    accountType: 'staff' | 'customer';
  }) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await handleAuthSuccess(res);
  };

  const forgotPassword = async (identifier: string, accountType: 'staff' | 'customer') => {
    return apiFetch<{ message: string; devResetCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, accountType }),
    });
  };

  const resetPassword = async (payload: { identifier: string; resetCode: string; newPassword: string; accountType: 'staff' | 'customer' }) => {
    return apiFetch<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  };

  const changePassword = async (currentPassword: string, newPassword: string, confirmPassword?: string) => {
    const res = await apiFetch<{ message: string; token?: string; user?: AuthUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    if (res.token) {
      setStoredToken(res.token);
    }
    if (res.user) {
      setUser(res.user);
    }
    return res;
  };

  const sendCustomerOtp = async (identifier: string) => {
    return apiFetch<{ message: string; devOtp?: string }>('/api/auth/customer-otp/send', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
  };

  const verifyCustomerOtp = async (identifier: string, otp: string, rememberMe = true) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/customer-otp/verify', {
      method: 'POST',
      body: JSON.stringify({ identifier, otp, rememberMe }),
    });
    await handleAuthSuccess(res);
  };

  const logout = () => {
    const token = getStoredToken();
    if (token) {
      apiFetch('/api/auth/logout', { method: 'POST' }).catch((e) => {
        console.warn('Logout revocation warning:', e instanceof Error ? e.message : 'Network error');
      });
    }
    setStoredToken(null);
    setUser(null);
    setMasters(null);
    setSelectedBranchId(null);
    notify('info', 'Signed out cleanly');
  };

  const can = useCallback(
    (perm: string) => {
      if (!user) return false;
      if (user.roleCode === 'OWNER') return true;
      return user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        masters,
        selectedBranchId,
        setSelectedBranchId,
        loginStaff,
        loginCustomer,
        registerAccount,
        forgotPassword,
        resetPassword,
        changePassword,
        sendCustomerOtp,
        verifyCustomerOtp,
        logout,
        refreshMasters,
        can,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
      {/* Toast Stack */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 shadow-lg backdrop-blur-sm transition-all ${
              t.type === 'error'
                ? 'bg-[#FFF5F5] dark:bg-[#2A1518] border-red-200 dark:border-red-800/60 text-red-900 dark:text-red-200'
                : t.type === 'success'
                ? 'bg-[#FFFFFF] dark:bg-[#151820] border-[#B68938]/40 text-[#1C1917] dark:text-[#F3EFE6]'
                : 'bg-[#FFFFFF] dark:bg-[#151820] border-[#E6E0D4] dark:border-[#282C38] text-[#1C1917] dark:text-[#F3EFE6]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="text-xs text-[#686259] dark:text-[#A39B8F] mt-0.5">{t.description}</p>}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-xs text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white px-1"
              >
                Close
              </button>
            </div>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
