import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { api, getStoredAuth } from '../lib/api';
import type { Household } from '../types';

type GenotypeOption = 'SS' | 'SC' | 'Sbeta0' | 'Carrier' | 'Unknown';
type HouseholdMode = 'NONE' | 'EXISTING' | 'NEW';

const AADHAAR_REGEX = /(?<![\d-])\d{4}[\s-]?\d{4}[\s-]?\d{4}(?![\d-])/;
const PHONE_REGEX = /^\d{10}$/;
const GENOTYPE_OPTIONS: GenotypeOption[] = ['SS', 'SC', 'Sbeta0', 'Carrier', 'Unknown'];

function containsAadhaarLikeNumber(value: string): boolean {
  if (!value || !value.trim()) return false;
  const trimmed = value.trim();
  if (AADHAAR_REGEX.test(trimmed)) return true;
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length === 12 && /^[\d\s-]+$/.test(trimmed);
}

interface DuplicateMatch {
  id: string;
  syntheticId: string;
  name: string;
  village: string;
  age: number;
  similarity: number;
}

interface RegisterPatientPayload {
  name: string;
  age: number;
  sex: 'F' | 'M' | 'O';
  district: string;
  village: string;
  phone?: string;
  genotype: GenotypeOption;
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
}

interface RegisterPatientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (patient: { id: string; syntheticId: string; name: string }) => void;
}

export function RegisterPatientModal({ open, onClose, onCreated }: RegisterPatientModalProps) {
  const auth = getStoredAuth();
  const lockedDistrict = auth?.district || 'Wardha';
  const lockedVillage = auth?.village || 'Wardha';
  const lockedPhc = auth?.phc || `${lockedVillage} PHC`;

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<'F' | 'M' | 'O'>('F');
  const [phone, setPhone] = useState('');
  const [genotype, setGenotype] = useState<GenotypeOption>('Unknown');
  const [onHydroxyurea, setOnHydroxyurea] = useState(false);
  const [isPregnant, setIsPregnant] = useState(false);
  const [priorCrises12m, setPriorCrises12m] = useState('0');
  const [lastVisitDate, setLastVisitDate] = useState('');
  const [abhaId, setAbhaId] = useState('');
  const [provisionalId, setProvisionalId] = useState('');
  const [householdMode, setHouseholdMode] = useState<HouseholdMode>('NONE');
  const [householdId, setHouseholdId] = useState('');
  const [newHouseholdHead, setNewHouseholdHead] = useState('');
  const [assignedAsha, setAssignedAsha] = useState(auth?.username || '');
  const [careConsentGranted, setCareConsentGranted] = useState(false);
  const [geneticConsentGranted, setGeneticConsentGranted] = useState(false);

  const [households, setHouseholds] = useState<Household[]>([]);
  const [ashaOptions, setAshaOptions] = useState<Array<{ id: string; username: string; name: string }>>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dupMatches, setDupMatches] = useState<DuplicateMatch[] | null>(null);
  const [pendingPayload, setPendingPayload] = useState<RegisterPatientPayload | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!open) return;
    setName('');
    setAge('');
    setSex('F');
    setPhone('');
    setGenotype('Unknown');
    setOnHydroxyurea(false);
    setIsPregnant(false);
    setPriorCrises12m('0');
    setLastVisitDate('');
    setAbhaId('');
    setProvisionalId('');
    setHouseholdMode('NONE');
    setHouseholdId('');
    setNewHouseholdHead('');
    setAssignedAsha(auth?.username || '');
    setCareConsentGranted(false);
    setGeneticConsentGranted(false);
    setFormError(null);
    setDupMatches(null);
    setPendingPayload(null);

    api.getHouseholds(lockedVillage).then(setHouseholds).catch(() => setHouseholds([]));
    api.getAshaUsers(lockedVillage).then(setAshaOptions).catch(() => setAshaOptions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lockedVillage]);

  if (!open) return null;

  const buildAndValidate = (): RegisterPatientPayload | null => {
    const fieldsToCheck = [
      name,
      lockedDistrict,
      lockedVillage,
      phone,
      abhaId,
      provisionalId,
      newHouseholdHead,
      assignedAsha,
    ];
    if (fieldsToCheck.some((v) => containsAadhaarLikeNumber(v))) {
      setFormError('Possible 12-digit Aadhaar number detected. Demo uses synthetic data — do not enter real Aadhaar numbers.');
      return null;
    }
    if (name.trim().length < 2 || name.trim().length > 100) {
      setFormError('Full name must be between 2 and 100 characters.');
      return null;
    }
    const numericAge = Number(age);
    if (age.trim() === '' || !Number.isFinite(numericAge) || numericAge < 0 || numericAge > 120) {
      setFormError('Please enter a valid age between 0 and 120.');
      return null;
    }
    if (phone.trim() && !PHONE_REGEX.test(phone.trim())) {
      setFormError('Phone number should be 10 digits (or leave blank).');
      return null;
    }
    const numericCrises = Number(priorCrises12m || '0');
    if (!Number.isInteger(numericCrises) || numericCrises < 0 || numericCrises > 50) {
      setFormError('Prior crises in 12 months must be a whole number from 0 to 50.');
      return null;
    }
    if (lastVisitDate && lastVisitDate > todayIso) {
      setFormError('Last visit date cannot be in the future.');
      return null;
    }
    if (householdMode === 'EXISTING' && !householdId) {
      setFormError('Please choose an existing household or switch option.');
      return null;
    }
    if (householdMode === 'NEW' && newHouseholdHead.trim().length < 2) {
      setFormError('Please enter the new household head name.');
      return null;
    }
    if (!careConsentGranted) {
      setFormError('Care-record consent is required before registering a patient.');
      return null;
    }

    return {
      name: name.trim(),
      age: numericAge,
      sex,
      district: lockedDistrict,
      village: lockedVillage,
      phone: phone.trim() || undefined,
      genotype,
      onHydroxyurea,
      isPregnant,
      priorCrises12m: numericCrises,
      lastVisitDate: lastVisitDate || undefined,
      abhaId: abhaId.trim() || undefined,
      provisionalId: provisionalId.trim() || undefined,
      householdId: householdMode === 'EXISTING' ? householdId : undefined,
      newHousehold:
        householdMode === 'NEW'
          ? { headName: newHouseholdHead.trim(), village: lockedVillage, district: lockedDistrict }
          : undefined,
      assignedAsha: assignedAsha.trim() || auth?.username || undefined,
      phc: lockedPhc,
      careConsentGranted: true,
      geneticConsentGranted,
    };
  };

  const commitPatient = async (payload: RegisterPatientPayload) => {
    setSubmitting(true);
    setFormError(null);
    try {
      const saved = await api.createPatient(payload);
      onCreated(saved);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save patient record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload = buildAndValidate();
    if (!payload) return;

    setSubmitting(true);
    try {
      const matches = await api.checkDuplicate({
        name: payload.name,
        village: payload.village,
        age: payload.age,
      });
      if (matches.length > 0) {
        setDupMatches(matches);
        setPendingPayload(payload);
        setSubmitting(false);
        return;
      }
    } catch {
      // Server still validates; continue if duplicate check temporarily fails
    }

    await commitPatient(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Add Patient"
    >
      <div
        className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-[20px] sm:rounded-[16px] p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl"
        style={{ backgroundColor: 'var(--asha-surface, #FFFFFF)', color: 'var(--asha-text)', border: '1px solid var(--asha-border)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">Add Patient</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--asha-text-secondary)' }}>
              Register a synthetic patient record in {lockedVillage}, {lockedDistrict}. Duplicate check runs before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 hover:opacity-75"
            style={{ border: '1px solid var(--asha-border)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="rounded-[10px] px-3 py-2 text-[11px] font-semibold flex items-center gap-2"
          style={{ backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#B45309' }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Demo uses synthetic data. Do not enter real patient information.</span>
        </div>

        {dupMatches && dupMatches.length > 0 ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-[12px] p-4 text-xs space-y-2"
              style={{ backgroundColor: '#FFFBEB', border: '1.5px solid #FDE68A', color: '#B45309' }}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Possible duplicate patient(s) found</span>
              </div>
              <p>Review matches below. Continue only if this is a different person.</p>
              <ul className="pl-5 list-disc space-y-1 font-semibold">
                {dupMatches.map((m) => (
                  <li key={m.id}>
                    {m.name} ({m.syntheticId}) · {m.village} · {m.age}y · {Math.round(m.similarity * 100)}% match
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDupMatches(null);
                  setPendingPayload(null);
                }}
                disabled={submitting}
                className="min-h-[40px] rounded-[9px] px-4 text-sm font-semibold"
                style={{ border: '1.5px solid var(--asha-border)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => pendingPayload && void commitPatient(pendingPayload)}
                disabled={submitting}
                className="btn-primary text-sm px-4"
              >
                {submitting ? 'Saving...' : 'Continue & Save'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
            {formError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[10px] px-3 py-2 text-xs font-semibold"
                style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#C8102E' }}
              >
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-name">Full Name *</label>
                <input
                  id="asha-reg-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Sunita Gavhane"
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-age">Age *</label>
                <input
                  id="asha-reg-age"
                  required
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-sex">Sex *</label>
                <select
                  id="asha-reg-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value as 'F' | 'M' | 'O')}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                >
                  <option value="F">Female</option>
                  <option value="M">Male</option>
                  <option value="O">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-district">District (assigned)</label>
                <input
                  id="asha-reg-district"
                  readOnly
                  value={lockedDistrict}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm opacity-80"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-village">Village (assigned)</label>
                <input
                  id="asha-reg-village"
                  readOnly
                  value={lockedVillage}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm opacity-80"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-phone">Phone (optional)</label>
                <input
                  id="asha-reg-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-genotype">Genotype *</label>
                <select
                  id="asha-reg-genotype"
                  value={genotype}
                  onChange={(e) => setGenotype(e.target.value as GenotypeOption)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                >
                  {GENOTYPE_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-crises">Prior Crises (12 months)</label>
                <input
                  id="asha-reg-crises"
                  type="number"
                  min={0}
                  max={50}
                  value={priorCrises12m}
                  onChange={(e) => setPriorCrises12m(e.target.value)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-last-visit">Last Visit Date (optional)</label>
                <input
                  id="asha-reg-last-visit"
                  type="date"
                  max={todayIso}
                  value={lastVisitDate}
                  onChange={(e) => setLastVisitDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-abha">ABHA ID (optional, 14 digits)</label>
                <input
                  id="asha-reg-abha"
                  value={abhaId}
                  onChange={(e) => setAbhaId(e.target.value)}
                  placeholder="91-XXXX-XXXX-XXXX"
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-prov">Provisional ID (auto-generated if blank)</label>
                <input
                  id="asha-reg-prov"
                  value={provisionalId}
                  onChange={(e) => setProvisionalId(e.target.value)}
                  placeholder="Auto-generated if left blank"
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-asha">Assigned ASHA</label>
                <select
                  id="asha-reg-asha"
                  value={assignedAsha}
                  onChange={(e) => setAssignedAsha(e.target.value)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                >
                  <option value={auth?.username || ''}>{auth?.name || auth?.username || 'Self'}</option>
                  {ashaOptions
                    .filter((u) => u.username !== auth?.username)
                    .map((u) => (
                      <option key={u.id} value={u.username}>
                        {u.name} ({u.username})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-hh-mode">Household</label>
                <select
                  id="asha-reg-hh-mode"
                  value={householdMode}
                  onChange={(e) => setHouseholdMode(e.target.value as HouseholdMode)}
                  className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                  style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                >
                  <option value="NONE">None / assign later</option>
                  <option value="EXISTING">Select existing household</option>
                  <option value="NEW">Create new household</option>
                </select>
              </div>

              {householdMode === 'EXISTING' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-hh-existing">Existing Household *</label>
                  <select
                    id="asha-reg-hh-existing"
                    value={householdId}
                    onChange={(e) => setHouseholdId(e.target.value)}
                    className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                    style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                  >
                    <option value="">Select household...</option>
                    {households.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.headName || h.id} · {h.village}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {householdMode === 'NEW' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1" htmlFor="asha-reg-hh-head">New Household Head Name *</label>
                  <input
                    id="asha-reg-hh-head"
                    value={newHouseholdHead}
                    onChange={(e) => setNewHouseholdHead(e.target.value)}
                    placeholder="e.g., Ramesh Gavhane"
                    className="w-full min-h-[40px] rounded-[9px] px-3 text-sm"
                    style={{ backgroundColor: 'var(--asha-bg)', border: '1.5px solid var(--asha-border)', color: 'var(--asha-text)' }}
                  />
                </div>
              )}

              <div className="flex items-center gap-6 sm:col-span-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onHydroxyurea}
                    onChange={(e) => setOnHydroxyurea(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                  <span>On Hydroxyurea</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPregnant}
                    onChange={(e) => setIsPregnant(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                  <span>Pregnant (SCD context)</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--asha-border)' }}>
              <label className="flex items-start gap-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={careConsentGranted}
                  onChange={(e) => setCareConsentGranted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-700"
                />
                <span>Care-record consent obtained (required to register and track care continuity). *</span>
              </label>

              <label className="flex items-start gap-2.5 text-xs font-medium cursor-pointer" style={{ color: 'var(--asha-text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={geneticConsentGranted}
                  onChange={(e) => setGeneticConsentGranted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-700"
                />
                <span>GENETIC_RESULTS consent obtained (optional — without this, genotype remains masked).</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[40px] rounded-[9px] px-4 text-sm font-semibold"
                style={{ border: '1.5px solid var(--asha-border)' }}
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary text-sm px-4">
                {submitting ? 'Saving...' : 'Register Patient'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
