import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
} from 'recharts';
import { BarChart3, Filter } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { Skeleton } from '../components/ui/Skeleton';

interface AnalyticsOverview {
  overview: {
    totalApplications: number;
    submittedCount: number;
    interviewCount: number;
    offerCount: number;
    rejectedCount: number;
    appToInterviewConversion: number;
    interviewToOfferConversion: number;
    rejectionPercentage: number;
    averageResponseDays: number | null;
  };
  mostAppliedRoles: Array<{ role: string; count: number }>;
  mostTargetedCompanies: Array<{ company: string; count: number }>;
  sourcePerformance: Array<{
    source: string;
    total: number;
    interviews: number;
    offers: number;
    rejected: number;
    interviewRate: number;
    offerRate: number;
  }>;
}

interface AnalyticsApps {
  applicationsPerWeek: Array<{ week: string; count: number }>;
  applicationsPerMonth: Array<{ month: string; count: number }>;
}

export function AnalyticsPage() {
  const { showToast } = useToast();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [jobType, setJobType] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [overviewData, setOverviewData] = useState<AnalyticsOverview | null>(null);
  const [appsData, setAppsData] = useState<AnalyticsApps | null>(null);
  const [funnel, setFunnel] = useState<Array<{ stage: string; count: number }>>([]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
        ...(jobType !== 'ALL' ? { jobType } : {}),
      };
      const [ovRes, apRes, convRes] = await Promise.all([
        api.get('/analytics/overview', { params }),
        api.get('/analytics/applications', { params }),
        api.get('/analytics/conversion', { params }),
      ]);
      setOverviewData(ovRes.data);
      setAppsData(apRes.data);
      setFunnel(convRes.data.funnel || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load analytics'), 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, jobType, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const ov = overviewData?.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-cyan-400" /> Career Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live database metrics across conversion funnels, response times, roles, and job sources.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface p-4 flex flex-wrap items-end gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 pb-2">
          <Filter className="w-4 h-4" /> Filters:
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="input-field !py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="input-field !py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Job Type</label>
          <select
            value={jobType}
            onChange={(e) => setJobType(e.target.value)}
            className="input-field !py-1.5 text-xs"
          >
            <option value="ALL">All Types</option>
            <option value="FULL_TIME">Full-Time</option>
            <option value="INTERNSHIP">Internship</option>
            <option value="PART_TIME">Part-Time</option>
            <option value="CONTRACT">Contract</option>
            <option value="FREELANCE">Freelance</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setStartDate('');
            setEndDate('');
            setJobType('ALL');
          }}
          className="btn-secondary !py-1.5 !px-3 text-xs"
        >
          Reset
        </button>
      </div>

      {loading || !ov || !overviewData || !appsData ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="card-surface p-5">
              <p className="text-xs text-slate-400">Total Applications</p>
              <p className="text-3xl font-bold mt-2">
                <AnimatedCounter value={ov.totalApplications} />
              </p>
            </div>
            <div className="card-surface p-5">
              <p className="text-xs text-slate-400">App → Interview</p>
              <p className="text-3xl font-bold mt-2 text-cyan-400">
                <AnimatedCounter value={ov.appToInterviewConversion} decimals={1} suffix="%" />
              </p>
            </div>
            <div className="card-surface p-5">
              <p className="text-xs text-slate-400">Interview → Offer</p>
              <p className="text-3xl font-bold mt-2 text-emerald-400">
                <AnimatedCounter value={ov.interviewToOfferConversion} decimals={1} suffix="%" />
              </p>
            </div>
            <div className="card-surface p-5">
              <p className="text-xs text-slate-400">Rejection Rate</p>
              <p className="text-3xl font-bold mt-2 text-rose-400">
                <AnimatedCounter value={ov.rejectionPercentage} decimals={1} suffix="%" />
              </p>
            </div>
            <div className="card-surface p-5">
              <p className="text-xs text-slate-400">Avg Response Time</p>
              <p className="text-3xl font-bold mt-2 text-purple-400">
                {ov.averageResponseDays !== null ? `${ov.averageResponseDays}d` : '—'}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5">
              <h2 className="text-base font-semibold mb-4">Conversion Funnel</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="stage" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <h2 className="text-base font-semibold mb-4">Applications Per Week</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={appsData.applicationsPerWeek}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Line type="monotone" dataKey="count" stroke="#06b6d4" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5">
              <h2 className="text-base font-semibold mb-4">Most Applied Job Roles</h2>
              {overviewData.mostAppliedRoles.length === 0 ? (
                <p className="text-sm text-slate-400">No role data available.</p>
              ) : (
                <div className="space-y-2.5">
                  {overviewData.mostAppliedRoles.map((r) => (
                    <div key={r.role} className="flex items-center justify-between text-sm">
                      <span className="truncate">{r.role}</span>
                      <span className="font-semibold text-purple-400">{r.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card-surface p-5">
              <h2 className="text-base font-semibold mb-4">Most Targeted Companies</h2>
              {overviewData.mostTargetedCompanies.length === 0 ? (
                <p className="text-sm text-slate-400">No company data available.</p>
              ) : (
                <div className="space-y-2.5">
                  {overviewData.mostTargetedCompanies.map((c) => (
                    <div key={c.company} className="flex items-center justify-between text-sm">
                      <span className="truncate">{c.company}</span>
                      <span className="font-semibold text-cyan-400">{c.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Job Source Performance */}
          <div className="card-surface p-5">
            <h2 className="text-base font-semibold mb-4">Job Source Performance</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-400">
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Applications</th>
                    <th className="py-2.5 px-3">Interviews</th>
                    <th className="py-2.5 px-3">Offers</th>
                    <th className="py-2.5 px-3">Interview Rate</th>
                    <th className="py-2.5 px-3">Offer Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {overviewData.sourcePerformance.map((s) => (
                    <tr key={s.source}>
                      <td className="py-2.5 px-3 font-medium">{s.source}</td>
                      <td className="py-2.5 px-3">{s.total}</td>
                      <td className="py-2.5 px-3">{s.interviews}</td>
                      <td className="py-2.5 px-3">{s.offers}</td>
                      <td className="py-2.5 px-3 text-cyan-400">{s.interviewRate}%</td>
                      <td className="py-2.5 px-3 text-emerald-400">{s.offerRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
