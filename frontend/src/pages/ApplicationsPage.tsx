import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Download,
  Trash2,
  Eye,
  Edit3,
  Briefcase,
  MapPin,
  Calendar,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, ApplicationStatus } from '../types';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';

const STATUS_OPTIONS = [
  'ALL',
  'WISHLIST',
  'PREPARING',
  'APPLIED',
  'ASSESSMENT',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
];

export function ApplicationsPage() {
  const { showToast } = useToast();
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [jobType, setJobType] = useState('ALL');
  const [workMode, setWorkMode] = useState('ALL');
  const [sortBy, setSortBy] = useState('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchApps = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/applications', {
        params: { search, status, jobType, workMode, sortBy, sortOrder, page, limit: 20 },
      });
      setApps(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load applications'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, jobType, workMode, sortBy, sortOrder, page, showToast]);

  useEffect(() => {
    fetchApps();
  }, [fetchApps]);

  const handleQuickStatus = async (id: string, nextStatus: ApplicationStatus) => {
    try {
      await api.patch(`/applications/${id}/status`, { status: nextStatus });
      showToast(`Status updated to ${nextStatus}`, 'success');
      fetchApps();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (id: string, companyName: string) => {
    if (!window.confirm(`Delete application for ${companyName}?`)) return;
    try {
      await api.delete(`/applications/${id}`);
      showToast('Application deleted.', 'success');
      fetchApps();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const response = await api.get(`/applications/export?format=${format}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `careertrack-applications.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
      showToast(`Exported applications as ${format.toUpperCase()}.`, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Export failed'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Applications</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Search, filter, update stages, and export your full application history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => handleExport('csv')} className="btn-secondary">
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button type="button" onClick={() => handleExport('json')} className="btn-secondary">
            <Download className="w-4 h-4" /> Export JSON
          </button>
          <Link to="/applications/new" className="btn-primary">
            <Plus className="w-4 h-4" /> Add Application
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search company, role, location..."
            className="input-field pl-10"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="input-field"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s === 'ALL' ? 'All Statuses' : s}
            </option>
          ))}
        </select>

        <select
          value={jobType}
          onChange={(e) => {
            setPage(1);
            setJobType(e.target.value);
          }}
          className="input-field"
        >
          <option value="ALL">All Job Types</option>
          <option value="FULL_TIME">Full-Time</option>
          <option value="INTERNSHIP">Internship</option>
          <option value="PART_TIME">Part-Time</option>
          <option value="CONTRACT">Contract</option>
          <option value="FREELANCE">Freelance</option>
        </select>

        <select
          value={workMode}
          onChange={(e) => {
            setPage(1);
            setWorkMode(e.target.value);
          }}
          className="input-field"
        >
          <option value="ALL">All Work Modes</option>
          <option value="REMOTE">Remote</option>
          <option value="HYBRID">Hybrid</option>
          <option value="ONSITE">On-site</option>
        </select>

        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [field, ord] = e.target.value.split(':');
            setSortBy(field);
            setSortOrder(ord as 'asc' | 'desc');
          }}
          className="input-field"
        >
          <option value="updatedAt:desc">Recently Updated</option>
          <option value="applicationDate:desc">Newest Applied</option>
          <option value="deadline:asc">Earliest Deadline</option>
          <option value="companyName:asc">Company A–Z</option>
        </select>
      </div>

      {/* Applications Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No applications match your filters"
          description="Start tracking your career opportunities by adding your first job or internship application."
          action={
            <Link to="/applications/new" className="btn-primary">
              <Plus className="w-4 h-4" /> Add Application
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
                  <th className="py-3.5 px-4">Type & Mode</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4">Dates</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {apps.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-slate-50 dark:hover:bg-obsidian-800/40 transition"
                  >
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/applications/${app.id}`}
                        className="font-semibold text-slate-900 dark:text-white hover:text-purple-400 transition block"
                      >
                        {app.jobTitle}
                      </Link>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        <span>{app.companyName}</span>
                        {app.jobLocation && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {app.jobLocation}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-xs font-medium block">
                        {app.jobType.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {app.workMode}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={app.status} customLabel={app.customStatusLabel} />
                        <select
                          aria-label={`Change status for ${app.companyName}`}
                          value={app.status}
                          onChange={(e) =>
                            handleQuickStatus(app.id, e.target.value as ApplicationStatus)
                          }
                          className="text-[11px] bg-transparent border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                        >
                          {STATUS_OPTIONS.filter((s) => s !== 'ALL').map((s) => (
                            <option key={s} value={s} className="bg-obsidian-900">
                              Move to {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <PriorityBadge priority={app.priority} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {app.applicationDate && (
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Applied:{' '}
                          {new Date(app.applicationDate).toLocaleDateString()}
                        </div>
                      )}
                      {app.deadline && (
                        <div className="text-amber-500 mt-0.5">
                          Deadline: {new Date(app.deadline).toLocaleDateString()}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/applications/${app.id}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <Link
                          to={`/applications/${app.id}/edit`}
                          className="p-2 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(app.id, app.companyName)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
