import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Briefcase,
  PlusCircle,
  Kanban,
  CalendarDays,
  Users,
  ClipboardCheck,
  Building2,
  FileText,
  BarChart3,
  Target,
  Bell,
  Settings,
  UserCircle,
  Sparkles,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  MailQuestion,
  Mail,
  ShieldCheck,
  Mic,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/applications', label: 'My Applications', icon: Briefcase },
      { to: '/applications/pending', label: 'Pending Verification', icon: MailQuestion },
      { to: '/gmail/activity', label: 'Gmail Activity', icon: Mail },
      { to: '/applications/new', label: 'Add Application', icon: PlusCircle },
      { to: '/kanban', label: 'Kanban Board', icon: Kanban },
      { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'Preparation & Pipeline',
    items: [
      { to: '/interviews', label: 'Interviews', icon: Users },
      { to: '/assessments', label: 'Assessments', icon: ClipboardCheck },
      { to: '/companies', label: 'Companies', icon: Building2 },
      { to: '/documents', label: 'Documents & Resumes', icon: FileText },
      { to: '/internship-eligibility', label: 'Internship Eligibility', icon: ShieldCheck },
      { to: '/ai-assistant', label: 'AI Career Assistant', icon: Sparkles },
      { to: '/voice-assistant', label: 'AI Voice Assistant', icon: Mic },
    ],
  },
  {
    label: 'Insights & Account',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/goals', label: 'Career Goals', icon: Target },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/profile', label: 'User Profile', icon: UserCircle },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    api
      .get<{ unreadCount: number }>('/notifications')
      .then((res) => {
        if (active) setUnreadCount(res.data.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200 dark:border-slate-800/80">
        <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
          <img
            src="/brand/careertrack-icon.png"
            alt="CareerTrack AI"
            className="w-9 h-9 rounded-xl object-contain shrink-0 shadow-glow-purple"
          />
          {!collapsed && (
            <div className="truncate">
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white">
                CareerTrack
              </span>
              <span className="ml-1 text-xs font-semibold text-cyan-500">AI</span>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/applications'}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-purple-600/15 via-blue-600/15 to-cyan-500/10 text-purple-600 dark:text-cyan-300 border border-purple-500/25 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-obsidian-800/70 border border-transparent'
                      }`
                    }
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                    {!collapsed && item.to === '/notifications' && unreadCount > 0 && (
                      <span className="rounded-full bg-purple-600 text-white text-[10px] font-bold px-2 py-0.5">
                        {unreadCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-obsidian-900/95 transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              className="relative z-10 w-72 bg-white dark:bg-obsidian-900 border-r border-slate-200 dark:border-slate-800 h-full"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 glass-surface border-b border-slate-200 dark:border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Welcome back, <span className="font-semibold text-slate-800 dark:text-slate-200">{user?.name}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link to="/applications/new" className="btn-primary !py-2 !px-3.5 text-xs sm:text-sm">
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">New Application</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2.5 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-obsidian-800/80 text-slate-600 dark:text-slate-300 hover:text-purple-500 dark:hover:text-cyan-400 transition"
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/notifications"
              className="relative rounded-xl p-2.5 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-obsidian-800/80 text-slate-600 dark:text-slate-300 hover:text-purple-500 dark:hover:text-cyan-400 transition"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-purple-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl pl-1.5 pr-3 py-1 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-obsidian-800/80 hover:border-purple-500/40 transition"
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-600 to-cyan-500 text-white text-xs font-bold flex items-center justify-center">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
              <span className="hidden md:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[110px] truncate">
                {user?.name}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
