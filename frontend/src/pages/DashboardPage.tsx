import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Award,
  XCircle,
  Users,
  TrendingUp,
  ArrowUpRight,
  Bell,
  Target,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { StatusBadge } from '../components/ui/Badge';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import { GmailSyncWidget } from '../components/gmail/GmailSyncWidget';
import { Application, Assessment, CareerGoal, CareerTask, Interview, NotificationItem } from '../types';

const CHART_COLORS = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#ef4444', '#64748b'];

interface DashboardData {
  stats: {
    totalApplications: number;
    submittedThisMonth: number;
    pendingApplications: number;
    shortlistedApplications: number;
    interviewsScheduled: number;
    pendingAssessments: number;
    offersReceived: number;
    rejectedApplications: number;
    upcomingDeadlines: number;
    interviewConversionRate: number;
    offerConversionRate: number;
  };
  byStatus: Array<{ status: string; count: number }>;
  byJobType: Array<{ jobType: string; count: number }>;
  weeklyGoals: CareerGoal[];
  monthlyActivity: Array<{ month: string; applications: number; interviews: number; offers: number }>;
  applicationsOverTime: Array<{ date: string; count: number }>;
  recentApplications: Application[];
  upcomingInterviews: Interview[];
  pendingAssessmentsList: Assessment[];
  todaysTasks: CareerTask[];
  recentNotifications: NotificationItem[];
  autoDetectedApplications: Application[];
}

export function DashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const [statsRes, activityRes, upcomingRes, autoRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/activity'),
        api.get('/dashboard/upcoming'),
        api.get('/applications', { params: { autoDetected: true, limit: 6 } }),
      ]);
      setData({
        stats: statsRes.data.stats,
        byStatus: statsRes.data.byStatus,
        byJobType: statsRes.data.byJobType,
        weeklyGoals: statsRes.data.weeklyGoals || [],
        monthlyActivity: activityRes.data.monthlyActivity || [],
        applicationsOverTime: activityRes.data.applicationsOverTime || [],
        recentApplications: activityRes.data.recentApplications || [],
        upcomingInterviews: upcomingRes.data.upcomingInterviews || [],
        pendingAssessmentsList: upcomingRes.data.pendingAssessments || [],
        todaysTasks: upcomingRes.data.todaysTasks || [],
        recentNotifications: upcomingRes.data.recentNotifications || [],
        autoDetectedApplications: autoRes.data.items || [],
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load dashboard'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const toggleTask = async (taskId: string) => {
    try {
      await api.patch(`/calendar/tasks/${taskId}/toggle`);
      loadDashboard();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  if (loading || !data) {
    return <DashboardSkeleton />;
  }

  const statCards = [
    { label: 'Total Applications', value: data.stats.totalApplications, icon: Briefcase, color: 'text-purple-400', bg: 'bg-purple-500/15' },
    { label: 'Submitted This Month', value: data.stats.submittedThisMonth, icon: FileSpreadsheet, color: 'text-blue-400', bg: 'bg-blue-500/15' },
    { label: 'Pending Applications', value: data.stats.pendingApplications, icon: Clock, color: 'text-indigo-400', bg: 'bg-indigo-500/15' },
    { label: 'Shortlisted', value: data.stats.shortlistedApplications, icon: CheckCircle2, color: 'text-cyan-400', bg: 'bg-cyan-500/15' },
    { label: 'Interviews Scheduled', value: data.stats.interviewsScheduled, icon: Users, color: 'text-amber-400', bg: 'bg-amber-500/15' },
    { label: 'Offers Received', value: data.stats.offersReceived, icon: Award, color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
    { label: 'Rejected', value: data.stats.rejectedApplications, icon: XCircle, color: 'text-rose-400', bg: 'bg-rose-500/15' },
    { label: 'Upcoming Deadlines', value: data.stats.upcomingDeadlines, icon: CalendarClock, color: 'text-fuchsia-400', bg: 'bg-fuchsia-500/15' },
  ];

  const nonZeroStatus = data.byStatus.filter((s) => s.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Career Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time overview of your applications, conversions, interviews, and goals.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="card-surface px-4 py-2 flex items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Interview Rate</span>
              <p className="text-sm font-bold text-cyan-500">
                <AnimatedCounter value={data.stats.interviewConversionRate} decimals={1} suffix="%" />
              </p>
            </div>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <span className="text-slate-500 dark:text-slate-400">Offer Rate</span>
              <p className="text-sm font-bold text-emerald-500">
                <AnimatedCounter value={data.stats.offerConversionRate} decimals={1} suffix="%" />
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Gmail Automatic Detection Widget */}
      <GmailSyncWidget onSynced={loadDashboard} compact />

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="card-surface p-5 hover:border-purple-500/35 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <div className={`w-9 h-9 rounded-xl ${card.bg} ${card.color} flex items-center justify-center`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                <AnimatedCounter value={card.value} />
              </p>
            </div>
          );
        })}
      </div>

      {/* Automatically Detected Applications */}
      <div className="card-surface p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold">Automatically Detected Applications</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Applications captured automatically from your connected Gmail confirmations
            </p>
          </div>
          <Link to="/applications/pending" className="text-xs text-purple-400 hover:underline">
            Review Pending Verification
          </Link>
        </div>
        {data.autoDetectedApplications.length === 0 ? (
          <p className="text-sm text-slate-400">
            No auto-detected applications yet. Connect Gmail in Settings or click Sync Now above.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.autoDetectedApplications.map((app) => (
              <Link
                key={app.id}
                to={`/applications/${app.id}`}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/40 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-400 truncate">
                    {app.applicationSource || 'Gmail Automatic Detection'}
                  </span>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-sm font-semibold truncate">{app.jobTitle}</p>
                <p className="text-xs text-slate-400 truncate">{app.companyName}</p>
                <p className="text-[11px] text-slate-500">
                  Confirmed:{' '}
                  {new Date(app.detectedAt || app.applicationDate || app.createdAt).toLocaleString()}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Applications Over Time (14 Days)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily application submission trend</p>
            </div>
            <TrendingUp className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.applicationsOverTime}>
                <defs>
                  <linearGradient id="colorApps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="count" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#colorApps)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Monthly Application Activity</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Applications, interviews & offers across 6 months</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="applications" name="Applications" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="interviews" name="Interviews" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                <Bar dataKey="offers" name="Offers" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <h2 className="text-base font-semibold mb-1">Applications by Status</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Distribution across pipeline stages</p>
          {nonZeroStatus.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              Add your first application to visualize pipeline stages.
            </div>
          ) : (
            <div className="h-56 flex items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroStatus}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {nonZeroStatus.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 pr-4 min-w-[140px]">
                {nonZeroStatus.map((item, i) => (
                  <div key={item.status} className="flex items-center justify-between text-xs gap-3">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                      />
                      {item.status}
                    </span>
                    <span className="font-semibold">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="text-base font-semibold mb-1">Applications by Job Type</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Full-time, internship, contract & freelance mix</p>
          {data.byJobType.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No job type data yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byJobType} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <YAxis dataKey="jobType" type="category" stroke="#94a3b8" fontSize={11} width={92} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#06b6d4" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Actionable Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Applications */}
        <div className="card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Recent Applications</h2>
            <Link to="/applications" className="text-xs text-purple-500 hover:text-purple-400 flex items-center gap-1">
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {data.recentApplications.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No applications tracked yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentApplications.map((app) => (
                <Link
                  key={app.id}
                  to={`/applications/${app.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-purple-500/40 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{app.jobTitle}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{app.companyName}</p>
                  </div>
                  <StatusBadge status={app.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Interviews & Pending Assessments */}
        <div className="card-surface p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">Upcoming Interviews</h2>
              <Link to="/interviews" className="text-xs text-purple-500 hover:text-purple-400">
                Manage
              </Link>
            </div>
            {data.upcomingInterviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No upcoming interviews scheduled.</p>
            ) : (
              <div className="space-y-2.5">
                {data.upcomingInterviews.map((iv) => (
                  <div
                    key={iv.id}
                    className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {iv.companyName} — {iv.round}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {new Date(iv.interviewDate).toLocaleDateString()} {iv.interviewTime || ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400">
                      {iv.mode}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">Pending Assessments</h2>
              <Link to="/assessments" className="text-xs text-purple-500 hover:text-purple-400">
                View
              </Link>
            </div>
            {data.pendingAssessmentsList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No pending assessments.</p>
            ) : (
              <div className="space-y-2">
                {data.pendingAssessmentsList.map((a) => (
                  <div
                    key={a.id}
                    className="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium truncate">
                      {a.title} ({a.application?.companyName})
                    </span>
                    <span className="text-amber-400 shrink-0 ml-2">
                      Due {new Date(a.dueDate).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Today's Tasks, Weekly Goals & Notifications */}
        <div className="card-surface p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold">Today&apos;s Tasks</h2>
              <Link to="/calendar" className="text-xs text-purple-500 hover:text-purple-400">
                Calendar
              </Link>
            </div>
            {data.todaysTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No open tasks for today.</p>
            ) : (
              <div className="space-y-2">
                {data.todaysTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className="w-full text-left flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-obsidian-800/70 transition text-sm"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate flex-1">{task.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <Target className="w-4 h-4 text-purple-400" /> Active Goals
              </h2>
              <Link to="/goals" className="text-xs text-purple-500 hover:text-purple-400">
                Manage
              </Link>
            </div>
            {data.weeklyGoals.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No active career goals.</p>
            ) : (
              <div className="space-y-2.5">
                {data.weeklyGoals.map((g) => {
                  const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
                  return (
                    <div key={g.id}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium truncate">{g.title}</span>
                        <span className="text-slate-400">
                          {g.currentValue}/{g.targetValue}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-cyan-400" /> Recent Notifications
              </h2>
              <Link to="/notifications" className="text-xs text-purple-500 hover:text-purple-400">
                All
              </Link>
            </div>
            {data.recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No notifications yet.</p>
            ) : (
              <div className="space-y-1.5">
                {data.recentNotifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    • {n.title}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
