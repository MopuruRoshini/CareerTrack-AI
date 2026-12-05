import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Rocket,
  ArrowRight,
  Kanban,
  BarChart3,
  CalendarDays,
  Sparkles,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Kanban,
    title: 'Visual Kanban Pipeline',
    description:
      'Drag and drop applications across Wishlist, Applied, Assessment, Shortlisted, Interview, and Offer stages with full timestamped history.',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Career Analytics',
    description:
      'Measure application-to-interview and interview-to-offer conversion rates, response times, and job source performance from live records.',
  },
  {
    icon: CalendarDays,
    title: 'Unified Calendar & Reminders',
    description:
      'Track interview rounds, coding assessments, application deadlines, and daily career tasks in one interactive workspace.',
  },
  {
    icon: FileText,
    title: 'Private Document Vault',
    description:
      'Securely store versioned resumes, cover letters, certificates, and offer letters—linked directly to each application.',
  },
  {
    icon: Sparkles,
    title: 'Grounded AI Career Assistant',
    description:
      'Analyze resume skill gaps, score job-description compatibility, and generate tailored prep questions without fabricated credentials.',
  },
  {
    icon: ShieldCheck,
    title: 'Isolated & Production-Ready',
    description:
      'JWT authentication, encrypted passwords, strict per-user data isolation, and instant CSV/JSON export of your entire search.',
  },
];

export function LandingPage() {
  const { user, theme, toggleTheme } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-obsidian-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 w-[520px] h-[520px] rounded-full bg-purple-600/15 blur-[140px]" />
        <div className="absolute top-1/3 right-1/6 w-[440px] h-[440px] rounded-full bg-cyan-500/10 blur-[140px]" />
      </div>

      {/* Navbar */}
      <header className="relative z-10 border-b border-slate-200/80 dark:border-white/10 backdrop-blur-xl bg-white/70 dark:bg-obsidian-950/70 sticky top-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 via-blue-600 to-cyan-500 flex items-center justify-center text-white shadow-glow-purple">
              <Rocket className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight">
              CareerTrack <span className="text-cyan-500">AI</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-obsidian-800 transition"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {user ? (
              <Link to="/dashboard" className="btn-primary">
                Go to Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-2"
                >
                  Log In
                </Link>
                <Link to="/signup" className="btn-primary">
                  Get Started <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center max-w-3xl mx-auto"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-4 py-1.5 text-xs font-semibold text-purple-600 dark:text-cyan-300 mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Built for Students, Fresh Graduates & Job Seekers
          </span>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1] text-slate-900 dark:text-white">
            Command your entire{' '}
            <span className="bg-gradient-to-r from-purple-500 via-blue-500 to-cyan-400 bg-clip-text text-transparent">
              job & internship
            </span>{' '}
            search in one workspace.
          </h1>

          <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Replace messy spreadsheets with a full-stack career command center. Track applications,
            prep interviews, manage resumes, monitor conversion analytics, and hit weekly career
            goals effortlessly.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link to={user ? '/dashboard' : '/signup'} className="btn-primary px-6 py-3 text-base">
              {user ? 'Open Workspace' : 'Create Free Workspace'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/login" className="btn-secondary px-6 py-3 text-base">
              Sign In to Existing Account
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Drag-and-drop Kanban
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> PostgreSQL Persistence
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Secure Resume Vault
            </span>
          </div>
        </motion.div>

        {/* Feature Grid */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className="card-surface p-6 hover:border-purple-500/40 transition-all group"
              >
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-purple-500/30 flex items-center justify-center text-purple-500 dark:text-cyan-400 mb-4 group-hover:scale-105 transition">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {feat.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      <footer className="relative z-10 border-t border-slate-200 dark:border-slate-800/80 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
        CareerTrack AI — Production-Ready Personal Job & Internship Workspace
      </footer>
    </div>
  );
}
