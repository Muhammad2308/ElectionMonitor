import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Clock } from 'lucide-react';
import { observerAPI, type PastElection, type UpcomingElection } from './api';

const pad = (value: number) => String(value).padStart(2, '0');

interface CountdownValues {
  valid: boolean;
  ended: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Live one-second countdown to an election's start time. */
const useCountdown = (iso: string): CountdownValues => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const target = new Date(iso.replace(' ', 'T')).getTime();
  const valid = Number.isFinite(target);
  const diff = valid ? Math.max(0, target - now) : 0;
  const totalSeconds = Math.floor(diff / 1000);

  return {
    valid,
    ended: !valid || target <= now,
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
};

const countdownLabel = (t: CountdownValues): string => {
  if (!t.valid) return 'Date to be confirmed';
  if (t.ended) return 'Poll underway';
  if (t.days > 0) return `${t.days}d ${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`;
  return `${pad(t.hours)}:${pad(t.minutes)}:${pad(t.seconds)}`;
};

const dayCountLabel = (t: CountdownValues): string => {
  if (!t.valid) return 'Date TBC';
  if (t.ended) return 'Started';
  return `${t.days} ${t.days === 1 ? 'day' : 'days'} to go`;
};

const typeLabel: Record<string, string> = {
  presidential: 'Presidential',
  governorship: 'Governorship',
  senate: 'Senate',
  house_of_reps: 'House of Reps',
  state_assembly: 'State Assembly',
  chairmanship: 'LGA Chairmanship',
  councillor: 'Councillorship',
};

export const NextElectionCard: React.FC<{ election: UpcomingElection }> = ({ election }) => {
  const navigate = useNavigate();
  const countdown = useCountdown(election.starts_at);
  const date = new Date(election.starts_at.replace(' ', 'T'));
  const dateLabel = date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .toUpperCase();
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'long' });
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const type = typeLabel[election.election_type] ?? election.election_type;
  const scope = election.state_name ? `${type} · ${election.state_name}` : `${type} · National`;

  const segments = [
    { label: 'Days', value: countdown.days },
    { label: 'Hours', value: countdown.hours },
    { label: 'Minutes', value: countdown.minutes },
    { label: 'Seconds', value: countdown.seconds },
  ];

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-lg shadow-blue-600/20">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">Next election</p>
        <span className="rounded-full bg-white/95 px-3 py-1 font-mono text-xs font-extrabold tabular-nums text-blue-700">
          {dayCountLabel(countdown)}
        </span>
      </div>

      <p className="mt-3 text-3xl font-black leading-none tracking-tight">{dateLabel}</p>
      <p className="mt-1.5 text-sm font-medium text-blue-100">
        {weekday} · {time} WAT
      </p>

      {countdown.valid && (
        <div className="mt-4 grid grid-cols-4 gap-2" role="timer" aria-label="Time until this election starts">
          {segments.map((segment) => (
            <div key={segment.label} className="rounded-xl bg-white/10 px-2 py-2 text-center">
              <div className="font-mono text-xl font-black leading-none tabular-nums">
                {pad(segment.value)}
              </div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                {segment.label}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{election.title}</p>
          <p className="mt-0.5 text-sm text-blue-100">{scope}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/assignment')}
          className="shrink-0 rounded-lg px-1 py-1 text-sm font-bold text-white underline decoration-blue-200/70 underline-offset-4 transition-colors hover:text-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Switch
        </button>
      </div>
    </section>
  );
};

const statusPill = (status: UpcomingElection['status']) => {
  if (status === 'active') {
    return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300';
  }
  if (status === 'postponed') {
    return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300';
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300';
};

const statusLabel = (status: UpcomingElection['status']) =>
  status === 'active' ? 'Active' : status === 'postponed' ? 'Postponed' : 'Upcoming';

const ElectionRow: React.FC<{ election: UpcomingElection }> = ({ election }) => {
  const countdown = useCountdown(election.starts_at);
  const date = new Date(election.starts_at.replace(' ', 'T'));

  return (
    <li className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-500/15">
        <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-300">
          {date.toLocaleString('en', { month: 'short' })}
        </span>
        <span className="text-sm font-black leading-none text-blue-700 dark:text-blue-200">
          {String(date.getDate()).padStart(2, '0')}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{election.title}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {typeLabel[election.election_type] ?? election.election_type}
          {election.state_name ? ` · ${election.state_name}` : ' · National'}
        </p>
        <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-blue-600 dark:text-blue-300">
          <Clock size={11} aria-hidden="true" /> {countdownLabel(countdown)}
        </p>
      </div>

      <span
        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusPill(election.status)}`}
      >
        {statusLabel(election.status)}
      </span>
      <ChevronRight size={16} className="shrink-0 text-slate-400 dark:text-slate-600" aria-hidden="true" />
    </li>
  );
};

export const UpcomingElections: React.FC = () => {
  const query = useQuery({
    queryKey: ['observer', 'elections'],
    queryFn: () => observerAPI.upcomingElections(),
    staleTime: 5 * 60_000,
  });

  const elections = query.data?.data ?? [];

  return (
    <section
      aria-labelledby="upcoming-heading"
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Calendar</p>
        <h2 id="upcoming-heading" className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
          Upcoming elections
        </h2>
      </div>

      {query.isLoading && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Loading elections…</p>}

      {!query.isLoading && elections.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          No upcoming elections are scheduled for your state yet.
        </p>
      )}

      <ol className="mt-3 space-y-2">
        {elections.map((election) => (
          <ElectionRow key={election.id} election={election} />
        ))}
      </ol>
    </section>
  );
};

const tileTone: Record<'emerald' | 'amber' | 'slate', string> = {
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  amber: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  slate: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const scopeLine = (election: { election_type: string; state_name: string | null }) =>
  `${typeLabel[election.election_type] ?? election.election_type}${election.state_name ? ` · ${election.state_name}` : ' · National'}`;

const LiveElectionRow: React.FC<{ election: UpcomingElection }> = ({ election }) => {
  const starts = new Date(election.starts_at.replace(' ', 'T'));
  const opened = starts.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <li className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{election.title}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {scopeLine(election)} · opened {opened}
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-300">
        Polls open
      </span>
    </li>
  );
};

const PastElectionRow: React.FC<{ election: PastElection }> = ({ election }) => {
  const date = new Date(election.starts_at.replace(' ', 'T'));
  const cancelled = election.status === 'cancelled';

  return (
    <li className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-800">
        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
          {date.toLocaleString('en', { month: 'short' })}
        </span>
        <span className="text-sm font-black leading-none text-slate-700 dark:text-slate-200">
          {String(date.getDate()).padStart(2, '0')}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-600 dark:text-slate-300">{election.title}</p>
        <p className="truncate text-xs text-slate-400 dark:text-slate-500">{scopeLine(election)}</p>
      </div>
      <span
        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
          cancelled
            ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
            : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
        }`}
      >
        {cancelled ? 'Cancelled' : 'Completed'}
      </span>
    </li>
  );
};

/**
 * Mobile-first summary of the election landscape: counts for upcoming, live and
 * recently completed polls, plus lists of what is happening now and what has
 * finished. Sourced from /elections/upcoming and /elections/history.
 */
export const ElectionsOverview: React.FC = () => {
  const upcomingQuery = useQuery({
    queryKey: ['observer', 'elections'],
    queryFn: () => observerAPI.upcomingElections(),
    staleTime: 5 * 60_000,
  });
  const historyQuery = useQuery({
    queryKey: ['observer', 'elections', 'history'],
    queryFn: () => observerAPI.electionsHistory(),
    staleTime: 5 * 60_000,
  });

  const upcoming = upcomingQuery.data?.data ?? [];
  const live = upcoming.filter((election) => election.status === 'active');
  const scheduled = upcoming.filter((election) => election.status !== 'active');
  const past = historyQuery.data?.data ?? [];
  const isLoading = upcomingQuery.isLoading || historyQuery.isLoading;

  const tiles: { label: string; value: number; tone: keyof typeof tileTone }[] = [
    { label: 'Upcoming', value: scheduled.length, tone: 'emerald' },
    { label: 'Live now', value: live.length, tone: 'amber' },
    { label: 'Completed', value: past.length, tone: 'slate' },
  ];

  return (
    <section
      aria-labelledby="elections-overview-heading"
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Elections</p>
          <h2 id="elections-overview-heading" className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
            Elections overview
          </h2>
        </div>
        {live.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            {live.length} live
          </span>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2.5">
        {tiles.map((tile) => (
          <div key={tile.label} className={`rounded-xl border px-3 py-2.5 text-center ${tileTone[tile.tone]}`}>
            <dt className="text-[10px] font-bold uppercase tracking-wider">{tile.label}</dt>
            <dd className="mt-1 text-2xl font-black leading-none tabular-nums">{tile.value}</dd>
          </div>
        ))}
      </dl>

      {isLoading && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Loading elections…</p>}

      {!isLoading && (
        <>
          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Happening now</p>
            {live.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {live.map((election) => (
                  <LiveElectionRow key={election.id} election={election} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No election is live right now.
              </p>
            )}
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Recently completed</p>
            {past.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {past.slice(0, 5).map((election) => (
                  <PastElectionRow key={election.id} election={election} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No completed elections yet.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
};
