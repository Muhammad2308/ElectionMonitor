import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crosshair,
  LocateFixed,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { db } from '../../storage/db';
import { useAuthStore } from '../../store/useAuthStore';
import { useSyncStore } from '../../store/useSyncStore';
import { useMyAssignment } from '../Assignments/useMyAssignment';
import { ObserverLayout } from '../../components/Observer/ObserverLayout';
import { observerAPI } from '../Observer/api';
import { pollingUnitSubmissionsAPI } from '../PollingUnits/api';
import { NextElectionCard, UpcomingElections } from '../Observer/UpcomingElections';
import { InboxPanel } from '../Observer/InboxPanel';

interface ActionProps {
  icon: React.ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
  disabled?: boolean;
  accent: string;
  badge?: number;
}

const QuickActionCard: React.FC<ActionProps> = ({ icon, title, hint, onClick, disabled, accent, badge }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="group relative flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-left transition-all hover:border-slate-600 hover:bg-slate-800/70 disabled:cursor-not-allowed disabled:opacity-45"
  >
    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${accent}`}>
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-bold text-white truncate">{title}</p>
      <p className="text-xs text-slate-400 truncate mt-0.5">{hint}</p>
    </div>
    {badge !== undefined && badge > 0 && (
      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">{badge}</span>
    )}
    <ChevronRight size={16} className="text-slate-500 group-hover:text-white shrink-0 transition-colors" aria-hidden="true" />
  </button>
);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { isOnline, pendingCount, failedCount, lastSyncTime, isSyncing } = useSyncStore();
  const { assignment, isLoading, isOfflineCopy, refresh } = useMyAssignment();
  const [stats, setStats] = useState({ filed: 0, synced: 0 });

  useEffect(() => {
    const load = async () => setStats({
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

  const inbox = useQuery({
    queryKey: ['observer', 'inbox'],
    queryFn: () => observerAPI.inbox(),
    refetchInterval: 60_000,
  });

  const mySubmissions = useQuery({
    queryKey: ['polling-units', 'mine'],
    queryFn: () => pollingUnitSubmissionsAPI.mine(),
    staleTime: 30_000,
  });

  const pollingUnit = assignment?.polling_unit;
  const hasCoordinate = pollingUnit?.latitude != null && pollingUnit?.longitude != null;
  const latestSubmission = mySubmissions.data?.data?.find((s) => s.polling_unit_id === pollingUnit?.id)
    ?? mySubmissions.data?.data?.[0];
  const hasPendingSubmission = latestSubmission?.status === 'pending';
  const nextElection = elections.data?.data?.[0];
  const firstName = user?.name?.split(' ')[0] ?? 'Observer';

  const scrollToInbox = () => document.getElementById('inbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const missionSteps = [
    {
      step: '1',
      title: 'Polling Unit Assigned',
      state: pollingUnit ? 'done' : 'pending',
      detail: pollingUnit ? pollingUnit.pu_code : 'Waiting for admin',
      action: () => navigate('/assignment'),
    },
    {
      step: '2',
      title: 'Pin Location & Photo',
      state: hasCoordinate ? 'done' : hasPendingSubmission ? 'review' : pollingUnit ? 'active' : 'locked',
      detail: hasCoordinate ? 'Approved by admin' : hasPendingSubmission ? 'Pending admin review' : 'Capture GPS + photo',
      action: () => navigate(pollingUnit ? `/register-polling-unit?pu=${pollingUnit.id}` : '/register-polling-unit'),
    },
    {
      step: '3',
      title: 'On-Site Check-In',
      state: hasCoordinate ? 'active' : 'locked',
      detail: hasCoordinate ? '500m geofence ready' : 'Unlocks after approval',
      action: () => navigate('/checkin'),
    },
    {
      step: '4',
      title: 'Live Monitoring',
      state: pollingUnit ? 'active' : 'locked',
      detail: 'Report incidents & GPS',
      action: () => navigate('/election-monitoring'),
    },
  ];

  return (
    <ObserverLayout
      title={`Good day, ${firstName}`}
      subtitle="OBSERVER CONSOLE · OVERVIEW"
      onRefresh={() => void refresh()}
      isRefreshing={isLoading}
    >
      <div className="space-y-6">
        {/* ── Greeting & Sync Status Banner ───────────────────────────── */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-400">Field Mission Control</p>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1">
              Election Day Readiness
            </h2>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Follow your 4-step field checklist below. All location fixes and incident reports save securely offline if your network drops.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-300 shrink-0">
            <RefreshCw size={13} className="text-sky-400" aria-hidden="true" />
            {lastSyncTime
              ? `Synced ${new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : 'Waiting for first sync'}
          </span>
        </section>

        {/* ── 4-Step Field Mission Stepper ────────────────────────────── */}
        <section aria-label="Field mission progress" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {missionSteps.map((m) => (
            <button
              key={m.step}
              type="button"
              onClick={m.action}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
                m.state === 'done'
                  ? 'border-emerald-500/35 bg-emerald-950/20 hover:border-emerald-400/60'
                  : m.state === 'review'
                  ? 'border-blue-500/40 bg-blue-950/25 hover:border-blue-400'
                  : m.state === 'active'
                  ? 'border-sky-500/40 bg-slate-900/80 hover:border-sky-400'
                  : 'border-slate-800/80 bg-slate-900/40 opacity-75 hover:opacity-100'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                  m.state === 'done'
                    ? 'bg-emerald-500 text-slate-950'
                    : m.state === 'review'
                    ? 'bg-blue-500 text-white'
                    : m.state === 'active'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {m.state === 'done' ? <CheckCircle2 size={15} /> : m.step}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-tight">{m.title}</p>
                <p
                  className={`text-xs mt-1 ${
                    m.state === 'done'
                      ? 'text-emerald-300'
                      : m.state === 'review'
                      ? 'text-blue-300'
                      : 'text-slate-400'
                  }`}
                >
                  {m.detail}
                </p>
              </div>
            </button>
          ))}
        </section>

        {/* ── Hero Cards: Next Election + Assigned Polling Unit ────────── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            {nextElection ? (
              <NextElectionCard election={nextElection} />
            ) : (
              <div className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 p-6 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-sky-400">Next Election</p>
                  <h3 className="text-xl font-bold text-white mt-2">
                    {elections.isLoading ? 'Loading election schedule…' : 'No upcoming election scheduled'}
                  </h3>
                  <p className="text-sm text-slate-400 mt-1">
                    You can still verify your assigned polling unit location and test incident reporting ahead of election day.
                  </p>
                </div>
              </div>
            )}
          </div>

          <section
            aria-labelledby="assignment-heading"
            className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-lg"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 border border-blue-500/25 text-sky-400">
                  <MapPin size={19} aria-hidden="true" />
                </span>
                <div className="flex items-center gap-2">
                  {isOfflineCopy && (
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-300">
                      Offline Copy
                    </span>
                  )}
                  {!isLoading && pollingUnit && (
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                        hasCoordinate
                          ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : hasPendingSubmission
                          ? 'border-blue-500/30 bg-blue-500/15 text-blue-300'
                          : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {hasCoordinate ? 'Location Verified' : hasPendingSubmission ? 'Pending Admin Review' : 'Needs GPS Pin'}
                    </span>
                  )}
                </div>
              </div>

              <p id="assignment-heading" className="text-xs font-bold uppercase tracking-widest text-sky-400">
                Your Assigned Polling Unit
              </p>

              {isLoading ? (
                <div className="mt-3 h-14 animate-pulse rounded-xl bg-slate-800/70" />
              ) : pollingUnit ? (
                <div className="mt-2">
                  <h3 className="text-lg font-bold text-white leading-snug">{pollingUnit.name}</h3>
                  <p className="text-xs font-mono text-slate-400 mt-1">{pollingUnit.pu_code}</p>
                </div>
              ) : (
                <div className="mt-2">
                  <h3 className="text-lg font-bold text-white">Assignment Pending</h3>
                  <p className="text-sm text-slate-400 mt-1">
                    Your state administrator will assign your polling unit and notify your inbox.
                  </p>
                </div>
              )}
            </div>

            {pollingUnit ? (
              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate(hasCoordinate ? '/checkin' : `/register-polling-unit?pu=${pollingUnit.id}`)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-bold text-white transition-colors"
                >
                  {hasCoordinate ? <LocateFixed size={16} /> : <Crosshair size={16} />}
                  <span>{hasCoordinate ? 'Check In Now' : 'Verify Location & Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/assignment')}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-3.5 py-2.5 text-xs font-bold text-slate-200 transition-colors"
                >
                  Details
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/register-polling-unit')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-4 py-2.5 text-sm font-bold text-white transition-colors"
              >
                Propose Missing Polling Unit <ChevronRight size={15} />
              </button>
            )}
          </section>
        </section>

        {/* ── Field Actions Grid ──────────────────────────────────────── */}
        <section aria-labelledby="actions-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-sky-400">Quick Access</p>
              <h2 id="actions-heading" className="text-lg font-bold text-white">Field Actions</h2>
            </div>
            <span className="text-xs text-slate-400">Touch-ready field tools</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <QuickActionCard
              icon={<Crosshair size={20} />}
              title="Verify Polling Unit"
              hint={pollingUnit ? 'Pin GPS + upload photo' : 'Submit missing PU'}
              onClick={() => navigate(pollingUnit ? `/register-polling-unit?pu=${pollingUnit.id}` : '/register-polling-unit')}
              accent="bg-sky-500/15 border-sky-500/30 text-sky-400"
            />
            <QuickActionCard
              icon={<LocateFixed size={20} />}
              title="On-Site Check-In"
              hint={hasCoordinate ? 'Confirm presence within 500m' : 'Unlocks after location approval'}
              onClick={() => navigate('/checkin')}
              disabled={!hasCoordinate}
              accent="bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
            />
            <QuickActionCard
              icon={<AlertTriangle size={20} />}
              title="Report Incident"
              hint={pollingUnit ? 'Details, GPS & photo/video' : 'Requires an assignment'}
              onClick={() => navigate('/report')}
              disabled={!pollingUnit}
              accent="bg-rose-500/15 border-rose-500/30 text-rose-400"
            />
            <QuickActionCard
              icon={<Radio size={20} />}
              title="Live Election Session"
              hint="Live GPS stream & quick incident"
              onClick={() => navigate('/election-monitoring')}
              accent="bg-indigo-500/15 border-indigo-500/30 text-indigo-400"
            />
            <QuickActionCard
              icon={<MapPin size={20} />}
              title="My Assignment"
              hint={pollingUnit ? pollingUnit.pu_code : 'View assignment status'}
              onClick={() => navigate('/assignment')}
              accent="bg-amber-500/15 border-amber-500/30 text-amber-400"
            />
            <QuickActionCard
              icon={<MessageSquare size={20} />}
              title="Situation Room Inbox"
              hint="Assignments & review notes"
              onClick={scrollToInbox}
              accent="bg-purple-500/15 border-purple-500/30 text-purple-400"
              badge={inbox.data?.unread_count}
            />
          </div>
        </section>

        {/* ── Lower Telemetry Grid: Sync Activity & Upcoming Elections ── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7">
            <UpcomingElections />
          </div>

          <section aria-labelledby="sync-heading" className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-sky-400">Device Storage</p>
                <h2 id="sync-heading" className="text-lg font-bold text-white mt-0.5">Offline Sync Queue</h2>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                isSyncing
                  ? 'border-blue-500/30 bg-blue-500/15 text-blue-300'
                  : isOnline
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              }`}>
                <Clock size={12} />
                {isSyncing ? 'Syncing now' : isOnline ? 'Ready to sync' : 'Waiting for network'}
              </span>
            </div>

            <dl className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
                <dt className="text-xs font-semibold text-slate-400">Queued</dt>
                <dd className="text-2xl font-black text-amber-300 font-mono mt-1">{pendingCount}</dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
                <dt className="text-xs font-semibold text-slate-400">Synced</dt>
                <dd className="text-2xl font-black text-emerald-400 font-mono mt-1">{stats.synced}</dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
                <dt className="text-xs font-semibold text-slate-400">Attention</dt>
                <dd className={`text-2xl font-black font-mono mt-1 ${failedCount > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                  {failedCount}
                </dd>
              </div>
            </dl>

            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-200">
              <ShieldCheck size={15} className="text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                <Upload size={12} className="inline mr-1" aria-hidden="true" />
                Your offline submissions and photos are stored securely on this device until synced.
              </span>
            </div>
          </section>
        </section>

        <InboxPanel />
      </div>
    </ObserverLayout>
  );
};
