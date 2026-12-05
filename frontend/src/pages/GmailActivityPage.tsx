import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  Search,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { EmailDetectionItem } from '../types';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

interface ActivityResponse {
  items: EmailDetectionItem[];
  totalProcessedCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const PROCESSING_STATUSES = [
  'ALL',
  'AUTO_CREATED',
  'UPDATED_EXISTING',
  'PENDING_VERIFICATION',
  'APPROVED',
  'DISMISSED',
  'DUPLICATE_IGNORED',
  'IGNORED',
];

const CLASSIFICATION_TYPES = [
  'ALL',
  'APPLIED',
  'ASSESSMENT',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
  'AMBIGUOUS',
  'IGNORED',
];

export function GmailActivityPage() {
  const [items, setItems] = useState<EmailDetectionItem[]>([]);
  const [totalProcessedCount, setTotalProcessedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<ActivityResponse>('/gmail/activity', {
        params: { search, eventType, status, page, limit: 15 },
      });
      setItems(data.items || []);
      setTotalProcessedCount(data.totalProcessedCount ?? 0);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load Gmail activity'));
    } finally {
      setLoading(false);
    }
  }, [search, eventType, status, page]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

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
            <Mail className="w-6 h-6 text-cyan-400" /> Gmail Activity
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            All processed Gmail messages ({totalProcessedCount} unique messages scanned),
            classification results, and linked applications.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/gmail/auto-detected" className="btn-secondary text-xs">
            Auto-Detected Apps
          </Link>
          <Link to="/applications/pending" className="btn-secondary text-xs">
            Pending Verification
          </Link>
          <Link to="/gmail/duplicates" className="btn-secondary text-xs">
            Duplicates Ignored
          </Link>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search subject, sender, snippet..."
            className="input-field pl-10"
          />
        </div>

        <select
          aria-label="Filter by classification result"
          value={eventType}
          onChange={(e) => {
            setPage(1);
            setEventType(e.target.value);
          }}
          className="input-field"
        >
          {CLASSIFICATION_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === 'ALL' ? 'All Classifications' : `Classified: ${t}`}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by processing status"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="input-field"
        >
          {PROCESSING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === 'ALL' ? 'All Processing Statuses' : s.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="card-surface p-4 border-rose-500/40 bg-rose-500/10 flex items-center justify-between gap-3 text-sm text-rose-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={loadActivity} className="btn-secondary !py-1.5 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No processed Gmail messages found"
          description="Connect Gmail and run Sync Now in Settings or Dashboard, or adjust your search filters."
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
                  <th className="py-3.5 px-4">Subject & Sender</th>
                  <th className="py-3.5 px-4">Received</th>
                  <th className="py-3.5 px-4">Classification</th>
                  <th className="py-3.5 px-4">Processing Status</th>
                  <th className="py-3.5 px-4 text-right">Linked Application</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-obsidian-800/40 transition"
                  >
                    <td className="py-3.5 px-4 max-w-md">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.subject}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.senderEmail}
                      </p>
                      {item.reason && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.reason}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.receivedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-xs font-medium text-purple-300">
                        {item.detectedEventType}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {item.application ? (
                        <Link
                          to={`/applications/${item.application.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:underline"
                        >
                          {item.application.companyName} — {item.application.jobTitle}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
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
