import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  Trash2,
  ExternalLink,
  Calendar,
  MapPin,
  DollarSign,
  User,
  Mail,
  Phone,
  History,
  Sparkles,
  FileText,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, ApplicationStatus } from '../types';
import { PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';

const ALL_STATUSES: ApplicationStatus[] = [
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

export function ApplicationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [app, setApp] = useState<Application | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusNote, setStatusNote] = useState('');
  const [nextStatus, setNextStatus] = useState<ApplicationStatus>('APPLIED');
  const [customLabel, setCustomLabel] = useState('');

  const loadDetails = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await api.get<{ application: Application }>(`/applications/${id}`);
      setApp(data.application);
      setNextStatus(data.application.status);
      setCustomLabel(data.application.customStatusLabel || '');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Application not found'), 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await api.patch(`/applications/${id}/status`, {
        status: nextStatus,
        customStatusLabel: customLabel || null,
        note: statusNote || undefined,
      });
      setStatusNote('');
      showToast('Application status updated.', 'success');
      loadDetails();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!id || !app) return;
    if (!window.confirm(`Delete application for ${app.jobTitle} at ${app.companyName}?`)) return;
    try {
      await api.delete(`/applications/${id}`);
      showToast('Application deleted.', 'success');
      navigate('/applications');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!app) return null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/applications"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-purple-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Applications
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{app.jobTitle}</h1>
            <StatusBadge status={app.status} customLabel={app.customStatusLabel} />
            <PriorityBadge priority={app.priority} />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {app.companyName} • {app.jobType.replace('_', ' ')} • {app.workMode}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/ai-assistant?company=${encodeURIComponent(app.companyName)}&role=${encodeURIComponent(
              app.jobTitle
            )}`}
            state={{ jobDescription: app.jobDescription, resumeId: app.resumeId }}
            className="btn-secondary"
          >
            <Sparkles className="w-4 h-4 text-purple-400" /> AI Match & Prep
          </Link>
          <Link to={`/applications/${app.id}/edit`} className="btn-secondary">
            <Edit3 className="w-4 h-4" /> Edit
          </Link>
          <button
            type="button"
            onClick={handleDelete}
            className="btn-secondary text-rose-500 hover:border-rose-500/40"
          >
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card-surface p-6 space-y-4">
            <h2 className="text-base font-semibold">Application Overview</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <MapPin className="w-4 h-4 text-cyan-400" />
                <span>{app.jobLocation || 'Location not specified'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>
                  {app.salaryRange || app.stipend || 'Compensation not specified'} ({app.currency})
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Calendar className="w-4 h-4 text-purple-400" />
                <span>
                  Applied:{' '}
                  {app.applicationDate
                    ? new Date(app.applicationDate).toLocaleDateString()
                    : 'Not submitted yet'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Calendar className="w-4 h-4 text-amber-400" />
                <span>
                  Deadline:{' '}
                  {app.deadline ? new Date(app.deadline).toLocaleDateString() : 'No deadline'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              {app.jobPostingUrl && (
                <a
                  href={app.jobPostingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:underline"
                >
                  View Job Posting <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {app.companyWebsite && (
                <a
                  href={app.companyWebsite}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-400 hover:underline"
                >
                  Company Website <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {app.tags && app.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {app.tags.map((t) => (
                  <span
                    key={t.id}
                    className="rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-xs text-purple-300"
                  >
                    #{t.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {app.jobDescription && (
            <div className="card-surface p-6">
              <h2 className="text-base font-semibold mb-3">Job Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {app.jobDescription}
              </p>
            </div>
          )}

          {(app.notes || app.coverLetter) && (
            <div className="card-surface p-6 space-y-4">
              {app.notes && (
                <div>
                  <h2 className="text-base font-semibold mb-2">Notes</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                    {app.notes}
                  </p>
                </div>
              )}
              {app.coverLetter && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-semibold mb-2">Cover Letter</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                    {app.coverLetter}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Linked Interviews & Assessments */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-surface p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">Interviews ({app.interviews?.length || 0})</h3>
                <Link to="/interviews" className="text-xs text-purple-400">
                  Manage
                </Link>
              </div>
              {app.interviews && app.interviews.length > 0 ? (
                <div className="space-y-2">
                  {app.interviews.map((iv) => (
                    <div
                      key={iv.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <p className="font-semibold">
                        {iv.round} • {iv.result}
                      </p>
                      <p className="text-slate-400 mt-0.5">
                        {new Date(iv.interviewDate).toLocaleDateString()} {iv.interviewTime || ''}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No interviews logged yet.</p>
              )}
            </div>

            <div className="card-surface p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">
                  Assessments ({app.assessments?.length || 0})
                </h3>
                <Link to="/assessments" className="text-xs text-purple-400">
                  Manage
                </Link>
              </div>
              {app.assessments && app.assessments.length > 0 ? (
                <div className="space-y-2">
                  {app.assessments.map((as) => (
                    <div
                      key={as.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <p className="font-semibold">
                        {as.title} • {as.status}
                      </p>
                      <p className="text-slate-400 mt-0.5">
                        Due {new Date(as.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No assessments logged yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Status Update, Recruiter, Timeline */}
        <div className="space-y-6">
          <form onSubmit={handleStatusChange} className="card-surface p-5 space-y-3">
            <h2 className="text-base font-semibold">Update Stage</h2>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as ApplicationStatus)}
                className="input-field"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Custom Label (optional)</label>
              <input
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g. Onsite Loop"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">History Note</label>
              <input
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="e.g. Passed technical screen"
                className="input-field"
              />
            </div>
            <button type="submit" className="btn-primary w-full">
              Save Stage Change
            </button>
          </form>

          <div className="card-surface p-5 space-y-3">
            <h2 className="text-base font-semibold">Recruiter & Resume</h2>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p className="flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-purple-400" />
                {app.recruiterName || 'No recruiter listed'}
              </p>
              {app.recruiterEmail && (
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-cyan-400" />
                  {app.recruiterEmail}
                </p>
              )}
              {app.recruiterPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  {app.recruiterPhone}
                </p>
              )}
              <p className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                Resume:{' '}
                {app.resume
                  ? `${app.resume.title} (${app.resume.versionLabel})`
                  : app.resumeUsed || 'Not specified'}
              </p>
            </div>
          </div>

          <div className="card-surface p-5">
            <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
              <History className="w-4 h-4 text-cyan-400" /> Status History
            </h2>
            <div className="space-y-3">
              {(app.statusHistory || []).map((item) => (
                <div
                  key={item.id}
                  className="relative pl-4 border-l-2 border-purple-500/40 text-xs space-y-0.5"
                >
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {item.fromStatus ? `${item.fromStatus} → ` : ''}
                    {item.toStatus}
                    {item.customLabel ? ` (${item.customLabel})` : ''}
                  </p>
                  {item.note && <p className="text-slate-500 dark:text-slate-400">{item.note}</p>}
                  <p className="text-[11px] text-slate-400">
                    {new Date(item.changedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {app.emailEvidence && app.emailEvidence.length > 0 && (
            <div className="card-surface p-5 space-y-3">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Mail className="w-4 h-4 text-purple-400" /> Gmail Email Evidence
              </h2>
              <div className="space-y-3">
                {app.emailEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-400">{ev.detectedStage}</span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(ev.receivedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="font-medium text-slate-900 dark:text-white">{ev.subject}</p>
                    <p className="text-slate-400">From: {ev.senderEmail}</p>
                    {ev.referenceId && (
                      <p className="text-purple-400 font-mono">Ref: {ev.referenceId}</p>
                    )}
                    <p className="text-[10px] text-slate-500 font-mono">
                      Gmail ID: {ev.gmailMessageId}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
