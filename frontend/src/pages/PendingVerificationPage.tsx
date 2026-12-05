import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MailQuestion, Trash2, Link2, Sparkles } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, ApplicationStatus, EmailDetectionItem, JobType } from '../types';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export function PendingVerificationPage() {
  const { showToast } = useToast();
  const [detections, setDetections] = useState<EmailDetectionItem[]>([]);
  const [existingApps, setExistingApps] = useState<Application[]>([]);
  const [filter, setFilter] = useState<'PENDING_VERIFICATION' | 'ALL'>('PENDING_VERIFICATION');

  const [reviewItem, setReviewItem] = useState<EmailDetectionItem | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [status, setStatus] = useState<ApplicationStatus>('APPLIED');
  const [jobType, setJobType] = useState<JobType>('FULL_TIME');
  const [existingApplicationId, setExistingApplicationId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [detRes, appRes] = await Promise.all([
        api.get('/gmail/detections', { params: { status: filter } }),
        api.get('/applications', { params: { limit: 100 } }),
      ]);
      setDetections(detRes.data.detections || []);
      setExistingApps(appRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load Gmail detections'), 'error');
    }
  }, [filter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openApproveModal = (item: EmailDetectionItem) => {
    setReviewItem(item);
    setCompanyName(item.extractedData?.companyName || '');
    setJobTitle(item.extractedData?.jobTitle || '');
    setStatus(
      (['APPLIED', 'ASSESSMENT', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'REJECTED'].includes(
        item.detectedEventType
      )
        ? item.detectedEventType
        : 'APPLIED') as ApplicationStatus
    );
    setJobType(item.extractedData?.jobType || 'FULL_TIME');
    setExistingApplicationId('');
  };

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    setSubmitting(true);
    try {
      await api.post(`/gmail/detections/${reviewItem.id}/approve`, {
        ...(existingApplicationId
          ? { existingApplicationId, status }
          : { companyName, jobTitle, status, jobType }),
      });
      showToast('Detection verified and saved to your tracker.', 'success');
      setReviewItem(null);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismiss = async (id: string) => {
    try {
      await api.post(`/gmail/detections/${id}/dismiss`);
      showToast('Detection dismissed.', 'info');
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MailQuestion className="w-6 h-6 text-amber-400" /> Pending Verification
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Review ambiguous or incomplete emails detected from Gmail before adding them to your tracker.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter('PENDING_VERIFICATION')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              filter === 'PENDING_VERIFICATION'
                ? 'bg-purple-600 text-white'
                : 'card-surface text-slate-400'
            }`}
          >
            Pending Review
          </button>
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              filter === 'ALL' ? 'bg-purple-600 text-white' : 'card-surface text-slate-400'
            }`}
          >
            All Detection History
          </button>
        </div>
      </div>

      {detections.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={
            filter === 'PENDING_VERIFICATION'
              ? 'No emails pending verification'
              : 'No Gmail detections yet'
          }
          description="Connect Gmail in Settings and run Sync Now. High-confidence confirmations are added automatically, while uncertain ones appear here."
          action={
            <Link to="/settings" className="btn-primary">
              Go to Gmail Settings
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {detections.map((d) => (
            <div key={d.id} className="card-surface p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-purple-300">
                      {d.detectedEventType}
                    </span>
                    <span className="rounded-full bg-slate-500/15 px-2.5 py-0.5 text-[11px] text-slate-300">
                      Confidence: {d.confidence} ({d.confidenceScore}%)
                    </span>
                    <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] text-cyan-300">
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {d.subject}
                  </h3>
                  <p className="text-xs text-slate-400">
                    From: {d.senderEmail} • Received: {new Date(d.receivedAt).toLocaleString()}
                  </p>
                </div>

                {d.status === 'PENDING_VERIFICATION' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openApproveModal(d)}
                      className="btn-primary !py-2 !px-3.5 text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify & Add
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismiss(d.id)}
                      className="btn-secondary !py-2 !px-3 text-xs text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Dismiss
                    </button>
                  </div>
                ) : (
                  d.application && (
                    <Link
                      to={`/applications/${d.application.id}`}
                      className="btn-secondary !py-1.5 !px-3 text-xs shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5" /> View Application
                    </Link>
                  )
                )}
              </div>

              {d.snippet && (
                <p className="text-xs text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-obsidian-950/60 p-3 rounded-xl">
                  {d.snippet}
                </p>
              )}

              <div className="flex flex-wrap gap-4 text-xs text-slate-400 pt-1">
                <span>
                  Extracted Company:{' '}
                  <strong className="text-slate-200">
                    {d.extractedData?.companyName || 'Not detected'}
                  </strong>
                </span>
                <span>
                  Extracted Role:{' '}
                  <strong className="text-slate-200">
                    {d.extractedData?.jobTitle || 'Not detected'}
                  </strong>
                </span>
                {d.reason && <span className="text-amber-400">Note: {d.reason}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title="Verify & Save Detected Application"
        subtitle={reviewItem?.subject}
      >
        <form onSubmit={handleApprove} className="space-y-4">
          {existingApps.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1">
                Link to Existing Application (optional)
              </label>
              <select
                value={existingApplicationId}
                onChange={(e) => setExistingApplicationId(e.target.value)}
                className="input-field"
              >
                <option value="">Create a new application record...</option>
                {existingApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.companyName} — {a.jobTitle} ({a.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!existingApplicationId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Company Name *</label>
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Job / Internship Role *</label>
                <input
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Job Type</label>
                <select
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as JobType)}
                  className="input-field"
                >
                  <option value="FULL_TIME">Full-Time</option>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="PART_TIME">Part-Time</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="FREELANCE">Freelance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Application Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="input-field"
                >
                  <option value="APPLIED">Applied</option>
                  <option value="ASSESSMENT">Assessment</option>
                  <option value="SHORTLISTED">Shortlisted</option>
                  <option value="INTERVIEW">Interview</option>
                  <option value="OFFER">Offer</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
            </div>
          )}

          {existingApplicationId && (
            <div>
              <label className="block text-xs font-medium mb-1">Updated Application Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className="input-field"
              >
                <option value="APPLIED">Applied</option>
                <option value="ASSESSMENT">Assessment</option>
                <option value="SHORTLISTED">Shortlisted</option>
                <option value="INTERVIEW">Interview</option>
                <option value="OFFER">Offer</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReviewItem(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Saving...' : 'Confirm & Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
