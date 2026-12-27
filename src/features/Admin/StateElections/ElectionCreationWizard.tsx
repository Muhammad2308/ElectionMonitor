import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  RefreshCw,
  Vote,
} from 'lucide-react';
import AdminLayout from '../../../components/Layout/AdminLayout';
import { stateElectionRegistrationAPI, type RegisteredElection } from '../api';
import { useActiveStateStore } from '../../../store/useActiveStateStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { formatDateTime, getErrorMessage, toUtcDateTime } from './helpers';

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-950';
const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-300';

const STEPS = [
  { id: 1, label: 'Location', hint: 'What and where', icon: MapPin },
  { id: 2, label: 'Election details', hint: 'Name the election', icon: FileText },
  { id: 3, label: 'Schedule', hint: 'Polling dates', icon: CalendarDays },
];

export const ElectionCreationWizard: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeStateId = useActiveStateStore((s) => s.activeStateId);
  const activeStateName = useActiveStateStore((s) => s.activeStateName);
  const user = useAuthStore((s) => s.user);
  const stateName = activeStateName ?? user?.state_name ?? 'your state';

  const [step, setStep] = useState(0);
  const [typeId, setTypeId] = useState('');
  const [constituencyId, setConstituencyId] = useState('');
  const [lgaId, setLgaId] = useState('');
  const [wardId, setWardId] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [accreditationStartsAt, setAccreditationStartsAt] = useState('');
  const [error, setError] = useState('');
  const [created, setCreated] = useState<RegisteredElection | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const optionsQuery = useQuery({
    queryKey: ['state-elections', 'registration-options', activeStateId],
    queryFn: () => stateElectionRegistrationAPI.options(),
  });
  const options = optionsQuery.data?.data;

  const selectedType = options?.election_types.find((type) => String(type.id) === typeId) ?? null;
  const constituencyOptions = useMemo(
    () => (options?.constituencies ?? []).filter((item) => String(item.election_id) === typeId),
    [options, typeId]
  );
  const wardOptions = useMemo(
    () => (options?.wards ?? []).filter((item) => String(item.lga_id) === lgaId),
    [options, lgaId]
  );

  const geography = selectedType?.geography ?? 'none';
  const needsConstituency = geography === 'constituency';
  const needsLga = geography === 'lga' || geography === 'ward';
  const needsWard = geography === 'ward';

  const registerMutation = useMutation({
    mutationFn: () =>
      stateElectionRegistrationAPI.register({
        election_id: Number(typeId),
        title: title.trim(),
        starts_at: toUtcDateTime(startsAt),
        ends_at: toUtcDateTime(endsAt),
        accreditation_starts_at: accreditationStartsAt ? toUtcDateTime(accreditationStartsAt) : null,
        constituency_id: needsConstituency ? Number(constituencyId) : null,
        lga_id: needsLga ? Number(lgaId) : null,
        ward_id: needsWard ? Number(wardId) : null,
      }),
    onSuccess: async (response) => {
      setError('');
      setCreated(response.data[0] ?? null);
      await queryClient.invalidateQueries({ queryKey: ['state-elections', 'registrations'] });
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const step1Ready = Boolean(
    selectedType && !selectedType.awaiting_data &&
    (!needsConstituency || constituencyId) &&
    (!needsLga || lgaId) &&
    (!needsWard || wardId)
  );
  const step2Ready = title.trim().length > 0;

  const startsTime = startsAt ? new Date(startsAt).getTime() : NaN;
  const endsTime = endsAt ? new Date(endsAt).getTime() : NaN;
  const accreditationTime = accreditationStartsAt ? new Date(accreditationStartsAt).getTime() : NaN;
  const step3Ready = Boolean(
    startsAt && endsAt &&
    Number.isFinite(startsTime) && Number.isFinite(endsTime) &&
    startsTime > nowMs && endsTime > startsTime &&
    (!accreditationStartsAt || (Number.isFinite(accreditationTime) && accreditationTime <= startsTime))
  );

  const locationSummary = (() => {
    if (!selectedType) return 'Not selected';
    if (needsConstituency) return constituencyOptions.find((c) => String(c.id) === constituencyId)?.name ?? 'Select a constituency';
    if (needsWard) {
      const lga = options?.lgas.find((l) => String(l.id) === lgaId)?.name;
      const ward = wardOptions.find((w) => String(w.id) === wardId)?.name;
      return [ward, lga].filter(Boolean).join(' · ') || 'Select an LGA and ward';
    }
    if (needsLga) return options?.lgas.find((l) => String(l.id) === lgaId)?.name ?? 'Select an LGA';
    return 'State-wide';
  })();

  const selectType = (id: number) => {
    setTypeId(String(id));
    setConstituencyId('');
    setLgaId('');
    setWardId('');
  };

  if (created) {
    return (
      <AdminLayout>
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 size={34} aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Election registered</h1>
          <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
            <strong>{created.title}</strong> ({created.election_name}) is now live for {stateName}. Polling starts {formatDateTime(created.starts_at)}.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => { setCreated(null); setStep(0); setTypeId(''); setConstituencyId(''); setLgaId(''); setWardId(''); setTitle(''); setStartsAt(''); setEndsAt(''); setAccreditationStartsAt(''); }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Register another
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/elections')}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              View all elections
            </button>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8">
        <header className="border-b border-slate-200 pb-5 dark:border-slate-800">
          <Link to="/admin/elections" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            <ArrowLeft size={14} aria-hidden="true" /> Back to elections
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">Register an election</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Creating for <strong>{stateName}</strong>. Three short steps: pick the location, name the election, set the schedule.
          </p>
        </header>

        {/* Stepper */}
        <ol className="flex items-center gap-2" aria-label="Progress">
          {STEPS.map((item, index) => {
            const Icon = item.icon;
            const isDone = index < step;
            const isActive = index === step;
            return (
              <li key={item.id} className="flex flex-1 items-center gap-2">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                    isDone
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : isActive
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                  }`}
                  aria-current={isActive ? 'step' : undefined}
                >
                  {isDone ? <Check size={16} aria-hidden="true" /> : <Icon size={16} aria-hidden="true" />}
                </span>
                <div className="hidden min-w-0 sm:block">
                  <p className={`text-sm font-semibold ${isActive || isDone ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>{item.label}</p>
                  <p className="text-[11px] text-slate-500">{item.hint}</p>
                </div>
                {index < STEPS.length - 1 && <span className={`h-px flex-1 ${isDone ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-800'}`} />}
              </li>
            );
          })}
        </ol>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          {optionsQuery.isError ? (
            <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              Could not load registration options. {getErrorMessage(optionsQuery.error)}
            </p>
          ) : optionsQuery.isLoading ? (
            <p className="flex items-center gap-2 p-4 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading options…</p>
          ) : step === 0 ? (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-semibold text-slate-950 dark:text-white">Election type</h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Every election below belongs to {stateName}.</p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(options?.election_types ?? []).map((type) => {
                  const isSelected = String(type.id) === typeId;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => selectType(type.id)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/40'
                          : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-blue-800 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                        <Vote size={16} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{type.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {type.awaiting_data ? 'Awaiting reference data' : geographyLabel(type.geography)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedType && (
                <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white">Location</h2>
                  {selectedType.awaiting_data ? (
                    <p className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                      Reference data for this election is still being prepared. Please choose another election type for now.
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      {needsLga && (
                        <label className={labelClass}>
                          Local Government Area
                          <select className={fieldClass} value={lgaId} onChange={(event) => { setLgaId(event.target.value); setWardId(''); }} required>
                            <option value="">Select LGA</option>
                            {(options?.lgas ?? []).map((lga) => <option key={lga.id} value={lga.id}>{lga.name}</option>)}
                          </select>
                        </label>
                      )}
                      {needsWard && (
                        <label className={labelClass}>
                          Ward
                          <select className={fieldClass} value={wardId} onChange={(event) => setWardId(event.target.value)} required disabled={!lgaId}>
                            <option value="">{lgaId ? 'Select ward' : 'Select an LGA first'}</option>
                            {wardOptions.map((ward) => <option key={ward.id} value={ward.id}>{ward.name}</option>)}
                          </select>
                        </label>
                      )}
                      {needsConstituency && (
                        <label className={`${labelClass} sm:col-span-2`}>
                          Constituency
                          <select className={fieldClass} value={constituencyId} onChange={(event) => setConstituencyId(event.target.value)} required>
                            <option value="">Select constituency</option>
                            {constituencyOptions.map((constituency) => <option key={constituency.id} value={constituency.id}>{constituency.name}</option>)}
                          </select>
                        </label>
                      )}
                      {geography === 'none' && (
                        <p className="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          This election covers the whole of {stateName} — no further location to pick.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : step === 1 ? (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-semibold text-slate-950 dark:text-white">Election details</h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Give this election a clear, recognisable name.</p>
              </div>
              <label className={labelClass}>
                Election title
                <input
                  className={fieldClass}
                  value={title}
                  maxLength={255}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={`e.g. ${stateName} ${selectedType?.name ?? 'Election'}`}
                  required
                  autoFocus
                />
              </label>
              <dl className="grid gap-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-950/50 sm:grid-cols-2">
                <div><dt className="text-slate-500">Election</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{selectedType?.name ?? '—'}</dd></div>
                <div><dt className="text-slate-500">Location</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{locationSummary}</dd></div>
                <div><dt className="text-slate-500">State</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{stateName}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-semibold text-slate-950 dark:text-white">Schedule</h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Set the polling window. Accreditation, if used, must be at or before polling starts.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Polling starts
                  <input className={fieldClass} type="datetime-local" value={startsAt} onChange={(event) => { setNowMs(Date.now()); setStartsAt(event.target.value); }} required />
                </label>
                <label className={labelClass}>
                  Polling ends
                  <input className={fieldClass} type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Accreditation starts <span className="font-normal text-slate-500">(optional)</span>
                  <input className={fieldClass} type="datetime-local" value={accreditationStartsAt} onChange={(event) => setAccreditationStartsAt(event.target.value)} />
                </label>
              </div>
              <dl className="grid gap-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-950/50 sm:grid-cols-2">
                <div><dt className="text-slate-500">Election</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{title || '—'}</dd></div>
                <div><dt className="text-slate-500">Location</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">{locationSummary}</dd></div>
              </dl>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-5 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {error}
            </p>
          )}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setError(''); setStep((value) => Math.max(0, value - 1)); }}
              disabled={step === 0 || registerMutation.isPending}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back
            </button>

            {step < 2 ? (
              <button
                type="button"
                onClick={() => { setError(''); setStep((value) => value + 1); }}
                disabled={step === 0 ? !step1Ready : !step2Ready}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Continue <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => registerMutation.mutate()}
                disabled={!step3Ready || registerMutation.isPending}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {registerMutation.isPending ? <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
                {registerMutation.isPending ? 'Registering…' : 'Register election'}
              </button>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};

function geographyLabel(geography: string): string {
  switch (geography) {
    case 'constituency': return 'Constituency based';
    case 'lga': return 'LGA based';
    case 'ward': return 'LGA & ward based';
    default: return 'State-wide';
  }
}

export default ElectionCreationWizard;
