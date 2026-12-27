import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useActiveStateStore } from '../../store/useActiveStateStore';
import { ThemeToggle } from '../UI/ThemeToggle';

interface MobileTopBarProps {
  /** Toggles the off-canvas sidebar drawer. */
  onMenuClick?: () => void;
  /** Whether the sidebar drawer is currently open. */
  menuOpen?: boolean;
}

const MobileTopBar: React.FC<MobileTopBarProps> = ({ onMenuClick, menuOpen = false }) => {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeStateName = useActiveStateStore((s) => s.activeStateName);
  const navigate = useNavigate();
  const role = user?.role ?? user?.role_type;
  const stateName = activeStateName ?? user?.state_name;
  const roleLabel = role === 'state_master_admin'
    ? 'State master administrator'
    : role === 'state_admin'
      ? 'State administrator'
      : 'Administrator';

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-2 py-3 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="admin-sidebar"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
          E
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold leading-none text-slate-950 dark:text-white">ElectWatch</p>
          <p className="mt-0.5 truncate text-[10px] text-slate-600 dark:text-slate-400">
            {stateName ? `${stateName} · ${roleLabel}` : roleLabel}
          </p>
        </div>
      </div>
      <div className="ml-2 flex shrink-0 items-center gap-1">
        <ThemeToggle compact />
      <button
        onClick={() => { logout(); navigate('/login'); }}
        aria-label="Log out"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <LogOut size={18} aria-hidden="true" />
      </button>
      </div>
    </header>
  );
};

export default MobileTopBar;
