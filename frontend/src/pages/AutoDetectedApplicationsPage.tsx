import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  Search,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { Application } from '../types';
import { StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

interface AutoDetectedApplication extends Application {
  emailDetections?: Array<{
    id: string;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    confidenceScore: number;
    subject: string;
    senderEmail: string;
    receivedAt: string;
    status: string;
  }>;
  _count?: {
    interviews: number;
    assessments: number;
    documents: number;
    emailEvidence?: number;
  };
}

export function AutoDetectedApplicationsPage() {
  const [items, setItems] = useState<AutoDetectedApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/gmail/auto-detected', {
        params: { search, status, page, limit: 15 },
      });
      setItems(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load auto-detected applications'));
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-purple-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-cyan-400" /> Auto-Detected Applications
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Applications created or verified from your connected Gmail confirmations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/gmail/activity" className="btn-secondary text-xs">
            Emails Processed
          </Link>
          <Link to="/applications/pending" className="btn-secondary text-xs">
            Pending Verification
          </Link>
          <Link to="/gmail/duplicates" className="btn-secondary text-xs">
            Duplicates Ignored
          </Link>
        </div>
      </div>

      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search company, role, source..."
            className="input-field pl-10"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="input-field"
        >
          <option value="ALL">All Application Statuses</option>
          <option value="APPLIED">Applied</option>
          <option value="ASSESSMENT">Assessment</option>
          <option value="SHORTLISTED">Shortlisted</option>
          <option value="INTERVIEW">Interview</option>
          <option value="OFFER">Offer</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {error && (
        <div className="card-surface p-4 border-rose-500/40 bg-rose-500/10 flex items-center justify-between gap-3 text-sm text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={loadData} className="btn-secondary !py-1.5 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No auto-detected applications yet"
          description="When CareerTrack AI detects a high-confidence job or internship confirmation email (or when you approve a pending email), it appears here."
          action={
            <Link to="/settings" className="btn-primary">
              Go to Gmail Settings
            </Link>
          }
        />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Company & Role</th>
                  <th className="py-3.5 px-4">Application Date</th>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Confidence</th>
                  <th className="py-3.5 px-4">Current Status</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {items.map((app) => {
                  const latestDet = app.emailDetections?.[0];
                  return (
                    <tr
                      key={app.id}
                      className="hover:bg-slate-50 dark:hover:bg-obsidian-800/40 transition"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {app.companyName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {app.jobTitle}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {app.applicationDate
                          ? new Date(app.applicationDate).toLocaleDateString()
                          : new Date(app.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-cyan-400">
                        {app.applicationSource || 'Gmail Automatic Detection'}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {latestDet ? (
                          <span className="inline-flex items-center rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-[11px] font-medium text-purple-300">
                            {latestDet.confidence} ({latestDet.confidenceScore}%)
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={app.status} customLabel={app.customStatusLabel} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to={`/applications/${app.id}`}
                          className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1.5"
                        >
                          Open <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
