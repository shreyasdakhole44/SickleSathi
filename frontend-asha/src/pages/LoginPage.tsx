import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mic,
  ShieldCheck,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { api } from '../lib/api';
import { findDemoUser, saveDemoUser } from '../lib/demoUsers';

function AshaShieldMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#F0FDFA" stroke="#0F766E" strokeWidth="1.2" strokeOpacity="0.4" />
      <path d="M18 6.5L27 10.2V17.4C27 23.1 23.1 27.6 18 29.5C12.9 27.6 9 23.1 9 17.4V10.2L18 6.5Z" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M18 13.5V22.5M13.5 18H22.5" stroke="#B91C1C" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function AshaIllustration() {
  return (
    <svg viewBox="0 0 380 220" className="w-full max-w-[380px] h-auto" fill="none" role="img" aria-label="Community health worker offline care illustration">
      <rect x="6" y="6" width="368" height="208" rx="16" fill="#FFFFFF" stroke="#99F6E4" strokeWidth="1.5" />
      {/* Pulsing offline sync rings */}
      <circle cx="110" cy="112" r="28" stroke="#0F766E" strokeWidth="1.8" strokeOpacity="0.4" className="ss-auth-pulse" />
      <circle cx="110" cy="112" r="46" fill="#F0FDFA" stroke="#99F6E4" strokeWidth="1.2" />
      {/* Household node */}
      <circle cx="110" cy="112" r="28" fill="#0F766E" />
      <path d="M97 114L110 102L123 114M101 113V124H119V113" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {/* Connecting dashed wave to phone/voice panel */}
      <path d="M156 112H214" stroke="#0F766E" strokeWidth="2" strokeDasharray="5 4" />

      {/* Right mobile card silhouette with voice wave bars */}
      <rect x="218" y="48" width="118" height="128" rx="14" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="234" y="64" width="66" height="8" rx="4" fill="#0F766E" fillOpacity="0.25" />
      <rect x="234" y="80" width="86" height="6" rx="3" fill="#CBD5E1" />
      {/* Animated voice-wave bars */}
      <rect x="238" y="106" width="8" height="24" rx="4" fill="#0F766E" className="ss-auth-wave" style={{ animationDelay: '0ms' }} />
      <rect x="254" y="98" width="8" height="40" rx="4" fill="#0F766E" className="ss-auth-wave" style={{ animationDelay: '180ms' }} />
      <rect x="270" y="102" width="8" height="32" rx="4" fill="#10B981" className="ss-auth-wave" style={{ animationDelay: '360ms' }} />
      <rect x="286" y="96" width="8" height="44" rx="4" fill="#0F766E" className="ss-auth-wave" style={{ animationDelay: '540ms' }} />
      <rect x="302" y="108" width="8" height="20" rx="4" fill="#10B981" className="ss-auth-wave" style={{ animationDelay: '720ms' }} />

      {/* Floating heart/shield badge */}
      <g className="ss-auth-float">
        <circle cx="326" cy="52" r="18" fill="#FFFFFF" stroke="#FECACA" strokeWidth="1.5" />
        <path d="M326 59C326 59 318 53.8 318 48.8C318 46.2 320 44.5 322.2 44.5C323.8 44.5 325.2 45.4 326 46.8C326.8 45.4 328.2 44.5 329.8 44.5C332 44.5 334 46.2 334 48.8C334 53.8 326 59 326 59Z" fill="#B91C1C" />
      </g>

      <text x="190" y="196" textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="600" fontFamily="Inter, Noto Sans Devanagari, sans-serif">
        Offline-First Care Mesh · Voice Ready
      </text>
    </svg>
  );
}

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');

  // Sign-in state
  const [username, setUsername] = useState('asha1');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);

  // Register (Demo) state
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regVillage, setRegVillage] = useState('Chikhaldara');
  const [regConsent, setRegConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    api.warmup();
  }, []);

  const currentLang = (i18n.language || 'en').slice(0, 2);

  const changeLanguage = (lang: 'en' | 'mr' | 'hi') => {
    i18n.changeLanguage(lang);
    localStorage.setItem('sicklesathi_lang', lang);
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!consentChecked) {
      setError(t('consentRequired'));
      return;
    }
    setLoading(true);
    setWakingUp(false);
    const wakeTimer = window.setTimeout(() => setWakingUp(true), 5000);
    const trimmed = username.trim();
    try {
      await api.login(trimmed, password);
      navigate('/', { replace: true });
    } catch (err) {
      const localDemo = findDemoUser(trimmed);
      if (localDemo && localDemo.password === password) {
        setInfo(
          'Demo account created locally. For full live backend APIs, sign in with the seeded account: asha1.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Invalid username or password.');
      }
    } finally {
      window.clearTimeout(wakeTimer);
      setWakingUp(false);
      setLoading(false);
    }
  };

  const handleRegister = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleanUser = regUsername.trim().replace(/\s+/g, '');
    if (!regName.trim() || !cleanUser) {
      setError('Full name and username (without spaces) are required.');
      return;
    }
    if (regPassword.length < 4 || regPassword !== regConfirm) {
      setError('Password must be at least 4 characters and match confirmation.');
      return;
    }
    if (!regConsent) {
      setError(t('consentRequired'));
      return;
    }
    saveDemoUser({
      fullName: regName.trim(),
      username: cleanUser,
      password: regPassword,
      role: 'ASHA',
      village: regVillage.trim() || 'Chikhaldara',
      createdAt: new Date().toISOString(),
    });
    setUsername(cleanUser);
    setPassword('');
    setMode('signin');
    setInfo(`Temporary local demo account "${cleanUser}" saved in this browser only.`);
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2" style={{ backgroundColor: '#F8FAFC', color: '#0F172A' }}>
      {/* Left Half: Visual Storytelling Panel */}
      <div
        className="ss-auth-grid-bg flex flex-col justify-between p-6 sm:p-10 lg:p-12"
        style={{
          backgroundColor: '#F0FDFA',
          borderBottom: '1px solid #99F6E4',
          borderRight: '1px solid #99F6E4',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AshaShieldMark size={36} />
            <span className="font-heading text-xl font-bold" style={{ color: '#0F172A' }}>
              {t('appName')}
            </span>
          </div>
          <span
            className="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
            style={{ backgroundColor: '#CCFBF1', color: '#0F766E', border: '1px solid #5EEAD4' }}
          >
            ASHA Worker
          </span>
        </div>

        <div className="my-6 lg:my-0 flex flex-col items-center lg:items-start gap-5 max-w-lg">
          <div className="hidden sm:block w-full">
            <AshaIllustration />
          </div>
          <div className="space-y-2 text-center lg:text-left">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold leading-snug" style={{ color: '#0F172A' }}>
              Offline-first field care.
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: '#334155' }}>
              Record visits, catch warning signs early, and keep every family connected.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
          {[
            { icon: WifiOff, label: 'Offline-Ready' },
            { icon: Mic, label: 'EN / मराठी / हिंदी' },
            { icon: Lock, label: 'Privacy-First' },
          ].map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
              style={{ backgroundColor: '#FFFFFF', border: '1px solid #99F6E4', color: '#0F766E' }}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Right Half: Auth Form Panel */}
      <div className="flex flex-col min-h-full" style={{ backgroundColor: '#F8FAFC' }}>
        <div className="flex items-center justify-end p-4 sm:p-6">
          <div
            className="inline-flex items-center rounded-[9px] p-0.5"
            style={{ backgroundColor: '#FFFFFF', border: '1.5px solid #CBD5E1' }}
            role="group"
            aria-label="Language"
          >
            {(['en', 'mr', 'hi'] as const).map((lang) => {
              const active = currentLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => changeLanguage(lang)}
                  style={{
                    backgroundColor: active ? '#0F766E' : 'transparent',
                    color: active ? '#FFFFFF' : '#334155',
                    minHeight: '34px',
                  }}
                  className="rounded-[6px] px-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {lang === 'en' ? 'EN' : lang === 'mr' ? 'मराठी' : 'हिंदी'}
                </button>
              );
            })}
          </div>
        </div>

        <main className="flex-1 flex items-center justify-center px-4 sm:px-8 pb-8">
          <div
            className="ss-auth-fade w-full max-w-md rounded-[16px] p-6 sm:p-7 space-y-5"
            style={{
              backgroundColor: '#FFFFFF',
              border: '1.5px solid #CBD5E1',
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
            }}
          >
            {/* Sign in | Register (Demo) Tabs */}
            <div
              className="grid grid-cols-2 rounded-[10px] p-1 gap-1"
              style={{ backgroundColor: '#F1F5F9', border: '1px solid #E2E8F0' }}
            >
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(null); }}
                style={{
                  backgroundColor: mode === 'signin' ? '#FFFFFF' : 'transparent',
                  color: mode === 'signin' ? '#0F766E' : '#475569',
                  boxShadow: mode === 'signin' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}
                className="min-h-[40px] rounded-[7px] text-sm font-bold transition-all"
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(null); }}
                style={{
                  backgroundColor: mode === 'register' ? '#FFFFFF' : 'transparent',
                  color: mode === 'register' ? '#0F766E' : '#475569',
                  boxShadow: mode === 'register' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}
                className="min-h-[40px] rounded-[7px] text-sm font-bold transition-all"
              >
                Register (Demo)
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[10px] px-4 py-3 text-sm font-medium"
                style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C' }}
              >
                {error}
              </div>
            )}

            {info && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[10px] px-4 py-3 text-sm font-medium"
                style={{ backgroundColor: '#F0FDFA', border: '1px solid #99F6E4', color: '#0F766E' }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="asha-username" className="block text-sm font-semibold mb-1.5" style={{ color: '#0F172A' }}>
                    {t('username')}
                  </label>
                  <input
                    id="asha-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A', backgroundColor: '#FFFFFF' }}
                    className="w-full rounded-[9px] px-3.5 text-sm focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                  />
                </div>

                <div>
                  <label htmlFor="asha-password" className="block text-sm font-semibold mb-1.5" style={{ color: '#0F172A' }}>
                    {t('password')}
                  </label>
                  <div className="relative">
                    <input
                      id="asha-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A', backgroundColor: '#FFFFFF' }}
                      className="w-full rounded-[9px] px-3.5 pr-12 text-sm focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-[7px]"
                      style={{ color: '#475569' }}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label
                  className="flex items-start gap-2.5 rounded-[10px] p-3 cursor-pointer"
                  style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1' }}
                >
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F766E]"
                  />
                  <span className="text-xs leading-snug" style={{ color: '#334155' }}>
                    {t('consentGateLabel')}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    backgroundColor: '#0F766E',
                    color: '#FFFFFF',
                    minHeight: '48px',
                    boxShadow: '0 4px 14px rgba(15, 118, 110, 0.25)',
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] text-sm font-bold hover:bg-[#115E59] hover:-translate-y-0.5 transition-all disabled:opacity-60"
                >
                  <ShieldCheck className="h-5 w-5" />
                  <span>{loading ? t('signingIn') : t('signIn')}</span>
                </button>
                {loading && wakingUp && (
                  <p className="text-center text-xs" style={{ color: '#475569' }}>
                    Waking up server… this can take up to a minute on the first request.
                  </p>
                )}
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <p
                  className="rounded-[8px] px-3 py-2 text-xs font-medium"
                  style={{ backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E' }}
                >
                  Temporary local demo registration — saved in this browser only.
                </p>

                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: '#0F172A' }}>Full Name</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Sunita Deshmukh"
                    style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A' }}
                    className="w-full rounded-[9px] px-3 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: '#0F172A' }}>Username (no spaces)</label>
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="e.g. asha_melghat"
                    style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A' }}
                    className="w-full rounded-[9px] px-3 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: '#0F172A' }}>Village / Pada</label>
                  <input
                    type="text"
                    required
                    value={regVillage}
                    onChange={(e) => setRegVillage(e.target.value)}
                    placeholder="Chikhaldara, Semadoh, Dharni..."
                    style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A' }}
                    className="w-full rounded-[9px] px-3 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: '#0F172A' }}>Password</label>
                    <input
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A' }}
                      className="w-full rounded-[9px] px-3 text-sm focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: '#0F172A' }}>Confirm</label>
                    <input
                      type="password"
                      required
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      style={{ border: '1.5px solid #CBD5E1', minHeight: '44px', color: '#0F172A' }}
                      className="w-full rounded-[9px] px-3 text-sm focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>

                <label
                  className="flex items-start gap-2.5 rounded-[10px] p-2.5 cursor-pointer"
                  style={{ backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1' }}
                >
                  <input
                    type="checkbox"
                    checked={regConsent}
                    onChange={(e) => setRegConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F766E]"
                  />
                  <span className="text-xs leading-snug" style={{ color: '#334155' }}>
                    {t('consentGateLabel')}
                  </span>
                </label>

                <button
                  type="submit"
                  style={{
                    backgroundColor: '#0F766E',
                    color: '#FFFFFF',
                    minHeight: '46px',
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] text-sm font-bold hover:bg-[#115E59] transition-colors"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Create Temporary Demo Account</span>
                </button>
              </form>
            )}

            {/* Demo Hint Chip */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] px-3.5 py-2.5 text-xs"
              style={{ backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', color: '#475569' }}
            >
              <span>
                Seeded demo: <strong className="font-mono" style={{ color: '#0F172A' }}>asha1</strong>
              </span>
              <button
                type="button"
                onClick={() => { setMode('signin'); setUsername('asha1'); setInfo(null); setError(null); }}
                style={{ color: '#0F766E' }}
                className="font-bold hover:underline"
              >
                Use asha1
              </button>
            </div>
          </div>
        </main>

        <footer className="px-4 py-4 text-center text-xs" style={{ color: '#64748B', borderTop: '1px solid #E2E8F0' }}>
          <p>Demo uses synthetic data. Decision-support and triage only. Not a diagnosis or prescription.</p>
          <p className="mt-1 text-[11px]" style={{ color: '#94A3B8' }}>Made by Team Antardrushti</p>
        </footer>
      </div>
    </div>
  );
}
