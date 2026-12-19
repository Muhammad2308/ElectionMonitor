import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import axios from 'axios';
import {
  Camera,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Layers,
  Maximize2,
  ScrollText,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { Alert, Badge, Button, ImageLightbox } from '../../components/UI';
import { formatDateTime } from '../../utils/formatting';
import { db, type ObserverAssignment, type QueuedAction } from '../../storage/db';
import { syncManager } from '../../api/SyncManager';
import { useSyncStore } from '../../store/useSyncStore';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { compressImage } from '../../utils/imageCompression';
import { electionResultsAPI, type ElectionResult } from './api';

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

interface PendingPhoto {
  file: File;
  previewUrl: string;
}

const statusVariant: Record<string, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
};

interface ApiErrorData {
  errors?: Record<string, string[]>;
  message?: string;
}

const extractError = (err: unknown): string => {
  const data = axios.isAxiosError<ApiErrorData>(err) ? err.response?.data : undefined;
  if (data?.errors) {
    const first = Object.values(data.errors)[0];
    if (first?.[0]) return first[0];
  }
  return data?.message ?? (err instanceof Error ? err.message : 'Submission failed. Check your connection and try again.');
};

const parseCount = (raw: string): number | null => {
  if (raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : null;
};

const isScheduleWindowActive = (
  schedule: { status?: string | null; ends_at?: string | null; starts_at?: string | null } | null | undefined,
): boolean => {
  if (!schedule) return true;
  if (schedule.status && schedule.status !== 'scheduled' && schedule.status !== 'active') {
    return false;
  }
  const cutoff = schedule.ends_at ?? schedule.starts_at;
  if (!cutoff) return true;
  const parsed = new Date(cutoff).getTime();
  return Number.isNaN(parsed) || parsed >= Date.now();
};

export const SubmitResult: React.FC = () => {
  const queryClient = useQueryClient();
  const { assignment, assignments, selectAssignment, isLoading: assignmentLoading, isOfflineCopy, refresh } = useMyAssignment();
  const isOnline = useSyncStore((s) => s.isOnline);

  const [lastSubmitted, setLastSubmitted] = useState<ElectionResult | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; label: string } | null>(null);

  // EC08 summary totals (strings so inputs stay controlled while typing).
  const [accredited, setAccredited] = useState('');
  const [validVotes, setValidVotes] = useState('');
  const [rejected, setRejected] = useState('');
  const [cast, setCast] = useState('');
  // Party vote entries keyed by party id.
  const [partyVotes, setPartyVotes] = useState<Record<number, string>>({});

  const queuedResults = useLiveQuery(
    () => db.queued_actions.filter((action) => action.type === 'ELECTION_RESULT_SUBMISSION').toArray(),
    [],
  ) ?? [];

  const photosRef = useRef<PendingPhoto[]>([]);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  const mine = useQuery({
    queryKey: ['election-results', 'mine'],
    queryFn: () => electionResultsAPI.mine(),
  });

  const eligibleAssignments = useMemo(
    () => assignments.filter((item) => item.status === 'accepted' && isScheduleWindowActive(item.election_schedule)),
    [assignments],
  );

  const activeAssignment: ObserverAssignment | null = useMemo(() => {
    if (assignment && eligibleAssignments.some((item) => item.id === assignment.id)) {
      return assignment;
    }
    return eligibleAssignments[0] ?? null;
  }, [assignment, eligibleAssignments]);

  const ballot = useQuery({
    queryKey: ['election-results', 'ballot', activeAssignment?.id ?? null],
    queryFn: () => electionResultsAPI.ballot(activeAssignment!.id),
    enabled: Boolean(activeAssignment),
  });

  const ballotParties = useMemo(() => ballot.data?.data.parties ?? [], [ballot.data]);

  const resetCapturedFigures = () => {
    setPartyVotes({});
    setAccredited('');
    setValidVotes('');
    setRejected('');
    setCast('');
    setFormError(null);
  };

  const clearPhotos = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
  };

  const addPhotos = async (files: File[] | null) => {
    if (!files) return;
    setPhotoError(null);
    const accepted: PendingPhoto[] = [];
    for (const file of files) {
      if (!PHOTO_TYPES.includes(file.type) && !file.type.startsWith('image/')) {
        setPhotoError('Photos must be JPEG, PNG, JPG or WebP.');
        continue;
      }
      if (file.size > MAX_SOURCE_BYTES) {
        setPhotoError('Each photo must be 30 MB or smaller.');
        continue;
      }
      // Downscale on the device so full-resolution camera photos still fit the server upload limits.
      const photo = await compressImage(file);
      if (photo.size > MAX_PHOTO_BYTES) {
        setPhotoError('Each photo must be 10 MB or smaller.');
        continue;
      }
      accepted.push({ file: photo, previewUrl: URL.createObjectURL(photo) });
    }
    const room = MAX_PHOTOS - photos.length;
    if (accepted.length > room) {
      setPhotoError(`You can attach up to ${MAX_PHOTOS} photos.`);
      accepted.slice(room).forEach((p) => URL.revokeObjectURL(p.previewUrl));
    }
    setPhotos((current) => [...current, ...accepted.slice(0, Math.max(room, 0))]);
  };

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].previewUrl);
      return current.filter((_, i) => i !== index);
    });
  };

  useEffect(() => {
    const onSynced = (event: Event) => {
      if ((event as CustomEvent<{ type?: string }>).detail?.type === 'ELECTION_RESULT_SUBMISSION') {
        queryClient.invalidateQueries({ queryKey: ['election-results', 'mine'] });
      }
    };
    window.addEventListener('sync:action-complete', onSynced);
    return () => window.removeEventListener('sync:action-complete', onSynced);
  }, [queryClient]);

  const accreditedValue = parseCount(accredited);
  const validValue = parseCount(validVotes);
  const rejectedValue = parseCount(rejected);
  const castValue = parseCount(cast);

  const partySum = useMemo(
    () => ballotParties.reduce((total, party) => total + (parseCount(partyVotes[party.id] ?? '') ?? 0), 0),
    [ballotParties, partyVotes],
  );

  const totalsComplete =
    accreditedValue !== null && validValue !== null && rejectedValue !== null && castValue !== null;
  const allPartiesEntered = ballotParties.length > 0 && ballotParties.every((p) => parseCount(partyVotes[p.id] ?? '') !== null);

  const totalsError = useMemo(() => {
    if (!totalsComplete) return null;
    if (castValue !== validValue! + rejectedValue!) {
      return 'Total votes cast must equal total valid votes plus rejected ballots.';
    }
    if (castValue! > accreditedValue!) {
      return 'Total votes cast cannot exceed the accredited voters.';
    }
    return null;
  }, [totalsComplete, accreditedValue, validValue, rejectedValue, castValue]);

  const partySumError = useMemo(() => {
    if (!allPartiesEntered || validValue === null) return null;
    if (partySum !== validValue) {
      return `Party votes add up to ${partySum.toLocaleString()} but total valid votes is ${validValue.toLocaleString()}.`;
    }
    return null;
  }, [allPartiesEntered, partySum, validValue]);

  const canSubmit =
    Boolean(activeAssignment) &&
    photos.length > 0 &&
    ballotParties.length > 0 &&
    totalsComplete &&
    allPartiesEntered &&
    !totalsError &&
    !partySumError;

  const buildPartyVotes = () =>
    ballotParties.map((party) => ({ party_id: party.id, votes: parseCount(partyVotes[party.id] ?? '') ?? 0 }));

  const submit = useMutation({
    mutationFn: async (submission: { payload: Record<string, unknown>; form: FormData }) => {
      if (!navigator.onLine || !isOnline) {
        await syncManager.queueAction('ELECTION_RESULT_SUBMISSION', submission.payload, 10);
        return { queued: true as const };
      }
      try {
        const response = await electionResultsAPI.submit(submission.form);
        return { queued: false as const, data: response.data };
      } catch (error) {
        if (axios.isAxiosError(error) && !error.response) {
          await syncManager.queueAction('ELECTION_RESULT_SUBMISSION', submission.payload, 10);
          return { queued: true as const };
        }
        throw error;
      }
    },
    onSuccess: (res) => {
      if (res.queued) {
        setQueuedMessage('Saved on this device. It will sync when your connection is available.');
        setLastSubmitted(null);
      } else {
        setLastSubmitted(res.data);
        setQueuedMessage(null);
      }
      setFormError(null);
      clearPhotos();
      resetCapturedFigures();
      queryClient.invalidateQueries({ queryKey: ['election-results', 'mine'] });
    },
    onError: (err) => setFormError(extractError(err)),
  });

  const handleSubmit = () => {
    if (!activeAssignment || !canSubmit) return;
    setFormError(null);

    const partyVoteRows = buildPartyVotes();
    const payload: Record<string, unknown> = {
      assignment_id: String(activeAssignment.id),
      captured_at: new Date().toISOString(),
      accredited_voters: String(accreditedValue),
      total_valid_votes: String(validValue),
      rejected_ballots: String(rejectedValue),
      total_votes_cast: String(castValue),
      party_votes: partyVoteRows,
      photos: photos.map(({ file }) => file),
    };

    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (key === 'photos' && Array.isArray(value)) {
        value.forEach((photo) => form.append('photos[]', photo as Blob, (photo as File).name));
      } else if (key === 'party_votes' && Array.isArray(value)) {
        value.forEach((row, index) => {
          form.append(`party_votes[${index}][party_id]`, String(row.party_id));
          form.append(`party_votes[${index}][votes]`, String(row.votes));
        });
      } else form.append(key, String(value));
    });
    submit.mutate({ payload, form });
  };

  const electionLabel =
    activeAssignment?.election_schedule?.title ||
    activeAssignment?.election_schedule?.election?.name ||
    'Assigned election';

  const showValidation = totalsComplete && allPartiesEntered;

  return (
    <ObserverLayout
      title="Submit Polling Unit Result"
      subtitle="EC08 SUMMARY SHEET"
      backTo="/dashboard"
      onRefresh={() => {
        void refresh();
        void queryClient.invalidateQueries({ queryKey: ['election-results', 'mine'] });
      }}
      isRefreshing={assignmentLoading || mine.isFetching}
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        {queuedMessage && <Alert variant="success" title="Saved offline">{queuedMessage}</Alert>}
        {lastSubmitted && (
          <Alert variant="success" title="EC08 result submitted!">
            <div className="flex flex-col gap-1 text-xs">
              <p>
                Result for {lastSubmitted.polling_unit?.name ?? 'your assigned polling unit'} uploaded successfully.
              </p>
              <p className="font-medium text-emerald-400">
                Your state administrator will compare your figures with the EC08 photo and verify the result.
              </p>
            </div>
          </Alert>
        )}

        {assignmentLoading && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-300">
            Checking your polling unit assignments…
          </section>
        )}

        {!assignmentLoading && !activeAssignment && (
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-sm">
            <Alert variant="error" title="No active polling-unit assignment">
              You must be assigned to a polling unit for an active election, and have accepted the assignment, before you
              can upload its EC08 result.
            </Alert>
          </section>
        )}

        {!assignmentLoading && activeAssignment && (
          <>
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-400">1</span>
                  Assigned Polling Unit
                </h2>
                <span className="text-[11px] text-slate-500">Step 1 of 4</span>
              </div>

              {eligibleAssignments.length > 1 && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="result-pu-switcher" className="text-xs font-semibold text-slate-300">
                    Choose one of your active assignments
                  </label>
                  <select
                    id="result-pu-switcher"
                    value={activeAssignment.id}
                    onChange={(e) => {
                      selectAssignment(Number(e.target.value));
                      clearPhotos();
                      resetCapturedFigures();
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    {eligibleAssignments.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.polling_unit.pu_code} · {item.polling_unit.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-2 rounded-xl border border-blue-500/30 bg-blue-950/20 p-4">
                <p className="text-sm font-semibold text-white">{activeAssignment.polling_unit.name}</p>
                <p className="font-mono text-xs text-blue-300">
                  {activeAssignment.polling_unit.pu_code}
                  {activeAssignment.polling_unit.ward?.name && ` · Ward: ${activeAssignment.polling_unit.ward.name}`}
                  {activeAssignment.polling_unit.ward?.lga?.name && ` · LGA: ${activeAssignment.polling_unit.ward.lga.name}`}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-blue-500/20 pt-2 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-blue-400" />
                    {electionLabel}
                  </span>
                  <span className="text-slate-400">
                    Election date: {formatDateTime(activeAssignment.election_date)}
                    {isOfflineCopy ? ' · Offline assignment copy' : ''}
                  </span>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-400">2</span>
                  EC08 Summary Totals
                </h2>
                <span className="text-[11px] text-slate-500">Step 2 of 4</span>
              </div>

              <p className="text-xs text-slate-400">
                Copy the summary totals from the top of the EC08 form exactly as recorded by the presiding officer.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="total-accredited" className="text-xs font-semibold text-slate-300">Total accredited voters</label>
                  <input
                    id="total-accredited"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={accredited}
                    onChange={(e) => setAccredited(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="total-valid" className="text-xs font-semibold text-slate-300">Total valid votes</label>
                  <input
                    id="total-valid"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={validVotes}
                    onChange={(e) => setValidVotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="total-rejected" className="text-xs font-semibold text-slate-300">Rejected ballots</label>
                  <input
                    id="total-rejected"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={rejected}
                    onChange={(e) => setRejected(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="total-cast" className="text-xs font-semibold text-slate-300">Total votes cast</label>
                  <input
                    id="total-cast"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={cast}
                    onChange={(e) => setCast(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {totalsError && <p className="text-xs text-amber-300">{totalsError}</p>}
            </section>

            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-400">3</span>
                  Party Results
                </h2>
                <span className="text-[11px] text-slate-500">Step 3 of 4</span>
              </div>

              {ballot.isLoading && <p className="text-xs text-slate-400">Loading the parties on this ballot…</p>}

              {!ballot.isLoading && ballot.isError && (
                <Alert variant="error" title="Could not load the parties">
                  The result service did not return the party list for this election. Check your connection and try again;
                  if it persists, contact your administrator.
                </Alert>
              )}

              {!ballot.isLoading && !ballot.isError && ballotParties.length === 0 && (
                <Alert variant="warning" title="No parties configured">
                  No parties are configured for this election yet. Contact your administrator before submitting.
                </Alert>
              )}

              {ballotParties.length > 0 && (
                <>
                  <p className="text-xs text-slate-400">
                    Enter each party’s votes from the EC08 sheet. The counts must add up to the total valid votes.
                  </p>
                  <ul className="flex flex-col gap-2.5">
                    {ballotParties.map((party) => (
                      <li key={party.id} className="flex items-center gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="flex h-8 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-[11px] font-bold text-blue-300">
                            {party.short_code}
                          </span>
                          <span className="truncate text-xs text-slate-300">{party.name}</span>
                        </div>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          aria-label={`${party.short_code} votes`}
                          value={partyVotes[party.id] ?? ''}
                          onChange={(e) => setPartyVotes((current) => ({ ...current, [party.id]: e.target.value }))}
                          className="w-28 shrink-0 rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-right text-sm text-white focus:border-blue-500 focus:outline-none"
                        />
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Users size={13} /> Party total
                    </span>
                    <span className={`font-semibold ${partySumError ? 'text-amber-300' : 'text-emerald-400'}`}>
                      {partySum.toLocaleString()}
                      {validValue !== null && <span className="text-slate-500"> / {validValue.toLocaleString()}</span>}
                    </span>
                  </div>

                  {partySumError && <p className="text-xs text-amber-300">{partySumError}</p>}
                </>
              )}
            </section>

            <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600/20 text-xs font-bold text-blue-400">4</span>
                  EC08 Summary Sheet Photo
                </h2>
                <span className="text-[11px] text-slate-500">Step 4 of 4</span>
              </div>

              <p className="text-xs text-slate-400">
                Take a clear photo of the completed EC08 form. This is the evidence your state administrator compares
                against your figures. Attach 1–{MAX_PHOTOS} photos.
              </p>

              {photos.length < MAX_PHOTOS && (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-5 text-sm font-semibold text-slate-300 transition-all hover:border-blue-500/60 hover:bg-slate-900/80 sm:flex-row">
                  <div className="rounded-lg bg-blue-500/10 p-2 text-blue-400">
                    <Camera size={20} />
                  </div>
                  <div className="text-center sm:text-left">
                    <div>{photos.length === 0 ? 'Take or choose EC08 photo' : 'Add another photo'}</div>
                    <div className="text-[11px] font-normal text-slate-500">Uses your camera by default · PNG, JPG, WebP</div>
                  </div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/jpg"
                    capture="environment"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      const selected = e.target.files ? Array.from(e.target.files) : null;
                      e.target.value = '';
                      void addPhotos(selected);
                    }}
                  />
                </label>
              )}

              {photoError && <p className="text-xs text-amber-300">{photoError}</p>}

              {photos.length > 0 && (
                <ul className="grid grid-cols-3 gap-3">
                  {photos.map((p, index) => (
                    <li key={p.previewUrl} className="group relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setLightbox({ src: p.previewUrl, label: `EC08 photo ${index + 1}` })}
                        className="block w-full"
                        aria-label={`View EC08 photo ${index + 1}`}
                      >
                        <img src={p.previewUrl} alt={`EC08 ${index + 1}`} className="h-28 w-full object-cover" />
                        <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/80 p-1 text-slate-200">
                          <Maximize2 size={13} />
                        </span>
                      </button>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent opacity-80" />
                      <button
                        type="button"
                        onClick={() => removePhoto(index)}
                        className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/90 p-1.5 text-slate-300 transition-colors hover:bg-slate-900 hover:text-red-400"
                        aria-label={`Remove photo ${index + 1}`}
                      >
                        <X size={14} />
                      </button>
                      <span className="absolute bottom-1.5 left-2 text-[10px] font-semibold text-slate-300">
                        Photo {index + 1}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {photos.length === 0 && (
                <p className="flex items-center gap-1.5 text-xs text-amber-300/80">
                  <Info size={14} /> At least 1 photo of the EC08 sheet is required.
                </p>
              )}
            </section>

            {formError && <Alert variant="error" title="Submission Error">{formError}</Alert>}

            {showValidation && canSubmit && (
              <Alert variant="success" title="Ready to submit">
                All four totals, {ballotParties.length} party{ballotParties.length === 1 ? '' : 's'} and evidence are complete.
              </Alert>
            )}

            <Button
              onClick={handleSubmit}
              disabled={!canSubmit || submit.isPending}
              isLoading={submit.isPending}
              fullWidth
              size="lg"
              variant="primary"
              className="py-3.5 font-bold shadow-lg shadow-blue-600/20"
            >
              Submit EC08 Result for Verification
            </Button>
          </>
        )}

        <section className="flex flex-col gap-3 border-t border-slate-800 pt-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <ScrollText size={14} /> Your Uploaded Results
            </h2>
            <span className="font-mono text-xs text-slate-500">{(mine.data?.data ?? []).length} total</span>
          </div>

          {mine.isLoading && <p className="text-xs text-slate-400">Loading your results…</p>}

          {!mine.isLoading && (mine.data?.data ?? []).length === 0 && queuedResults.length === 0 && (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/30 p-6 text-center text-xs text-slate-500">
              No EC08 results uploaded yet.
            </div>
          )}

          <ul className="flex flex-col gap-2.5">
            {queuedResults.map((action: QueuedAction) => (
              <li key={action.id} className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Layers size={14} className="text-amber-400" /> EC08 result (assignment {String(action.payload.assignment_id)})
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Saved {formatDateTime(action.created_at)} ·{' '}
                      {Array.isArray(action.payload.photos) ? action.payload.photos.length : 0} photo(s)
                    </div>
                    {action.last_error && <div className="mt-2 text-xs text-red-300">{action.last_error}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={action.status === 'failed' || action.status === 'conflict' ? 'danger' : action.status === 'synced' ? 'success' : 'warning'}>
                      {action.status === 'synced' ? 'Synced' : action.status === 'syncing' ? 'Syncing' : action.status === 'pending' ? 'Waiting to sync' : action.status}
                    </Badge>
                    {(action.status === 'failed' || action.status === 'conflict') && (
                      <button type="button" onClick={() => void syncManager.retryAction(action.id)} className="text-xs text-blue-300 hover:text-white">
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}

            {(mine.data?.data ?? []).map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition-colors hover:border-slate-700">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{r.polling_unit?.name ?? 'Polling unit'}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono text-blue-400">{r.polling_unit?.pu_code}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock size={12} /> {formatDateTime(r.captured_at)}
                      </span>
                    </div>
                  </div>
                  <Badge variant={statusVariant[r.status] ?? 'default'}>
                    {r.status === 'pending' ? 'Pending Review' : r.status}
                  </Badge>
                </div>

                {r.status === 'verified' && r.totals.total_votes_cast !== null && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                    <CheckCircle2 size={13} /> Total votes cast verified: {r.totals.total_votes_cast.toLocaleString()}
                  </div>
                )}
                {r.status === 'rejected' && r.review_note && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-800/30 bg-red-950/30 p-2.5 text-xs text-red-300">
                    <XCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
                    <span><strong>Review Note:</strong> {r.review_note}</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {lightbox && (
        <ImageLightbox src={lightbox.src} alt={lightbox.label} caption={lightbox.label} onClose={() => setLightbox(null)} />
      )}
    </ObserverLayout>
  );
};

export default SubmitResult;
