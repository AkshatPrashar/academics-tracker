import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, BookOpen, Trophy, Users, LogOut, Menu, X, Shield, UserCircle, GraduationCap } from 'lucide-react';
import { FolderKanban } from 'lucide-react';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { cn } from '../lib/utils.js';
import { Avatar, Badge } from './ui.jsx';

const NAV = {
  student: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/courses', label: 'Courses', icon: BookOpen },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ],
  teacher: [
    { to: '/teach', label: 'My courses', icon: LayoutDashboard, end: true },
    { to: '/teach/projects', label: 'Projects', icon: FolderKanban },
    { to: '/courses', label: 'Browse catalog', icon: BookOpen },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: Shield, end: true },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/teach', label: 'Courses', icon: BookOpen },
    { to: '/teach/projects', label: 'Projects', icon: FolderKanban },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ],
};

const roleTone = { admin: 'rose', teacher: 'violet', student: 'indigo' };

export function Brand({ className }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
        <GraduationCap className="h-4.5 w-4.5" />
      </span>
      <span className="text-base font-semibold tracking-tight text-slate-900">Pathway</span>
    </div>
  );
}

function NavItems({ items, onNavigate }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')
          }
        >
          <Icon className="h-4 w-4 shrink-0" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function UserPanel({ onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="border-t border-slate-200 p-3">
      <NavLink to="/profile" onClick={onNavigate} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-slate-100', isActive && 'bg-slate-100')}>
        <Avatar name={user.name} size="sm" tone={roleTone[user.role]} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-slate-900">{user.name}</div>
          <div className="truncate text-xs text-slate-500">{user.email}</div>
        </div>
      </NavLink>
      <div className="mt-1 flex items-center justify-between px-2">
        <Badge tone={roleTone[user.role]}>{user.role}</Badge>
        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const items = NAV[user.role] || NAV.student;

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 py-5">
          <NavLink to={homeFor(user.role)}>
            <Brand />
          </NavLink>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-3">
          <NavItems items={items} />
        </div>
        <UserPanel />
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <NavLink to={homeFor(user.role)}>
          <Brand />
        </NavLink>
        <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-20 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white pt-16 shadow-xl animate-fade-up">
            <div className="flex-1 px-3">
              <NavItems items={items} onNavigate={() => setOpen(false)} />
            </div>
            <UserPanel onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export { UserCircle };
