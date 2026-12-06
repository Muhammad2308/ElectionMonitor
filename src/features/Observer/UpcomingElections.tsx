import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { observerAPI, type UpcomingElection } from './api';

const daysUntil = (iso: string) => {
  const ms = new Date(iso.replace(' ', 'T')).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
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
  const days = daysUntil(election.starts_at);
  const electionDate = new Date(election.starts_at.replace(' ', 'T'));

  return (
    <section className="relative overflow-hidden rounded-2xl border border-blue-500/40 bg-gradient-to-br from-indigo-600 via-blue-700 to-sky-700 p-5 sm:p-6 text-white shadow-xl shadow-blue-950/50 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-100">
          <CalendarDays size={13} aria-hidden="true" /> Next Election
        </span>
        <span className="rounded-full bg-slate-950/35 px-3 py-1 text-xs font-bold text-white border border-white/15">
          {days} {days === 1 ? 'day' : 'days'} to go
        </span>
      </div>

      <div>
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
          {electionDate.toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric' })}
        </h2>
        <p className="text-sm text-sky-100/90 mt-0.5">
          {electionDate.toLocaleDateString('en', { weekday: 'long' })} ·{' '}
          {electionDate.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })} WAT
        </p>
      </div>

      <div className="flex items-end justify-between gap-3 pt-3 border-t border-white/15">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-white truncate">{election.title}</h3>
          <p className="text-xs text-sky-100/80 mt-0.5">
            {election.state_name ? `${election.state_name} State Election` : 'National Election'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => document.getElementById('upcoming-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs font-bold text-white transition-colors"
        >
          Schedule <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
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
    <section aria-labelledby="upcoming-heading" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-sky-400">Calendar</p>
          <h2 id="upcoming-heading" className="text-lg font-bold text-white mt-0.5">Upcoming Elections</h2>
        </div>
        <span className="text-xs font-mono text-slate-400">{elections.length} scheduled</span>
      </div>

      {query.isLoading && <p className="text-sm text-slate-400 py-4">Loading elections…</p>}
      {!query.isLoading && elections.length === 0 && (
        <p className="text-sm text-slate-400 py-4">
          No upcoming elections are scheduled for your state yet.
        </p>
      )}

      <ol className="space-y-2.5">
        {elections.map((e) => {
          const dt = new Date(e.starts_at.replace(' ', 'T'));
          return (
            <li
              key={e.id}
              className="flex items-center gap-3.5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 hover:border-slate-700 transition-colors"
            >
              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900 text-center">
                <span className="text-[10px] font-bold uppercase text-sky-400 leading-none">
                  {dt.toLocaleString('en', { month: 'short' })}
                </span>
                <strong className="text-base font-black text-white leading-tight mt-0.5">
                  {dt.getDate().toString().padStart(2, '0')}
                </strong>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{e.title}</p>
                <span className="text-xs text-slate-400 block mt-0.5">
                  {typeLabel[e.election_type] ?? e.election_type}
                  {e.state_name ? ` · ${e.state_name}` : ' · National'}
                </span>
              </div>

              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider border ${
                  e.status === 'active'
                    ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    : e.status === 'postponed'
                    ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                {e.status === 'active' ? 'Active' : e.status === 'postponed' ? 'Postponed' : 'Upcoming'}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
