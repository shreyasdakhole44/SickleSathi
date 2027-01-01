import {
  AgentMessageDto,
  AuthUser,
  CounselingResponse,
  CreateEventPayload,
  DistrictSummary,
  Household,
  PagedPatientsResponse,
  PatientDetail,
  PatientEvent,
  PriorityListItem,
  Referral,
  ReferralStatus,
  RiskAssessmentResponse,
  RiskSnapshot,
  ScopeMode,
  TaskItem,
  TaskStatus,
  TodaySummary,
  VisitsScheduleResponse,
  WeatherContext,
} from '../types';
import { offlineDb } from './db';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const AUTH_STORAGE_KEY = 'sicklesathi_asha_auth';
const SIM_OFFLINE_KEY = 'sicklesathi_sim_offline';

interface CacheEntry<T = unknown> {
  data: T;
  expiresAt: number;
}

const getCache = new Map<string, CacheEntry>();
const inflightGets = new Map<string, Promise<unknown>>();

export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) getCache.delete(key);
  }
}

function getCacheTtlMs(path: string): number {
  if (path.startsWith('/weather')) return 10 * 60 * 1000;
  if (path.startsWith('/districts') || path.startsWith('/users/asha')) return 60 * 1000;
  if (
    path.startsWith('/priority-list') ||
    path.startsWith('/patients') ||
    path.startsWith('/tasks') ||
    path.startsWith('/referrals') ||
    path.startsWith('/households') ||
    path.startsWith('/today-summary')
  ) {
    return 20 * 1000;
  }
  return 0;
}

function getTimeoutMs(path: string): number {
  if (path.startsWith('/auth/login')) {
    return 75000;
  }
  if (
    path.includes('/agent/ask') ||
    path.includes('/risk-assessment') ||
    path.startsWith('/sync')
  ) {
    return 25000;
  }
  return 15000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

export function isSimulatedOffline(): boolean {
  try {
    return localStorage.getItem(SIM_OFFLINE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSimulatedOffline(val: boolean): void {
  try {
    localStorage.setItem(SIM_OFFLINE_KEY, val ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('sicklesathi:sim-offline', { detail: val }));
  } catch {
    // ignore storage failures
  }
}

export function isEffectivelyOnline(): boolean {
  return navigator.onLine && !isSimulatedOffline();
}

export function getStoredAuth(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function saveAuth(auth: AuthUser): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

export function clearAuth(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  invalidateApiCache();
  inflightGets.clear();
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out — server may be waking up. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isSimulatedOffline() && path !== '/auth/login') {
    throw new Error('Offline mode simulated — request queued locally');
  }
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const cacheKey = path;
  const ttlMs = isGet ? getCacheTtlMs(path) : 0;

  if (isGet && ttlMs > 0) {
    const cached = getCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = inflightGets.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const runRequest = async (): Promise<T> => {
    const auth = getStoredAuth();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (auth?.token) {
      headers.Authorization = `Bearer ${auth.token}`;
    }

    const maxRetries = isGet ? 2 : 0;
    const timeoutMs = getTimeoutMs(path);
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetchWithTimeout(`${API_BASE}${path}`, { ...options, headers }, timeoutMs);
        if (res.status === 401 && path !== '/auth/login') {
          clearAuth();
          offlineDb.cachedPriorityList.clear().catch(() => {});
        }
        if (isGet && isRetryableStatus(res.status) && attempt < maxRetries) {
          await sleep(attempt === 0 ? 500 : 1200);
          continue;
        }
        if (!res.ok) {
          let message = `Request failed (${res.status})`;
          try {
            const errBody = await res.json();
            if (errBody?.message) message = errBody.message;
          } catch {
            // ignore parse error
          }
          throw new Error(message);
        }
        const data = (await res.json()) as T;
        if (isGet && ttlMs > 0) {
          getCache.set(cacheKey, { data, expiresAt: Date.now() + ttlMs });
        } else if (!isGet && path !== '/auth/login') {
          invalidateApiCache();
        }
        return data;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : '';
        const isClientHttp = /Request failed \(4\d\d\)|Invalid username|Unauthorized|Forbidden/i.test(msg);
        if (!isGet || isClientHttp || attempt >= maxRetries) {
          throw err;
        }
        await sleep(attempt === 0 ? 500 : 1200);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Network error');
  };

  const promise = runRequest();
  if (isGet && ttlMs > 0) {
    inflightGets.set(cacheKey, promise);
    promise.finally(() => {
      if (inflightGets.get(cacheKey) === promise) {
        inflightGets.delete(cacheKey);
      }
    });
  }
  return promise;
}

export const api = {
  warmup(): void {
    if (!isEffectivelyOnline()) return;
    void fetchWithTimeout(`${API_BASE}/health`, { method: 'GET' }, 75000).catch(() => {});
  },

  async login(username: string, password: string): Promise<AuthUser> {
    const data = await apiFetch<AuthUser>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    saveAuth(data);
    return data;
  },

  async recordConsent(patientId: string, purpose: string, granted: boolean) {
    return apiFetch('/consents', {
      method: 'POST',
      body: JSON.stringify({ patientId, purpose, granted }),
    });
  },

  async getPriorityList(village?: string, riskLevel?: string): Promise<PriorityListItem[]> {
    const params = new URLSearchParams();
    if (village && village !== 'ALL') params.set('village', village);
    if (riskLevel && riskLevel !== 'ALL') params.set('riskLevel', riskLevel);
    const qs = params.toString();
    const list = await apiFetch<PriorityListItem[]>(`/priority-list${qs ? `?${qs}` : ''}`);
    if (!village && !riskLevel) {
      await offlineDb.cachedPriorityList.clear();
      await offlineDb.cachedPriorityList.bulkPut(list);
    }
    return list;
  },

  prefetchPatient(id: string): void {
    if (!id || !isEffectivelyOnline()) return;
    void apiFetch(`/patients/${id}`).catch(() => {});
  },

  async getPatientDetail(id: string): Promise<PatientDetail> {
    return apiFetch<PatientDetail>(`/patients/${id}`);
  },

  async getPatientTimeline(id: string): Promise<{ patientId: string; events: PatientEvent[]; riskHistory: RiskSnapshot[] }> {
    return apiFetch(`/patients/${id}/timeline`);
  },

  async getPatients(params: {
    q?: string;
    district?: string;
    village?: string;
    risk?: string;
    genotype?: string;
    pregnant?: boolean;
    overdue?: boolean;
    sort?: string;
    page?: number;
    size?: number;
    scope?: ScopeMode;
  }): Promise<PagedPatientsResponse> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.district && params.district !== 'ALL') qs.set('district', params.district);
    if (params.village && params.village !== 'ALL') qs.set('village', params.village);
    if (params.risk && params.risk !== 'ALL') qs.set('risk', params.risk);
    if (params.genotype && params.genotype !== 'ALL') qs.set('genotype', params.genotype);
    if (params.pregnant) qs.set('pregnant', 'true');
    if (params.overdue) qs.set('overdue', 'true');
    if (params.sort) qs.set('sort', params.sort);
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.size !== undefined) qs.set('size', String(params.size));
    if (params.scope) qs.set('scope', params.scope);
    return apiFetch<PagedPatientsResponse>(`/patients?${qs.toString()}`);
  },

  async getDistricts(scope: ScopeMode = 'MY_VILLAGE'): Promise<DistrictSummary[]> {
    return apiFetch<DistrictSummary[]>(`/districts?scope=${encodeURIComponent(scope)}`);
  },

  async getTodaySummary(): Promise<TodaySummary> {
    return apiFetch<TodaySummary>('/today-summary');
  },

  async getPatientSchedule(id: string): Promise<VisitsScheduleResponse> {
    return apiFetch<VisitsScheduleResponse>(`/patients/${id}/schedule`);
  },

  async getRiskAssessment(id: string, lang: string): Promise<RiskAssessmentResponse> {
    return apiFetch<RiskAssessmentResponse>(`/patients/${id}/risk-assessment?lang=${encodeURIComponent(lang)}`);
  },

  async getWeather(district?: string, village?: string): Promise<WeatherContext> {
    const qs = new URLSearchParams();
    if (district) qs.set('district', district);
    if (village) qs.set('village', village);
    const suffix = qs.toString();
    return apiFetch<WeatherContext>(`/weather${suffix ? `?${suffix}` : ''}`);
  },

  async getAgentMessages(patientId: string): Promise<AgentMessageDto[]> {
    return apiFetch<AgentMessageDto[]>(`/patients/${patientId}/agent/messages`);
  },

  async askAgent(patientId: string, question: string, lang: string): Promise<AgentMessageDto> {
    return apiFetch<AgentMessageDto>(`/patients/${patientId}/agent/ask`, {
      method: 'POST',
      body: JSON.stringify({ question, lang }),
    });
  },

  async createEvent(payload: CreateEventPayload) {
    return apiFetch('/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async syncQueue(): Promise<{ syncedCount: number; skippedDuplicateCount: number; failedCount: number; priorityList: PriorityListItem[] }> {
    const pending = await offlineDb.offlineQueue.toArray();
    if (pending.length === 0) {
      const list = await this.getPriorityList();
      return { syncedCount: 0, skippedDuplicateCount: 0, failedCount: 0, priorityList: list };
    }
    const result = await apiFetch<{
      syncedCount: number;
      skippedDuplicateCount: number;
      failedCount: number;
      errors: string[];
      priorityList: PriorityListItem[];
    }>('/sync', {
      method: 'POST',
      body: JSON.stringify({ events: pending.map((q) => q.payload) }),
    });

    if (result.failedCount === 0) {
      await offlineDb.offlineQueue.clear();
    }
    if (result.priorityList) {
      await offlineDb.cachedPriorityList.clear();
      await offlineDb.cachedPriorityList.bulkPut(result.priorityList);
    }
    return result;
  },

  async getTasks(status?: string, type?: string): Promise<TaskItem[]> {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    if (type && type !== 'ALL') params.set('type', type);
    const qs = params.toString();
    const list = await apiFetch<TaskItem[]>(`/tasks${qs ? `?${qs}` : ''}`);
    await offlineDb.cachedTasks.clear();
    await offlineDb.cachedTasks.bulkPut(list);
    return list;
  },

  async updateTask(id: string, status: TaskStatus, notes?: string): Promise<TaskItem> {
    return apiFetch<TaskItem>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  async getReferrals(): Promise<Referral[]> {
    const list = await apiFetch<Referral[]>('/referrals');
    await offlineDb.cachedReferrals.clear();
    await offlineDb.cachedReferrals.bulkPut(list);
    return list;
  },

  async createReferral(patientId: string, reason: string, notes?: string): Promise<Referral> {
    return apiFetch<Referral>('/referrals', {
      method: 'POST',
      body: JSON.stringify({ patientId, reason, notes }),
    });
  },

  async updateReferral(id: string, status: ReferralStatus, notes?: string): Promise<Referral> {
    return apiFetch<Referral>(`/referrals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  async getHouseholds(village?: string): Promise<Household[]> {
    const qs = village && village !== 'ALL' ? `?village=${encodeURIComponent(village)}` : '';
    const list = await apiFetch<Household[]>(`/households${qs}`);
    await offlineDb.cachedHouseholds.clear();
    await offlineDb.cachedHouseholds.bulkPut(list);
    return list;
  },

  async createHousehold(household: Omit<Household, 'id' | 'unscreenedMembers'>): Promise<Household> {
    return apiFetch<Household>('/households', {
      method: 'POST',
      body: JSON.stringify(household),
    });
  },

  async updatePregnancy(patientId: string, isPregnant: boolean, trimester: number | null) {
    return apiFetch(`/patients/${patientId}/pregnancy`, {
      method: 'PUT',
      body: JSON.stringify({ isPregnant, trimester }),
    });
  },

  async calculateCounseling(payload: {
    person1Id?: string;
    person2Id?: string;
    status1: string;
    status2: string;
    consentPerson1: boolean;
    consentPerson2: boolean;
    referToCounselor: boolean;
  }): Promise<CounselingResponse> {
    return apiFetch<CounselingResponse>('/counseling/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async checkDuplicate(payload: {
    name: string;
    village: string;
    age: number;
  }): Promise<Array<{ id: string; syntheticId: string; name: string; village: string; age: number; similarity: number }>> {
    return apiFetch('/patients/check-duplicate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getAshaUsers(village?: string): Promise<Array<{ id: string; username: string; name: string; village?: string; district?: string; phc?: string }>> {
    const qs = village ? `?village=${encodeURIComponent(village)}` : '';
    return apiFetch(`/users/asha${qs}`);
  },

  async createPatient(payload: {
    name: string;
    age: number;
    sex: 'F' | 'M' | 'O';
    district: string;
    village: string;
    phone?: string;
    genotype: 'SS' | 'SC' | 'Sbeta0' | 'Carrier' | 'Unknown';
    onHydroxyurea: boolean;
    isPregnant: boolean;
    priorCrises12m: number;
    lastVisitDate?: string;
    abhaId?: string;
    provisionalId?: string;
    householdId?: string;
    newHousehold?: { headName: string; village: string; district: string };
    assignedAsha?: string;
    phc?: string;
    careConsentGranted: boolean;
    geneticConsentGranted: boolean;
  }): Promise<{ id: string; syntheticId: string; name: string }> {
    return apiFetch('/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
