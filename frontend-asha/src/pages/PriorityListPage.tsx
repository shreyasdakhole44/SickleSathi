import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  CloudSun,
  Phone,
  PlusCircle,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { api, getStoredAuth, isEffectivelyOnline } from '../lib/api';
import { enqueueOfflineEvent, offlineDb } from '../lib/db';
import { PriorityListItem, WeatherContext } from '../types';
import { AlertBox, EmptyState, Skeleton } from '../components/ui';

type TodayFilter = 'ALL' | 'URGENT' | 'PENDING' | 'DONE';

export function PriorityListPage() {
  const { t } = useTranslation();
  const auth = getStoredAuth();
  const urgentSectionRef = useRef<HTMLDivElement | null>(null);

  const [patients, setPatients] = useState<PriorityListItem[]>([]);
  const [weather, setWeather] = useState<WeatherContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TodayFilter>('ALL');
  const [doneIds, setDoneIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    // Show cached Dexie list immediately if available so mobile never stares at a blank spinner
    const cached = await offlineDb.cachedPriorityList.toArray().catch(() => []);
    if (cached.length > 0) {
      setPatients((prev) => (prev.length > 0 ? prev : cached));
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const [list, wx] = await Promise.all([
        api.getPriorityList(),
        api.getWeather(auth?.district, auth?.village).catch(() => null),
      ]);
      setPatients(list);
      if (wx) setWeather(wx);
    } catch (err) {
      if (cached.length === 0) {
        setError(err instanceof Error ? err.message : 'Unable to load today plan');
      }
    } finally {
      setLoading(false);
    }
  }, [auth?.district, auth?.village]);

  useEffect(() => {
    loadData();
    const onSynced = () => loadData();
    window.addEventListener('sicklesathi:synced', onSynced);
    return () => window.removeEventListener('sicklesathi:synced', onSynced);
  }, [loadData]);

  // Keep only urgent / red-flag, elevated score, or due-task patients on Today screen
  const dueTodayPatients = useMemo(() => {
    return patients.filter(
      (p) =>
        p.level === 'RED_FLAG' ||
        p.level === 'HIGH' ||
        p.openTaskCount > 0 ||
        p.isPregnant ||
        p.score > 0
    );
  }, [patients]);

  const urgentCount = useMemo(
    () => patients.filter((p) => p.level === 'RED_FLAG').length,
    [patients]
  );

  const visibleList = useMemo(() => {
    if (filter === 'URGENT') return dueTodayPatients.filter((p) => p.level === 'RED_FLAG');
    if (filter === 'PENDING') return dueTodayPatients.filter((p) => !doneIds[p.patientId]);
    if (filter === 'DONE') return dueTodayPatients.filter((p) => Boolean(doneIds[p.patientId]));
    return dueTodayPatients;
  }, [dueTodayPatients, filter, doneIds]);

  const handleMarkVisited = async (p: PriorityListItem) => {
    setBusyId(p.patientId);
    setToast(null);
    const payload = {
      patientId: p.patientId,
      type: 'visit',
      eventDate: new Date().toISOString().slice(0, 10),
      syncedFromOffline: !isEffectivelyOnline(),
      clientEventId: `visit-${p.patientId}-${Date.now()}`,
      notes: 'Home visit marked completed from Today plan.',
    };
    try {
      if (!isEffectivelyOnline()) {
        await enqueueOfflineEvent(payload, [], p.name);
        window.dispatchEvent(new CustomEvent('sicklesathi:queue-updated'));
        setToast(t('savedLocally'));
      } else {
        await api.createEvent(payload);
        setToast(`Visit logged for ${p.name}.`);
      }
      setDoneIds((prev) => ({ ...prev, [p.patientId]: true }));
    } catch {
      await enqueueOfflineEvent(payload, [], p.name);
      window.dispatchEvent(new CustomEvent('sicklesathi:queue-updated'));
      setDoneIds((prev) => ({ ...prev, [p.patientId]: true }));
      setToast(t('savedLocally'));
    } finally {
      setBusyId(null);
    }
  };

  const scrollToUrgent = () => {
    setFilter('URGENT');
    urgentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-5 asha-fade-up">
      {/* Compact Greeting + Tiny Inline Weather Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl sm:text-[28px] font-bold" style={{ color: 'var(--asha-text)' }}>
              {t('tabToday', 'Today')}
            </h1>
            {weather && weather.available && weather.temperatureC !== null && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--asha-primary-tint)',
                  border: '1px solid #99F6E4',
                  color: 'var(--asha-primary)',
                }}
              >
                <CloudSun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {weather.temperatureC.toFixed(1)}°C
                  {weather.humidityPct !== null ? ` · ${Math.round(weather.humidityPct)}%` : ''}
                </span>
              </span>
            )}
          </div>
          <p className="mt-1 text-sm" style={{ color: 'var(--asha-text-secondary)' }}>
            {auth?.village ? `${auth.village} · ` : ''}
            {new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
        </div>

        <Link to="/events/new" className="btn-primary text-sm px-4">
          <PlusCircle className="h-4 w-4 shrink-0" />
          <span>{t('navAddEvent', 'Log Visit')}</span>
        </Link>
      </div>

      {/* Top Compact Summary Strip (ONLY 3 Clean Cards) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="clinical-card p-3 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold leading-tight" style={{ color: 'var(--asha-text-secondary)' }}>
            Today&apos;s Visits
          </p>
          <p className="mt-1 font-heading text-xl sm:text-3xl font-bold" style={{ color: 'var(--asha-text)' }}>
            {dueTodayPatients.length}
          </p>
        </div>

        <Link to="/patients" className="clinical-card asha-lift p-3 sm:p-4 block min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold leading-tight" style={{ color: 'var(--asha-text-secondary)' }}>
            Under Care
          </p>
          <p className="mt-1 font-heading text-xl sm:text-3xl font-bold" style={{ color: 'var(--asha-primary)' }}>
            {patients.length}
          </p>
        </Link>

        <button
          type="button"
          onClick={scrollToUrgent}
          className="clinical-card asha-lift asha-lift-urgent p-3 sm:p-4 text-left min-w-0"
          style={{ borderLeft: '4px solid #B91C1C' }}
        >
          <p className="text-[11px] sm:text-xs font-bold leading-tight" style={{ color: 'var(--asha-safety)' }}>
            Red Flag
          </p>
          <p className="mt-1 font-heading text-xl sm:text-3xl font-bold" style={{ color: 'var(--asha-safety)' }}>
            {urgentCount}
          </p>
        </button>
      </div>

      {toast && <AlertBox variant="success">{toast}</AlertBox>}

      {/* ONE Unified "Today's Visit List" */}
      <section ref={urgentSectionRef} className="space-y-3 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="font-heading text-lg font-bold" style={{ color: 'var(--asha-text)' }}>
            Today&apos;s Visit List
          </h2>
          <div
            className="flex items-center gap-1 rounded-[10px] p-0.5 overflow-x-auto no-scrollbar max-w-full flex-nowrap"
            style={{ backgroundColor: 'var(--asha-surface)', border: '1.5px solid var(--asha-border)' }}
          >
            {(
              [
                { id: 'ALL', label: `All Today (${dueTodayPatients.length})` },
                { id: 'URGENT', label: `Urgent (${urgentCount})` },
                { id: 'PENDING', label: 'Pending' },
                { id: 'DONE', label: 'Done' },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  style={{
                    backgroundColor: active
                      ? pill.id === 'URGENT'
                        ? '#B91C1C'
                        : '#0F766E'
                      : 'transparent',
                    color: active ? '#FFFFFF' : 'var(--asha-text-secondary)',
                  }}
                  className="rounded-[7px] px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap"
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <AlertBox variant="danger">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => void loadData()} className="btn-secondary min-h-[36px] text-xs px-3">
                Retry
              </button>
            </div>
          </AlertBox>
        ) : visibleList.length === 0 ? (
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title="No visits in this view"
            description="Low-risk routine patients with no visits due today are available in the Patients tab."
          />
        ) : (
          <div className="space-y-3">
            {visibleList.map((p) => {
              const isRed = p.level === 'RED_FLAG';
              const isDone = Boolean(doneIds[p.patientId]);
              const shortReason =
                (isRed && p.redFlagReasons?.length ? p.redFlagReasons[0] : p.reason) ||
                'Routine follow-up due';

              return (
                <article
                  key={p.patientId}
                  onPointerEnter={() => api.prefetchPatient(p.patientId)}
                  onTouchStart={() => api.prefetchPatient(p.patientId)}
                  className={`clinical-card asha-lift p-3.5 sm:p-4 space-y-3 ${isRed ? 'asha-lift-urgent' : ''}`}
                  style={{
                    borderLeft: isRed
                      ? '5px solid #B91C1C'
                      : p.level === 'HIGH'
                      ? '4px solid #B45309'
                      : '1.5px solid var(--asha-border)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/patients/${p.patientId}`}
                          className="font-heading text-base font-bold hover:underline"
                          style={{ color: 'var(--asha-text)' }}
                        >
                          {p.name}
                        </Link>
                        {isRed ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                            style={{ backgroundColor: '#B91C1C' }}
                          >
                            <span className="asha-pulse-dot" style={{ color: '#FFFFFF', width: '6px', height: '6px' }} aria-hidden="true" />
                            Refer Now
                          </span>
                        ) : (
                          <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: p.level === 'HIGH' ? '#FFFBEB' : 'var(--asha-primary-tint)',
                              color: p.level === 'HIGH' ? '#B45309' : 'var(--asha-primary)',
                            }}
                          >
                            {p.level} · {p.score}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm truncate" style={{ color: 'var(--asha-text-secondary)' }}>
                        {shortReason}
                      </p>
                    </div>

                    <span className="text-[11px] font-medium whitespace-nowrap" style={{ color: 'var(--asha-text-secondary)' }}>
                      {p.age}y · {p.village}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      to={`/events/new?patientId=${encodeURIComponent(p.patientId)}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] px-3 text-xs font-bold text-white transition-colors"
                      style={{ backgroundColor: isRed ? '#B91C1C' : '#0F766E' }}
                    >
                      {isRed && <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
                      <span>Start Visit</span>
                    </Link>

                    {isRed && (
                      <>
                        <a
                          href="tel:108"
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-[8px] px-3 text-xs font-bold"
                          style={{ border: '1.5px solid #B91C1C', color: '#B91C1C', backgroundColor: '#FEF2F2' }}
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>Call 108</span>
                        </a>
                        <a
                          href={`tel:${p.phcPhone || '108'}`}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-[8px] px-3 text-xs font-semibold"
                          style={{ border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)', backgroundColor: 'var(--asha-surface)' }}
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>Call PHC</span>
                        </a>
                      </>
                    )}

                    {!isRed && !isDone && (
                      <button
                        type="button"
                        disabled={busyId === p.patientId}
                        onClick={() => handleMarkVisited(p)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] px-3 text-xs font-semibold"
                        style={{ border: '1.5px solid #0F766E', color: '#0F766E', backgroundColor: 'var(--asha-primary-tint)' }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{busyId === p.patientId ? 'Saving...' : 'Mark Done'}</span>
                      </button>
                    )}

                    <Link
                      to={`/patients/${p.patientId}`}
                      className="ml-auto text-xs font-semibold hover:underline"
                      style={{ color: 'var(--asha-primary)' }}
                    >
                      Open Profile →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
