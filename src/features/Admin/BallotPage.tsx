import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, Loader2, Save, Vote } from 'lucide-react';
import api from '../../api';
import AdminLayout from '../../components/Layout/AdminLayout';
import { Alert, Button } from '../../components/UI';
import { electionBallotAPI, type Party } from '../Results/api';

interface ElectionScheduleOption {
  id: number;
  title: string;
  starts_at: string;
  election_name: string;
  election_type: string;
  scope: 'national' | 'state';
  state_name: string | null;
}

interface ApiList<T> {
  data: T[];
}

const formatScheduleLabel = (schedule: ElectionScheduleOption): string => {
  const state = schedule.state_name ? ` · ${schedule.state_name}` : '';
  return `${schedule.title} (${schedule.election_name} · ${schedule.election_type})${state}`;
};

interface BallotEditorProps {
  scheduleId: number;
  parties: Party[];
  initialIds: number[];
}

/**
 * Checkbox editor for a single schedule's ballot. Remounted (via `key`) whenever
 * the selected schedule changes, so its state initialises from the loaded ballot.
 */
const BallotEditor: React.FC<BallotEditorProps> = ({ scheduleId, parties, initialIds }) => {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<number[]>(initialIds);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggle = (partyId: number) => {
    setFeedback(null);
    setSelectedIds((current) =>
      current.includes(partyId) ? current.filter((id) => id !== partyId) : [...current, partyId],
    );
  };

  const save = useMutation({
    mutationFn: () => electionBallotAPI.update(scheduleId, selectedIds),
    onSuccess: (response) => {
      setError(null);
      setFeedback(
        selectedIds.length === 0
          ? 'Ballot cleared — capture will fall back to all active parties.'
          : `Ballot saved with ${response.data.party_ids.length} party/parties.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['super-admin', 'ballot', scheduleId] });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Could not save the ballot. Please try again.'),
  });

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Parties on this ballot
        </h2>
        <span className="font-mono text-[11px] text-slate-500">{selectedIds.length} selected</span>
      </div>

      {parties.length === 0 ? (
        <p className="text-sm text-slate-500">No parties are configured on the platform yet.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {parties.map((party) => {
            const checked = selectedSet.has(party.id);
            return (
              <li key={party.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    checked
                      ? 'border-blue-300 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    checked={checked}
                    onChange={() => toggle(party.id)}
                  />
                  <span className="flex h-7 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-mono text-[11px] font-bold text-blue-600 dark:bg-slate-800 dark:text-blue-400">
                    {party.short_code}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-700 dark:text-slate-200">{party.name}</span>
                  {!party.is_active && <span className="text-[10px] uppercase text-slate-400">Inactive</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {error && <Alert variant="error" title="Save failed">{error}</Alert>}
      {feedback && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 size={14} /> {feedback}
        </p>
      )}

      <div className="flex justify-end">
        <Button
          type="button"
          variant="primary"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          isLoading={save.isPending}
          className="min-w-40"
        >
          <Save size={15} /> Save ballot
        </Button>
      </div>
    </section>
  );
};

export const BallotPage: React.FC = () => {
  const [scheduleId, setScheduleId] = useState<number | null>(null);

  const schedules = useQuery({
    queryKey: ['super-admin', 'election-schedules'],
    queryFn: () => api.get<ApiList<ElectionScheduleOption>>('/elections/schedules'),
  });

  const scheduleOptions = schedules.data?.data ?? [];
  // Fall back to the first schedule rather than syncing it into state via an effect.
  const effectiveScheduleId = scheduleId ?? scheduleOptions[0]?.id ?? null;

  const parties = useQuery({
    queryKey: ['super-admin', 'parties'],
    queryFn: () => electionBallotAPI.parties(),
  });

  const partyList: Party[] = parties.data?.data ?? [];

  const ballot = useQuery({
    queryKey: ['super-admin', 'ballot', effectiveScheduleId],
    queryFn: () => electionBallotAPI.show(effectiveScheduleId!),
    enabled: effectiveScheduleId !== null,
  });

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <Vote size={20} className="text-blue-500" /> Election Ballots
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Choose which parties contest each election schedule. Observers can only enter results for parties on the
            ballot. Leave a schedule without selections to allow every active party.
          </p>
        </header>

        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
          <label htmlFor="ballot-schedule" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <CalendarDays size={14} /> Election schedule
          </label>
          {schedules.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Loading schedules…
            </div>
          ) : scheduleOptions.length === 0 ? (
            <Alert variant="warning" title="No schedules yet">
              Create an election schedule before curating a ballot.
            </Alert>
          ) : (
            <select
              id="ballot-schedule"
              value={effectiveScheduleId ?? ''}
              onChange={(e) => setScheduleId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
            >
              {scheduleOptions.map((schedule) => (
                <option key={schedule.id} value={schedule.id}>
                  {formatScheduleLabel(schedule)}
                </option>
              ))}
            </select>
          )}
        </section>

        {effectiveScheduleId !== null && ballot.isLoading && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> Loading the current ballot…
          </div>
        )}

        {effectiveScheduleId !== null && !ballot.isLoading && (
          <BallotEditor
            key={effectiveScheduleId}
            scheduleId={effectiveScheduleId}
            parties={partyList}
            initialIds={ballot.data?.data.party_ids ?? []}
          />
        )}
      </div>
    </AdminLayout>
  );
};

export default BallotPage;
