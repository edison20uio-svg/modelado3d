import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  Cpu,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Shield,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '@shared/types';
import { useAuth } from '../context/AuthContext';

const ROLE_META: Record<UserRole, { label: string; className: string }> = {
  SUPER_ADMIN: {
    label: 'Super Admin',
    className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  ARCHITECT: {
    label: 'Arquitecto',
    className: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  },
  VIEWER: {
    label: 'Visor',
    className: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
  },
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStudioRoute = location.pathname.startsWith('/studio');

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/studio', label: 'Estudio 3D', icon: Box, end: false },
    { to: '/library', label: 'Biblioteca', icon: Library, end: false },
    ...(user?.role === 'SUPER_ADMIN'
      ? [{ to: '/users', label: 'Usuarios', icon: Users, end: false }]
      : []),
    { to: '/settings', label: 'Configuración IA', icon: Sliders, end: false },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const roleInfo = user ? ROLE_META[user.role] : ROLE_META.VIEWER;
  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-5 py-5 border-b border-slate-800/90 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20 border border-amber-400/30">
            <Box className="w-5 h-5 text-slate-950 stroke-[2.25]" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-100 leading-tight">
              Construct3D
              <span className="text-amber-400"> Studio</span>
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Cpu className="w-3 h-3 text-cyan-400" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400/90">
                CAD · IA 3D
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <p className="px-3 pb-2 text-[10px] font-mono uppercase tracking-widest text-slate-500">
          Navegación Principal
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                [
                  'group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium border transition-all duration-150',
                  isActive
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/35 shadow-sm shadow-amber-500/5'
                    : 'text-slate-400 border-transparent hover:text-slate-100 hover:bg-slate-900 hover:border-slate-800',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-amber-400'
                        : 'text-slate-500 group-hover:text-cyan-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                  {isActive && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer / User Card */}
      <div className="p-3 border-t border-slate-800/90 bg-slate-950/80">
        <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold font-mono text-cyan-400 shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-100 truncate">
                {user?.name || 'Usuario'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {user?.email || ''}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono uppercase tracking-wider border ${roleInfo.className}`}
            >
              <Shield className="w-2.5 h-2.5" />
              {roleInfo.label}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden h-14 px-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center">
            <Box className="w-4 h-4 text-slate-950" />
          </div>
          <span className="text-sm font-bold text-slate-100">
            Construct3D <span className="text-amber-400">Studio</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          aria-label="Abrir menú"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-slate-950 border-r border-slate-800 z-50">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-slate-950 border-r border-slate-800/90 h-full">
        {renderSidebarContent()}
      </aside>

      {/* Main Content Container */}
      <main
        className={`flex-1 min-w-0 h-full bg-slate-950 ${
          isStudioRoute ? 'overflow-hidden' : 'overflow-y-auto blueprint-grid'
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
}
