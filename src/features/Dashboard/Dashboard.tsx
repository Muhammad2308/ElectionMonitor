import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Crosshair,
  Lock,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db, type QueuedAction } from '../../storage/db';
import api from '../../api';
import { useAuthStore } from '../../store/useAuthStore';
import { useSyncStore } from '../../store/useSyncStore';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { observerAPI } from '../Observer/api';
import { ElectionsOverview, NextElectionCard, UpcomingElections } from '../Observer/UpcomingElections';
import { InboxPanel } from '../Observer/InboxPanel';

type ActionTone = 'indigo' | 'rose' | 'emerald' | 'blue';

const toneClasses: Record<ActionTone, string> = {
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
};

interface FieldActionProps {
  icon: React.ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
  disabled?: boolean;
  tone: ActionTone;
}

const FieldAction: React.FC<FieldActionProps> = ({ icon, title, hint, onClick, disabled, tone }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="flex min-h-[76px] w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition-all hover:border-slate-300 hover:shadow disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
  >
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClasses[tone]}`}>
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-slate-900 dark:text-white">{title}</span>
      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
    </span>
    {disabled ? (
      <Lock size={16} className="shrink-0 text-slate-400 dark:text-slate-600" aria-hidden="true" />
    ) : (
      <ChevronRight size={18} className="shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
    )}
  </button>
);

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ACTION_LABELS: Record<string, string> = {
  CREATE_INCIDENT: 'Incidents',
  UPLOAD_MEDIA: 'Evidence uploads',
  CHECK_IN: 'Check-ins',
  LOCATION_UPDATE: 'Location updates',
  POLLING_UNIT_SUBMISSION: 'PU verifications',
  ELECTION_RESULT_SUBMISSION: 'Result submissions',
};

const ACTION_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'];

interface TrendPoint {
  label: string;
  count: number;
}

/** Buckets queued field actions into the trailing seven calendar days. */
const buildTrend = (actions: QueuedAction[]): TrendPoint[] => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() - (6 - index));
    const next = new Date(day);
    next.setDate(day.getDate() + 1);

    return {
      label: DAY_LABELS[day.getDay()],
      count: actions.filter((action) => {
        const when = new Date(action.created_at).getTime();
        return when >= day.getTime() && when < next.getTime();
      }).length,
    };
  });
};

const FieldStatsCard: React.FC<{ actions: QueuedAction[] }> = ({ actions }) => {
  const trend = buildTrend(actions);
  const weeklyTotal = trend.reduce((sum, point) => sum + point.count, 0);

  const byType = Object.entries(
    actions.reduce<Record<string, number>>((acc, action) => {
      acc[action.type] = (acc[action.type] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([type, value], index) => ({
      type,
      label: ACTION_LABELS[type] ?? type.replaceAll('_', ' ').toLowerCase(),
      value,
      color: ACTION_COLORS[index % ACTION_COLORS.length],
    }));

  return (
    <section
      aria-labelledby="stats-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Insights</p>
          <h2 id="stats-heading" className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">Field activity</h2>
        </div>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {weeklyTotal} this week
        </span>
      </div>

      {actions.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          No field activity yet. Reports, check-ins and submissions will chart here.
        </p>
      ) : (
        <>
          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Submissions · last 7 days</p>
            <div className="mt-2 h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip cursor={{ fill: 'rgba(37, 99, 235, 0.08)' }} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="count" name="Submissions" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">By type</p>
            <div className="mt-2 flex items-center gap-4">
              <div className="h-32 w-32 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byType} dataKey="value" nameKey="label" innerRadius={34} outerRadius={56} paddingAngle={2} stroke="none">
                      {byType.map((entry) => (
                        <Cell key={entry.type} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="min-w-0 flex-1 space-y-1.5">
                {byType.map((entry) => (
                  <li key={entry.type} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" />
                    <span className="truncate text-slate-600 dark:text-slate-300">{entry.label}</span>
                    <span className="ml-auto font-bold tabular-nums text-slate-900 dark:text-white">{entry.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { isOnline, pendingCount, failedCount, lastSyncTime, isSyncing } = useSyncStore();
  const { assignments, isLoading, isOfflineCopy, refresh } = useMyAssignment();
  const [stats, setStats] = useState({ filed: 0, synced: 0 });

  // Local field-activity history (kept after sync), used by the stats charts.
  const queuedActions = useLiveQuery(() => db.queued_actions.toArray(), [], [] as QueuedAction[]);

  // Assignments the State Admin has created that still need this observer's
  // accept/decline response.
  const pendingAssignments = assignments.filter((item) => item.status === 'pending_confirmation');
  const respondToAssignment = useMutation({
    mutationFn: (vars: { id: number; response: 'accept' | 'decline' }) =>
      api.post(`/assignments/${vars.id}/respond`, { response: vars.response }),
    onSuccess: () => { void refresh(); },
  });

  useEffect(() => {
    const load = async () =>
      setStats({
        filed: await db.incidents.count(),
        synced: await db.incidents.where('sync_status').equals('synced').count(),
      });
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const elections = useQuery({
    queryKey: ['observer', 'elections'],
    queryFn: () => observerAPI.upcomingElections(),
    staleTime: 5 * 60_000,
  });

  // Feature the most recently assigned polling unit on this card.
  const pollingUnit = assignments[0]?.polling_unit;
  const hasCoordinate = pollingUnit?.latitude != null && pollingUnit?.longitude != null;
  const nextElection = elections.data?.data?.[0];
  const firstName = user?.name?.split(' ')[0] ?? 'Observer';

  const ward = pollingUnit?.ward;
  const lga = ward?.lga;
  const wardLine = [ward?.name, lga?.name ? `${lga.name} LGA` : null].filter(Boolean).join(', ');
  const lastSyncedLabel = lastSyncTime
    ? `${new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} WAT`
    : null;

  return (
    <ObserverLayout
      title="Overview"
      subtitle="FIELD OPERATIONS"
      onRefresh={() => void refresh()}
      isRefreshing={isLoading}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 lg:max-w-none">
        {/* Greeting */}
        <section>
          <h1 className="text-[1.75rem] font-black leading-tight tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Good day, {firstName}.
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your field data saves locally and syncs automatically.
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
            <RefreshCw size={12} aria-hidden="true" />
            {lastSyncedLabel ? `Last synced ${lastSyncedLabel}` : 'Waiting for first sync'}
          </p>
        </section>

        {/* Assignments awaiting acceptance */}
        {pendingAssignments.length > 0 && (
          <section
            aria-labelledby="pending-assignments-heading"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/10"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                <AlertTriangle size={17} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300">Action needed</p>
                <h2 id="pending-assignments-heading" className="text-base font-black text-slate-900 dark:text-white">
                  {pendingAssignments.length} assignment{pendingAssignments.length === 1 ? '' : 's'} awaiting your response
                </h2>
              </div>
            </div>

            <ul className="mt-3 space-y-2.5">
              {pendingAssignments.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-amber-200 bg-white p-3.5 dark:border-amber-500/30 dark:bg-slate-900"
                >
                  <p className="font-bold text-slate-900 dark:text-white">{item.polling_unit.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {item.polling_unit.pu_code} · {item.election_schedule?.title ?? item.election_schedule?.election?.name ?? 'Assigned election'}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={respondToAssignment.isPending}
                      onClick={() => respondToAssignment.mutate({ id: item.id, response: 'accept' })}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check size={15} aria-hidden="true" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={respondToAssignment.isPending}
                      onClick={() => respondToAssignment.mutate({ id: item.id, response: 'decline' })}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <X size={15} aria-hidden="true" /> Decline
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {respondToAssignment.isError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                Your response could not be saved. Check your connection and try again.
              </p>
            )}

            <button
              type="button"
              onClick={() => navigate('/assignment')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-700 underline-offset-2 hover:underline dark:text-amber-300"
            >
              Open assignment details <ChevronRight size={13} aria-hidden="true" />
            </button>
          </section>
        )}

        {/* Next election hero */}
        {nextElection ? (
          <NextElectionCard election={nextElection} />
        ) : (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Next election</p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {elections.isLoading ? 'Loading election schedule…' : 'No upcoming election is scheduled yet.'}
            </p>
          </section>
        )}

        {/* Your polling unit */}
        <section
          aria-labelledby="assignment-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <p id="assignment-heading" className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Your polling unit
          </p>

          {isLoading ? (
            <div className="mt-4 h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          ) : pollingUnit ? (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {hasCoordinate ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                    <AlertTriangle size={12} aria-hidden="true" /> Needs verification
                  </span>
                )}
                {isOfflineCopy && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Offline copy
                  </span>
                )}
              </div>

              <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">{pollingUnit.name}</h2>
              <p className="mt-1 font-mono text-sm text-slate-500 dark:text-slate-400">
                {pollingUnit.pu_code}
                {lga?.name ? ` · ${lga.name}` : ''}
              </p>
              {wardLine && <p className="text-sm text-slate-500 dark:text-slate-400">{wardLine}</p>}

              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => navigate(hasCoordinate ? '/checkin' : `/register-polling-unit?pu=${pollingUnit.id}`)}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white transition-colors hover:bg-blue-700"
                >
                  <Crosshair size={16} aria-hidden="true" />
                  {hasCoordinate ? 'Check in now' : 'Verify location'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/assignment')}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Brief
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                Awaiting assignment
              </span>
              <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">Assignment pending</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Your admin will notify you when a polling unit has been assigned.
              </p>
              <button
                type="button"
                onClick={() => navigate('/assignment')}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
              >
                View assignment
              </button>
            </>
          )}
        </section>

        {/* Field actions */}
        <section aria-labelledby="actions-heading" className="space-y-3">
          <h2 id="actions-heading" className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Field actions
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldAction
              tone="emerald"
              icon={<Crosshair size={20} aria-hidden="true" />}
              title="Check-In & Field Session"
              hint={hasCoordinate ? 'Check in, monitor, and report' : 'Verify location to unlock field actions'}
              onClick={() => navigate('/checkin')}
            />
            <FieldAction
              tone="blue"
              icon={<Crosshair size={20} aria-hidden="true" />}
              title="Verify PU"
              hint="GPS & photo proof"
              onClick={() => navigate('/register-polling-unit')}
            />
          </div>
        </section>

        {/* Sync activity + upcoming elections */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section
            aria-labelledby="sync-heading"
            className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Status</p>
                <h2 id="sync-heading" className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">Sync activity</h2>
              </div>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {isSyncing ? 'Syncing now' : isOnline ? 'Ready to sync' : 'Waiting for network'}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-200 py-3 text-center dark:divide-slate-800 dark:border-slate-800">
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Queued</dt>
                <dd className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{pendingCount}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Synced</dt>
                <dd className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{stats.synced}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Attention</dt>
                <dd className={`mt-1 text-2xl font-black ${failedCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                  {failedCount}
                </dd>
              </div>
            </dl>

            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
              <Upload size={12} aria-hidden="true" /> Your offline data is encrypted on this device.
            </p>
          </section>

          <UpcomingElections />
        </div>

        {/* Elections overview: live, upcoming and recently completed polls */}
        <ElectionsOverview />

        {/* Stats charts: field-activity trend and breakdown */}
        <FieldStatsCard actions={queuedActions ?? []} />

        <InboxPanel />
      </div>
    </ObserverLayout>
  );
};
