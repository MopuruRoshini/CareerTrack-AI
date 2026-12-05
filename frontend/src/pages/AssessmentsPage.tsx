import { useCallback, useEffect, useState } from 'react';
import { Plus, ClipboardCheck, Edit3, Trash2, ExternalLink } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, Assessment, AssessmentStatus } from '../types';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export function AssessmentsPage() {
  const { showToast } = useToast();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assessment | null>(null);

  const [form, setForm] = useState({
    applicationId: '',
    title: '',
    platform: '',
    assessmentType: 'CODING',
    dueDate: new Date().toISOString().slice(0, 10),
    durationMinutes: '90',
    submissionUrl: '',
    score: '',
    status: 'PENDING' as AssessmentStatus,
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [asRes, appRes] = await Promise.all([
        api.get('/assessments'),
        api.get('/applications', { params: { limit: 100 } }),
      ]);
      setAssessments(asRes.data.assessments || []);
      setApps(appRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load assessments'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      applicationId: apps[0]?.id || '',
      title: '',
      platform: '',
      assessmentType: 'CODING',
      dueDate: new Date().toISOString().slice(0, 10),
      durationMinutes: '90',
      submissionUrl: '',
      score: '',
      status: 'PENDING',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: Assessment) => {
    setEditing(a);
    setForm({
      applicationId: a.applicationId,
      title: a.title,
      platform: a.platform || '',
      assessmentType: a.assessmentType,
      dueDate: a.dueDate.slice(0, 10),
      durationMinutes: a.durationMinutes ? String(a.durationMinutes) : '',
      submissionUrl: a.submissionUrl || '',
      score: a.score || '',
      status: a.status,
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
      };
      if (editing) {
        await api.put(`/assessments/${editing.id}`, payload);
        showToast('Assessment updated.', 'success');
      } else {
        await api.post('/assessments', payload);
        showToast('Assessment added and synced to Calendar.', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this assessment?')) return;
    try {
      await api.delete(`/assessments/${id}`);
      showToast('Assessment deleted.', 'success');
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Assessments</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track online coding tests, take-home assignments, deadlines, and scores.
          </p>
        </div>
        <button type="button" onClick={openCreate} disabled={apps.length === 0} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Assessment
        </button>
      </div>

      {apps.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Add an application first"
          description="Link coding assessments and take-home challenges directly to your applications."
        />
      ) : assessments.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No assessments tracked"
          description="Add HackerRank, Codility, or take-home assignment deadlines so you never miss one."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Assessment
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {assessments.map((a) => (
            <div key={a.id} className="card-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                    {a.platform || a.assessmentType}
                  </span>
                  <h3 className="text-base font-semibold mt-1">{a.title}</h3>
                  <p className="text-xs text-slate-400">
                    {a.application?.companyName} — {a.application?.jobTitle}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    a.status === 'COMPLETED'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : a.status === 'MISSED'
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {a.status}
                </span>
              </div>

              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <p>Due: {new Date(a.dueDate).toLocaleDateString()}</p>
                {a.durationMinutes && <p>Duration: {a.durationMinutes} mins</p>}
                {a.score && <p className="text-cyan-400 font-semibold">Score: {a.score}</p>}
              </div>

              {a.submissionUrl && (
                <a
                  href={a.submissionUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline"
                >
                  Submission / Test Link <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => openEdit(a)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  className="btn-secondary !py-1.5 !px-3 text-xs text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Assessment' : 'Add Assessment'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Application *</label>
            <select
              required
              value={form.applicationId}
              onChange={(e) => setForm({ ...form, applicationId: e.target.value })}
              className="input-field"
            >
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.companyName} — {a.jobTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Backend OA"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Platform</label>
              <input
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
                placeholder="HackerRank / CodeSignal"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (mins)</label>
              <input
                type="number"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AssessmentStatus })}
                className="input-field"
              >
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="MISSED">Missed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Score / Result</label>
              <input
                value={form.score}
                onChange={(e) => setForm({ ...form, score: e.target.value })}
                placeholder="e.g. 100%, 4/4 tests"
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Test / Submission URL</label>
            <input
              value={form.submissionUrl}
              onChange={(e) => setForm({ ...form, submissionUrl: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary">
              {editing ? 'Update Assessment' : 'Save Assessment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
