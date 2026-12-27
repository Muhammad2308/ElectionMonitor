import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { useStateScopes } from '../../hooks/useStateScopes';
import { stateScopesAPI } from '../../features/Admin/api';
import { useActiveStateStore } from '../../store/useActiveStateStore';
import { useAuthStore } from '../../store/useAuthStore';

/**
 * Header control showing the state the administrator is operating as.
 *
 * With a single grant it renders a plain chip. With several grants it becomes a
 * switcher: changing it re-scopes every active query so each page reloads its
 * data for the newly selected state.
 */
const StateSwitcher: React.FC = () => {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { scopes } = useStateScopes();
  const activeStateId = useActiveStateStore((s) => s.activeStateId);
  const activeStateName = useActiveStateStore((s) => s.activeStateName);
  const setActiveState = useActiveStateStore((s) => s.setActiveState);
  const [switching, setSwitching] = useState(false);

  if (scopes.length <= 1) {
    return (
      <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        {scopes[0]?.name ?? activeStateName ?? user?.state_name ?? 'No state assigned'}
      </span>
    );
  }

  const handleChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const id = Number(event.target.value);
    const match = scopes.find((state) => state.id === id);
    if (!match) return;
    setSwitching(true);
    setActiveState({ id: match.id, name: match.name });
    try {
      await stateScopesAPI.setActive(match.id);
    } catch {
      // Keep the local switch; the server re-validates on the next request.
    }
    setSwitching(false);
    // Refetch every active query so pages reload against the new state.
    await queryClient.invalidateQueries({ refetchType: 'active' });
  };

  return (
    <label className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      <Building2 size={13} aria-hidden="true" className="text-slate-500" />
      <span className="sr-only">Active state</span>
      <select
        value={activeStateId ?? ''}
        onChange={handleChange}
        disabled={switching}
        aria-label="Active state"
        className="min-h-8 cursor-pointer bg-transparent pr-1 text-xs font-semibold text-slate-800 outline-none disabled:opacity-60 dark:text-slate-100"
      >
        {scopes.map((state) => (
          <option key={state.id} value={state.id} className="text-slate-900">
            {state.name}{state.is_default ? ' (default)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
};

export default StateSwitcher;
