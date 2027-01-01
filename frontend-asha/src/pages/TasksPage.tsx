import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { offlineDb } from '../lib/db';
import { TaskItem } from '../types';

export function TasksPage() {
  const { t } = useTranslation();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getTasks(statusFilter, typeFilter);
      setTasks(data);
    } catch (err) {
      const cached = await offlineDb.cachedTasks.toArray();
      if (cached.length > 0) {
        setTasks(
          cached.filter((task) => {
            const ms = statusFilter === 'ALL' || task.status === statusFilter;
            const mt = typeFilter === 'ALL' || task.type === typeFilter;
            return ms && mt;
          })
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load tasks');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleMarkDone = async (id: string) => {
    try {
      await api.updateTask(id, 'DONE');
      loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  return (
    <div className="space-y-5 asha-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold" style={{ color: 'var(--asha-text)' }}>{t('tasksTitle')}</h1>
        <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--asha-text-secondary)' }}>{t('statusFilter')}</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-[9px] px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--asha-surface)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
            >
              <option value="ALL">All</option>
              <option value="OPEN">{t('status_OPEN')}</option>
              <option value="ESCALATED">{t('status_ESCALATED')}</option>
              <option value="DONE">{t('status_DONE')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--asha-text-secondary)' }}>{t('typeFilter')}</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-[9px] px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--asha-surface)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
            >
              <option value="ALL">All</option>
              <option value="overdue_visit">{t('task_overdue_visit')}</option>
              <option value="missed_dose">{t('task_missed_dose')}</option>
              <option value="cbc_due">{t('task_cbc_due')}</option>
              <option value="referral_followup">{t('task_referral_followup')}</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => void loadTasks()} className="btn-secondary min-h-[36px] text-xs px-3">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="clinical-card p-8 text-center text-gray-600">{t('loading')}</div>
      ) : tasks.length === 0 ? (
        <div className="clinical-card p-8 text-center text-gray-600">{t('noTasks')}</div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => (
            <div key={task.id} className="clinical-card p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold ${
                      task.status === 'ESCALATED'
                        ? 'border-red-300 bg-red-50 text-red-800'
                        : task.status === 'DONE'
                        ? 'border-green-200 bg-green-50 text-green-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {task.status === 'ESCALATED' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : task.status === 'DONE' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {t(`status_${task.status}`)}
                  </span>
                  <span className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs text-gray-700">
                    {t(`task_${task.type}`)}
                  </span>
                  <span className="text-xs text-gray-500">Due: {task.dueDate}</span>
                </div>
                <div className="text-base font-medium text-gray-900">{task.title}</div>
                {task.notes && <p className="text-sm text-gray-600">{task.notes}</p>}
                <Link to={`/patients/${task.patientId}`} className="text-sm font-medium text-brand hover:underline">
                  {t('patientProfile')}
                </Link>
              </div>
              {task.status !== 'DONE' && (
                <button type="button" onClick={() => handleMarkDone(task.id)} className="btn-secondary text-sm px-3 py-2">
                  <CheckCircle2 className="h-4 w-4 text-green-700" />
                  {t('markDone')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
