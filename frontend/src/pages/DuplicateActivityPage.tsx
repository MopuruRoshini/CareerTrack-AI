import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CopyCheck,
  Search,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { EmailDetectionItem } from '../types';
import { StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

export function DuplicateActivityPage() {
  const [items, setItems] = useState<EmailDetectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadDuplicates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/gmail/duplicates', {
        params: { search, page, limit: 15 },
      });
      setItems(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load duplicate activity'));
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    loadDuplicates();
  }, [loadDuplicates]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-purple-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Settings
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CopyCheck className="w-6 h-6 text-purple-400" /> Duplicates Ignored
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Confirmation emails skipped automatically because they matched existing application
            records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/gmail/activity" className="btn-secondary text-xs">
            Emails Processed
          </Link>
          <Link to="/gmail/auto-detected" className="btn-secondary text-xs">
            Auto-Detected Apps
          </Link>
          <Link to="/applications/pending" className="btn-secondary text-xs">
            Pending Verification
          </Link>
        </div>
      </div>

      <div className="card-surface p-4 max-w-md relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-7 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Search subject, company, role..."
          className="input-field pl-10"
        />
      </div>

      {error && (
        <div className="card-surface p-4 border-rose-500/40 bg-rose-500/10 flex items-center justify-between gap-3 text-sm text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={loadDuplicates} className="btn-secondary !py-1.5 text-xs">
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
          icon={CopyCheck}
          title="No duplicate emails ignored"
          description="If you receive multiple confirmation emails for the same job application (e.g., from both a portal and the company), duplicates are safely logged here without duplicating your tracker."
          action={
            <Link to="/gmail/activity" className="btn-secondary">
              View All Gmail Activity
            </Link>
          }
        />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Email Subject</th>
                  <th className="py-3.5 px-4">Company & Role</th>
                  <th className="py-3.5 px-4">Email Date</th>
                  <th className="py-3.5 px-4 text-right">Matched Application</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {items.map((item) => {
                  const company =
                    item.application?.companyName || item.extractedData?.companyName || '—';
                  const role = item.application?.jobTitle || item.extractedData?.jobTitle || '—';
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-obsidian-800/40 transition"
                    >
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.subject}
                        </p>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          From: {item.senderEmail}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium">{company}</p>
                        <p className="text-xs text-slate-400">{role}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(item.receivedAt).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {item.application ? (
                          <div className="inline-flex items-center gap-2">
                            <StatusBadge status={item.application.status} />
                            <Link
                              to={`/applications/${item.application.id}`}
                              className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1"
                            >
                              View <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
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
