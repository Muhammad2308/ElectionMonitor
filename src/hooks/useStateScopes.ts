import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { stateScopesAPI, type StateScopeOption } from '../features/Admin/api';
import { useAuthStore } from '../store/useAuthStore';
import { useActiveStateStore } from '../store/useActiveStateStore';

interface UseStateScopesResult {
  /** Every state this administrator is granted (empty while loading). */
  scopes: StateScopeOption[];
  isLoading: boolean;
}

/**
 * Loads the states a state administrator may operate and keeps the persisted
 * active state valid. When the stored active state is missing or no longer
 * granted, it falls back to the server default (then the first grant).
 */
export const useStateScopes = (): UseStateScopesResult => {
  const role = useAuthStore((s) => s.user?.role ?? s.user?.role_type);
  const activeStateId = useActiveStateStore((s) => s.activeStateId);
  const setActiveState = useActiveStateStore((s) => s.setActiveState);
  const isStateAdmin = role === 'state_master_admin' || role === 'state_admin';

  const query = useQuery({
    queryKey: ['auth', 'state-scopes'],
    queryFn: () => stateScopesAPI.list(),
    enabled: isStateAdmin,
    staleTime: 5 * 60_000,
  });

  const scopes = useMemo(() => query.data?.data.states ?? [], [query.data]);
  const defaultStateId = query.data?.data.default_state_id ?? null;

  useEffect(() => {
    if (!query.data) return;
    const ids = scopes.map((state) => state.id);
    if (activeStateId !== null && ids.includes(activeStateId)) return;

    const fallback = defaultStateId ?? scopes[0]?.id ?? null;
    const match = fallback === null ? undefined : scopes.find((state) => state.id === fallback);
    setActiveState(match ? { id: match.id, name: match.name } : null);
  }, [query.data, scopes, defaultStateId, activeStateId, setActiveState]);

  return { scopes, isLoading: query.isLoading };
};
