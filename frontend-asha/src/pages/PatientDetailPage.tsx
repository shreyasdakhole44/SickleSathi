import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Lock,
  Phone,
  PlusCircle,
  Search,
  ShieldAlert,
  Unlock,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import {
  PatientDetail,
  PatientEvent,
  RiskAssessmentResponse,
  VisitsScheduleResponse,
} from '../types';
import { RiskBadge } from '../components/RiskBadge';
import { RiskAssessmentCard } from '../components/RiskAssessmentCard';
import { AarogyaPassCard } from '../components/AarogyaPassCard';
import { AskAiPanel } from '../components/AskAiPanel';
import { AlertBox, Breadcrumbs, Button, Card, EmptyState, Input, Select, Skeleton } from '../components/ui';

type TabId = 'overview' | 'schedule' | 'history' | 'family' | 'tasks';

function formatDetailValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.join(', ');
  return String(val);
}

export function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [events, setEvents] = useState<PatientEvent[]>([]);
  const [schedule, setSchedule] = useState<VisitsScheduleResponse | null>(null);
  const [assessment, setAssessment] = useState<RiskAssessmentResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  const [loading, setLoading] = useState(true);
  const [assessmentLoading, setAssessmentLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // History tab filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyType, setHistoryType] = useState('ALL');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, timeline, sched] = await Promise.all([
        api.getPatientDetail(id),
        api.getPatientTimeline(id),
        api.getPatientSchedule(id).catch(() => null),
      ]);
      setPatient(detail);
      setEvents(timeline.events);
      setSchedule(sched);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load patient details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadAssessment = useCallback(async () => {
    if (!id) return;
    setAssessmentLoading(true);
    try {
      const res = await api.getRiskAssessment(id, i18n.language || 'en');
      setAssessment(res);
    } catch {
      setAssessment(null);
    } finally {
      setAssessmentLoading(false);
    }
  }, [id, i18n.language]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadAssessment();
  }, [loadAssessment]);

  const handleGrantGeneticConsent = async () => {
    if (!patient) return;
    try {
      await api.recordConsent(patient.id, 'GENETIC_RESULTS', true);
      setActionMsg(t('consentRecorded', 'Consent recorded.'));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record consent');
    }
  };

  const handleQuickReferral = async () => {
    if (!patient) return;
    const reason =
      patient.latestRisk?.level === 'RED_FLAG'
        ? patient.latestRisk.redFlagReasons.join('; ') || t('referImmediately')
        : 'Follow-up evaluation requested by ASHA worker';
    try {
      await api.createReferral(patient.id, reason);
      setActionMsg(t('referralCreated', 'Referral created.'));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create referral');
    }
  };

  const handleMarkTaskDone = async (taskId: string) => {
    try {
      await api.updateTask(taskId, 'DONE');
      setActionMsg(t('taskCompleted', 'Task marked done.'));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (historyType !== 'ALL' && ev.type.toLowerCase() !== historyType.toLowerCase()) return false;
      if (historyFrom && ev.eventDate < historyFrom) return false;
      if (historyTo && ev.eventDate > historyTo) return false;
      if (!q) return true;
      const inNotes = (ev.notes || '').toLowerCase().includes(q);
      const inType = ev.type.toLowerCase().includes(q);
      const inRec = (ev.recordedBy || '').toLowerCase().includes(q);
      const inDetails = ev.details ? JSON.stringify(ev.details).toLowerCase().includes(q) : false;
      return inNotes || inType || inRec || inDetails;
    });
  }, [events, historySearch, historyType, historyFrom, historyTo]);

  const groupedHistory = useMemo(() => {
    const groups = new Map<string, PatientEvent[]>();
    for (const ev of filteredHistory) {
      const monthKey = (ev.eventDate || '').slice(0, 7) || 'Unknown';
      const arr = groups.get(monthKey) || [];
      arr.push(ev);
      groups.set(monthKey, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredHistory]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Card className="p-6 space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
        </Card>
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="space-y-4">
        <Link to="/patients" className="btn-secondary text-sm">
          <ArrowLeft className="h-4 w-4" />
          {t('back')}
        </Link>
        <AlertBox variant="danger">{error || 'Patient not found'}</AlertBox>
      </div>
    );
  }

  const risk = patient.latestRisk;
  const openTasks = Array.from(
    new Map(
      patient.tasks
        .filter((tk) => tk.status === 'OPEN' || tk.status === 'ESCALATED')
        .map((tk) => [(tk.title || tk.type || tk.id).trim().toLowerCase(), tk])
    ).values()
  );
  const unscreened = patient.household?.unscreenedMembers || [];

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: t('tabOverview', 'Overview') },
    { id: 'schedule', label: t('tabVisitsSchedule', 'Visits & Schedule') },
    { id: 'history', label: t('tabHistory', 'History') },
    { id: 'family', label: t('tabFamily', 'Family') },
    { id: 'tasks', label: t('tabTasks', 'Tasks') },
  ];

  const eventTypes = ['ALL', 'visit', 'fever', 'pain', 'low_fluid', 'infection', 'missed_dose', 'referral', 'breathlessness', 'pallor'];

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: t('tabPatients', 'Patients') }, { label: patient.name }]} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/patients" className="btn-secondary text-sm px-3 py-2">
            <ArrowLeft className="h-4 w-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link to={`/events/new?patientId=${patient.id}`} className="btn-primary text-sm px-3.5 py-2">
              <PlusCircle className="h-4 w-4" />
              {t('navAddEvent')}
            </Link>
            <Button variant="secondary" size="sm" onClick={handleQuickReferral}>
              {t('quickReferral')}
            </Button>
          </div>
        </div>
      </div>

      {actionMsg && <AlertBox variant="success">{actionMsg}</AlertBox>}

      {risk?.level === 'RED_FLAG' && (
        <AlertBox variant="danger" className="border-2 border-risk-redflag">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-6 w-6 text-risk-redflag shrink-0 mt-0.5" />
              <div>
                <h2 className="font-heading text-lg font-bold text-risk-redflag">{t('referImmediately')}</h2>
                <p className="mt-1 text-sm text-red-900">{risk.redFlagReasons.join('; ')}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="tel:108" className="btn-danger text-sm">
                <Phone className="h-4 w-4" />
                {t('call108')}
              </a>
              <a href={`tel:${patient.phcPhone || '108'}`} className="btn-secondary border-risk-redflag text-risk-redflag text-sm">
                <Phone className="h-4 w-4" />
                {t('callPhc')}
              </a>
            </div>
          </div>
        </AlertBox>
      )}

      {/* Header Card */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <h1 className="font-heading text-2xl sm:text-[28px] font-bold text-ink break-words">{patient.name}</h1>
          {risk && <RiskBadge level={risk.level} />}
        </div>
        <p className="mt-1 text-sm text-ink-secondary">
          {patient.age} {t('ageYears')} · {patient.sex} · {patient.village}, {patient.district}
          {patient.phc ? ` · ${patient.phc}` : ''}
        </p>
        <p className="mt-0.5 text-xs font-mono text-ink-secondary break-all">
          {patient.syntheticId} · {patient.provisionalId}
          {patient.abhaId ? ` · ABHA: ${patient.abhaId}` : ''}
        </p>
      </Card>

      {/* Tabs */}
      <div className="border-b border-border flex overflow-x-auto no-scrollbar flex-nowrap gap-1 -mx-1 px-1" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`ss-transition min-h-[44px] border-b-2 px-3.5 py-2 text-sm font-semibold leading-snug whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'border-brand text-brand'
                : 'border-transparent text-ink-secondary hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Calm Full-Screen 2-Column Split: Risk Assessment (7) + Ask AI (5) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-5">
              <RiskAssessmentCard
                assessment={assessment}
                loading={assessmentLoading}
                phcName={patient.phc || undefined}
                phcPhone={patient.phcPhone || undefined}
              />
              <AarogyaPassCard patient={patient} />
            </div>
            <div className="xl:col-span-5">
              <AskAiPanel patientId={patient.id} />
            </div>
          </div>

          {/* Full Profile Grid */}
          <Card className="p-5 sm:p-6 space-y-4">
            <h2 className="font-heading text-[18px] font-bold text-ink">{t('profileDetails', 'Patient profile')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('genotypeLabel')}</div>
                {patient.geneticConsentGranted ? (
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
                    <Unlock className="h-4 w-4 text-risk-low" />
                    {patient.genotype}
                  </div>
                ) : (
                  <div className="mt-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-ink-secondary">
                      <Lock className="h-4 w-4" />
                      <span>{t('genotypeMasked')}</span>
                    </div>
                    <button type="button" onClick={handleGrantGeneticConsent} className="text-xs font-semibold text-brand hover:underline">
                      {t('grantGeneticConsent')}
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('huStatus', 'Hydroxyurea status')}</div>
                <div className="mt-1 font-semibold text-ink">
                  {patient.onHydroxyurea ? t('yesLabel', 'On Hydroxyurea') : t('noLabel', 'Not on Hydroxyurea')}
                </div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('pregnancyLabel', 'Pregnancy context (SCD)')}</div>
                <div className="mt-1 font-semibold text-ink">
                  {patient.isPregnant ? t('pregnant') : t('notPregnant', 'No')}
                </div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('priorCrises')}</div>
                <div className="mt-1 font-semibold text-ink">{patient.priorCrises12m}</div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('lastVisit')}</div>
                <div className="mt-1 font-semibold text-ink">{patient.lastVisitDate || '—'}</div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('lastCbc')}</div>
                <div className="mt-1 font-semibold text-ink">{patient.lastCbcDate || '—'}</div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('vaccinationStatus', 'Vaccinations')}</div>
                <div className="mt-1 space-y-1">
                  {(patient.vaccinations || []).length === 0 ? (
                    <span className="font-semibold text-ink">—</span>
                  ) : (
                    (patient.vaccinations || []).map((v) => (
                      <div key={v.name} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-ink truncate">{v.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold shrink-0 ${
                            v.status === 'OVERDUE'
                              ? 'bg-risk-redflagBg text-risk-redflag'
                              : v.status === 'DUE'
                              ? 'bg-risk-moderateBg text-risk-moderate'
                              : 'bg-risk-lowBg text-risk-low'
                          }`}
                        >
                          {v.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('contactPhc', 'Village & PHC')}</div>
                <div className="mt-1 font-semibold text-ink">{patient.village} · {patient.phc || 'PHC'}</div>
                {patient.phcPhone && <div className="text-xs text-ink-secondary">{patient.phcPhone}</div>}
              </div>

              <div className="rounded-control border border-border bg-surface p-3">
                <div className="text-ink-secondary">{t('idsLabel', 'ABHA / Provisional ID')}</div>
                <div className="mt-1 font-mono text-xs font-semibold text-ink">{patient.abhaId || patient.provisionalId}</div>
              </div>
            </div>
          </Card>

          {/* Open Tasks & Latest Events */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-[16px] font-bold text-ink">{t('openTasksTitle', 'Open tasks')}</h3>
                <button type="button" onClick={() => setActiveTab('tasks')} className="text-xs font-semibold text-brand hover:underline">
                  {t('viewAll', 'View all')}
                </button>
              </div>
              {openTasks.length === 0 ? (
                <p className="text-sm text-ink-secondary">{t('noTasks')}</p>
              ) : (
                <ul className="space-y-2">
                  {openTasks.slice(0, 4).map((tk) => (
                    <li key={tk.id} className="rounded-control border border-border bg-surface p-3 text-sm flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-ink">{tk.title}</div>
                        <div className="text-xs text-ink-secondary">{tk.dueDate}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarkTaskDone(tk.id)}
                        className="btn-secondary text-xs px-2.5 py-1.5 min-h-[34px]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-risk-low" />
                        {t('markDone', 'Done')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-[16px] font-bold text-ink">{t('latestEventsTitle', 'Latest events')}</h3>
                <button type="button" onClick={() => setActiveTab('history')} className="text-xs font-semibold text-brand hover:underline">
                  {t('viewAll', 'View all')}
                </button>
              </div>
              {events.length === 0 ? (
                <p className="text-sm text-ink-secondary">{t('noEvents')}</p>
              ) : (
                <ul className="space-y-2">
                  {events.slice(0, 4).map((ev) => (
                    <li key={ev.id} className="rounded-control border border-border bg-surface p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{t(`type_${ev.type}`, ev.type)}</span>
                        <span className="text-xs text-ink-secondary">{ev.eventDate}</span>
                      </div>
                      {ev.notes && <p className="mt-1 text-xs text-ink-secondary line-clamp-2">{ev.notes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: VISITS AND SCHEDULE */}
      {activeTab === 'schedule' && (
        <div className="space-y-6">
          {!schedule ? (
            <EmptyState icon={<Calendar className="h-6 w-6" />} title={t('noSchedule', 'Visit schedule unavailable.')} />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card className="p-4">
                  <div className="text-xs font-medium text-ink-secondary">{t('visitsThisMonth', 'Visits this month')}</div>
                  <div className="mt-1 font-heading text-[26px] font-bold text-brand">{schedule.visitsThisMonth}</div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs font-medium text-ink-secondary">{t('avgVisitsPerMonth', 'Average per month (12m)')}</div>
                  <div className="mt-1 font-heading text-[26px] font-bold text-ink">{schedule.averagePerMonth}</div>
                </Card>
                <Card className="p-4">
                  <div className="text-xs font-medium text-ink-secondary">{t('longestGapDays', 'Longest gap (days)')}</div>
                  <div className={`mt-1 font-heading text-[26px] font-bold ${schedule.longestGapDays > 30 ? 'text-risk-moderate' : 'text-ink'}`}>
                    {schedule.longestGapDays}
                  </div>
                </Card>
              </div>

              <Card className="p-5 sm:p-6 space-y-3">
                <h2 className="font-heading text-[18px] font-bold text-ink">
                  {t('visitsPerMonthChart', 'Visits per month (last 12 months)')}
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={schedule.monthlyCounts}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: '#4B5563', fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fill: '#4B5563', fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#1F6F68" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-5 sm:p-6 space-y-3">
                <div>
                  <h2 className="font-heading text-[18px] font-bold text-ink">
                    {t('upcomingScheduleTitle', 'Upcoming schedule')}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {t('scheduleIntervalsNote', 'Intervals read from rules configuration (rules.json).')}
                  </p>
                </div>
                <ul className="divide-y divide-border rounded-control border border-border">
                  {schedule.upcomingSchedule.map((item) => (
                    <li key={item.key} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                      <div>
                        <div className="font-semibold text-ink">{item.title}</div>
                        <div className="text-xs text-ink-secondary">
                          {t('dueDateLabel', 'Due')}: {item.dueDate} · {t('intervalLabel', 'Every')} {item.intervalDays}d
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.status === 'OVERDUE'
                            ? 'bg-risk-redflagBg text-risk-redflag'
                            : item.status === 'DUE_SOON'
                            ? 'bg-risk-moderateBg text-risk-moderate'
                            : 'bg-risk-lowBg text-risk-low'
                        }`}
                      >
                        {item.status === 'OVERDUE'
                          ? `${t('overdueLabel', 'Overdue')} (${Math.abs(item.daysDelta)}d)`
                          : item.status === 'DUE_SOON'
                          ? `${t('dueSoon', 'Due soon')} (${item.daysDelta}d)`
                          : `${t('scheduled', 'Scheduled')}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="p-5 sm:p-6 space-y-3">
                <h2 className="font-heading text-[18px] font-bold text-ink">{t('pastVisitsTitle', 'Past visits')}</h2>
                {schedule.pastVisits.length === 0 ? (
                  <p className="text-sm text-ink-secondary">{t('noEvents')}</p>
                ) : (
                  <ul className="space-y-2">
                    {schedule.pastVisits.map((v) => {
                      const isDoctorVisit = v.type === 'DOCTOR_VISIT' || v.recordedByRole === 'DOCTOR';
                      const advice = v.details?.adviceNotes ? String(v.details.adviceNotes) : '';
                      const nextFu = v.details?.nextFollowUpDate ? String(v.details.nextFollowUpDate) : '';
                      return (
                        <li key={v.id} className="rounded-control border border-border bg-surface p-3.5 text-sm space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink">{v.eventDate}</span>
                              {isDoctorVisit && (
                                <span className="rounded-full border border-brand/40 bg-brand-tint px-2 py-0.5 text-[11px] font-bold text-brand">
                                  Added by Dr. {v.recordedBy}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-secondary">{v.recordedBy}</span>
                          </div>
                          {v.notes && <p className="text-ink-secondary">{v.notes}</p>}
                          {advice && (
                            <p className="text-xs text-ink">
                              <strong>Advice:</strong> {advice}
                            </p>
                          )}
                          {nextFu && (
                            <p className="text-xs font-semibold text-brand">
                              Next follow-up: {nextFu}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <Card className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary" />
              <Input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t('searchHistory', 'Search notes, type, or recorder...')}
                className="pl-9"
              />
            </div>
            <Select value={historyType} onChange={(e) => setHistoryType(e.target.value)} aria-label={t('eventType')}>
              {eventTypes.map((et) => (
                <option key={et} value={et}>
                  {et === 'ALL' ? t('allEventTypes', 'All event types') : t(`type_${et}`, et)}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-1.5">
              <Input type="date" value={historyFrom} onChange={(e) => setHistoryFrom(e.target.value)} aria-label="From date" />
              <Input type="date" value={historyTo} onChange={(e) => setHistoryTo(e.target.value)} aria-label="To date" />
            </div>
          </Card>

          {groupedHistory.length === 0 ? (
            <EmptyState icon={<Calendar className="h-6 w-6" />} title={t('noEvents')} />
          ) : (
            <div className="space-y-5">
              {groupedHistory.map(([monthKey, monthEvents]) => (
                <section key={monthKey} className="space-y-2">
                  <h3 className="text-sm font-bold text-ink-secondary sticky top-[56px] bg-surface/95 py-1 px-1">
                    {monthKey} ({monthEvents.length})
                  </h3>
                  <div className="space-y-2">
                    {monthEvents.map((ev) => (
                      <Card key={ev.id} className="p-4 text-sm space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-heading font-bold text-ink">
                              {ev.type === 'DOCTOR_VISIT' ? 'Doctor Visit' : t(`type_${ev.type}`, ev.type)}
                            </span>
                            {(ev.type === 'DOCTOR_VISIT' || ev.recordedByRole === 'DOCTOR') && (
                              <span className="rounded-full border border-brand/40 bg-brand-tint px-2.5 py-0.5 text-xs font-bold text-brand">
                                Added by Dr. {ev.recordedBy}
                              </span>
                            )}
                            {ev.severity !== null && ev.severity !== undefined && (
                              <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink">
                                {t('severity')}: {ev.severity}/10
                              </span>
                            )}
                            {ev.syncedFromOffline && (
                              <span className="rounded-full border border-amber-300 bg-risk-moderateBg px-2 py-0.5 text-xs font-medium text-risk-moderate">
                                Offline sync
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-ink-secondary">
                            {ev.eventDate} · {ev.recordedBy}
                          </span>
                        </div>
                        {ev.notes && <p className="text-ink">{ev.notes}</p>}
                        {ev.details && Object.keys(ev.details).length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {Object.entries(ev.details).map(([k, v]) => (
                              <span key={k} className="rounded-control border border-border bg-surface px-2 py-1 text-xs text-ink-secondary">
                                <span className="font-semibold text-ink">{k}:</span> {formatDetailValue(v)}
                              </span>
                            ))}
                          </div>
                        )}
                      </Card>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FAMILY */}
      {activeTab === 'family' && (
        <Card className="p-5 sm:p-6 space-y-4">
          {!patient.household ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title={t('noHouseholdLinked', 'No household linked yet.')} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-lg font-bold text-ink">{patient.household.headName}</h2>
                  <p className="text-xs text-ink-secondary">{patient.household.village}, {patient.household.district}</p>
                </div>
                {unscreened.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-risk-moderateBg px-3 py-1 text-xs font-semibold text-risk-moderate">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {unscreened.length} {t('unscreenedAlert', 'unscreened family member(s)')}
                  </span>
                )}
              </div>
              <ul className="divide-y divide-border rounded-control border border-border">
                {patient.household.members.map((m) => (
                  <li key={m.memberId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    <span>
                      <span className="font-semibold text-ink">{m.name}</span>{' '}
                      <span className="text-ink-secondary">({m.relation}, {m.age} {t('ageYears')}, {m.sex})</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        m.screeningStatus === 'SCREENED'
                          ? 'bg-risk-lowBg text-risk-low'
                          : 'bg-risk-moderateBg text-risk-moderate'
                      }`}
                    >
                      {m.screeningStatus}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      {/* TAB 5: TASKS */}
      {activeTab === 'tasks' && (
        <Card className="p-5 sm:p-6 space-y-3">
          {patient.tasks.length === 0 ? (
            <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title={t('noTasks')} />
          ) : (
            patient.tasks.map((task) => (
              <div key={task.id} className="rounded-control border border-border p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-ink">{task.title}</div>
                  <div className="text-xs text-ink-secondary">
                    {t('dueDateLabel', 'Due')}: {task.dueDate} · {task.priority}
                  </div>
                  {task.notes && <p className="mt-1 text-xs text-ink-secondary">{task.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-ink">
                    {t(`status_${task.status}`)}
                  </span>
                  {(task.status === 'OPEN' || task.status === 'ESCALATED') && (
                    <Button variant="secondary" size="sm" onClick={() => handleMarkTaskDone(task.id)}>
                      <CheckCircle2 className="h-4 w-4 text-risk-low" />
                      {t('markDone', 'Mark done')}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
