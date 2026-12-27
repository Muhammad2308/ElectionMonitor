import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarPlus, Clock3, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import AdminLayout from '../../../components/Layout/AdminLayout';
import { stateElectionRegistrationAPI, type RegisteredElection } from '../api';
import { useActiveStateStore } from '../../../store/useActiveStateStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { formatDateTime, getErrorMessage, toLocalInput, toUtcDateTime } from './helpers';

const fieldClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-950';
const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-300';

const statusStyles: Record<string, string> = {
  scheduled: 'bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200',
  active: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
  postponed: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
  cancelled: 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200',
  closed: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/** Human label for where an election sits geographically. */
function locationLabel(row: RegisteredElection): string {
  const parts = [row.constituency_name, row.ward_name, row.lga_name].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'State-wide';
}

interface EditState {
  id: number;
  title: string;
  status: 'scheduled' | 'active' | 'postponed' | 'cancelled';
  startsAt: string;
  endsAt: string;
  accreditationStartsAt: string;
}

export const ElectionsListPage: React.FC = () => {
  const queryClient = useQueryClient();
  const activeStateId = useActiveStateStore((s) => s.activeStateId);
  const activeStateName = useActiveStateStore((s) => s.activeStateName);
  const user = useAuthStore((s) => s.user);
  const stateName = activeStateName ?? user?.state_name ?? 'your state';
  // Only the state master admin may create/modify elections; a state admin is read-only.
  const canManage = (user?.role || user?.role_type) === 'state_master_admin';

  const [editing, setEditing] = useState<EditState | null>(null);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');

  const listQuery = useQuery({
    queryKey: ['state-elections', 'registrations', activeStateId],
    queryFn: () => stateElectionRegistrationAPI.list(),
  });
  const rows = listQuery.data?.data ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['state-elections', 'registrations'] });

  const updateMutation = useMutation({
    mutationFn: (payload: EditState) =>
      stateElectionRegistrationAPI.update(payload.id, {
        title: payload.title.trim(),
        status: payload.status,
        starts_at: toUtcDateTime(payload.startsAt),
        ends_at: toUtcDateTime(payload.endsAt),
        accreditation_starts_at: payload.accreditationStartsAt ? toUtcDateTime(payload.accreditationStartsAt) : null,
      }),
    onSuccess: async () => {
      setActionError('');
      setFeedback('Election updated.');
      setEditing(null);
      await invalidate();
    },
    onError: (error) => setActionError(getErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => stateElectionRegistrationAPI.destroy(id),
    onSuccess: async () => {
      setActionError('');
      setFeedback('Election deleted.');
      await invalidate();
    },
    onError: (error) => setActionError(getErrorMessage(error)),
  });

  const openEdit = (row: RegisteredElection) => {
    setActionError('');
    setFeedback('');
    setEditing({
      id: row.id,
      title: row.title,
      status: (row.status as EditState['status']) ?? 'scheduled',
      startsAt: toLocalInput(row.starts_at),
      endsAt: toLocalInput(row.ends_at),
      accreditationStartsAt: toLocalInput(row.accreditation_starts_at),
    });
  };

  const editReady = Boolean(
    editing && editing.title.trim() && editing.startsAt && editing.endsAt &&
    new Date(editing.endsAt).getTime() > new Date(editing.startsAt).getTime() &&
    (!editing.accreditationStartsAt || new Date(editing.accreditationStartsAt).getTime() <= new Date(editing.startsAt).getTime())
  );

  return (
    <AdminLayout>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 pb-8">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">State operations</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">Elections &amp; schedules</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
              Register and manage the elections for <strong>{stateName}</strong>. Your elections are live immediately — no external approval.
            </p>
          </div>
          {canManage && (
            <Link
              to="/admin/elections/new"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <CalendarPlus size={17} aria-hidden="true" /> Register election
            </Link>
          )}
        </header>

        {feedback && (
          <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            {feedback}
          </div>
        )}
        {actionError && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Registered elections</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{rows.length} {rows.length === 1 ? 'election' : 'elections'} in {stateName}.</p>
            </div>
            <button
              type="button"
              onClick={() => void listQuery.refetch()}
              disabled={listQuery.isFetching}
              className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:self-auto"
            >
              <RefreshCw size={15} className={listQuery.isFetching ? 'animate-spin' : ''} aria-hidden="true" /> Refresh
            </button>
          </div>

          {listQuery.isError ? (
            <p role="alert" className="p-5 text-sm text-rose-700 dark:text-rose-300">Unable to load elections. {getErrorMessage(listQuery.error)}</p>
          ) : listQuery.isLoading ? (
            <p className="p-5 text-sm text-slate-500">Loading elections…</p>
          ) : rows.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">No elections registered yet.</p>
              {canManage ? (
                <Link to="/admin/elections/new" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">
                  <CalendarPlus size={15} aria-hidden="true" /> Register your first election
                </Link>
              ) : (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Your state master admin registers elections for this state.</p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Election</th>
                    <th className="px-5 py-3 font-semibold">Location</th>
                    <th className="px-5 py-3 font-semibold">Polling window</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((row) => (
                    <tr key={row.id} className="text-slate-700 dark:text-slate-200">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-950 dark:text-white">{row.title}</p>
                        <p className="mt-1 text-xs text-slate-500">{row.election_name}</p>
                      </td>
                      <td className="px-5 py-4">{locationLabel(row)}</td>
                      <td className="px-5 py-4">
                        <span>{formatDateTime(row.starts_at)}</span>
                        <span className="mx-2 text-slate-400">to</span>
                        <span>{formatDateTime(row.ends_at)}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[row.status] ?? statusStyles.closed}`}>
                          <Clock3 size={13} aria-hidden="true" />{row.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {canManage ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Pencil size={13} aria-hidden="true" /> Edit
                            </button>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => {
                                setActionError('');
                                if (window.confirm(`Delete "${row.title}"? This cannot be undone.`)) deleteMutation.mutate(row.id);
                              }}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 size={13} aria-hidden="true" /> Delete
                            </button>
                          </div>
                        ) : (
                          <p className="text-right text-xs text-slate-400">View only</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !updateMutation.isPending) setEditing(null); }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="edit-election-title" className="my-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <h2 id="edit-election-title" className="text-lg font-semibold text-slate-950 dark:text-white">Edit election</h2>
              <button type="button" onClick={() => setEditing(null)} disabled={updateMutation.isPending} aria-label="Close dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">
                <X size={18} />
              </button>
            </div>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) => { event.preventDefault(); if (editing) updateMutation.mutate(editing); }}
            >
              <label className={`${labelClass} sm:col-span-2`}>
                Title
                <input className={fieldClass} value={editing.title} maxLength={255} onChange={(event) => setEditing({ ...editing, title: event.target.value })} required />
              </label>
              <label className={labelClass}>
                Status
                <select className={fieldClass} value={editing.status} onChange={(event) => setEditing({ ...editing, status: event.target.value as EditState['status'] })}>
                  <option value="scheduled">Scheduled</option>
                  <option value="active">Active</option>
                  <option value="postponed">Postponed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label className={labelClass}>
                Accreditation starts
                <input className={fieldClass} type="datetime-local" value={editing.accreditationStartsAt} onChange={(event) => setEditing({ ...editing, accreditationStartsAt: event.target.value })} />
              </label>
              <label className={labelClass}>
                Polling starts
                <input className={fieldClass} type="datetime-local" value={editing.startsAt} onChange={(event) => setEditing({ ...editing, startsAt: event.target.value })} required />
              </label>
              <label className={labelClass}>
                Polling ends
                <input className={fieldClass} type="datetime-local" value={editing.endsAt} onChange={(event) => setEditing({ ...editing, endsAt: event.target.value })} required />
              </label>
              {actionError && <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-300">{actionError}</p>}
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} disabled={updateMutation.isPending} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  Cancel
                </button>
                <button type="submit" disabled={updateMutation.isPending || !editReady} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
                  {updateMutation.isPending ? <RefreshCw size={16} className="animate-spin" /> : <Pencil size={16} />}
                  {updateMutation.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </AdminLayout>
  );
};

export default ElectionsListPage;
