import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * The state a multi-state administrator is currently operating as.
 *
 * Sent to the API as the `X-Active-State` header (see src/api/index.ts). The
 * backend re-validates it against the user's grants, so this value is a hint,
 * never an authority. Cleared on logout so a shared device never leaks one
 * tenant's active state into another tenant's session.
 */
interface ActiveStateStore {
  activeStateId: number | null;
  activeStateName: string | null;
  setActiveState: (state: { id: number; name: string } | null) => void;
  clear: () => void;
}

export const useActiveStateStore = create<ActiveStateStore>()(
  persist(
    (set) => ({
      activeStateId: null,
      activeStateName: null,
      setActiveState: (state) =>
        set({
          activeStateId: state ? state.id : null,
          activeStateName: state ? state.name : null,
        }),
      clear: () => set({ activeStateId: null, activeStateName: null }),
    }),
    { name: 'eip-active-state' }
  )
);
