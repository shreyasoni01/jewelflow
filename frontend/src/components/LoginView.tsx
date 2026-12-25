import React, { useRef, useState } from 'react';
import { Eye, EyeOff, ArrowRight, ShieldCheck, Gem, UserCheck, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import loginHeroRing from '../assets/images/login_hero_ring_1795104525561.jpg';

type RoleCardKey = 'owner' | 'sales' | 'accountant' | 'customer';

const ROLE_CARDS: Array<{
  key: RoleCardKey;
  title: string;
  subtitle: string;
  portal: 'staff' | 'customer';
  identifier: string;
  actualUsername: string;
  accent?: boolean;
}> = [
  { key: 'owner', title: 'Owner / MD', subtitle: 'Full ERP Access', portal: 'staff', identifier: 'Ankitbhai Soni', actualUsername: 'ankitbhai.soni' },
  { key: 'sales', title: 'Sales Executive', subtitle: 'POS & Billing', portal: 'staff', identifier: 'Ankitbhai Soni', actualUsername: 'ankit.sales' },
  { key: 'accountant', title: 'Accountant', subtitle: 'GST & Ledgers', portal: 'staff', identifier: 'Ankitbhai Soni', actualUsername: 'ankit.accounts' },
  { key: 'customer', title: 'Customer Vault', subtitle: 'Customer Portal', portal: 'customer', identifier: 'Ankitbhai Soni', actualUsername: '', accent: true },
];

export default function LoginView() {
  const { loginStaff, loginCustomer, registerAccount, forgotPassword, resetPassword, sendCustomerOtp, verifyCustomerOtp, notify } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [portalMode, setPortalMode] = useState<'staff' | 'customer'>('staff');
  const [authAction, setAuthAction] = useState<'login' | 'register' | 'forgot' | 'reset' | 'otp'>('login');
  const [selectedRoleKey, setSelectedRoleKey] = useState<RoleCardKey | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      if (authAction === 'register') {
        await registerAccount({
          fullName,
          email,
          mobile,
          username,
          password,
          accountType: portalMode,
        });
      } else if (authAction === 'forgot') {
        const res = await forgotPassword(identifier, portalMode);
        setInfoMsg(
          res.devResetCode
            ? `${res.message} Dev verification code: ${res.devResetCode}`
            : res.message
        );
        if (res.devResetCode) setResetCode(res.devResetCode);
        setAuthAction('reset');
        notify('info', 'Reset Code Generated', res.message);
      } else if (authAction === 'reset') {
        const res = await resetPassword({
          identifier,
          resetCode,
          newPassword: password,
          accountType: portalMode,
        });
        setInfoMsg(res.message);
        setPassword('');
        setResetCode('');
        setAuthAction('login');
        notify('success', 'Password Reset', res.message);
      } else if (authAction === 'otp') {
        if (!otpSent) {
          const res = await sendCustomerOtp(identifier);
          setOtpSent(true);
          setInfoMsg(res.devOtp ? `${res.message} Dev OTP: ${res.devOtp}` : res.message);
          if (res.devOtp) setOtpCode(res.devOtp);
          notify('info', 'OTP Sent', res.message);
        } else {
          await verifyCustomerOtp(identifier, otpCode, rememberMe);
        }
      } else if (portalMode === 'staff') {
        const selectedCard = selectedRoleKey ? ROLE_CARDS.find((c) => c.key === selectedRoleKey) : null;
        const trimmedIdentifier = identifier.trim();
        const mappedIdentifier =
          selectedCard &&
          selectedCard.portal === 'staff' &&
          selectedCard.actualUsername &&
          trimmedIdentifier.toLowerCase() === 'ankitbhai soni'
            ? selectedCard.actualUsername
            : trimmedIdentifier;
        await loginStaff(mappedIdentifier, password, rememberMe);
      } else {
        try {
          await loginCustomer(identifier, password, rememberMe);
        } catch (custErr) {
          if (selectedRoleKey === 'customer' && identifier.trim().toLowerCase() === 'ankitbhai soni') {
            throw new Error('No registered customer account is available for Customer Vault. Please register a customer account or enter a registered mobile/email.');
          }
          throw custErr;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setErrorMsg(msg);
      notify('error', 'Authentication Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const selectRoleCard = (card: (typeof ROLE_CARDS)[number]) => {
    setSelectedRoleKey(card.key);
    setPortalMode(card.portal);
    setAuthAction('login');
    setIdentifier('Ankitbhai Soni');
    setPassword('');
    setErrorMsg('');
    if (card.key === 'customer') {
      setInfoMsg('Role selected: Customer Vault. No registered customer account is currently available — enter a registered mobile/email and password or create a customer account.');
    } else {
      setInfoMsg(`Role selected: ${card.title}. Enter your password and click Sign In.`);
    }
    window.setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 0);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#FAF8F4] dark:bg-[#0D0F14]">
      {/* Left Luxury Visual Panel */}
      <div className="lg:col-span-6 relative bg-[#12141A] text-[#FAF8F4] flex flex-col justify-between p-8 lg:p-14 overflow-hidden">
        <img
          src={loginHeroRing}
          alt="Handcrafted 22K gold and diamond solitaire ring"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#12141A] via-[#12141A]/65 to-[#12141A]/40" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md border border-[#C99E4C]/50 bg-[#12141A]/80 flex items-center justify-center text-[#C99E4C]">
              <Gem className="w-5 h-5" />
            </div>
            <span className="font-display text-2xl font-semibold tracking-wide text-white">
              JewelFlow
            </span>
          </div>
          <span className="text-xs tracking-wider uppercase text-[#C99E4C]">
            Bansi Jewellers
          </span>
        </div>

        <div className="relative z-10 max-w-lg my-12 lg:my-0">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C99E4C] mb-3">
            Showroom ERP & Digital Vault
          </p>
          <h1 className="font-display text-4xl lg:text-5xl font-semibold leading-tight text-white [text-wrap:balance]">
            Precision bullion accounting, HUID provenance, and effortless POS billing.
          </h1>
          <p className="mt-4 text-sm text-[#D6CFC2] leading-relaxed">
            Built for Bansi Jewellers – Jamnagar Showroom (Old Chandi Bazar, Jamnagar 3610001) with live purity rate locking, four-layer inventory tracking, and automated double-entry journals.
          </p>

          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-6">
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">24K · 22K · 18K</p>
              <p className="text-xs text-[#A8A095] mt-0.5">Immutable Rate Ledger</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">BIS HUID</p>
              <p className="text-xs text-[#A8A095] mt-0.5">QR Digital Passports</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">4-Layer</p>
              <p className="text-xs text-[#A8A095] mt-0.5">Piece · Metal · Stone</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-xs text-[#A8A095]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#C99E4C]" />
            Role-based access & audit logging enabled
          </span>
        </div>

        <div className="absolute bottom-1 right-4 z-10">
          <span className="text-[9px] tracking-wider uppercase text-[#C99E4C]">
            POWERED BY Shreya Soni    
          </span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16 relative">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Light/Dark theme"
          className="absolute top-5 right-5 flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F3EFE6] hover:border-[#B68938] transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-3.5 h-3.5 text-[#E8C882]" /> : <Moon className="w-3.5 h-3.5 text-[#8F6824]" />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>

        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="font-display text-3xl font-semibold text-[#1C1917] dark:text-[#F3EFE6]">
              {authAction === 'login'
                ? 'Sign in to JewelFlow'
                : authAction === 'register'
                ? 'Create an Account'
                : authAction === 'forgot'
                ? 'Recover Password'
                : authAction === 'reset'
                ? 'Set New Password'
                : 'Customer OTP Sign In'}
            </h2>
            <p className="text-sm text-[#686259] dark:text-[#A39B8F] mt-1">
              Choose Staff ERP Operations or the Customer Jewellery Vault.
            </p>
          </div>

          {/* Portal Type Segmented Control */}
          <div className="grid grid-cols-2 p-1 bg-[#EFECE5] dark:bg-[#151820] border border-transparent dark:border-[#282C38] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setPortalMode('staff');
                setErrorMsg('');
                setInfoMsg('');
                if (authAction === 'otp') setAuthAction('login');
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                portalMode === 'staff'
                  ? 'bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm'
                  : 'text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              Staff &amp; Admin ERP
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalMode('customer');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                portalMode === 'customer'
                  ? 'bg-white dark:bg-[#1C2029] text-[#1C1917] dark:text-[#F3EFE6] shadow-sm'
                  : 'text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              Customer Jewellery Vault
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {authAction === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm focus:border-[#B68938] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                      Email <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@domain.in"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm focus:border-[#B68938] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                      Mobile {portalMode === 'customer' && <span className="text-red-600">*</span>}
                    </label>
                    <input
                      type="tel"
                      required={portalMode === 'customer'}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="9820012345"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm focus:border-[#B68938] focus:outline-none"
                    />
                  </div>
                </div>
                {portalMode === 'staff' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                      Username <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. ankit.sales"
                      className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm focus:border-[#B68938] focus:outline-none"
                    />
                  </div>
                )}
              </>
            )}

            {(authAction === 'login' || authAction === 'forgot' || authAction === 'reset' || authAction === 'otp') && (
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                  {portalMode === 'staff' ? 'Username or Work Email' : 'Registered Mobile or Email'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={portalMode === 'staff' ? 'owner@jewelflow.in' : 'Enter registered mobile or email'}
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm focus:border-[#B68938] focus:outline-none"
                />
              </div>
            )}

            {authAction === 'reset' && (
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                  6-Digit Reset Code
                </label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="Enter 6-digit reset code"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm font-mono focus:border-[#B68938] focus:outline-none"
                />
              </div>
            )}

            {authAction === 'otp' && otpSent && (
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                  One-Time Passcode (OTP)
                </label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit OTP"
                  className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 text-sm font-mono focus:border-[#B68938] focus:outline-none"
                />
              </div>
            )}

            {(authAction === 'login' || authAction === 'register' || authAction === 'reset') && (
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] mb-1.5">
                  {authAction === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="off"
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] text-[#1C1917] dark:text-[#F3EFE6] px-3.5 py-2.5 pr-10 text-sm focus:border-[#B68938] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#686259] dark:text-[#A39B8F] hover:text-[#1C1917] dark:hover:text-white"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {authAction === 'login' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 text-[#686259] dark:text-[#A39B8F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#E6E0D4] accent-[#B68938]"
                  />
                  Keep session active
                </label>
                <div className="flex items-center gap-3">
                  {portalMode === 'customer' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                        setErrorMsg('');
                        setInfoMsg('');
                        setAuthAction('otp');
                      }}
                      className="font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                    >
                      OTP Login
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setInfoMsg('');
                      setAuthAction('forgot');
                    }}
                    className="font-medium text-[#686259] dark:text-[#A39B8F] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setInfoMsg('');
                      setAuthAction('register');
                    }}
                    className="font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                  >
                    Create account
                  </button>
                </div>
              </div>
            )}

            {authAction !== 'login' && (
              <div className="text-right text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    setAuthAction('login');
                  }}
                  className="font-medium text-[#8F6824] dark:text-[#E8C882] hover:underline cursor-pointer"
                >
                  Back to sign in
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#12141A] dark:bg-[#C99E4C] text-white dark:text-[#12141A] py-2.5 px-4 text-sm font-semibold hover:bg-[#232732] dark:hover:bg-[#E8C882] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Processing...'
                  : authAction === 'login'
                  ? 'Sign In'
                  : authAction === 'register'
                  ? 'Register & Continue'
                  : authAction === 'forgot'
                  ? 'Send Reset Code'
                  : authAction === 'reset'
                  ? 'Reset Password'
                  : otpSent
                  ? 'Verify OTP & Sign In'
                  : 'Send One-Time Passcode'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Role Selection Shortcuts (Prefills username only — requires manual password) */}
          <div className="mt-8 pt-6 border-t border-[#E6E0D4] dark:border-[#282C38]">
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => selectRoleCard(ROLE_CARDS[0])}
                className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] flex items-center gap-1.5 cursor-pointer hover:text-[#8F6824] dark:hover:text-[#E8C882] transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#B68938]" />
                Quick Role Selection
              </button>
              <span className="text-[11px] text-[#686259] dark:text-[#A39B8F]">Fills username only</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ROLE_CARDS.map((card) => {
                const selected = selectedRoleKey === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    disabled={submitting}
                    onClick={() => selectRoleCard(card)}
                    aria-pressed={selected}
                    className={`text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#B68938] ring-2 ring-[#B68938]/25 bg-[#F5EFE2] dark:bg-[#C99E4C]/20'
                        : card.accent
                        ? 'border-[#B68938]/50 bg-[#F5EFE2]/60 dark:bg-[#C99E4C]/12 hover:border-[#B68938]'
                        : 'border-[#E6E0D4] dark:border-[#282C38] bg-white dark:bg-[#151820] hover:border-[#B68938]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#1C1917] dark:text-[#F3EFE6] flex items-center justify-between gap-1">
                      <span>{card.title}</span>
                      {selected && <span className="text-[10px] font-bold text-[#8F6824] dark:text-[#E8C882]">Selected</span>}
                    </p>
                    <p className={`text-[11px] ${card.accent ? 'text-[#8F6824] dark:text-[#E8C882]' : 'text-[#686259] dark:text-[#A39B8F]'}`}>
                      {card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
