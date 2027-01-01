import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronLeft, ChevronRight, Lock, Plus, PlusCircle, Search, Users, X } from 'lucide-react';
import { api, getStoredAuth } from '../lib/api';
import { PatientListItem } from '../types';
import { AlertBox, EmptyState, Skeleton } from '../components/ui';
import { RegisterPatientModal } from '../components/RegisterPatientModal';

type QuickFilter = 'ALL' | 'RED_FLAG' | 'PREGNANT' | 'HIGH';
const PAGE_SIZE = 16;

export function PatientsPage() {
  const { t } = useTranslation();
  const auth = getStoredAuth();

  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<PatientListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [createdPatient, setCreatedPatient] = useState<{ id: string; syntheticId: string; name: string } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawSearch.trim());
      setPage(0);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Strictly scoped to the logged-in ASHA's assigned village/cluster (never whole district)
      const res = await api.getPatients({
        q: debouncedQuery || undefined,
        risk: quickFilter === 'RED_FLAG' ? 'RED_FLAG' : quickFilter === 'HIGH' ? 'HIGH' : 'ALL',
        pregnant: quickFilter === 'PREGNANT',
        sort: 'risk',
        page,
        size: PAGE_SIZE,
        scope: 'MY_VILLAGE',
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned patients');
      setItems([]);
      setTotal(0);
      setTotalPages(0);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, quickFilter, page]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  return (
    <div className="space-y-5 asha-fade-up">
      {/* Header + Scoped Count Chip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl sm:text-[28px] font-bold" style={{ color: 'var(--asha-text)' }}>
              {t('tabPatients', 'Patients')}
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{
                backgroundColor: 'var(--asha-primary-soft)',
                color: 'var(--asha-primary)',
                border: '1px solid #99F6E4',
              }}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Your Assigned Patients ({total})
            </span>
          </div>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--asha-text-secondary)' }}>
            Showing only households assigned to {auth?.name || 'you'}
            {auth?.village ? ` (${auth.village})` : ''}.
          </p>
        </div>

        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-sm font-bold shrink-0"
            style={{ backgroundColor: 'var(--asha-surface, #FFFFFF)', border: '1.5px solid #0F766E', color: '#0F766E' }}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('addPatientBtn', 'Add Patient')}</span>
          </button>
          <Link to="/events/new" className="btn-primary min-h-[42px] text-sm px-4">
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>{t('navAddEvent', 'Log Visit')}</span>
          </Link>
        </div>
      </div>

      {createdPatient && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] px-4 py-3 text-sm font-semibold"
          style={{ backgroundColor: 'var(--asha-primary-soft)', border: '1.5px solid #99F6E4', color: 'var(--asha-primary)' }}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Registered {createdPatient.name} ({createdPatient.syntheticId}) in MongoDB.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link to={`/patients/${createdPatient.id}`} className="underline font-bold" style={{ color: 'var(--asha-primary)' }}>
              View patient record →
            </Link>
            <button type="button" onClick={() => setCreatedPatient(null)} aria-label="Dismiss" className="p-0.5 rounded hover:opacity-75">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <RegisterPatientModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(saved) => {
          setCreatedPatient(saved);
          void loadPatients();
        }}
      />

      {/* Search Bar + Quick Filter Pills */}
      <div className="clinical-card p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: 'var(--asha-text-secondary)' }} />
          <input
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="Search by name, synthetic ID, or ABHA ID..."
            style={{
              border: '1.5px solid var(--asha-border)',
              backgroundColor: 'var(--asha-bg)',
              color: 'var(--asha-text)',
              minHeight: '44px',
            }}
            className="w-full rounded-[10px] pl-10 pr-4 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap max-w-full pb-0.5">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'RED_FLAG', label: 'Urgent' },
              { id: 'PREGNANT', label: 'Pregnant' },
              { id: 'HIGH', label: 'High Risk' },
            ] as const
          ).map((pill) => {
            const active = quickFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => { setQuickFilter(pill.id); setPage(0); }}
                style={{
                  backgroundColor: active
                    ? pill.id === 'RED_FLAG'
                      ? '#B91C1C'
                      : '#0F766E'
                    : 'var(--asha-bg)',
                  color: active ? '#FFFFFF' : 'var(--asha-text-secondary)',
                  border: `1.5px solid ${active ? (pill.id === 'RED_FLAG' ? '#B91C1C' : '#0F766E') : 'var(--asha-border)'}`,
                }}
                className="rounded-full px-3 py-1.5 text-xs font-bold transition-colors"
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Patient Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <AlertBox variant="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => void loadPatients()} className="btn-secondary min-h-[36px] text-xs px-3">
              Retry
            </button>
          </div>
        </AlertBox>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title="No matching assigned patients"
          description="Try clearing the search or filter pills."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {items.map((p) => {
            const isRed = p.level === 'RED_FLAG';
            return (
              <Link
                key={p.id}
                to={`/patients/${p.id}`}
                onPointerEnter={() => api.prefetchPatient(p.id)}
                onTouchStart={() => api.prefetchPatient(p.id)}
                className={`clinical-card asha-lift block p-3.5 sm:p-4 space-y-2.5 ${isRed ? 'asha-lift-urgent' : ''}`}
                style={{
                  borderLeft: isRed ? '5px solid #B91C1C' : p.level === 'HIGH' ? '4px solid #B45309' : '1.5px solid var(--asha-border)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-heading text-base font-bold truncate" style={{ color: 'var(--asha-text)' }}>
                      {p.name}
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--asha-text-secondary)' }}>
                      {p.syntheticId} · {p.age}y · {p.sex}
                    </p>
                  </div>

                  {isRed ? (
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0" style={{ backgroundColor: '#B91C1C' }}>
                      Refer Now
                    </span>
                  ) : (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0"
                      style={{
                        backgroundColor: p.level === 'HIGH' ? '#FFFBEB' : 'var(--asha-primary-tint)',
                        color: p.level === 'HIGH' ? '#B45309' : 'var(--asha-primary)',
                      }}
                    >
                      {p.level} · {p.score}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  {p.geneticConsentGranted && p.genotype ? (
                    <span
                      className="rounded px-2 py-0.5"
                      style={{ backgroundColor: 'var(--asha-primary-tint)', color: 'var(--asha-primary)', border: '1px solid #99F6E4' }}
                    >
                      {p.genotype}
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5"
                      style={{ backgroundColor: 'var(--asha-bg)', color: 'var(--asha-text-secondary)', border: '1px solid var(--asha-border)' }}
                    >
                      <Lock className="h-3 w-3" />
                      Consent Req.
                    </span>
                  )}
                  {p.isPregnant && (
                    <span className="rounded px-2 py-0.5" style={{ backgroundColor: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA' }}>
                      Pregnant (SCD context)
                    </span>
                  )}
                  {p.overdue && (
                    <span className="rounded px-2 py-0.5" style={{ backgroundColor: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}>
                      Visit Overdue
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="btn-secondary text-sm px-3 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>
          <span className="text-xs font-semibold" style={{ color: 'var(--asha-text-secondary)' }}>
            Page {page + 1} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="btn-secondary text-sm px-3 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
