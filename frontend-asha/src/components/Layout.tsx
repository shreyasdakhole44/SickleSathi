import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { cancelSpeech } from '../lib/speech';
import { useTranslation } from 'react-i18next';
import {
  CalendarCheck,
  CheckSquare,
  Moon,
  MoreHorizontal,
  Plane,
  RefreshCw,
  Sun,
  Users,
  WifiOff,
} from 'lucide-react';
import { api, invalidateApiCache, isEffectivelyOnline, isSimulatedOffline, setSimulatedOffline } from '../lib/api';
import { getPendingQueueCount } from '../lib/db';
import { BrandMark } from './ui';

const THEME_KEY = 'sicklesathi_theme';

export function Layout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();

  useEffect(() => {
    cancelSpeech();
  }, [location.pathname]);

  const [isOnline, setIsOnline] = useState(isEffectivelyOnline());
  const [simOffline, setSimOffline] = useState(isSimulatedOffline());
  const [oledMode, setOledMode] = useState(() => localStorage.getItem(THEME_KEY) === 'oled');
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshQueueCount = async () => {
    setPendingCount(await getPendingQueueCount());
  };

  useEffect(() => {
    if (oledMode) {
      document.documentElement.setAttribute('data-theme', 'oled');
      localStorage.setItem(THEME_KEY, 'oled');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem(THEME_KEY, 'light');
    }
  }, [oledMode]);

  const handleSync = async () => {
    if (!isEffectivelyOnline() || syncing) return;
    setSyncing(true);
    try {
      await api.syncQueue();
      invalidateApiCache();
      await refreshQueueCount();
      window.dispatchEvent(new CustomEvent('sicklesathi:synced'));
    } catch {
      // keep queue intact
    } finally {
      setSyncing(false);
    }
  };

  const toggleSimOffline = () => {
    const next = !simOffline;
    setSimOffline(next);
    setSimulatedOffline(next);
    setIsOnline(navigator.onLine && !next);
    if (!next && navigator.onLine) {
      handleSync();
    }
  };

  useEffect(() => {
    refreshQueueCount();
    const onOnline = () => {
      const eff = isEffectivelyOnline();
      setIsOnline(eff);
      if (eff) handleSync();
    };
    const onOffline = () => setIsOnline(false);
    const onSim = () => setIsOnline(isEffectivelyOnline());
    const onQueueUpdated = () => refreshQueueCount();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('sicklesathi:sim-offline', onSim);
    window.addEventListener('sicklesathi:queue-updated', onQueueUpdated);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('sicklesathi:sim-offline', onSim);
      window.removeEventListener('sicklesathi:queue-updated', onQueueUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLanguage = (lang: 'en' | 'mr' | 'hi') => {
    i18n.changeLanguage(lang);
    localStorage.setItem('sicklesathi_lang', lang);
  };

  const currentLang = (i18n.language || 'en').slice(0, 2);

  const tabs = [
    { to: '/', label: t('tabToday', 'Today'), icon: CalendarCheck, end: true },
    { to: '/patients', label: t('tabPatients', 'Patients'), icon: Users, end: false },
    { to: '/tasks', label: t('tabTasks', 'Tasks'), icon: CheckSquare, end: false },
    { to: '/more', label: t('tabMore', 'More'), icon: MoreHorizontal, end: false },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--asha-bg)', color: 'var(--asha-text)' }}>
      {/* Frosted Sticky Header */}
      <header className="asha-header sticky top-0 z-30 no-print">
        <div
          className="mx-auto flex max-w-[1200px] flex-col gap-1.5 py-2 sm:flex-row sm:min-h-16 sm:items-center sm:justify-between sm:gap-3"
          style={{ paddingLeft: 'clamp(0.75rem, 3vw, 2rem)', paddingRight: 'clamp(0.75rem, 3vw, 2rem)' }}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <BrandMark size={28} />
              <span className="font-heading text-base sm:text-lg font-bold tracking-tight truncate" style={{ color: 'var(--asha-text)' }}>
                {t('appName')}
              </span>
              <span
                className="hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0"
                style={{ backgroundColor: 'var(--asha-primary-soft)', color: 'var(--asha-primary)' }}
              >
                ASHA
              </span>
            </div>

            {/* Compact mobile-only status indicator */}
            <button
              type="button"
              onClick={pendingCount > 0 && isOnline ? handleSync : undefined}
              className="sm:hidden inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
              style={{
                border: `1.5px solid ${!isOnline ? '#FDE68A' : pendingCount > 0 ? '#0F766E' : 'var(--asha-border)'}`,
                backgroundColor: !isOnline ? '#FFFBEB' : pendingCount > 0 ? 'var(--asha-primary-tint)' : 'var(--asha-surface)',
                color: !isOnline ? '#B45309' : pendingCount > 0 ? 'var(--asha-primary)' : 'var(--asha-text-secondary)',
              }}
              title={isOnline ? t('online') : t('offline')}
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : isOnline ? (
                <span className="asha-pulse-dot" style={{ color: '#0F766E' }} aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" style={{ color: '#B45309' }} />
              )}
              <span>
                {!isOnline
                  ? `${t('offline')}${pendingCount > 0 ? ` (${pendingCount})` : ''}`
                  : pendingCount > 0
                  ? `${pendingCount} sync`
                  : t('online')}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop status pill */}
            <button
              type="button"
              onClick={pendingCount > 0 && isOnline ? handleSync : undefined}
              className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap transition-colors"
              style={{
                border: `1.5px solid ${!isOnline ? '#FDE68A' : pendingCount > 0 ? '#0F766E' : 'var(--asha-border)'}`,
                backgroundColor: !isOnline ? '#FFFBEB' : pendingCount > 0 ? 'var(--asha-primary-tint)' : 'var(--asha-surface)',
                color: !isOnline ? '#B45309' : pendingCount > 0 ? 'var(--asha-primary)' : 'var(--asha-text-secondary)',
              }}
              title={isOnline ? t('online') : t('offline')}
            >
              {syncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : isOnline ? (
                <span className="asha-pulse-dot" style={{ color: '#0F766E' }} aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" style={{ color: '#B45309' }} />
              )}
              <span>
                {!isOnline
                  ? `${t('offline')}${pendingCount > 0 ? ` (${pendingCount})` : ''}`
                  : pendingCount > 0
                  ? `${pendingCount} pending`
                  : t('online')}
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              {/* Simulate Offline toggle */}
              <button
                type="button"
                onClick={toggleSimOffline}
                aria-pressed={simOffline}
                title={t('simulateOffline', 'Test offline')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2.5 text-xs font-semibold whitespace-nowrap transition-colors"
                style={{
                  border: `1.5px solid ${simOffline ? '#B45309' : 'var(--asha-border)'}`,
                  backgroundColor: simOffline ? '#FFFBEB' : 'var(--asha-surface)',
                  color: simOffline ? '#B45309' : 'var(--asha-text-secondary)',
                }}
              >
                <Plane className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">{simOffline ? 'Offline Sim' : 'Test Offline'}</span>
                <span className="md:hidden">{simOffline ? 'Sim On' : 'Sim'}</span>
              </button>

              {/* OLED Field Mode toggle */}
              <button
                type="button"
                onClick={() => setOledMode((v) => !v)}
                aria-pressed={oledMode}
                aria-label="OLED Field Mode"
                title="OLED Field Mode"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[8px] px-2 text-xs font-semibold transition-colors"
                style={{
                  border: `1.5px solid ${oledMode ? 'var(--asha-primary)' : 'var(--asha-border)'}`,
                  backgroundColor: oledMode ? 'var(--asha-primary-tint)' : 'var(--asha-surface)',
                  color: oledMode ? 'var(--asha-primary)' : 'var(--asha-text-secondary)',
                }}
              >
                {oledMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* Bulletproof Language switcher */}
            <div
              className="flex items-center rounded-[9px] p-0.5 shrink-0"
              style={{ backgroundColor: 'var(--asha-surface)', border: '1.5px solid var(--asha-border)' }}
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
                      color: active ? '#FFFFFF' : 'var(--asha-text-secondary)',
                      minHeight: '32px',
                    }}
                    className="rounded-[6px] px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold leading-snug transition-colors whitespace-nowrap"
                  >
                    {lang === 'en' ? 'EN' : lang === 'mr' ? 'मराठी' : 'हिंदी'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className="mx-auto w-full max-w-[1200px] flex-1 pt-4 sm:pt-5 pb-24"
        style={{ paddingLeft: 'clamp(0.75rem, 3vw, 2rem)', paddingRight: 'clamp(0.75rem, 3vw, 2rem)' }}
      >
        <Outlet />
      </main>

      {/* Safety Footer */}
      <footer
        className="px-4 pt-4 text-center text-xs sm:text-sm no-print"
        style={{
          backgroundColor: 'var(--asha-surface)',
          borderTop: '1px solid var(--asha-border)',
          color: 'var(--asha-text-secondary)',
          paddingBottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <p className="font-semibold" style={{ color: 'var(--asha-text)' }}>
          Demo uses synthetic data. Decision-support and triage only. Not a diagnosis or prescription.
        </p>
        <p className="mt-1 text-xs">{t('weightsDisclaimer')}</p>
        <p className="mt-1 text-[11px] opacity-75">Made by Team Antardrushti</p>
      </footer>

      {/* Pill-Highlighted Bottom Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-40 no-print"
        style={{
          backgroundColor: 'var(--asha-surface)',
          borderTop: '1px solid var(--asha-border)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="mx-auto grid max-w-[1200px] grid-cols-4 px-2 py-1.5 gap-1">
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-2 py-1.5 text-xs font-semibold transition-colors"
              style={({ isActive }) => ({
                backgroundColor: isActive ? 'var(--asha-primary-tint)' : 'transparent',
                color: isActive ? 'var(--asha-primary)' : 'var(--asha-text-secondary)',
              })}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
