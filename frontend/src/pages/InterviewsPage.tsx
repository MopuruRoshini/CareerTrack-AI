import { useCallback, useEffect, useState } from 'react';
import { Plus, Users, Calendar, MapPin, Edit3, Trash2, Video } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, Interview, InterviewMode, InterviewResult, InterviewRound } from '../types';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export function InterviewsPage() {
  const { showToast } = useToast();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [tab, setTab] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Interview | null>(null);

  const [form, setForm] = useState({
    applicationId: '',
    round: 'TECHNICAL' as InterviewRound,
    interviewDate: new Date().toISOString().slice(0, 10),
    interviewTime: '10:00',
    mode: 'ONLINE' as InterviewMode,
    locationOrLink: '',
    interviewer: '',
    prepNotes: '',
    questionsAsked: '',
    feedback: '',
    result: 'PENDING' as InterviewResult,
  });

  const loadData = useCallback(async () => {
    try {
      const [ivRes, appRes] = await Promise.all([
        api.get('/interviews', { params: { filter: tab } }),
        api.get('/applications', { params: { limit: 100 } }),
      ]);
      setInterviews(ivRes.data.interviews || []);
      setApps(appRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load interviews'), 'error');
    }
  }, [tab, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      applicationId: apps[0]?.id || '',
      round: 'TECHNICAL',
      interviewDate: new Date().toISOString().slice(0, 10),
      interviewTime: '10:00',
      mode: 'ONLINE',
      locationOrLink: '',
      interviewer: '',
      prepNotes: '',
      questionsAsked: '',
      feedback: '',
      result: 'PENDING',
    });
    setModalOpen(true);
  };

  const openEdit = (iv: Interview) => {
    setEditing(iv);
    setForm({
      applicationId: iv.applicationId,
      round: iv.round,
      interviewDate: iv.interviewDate.slice(0, 10),
      interviewTime: iv.interviewTime || '',
      mode: iv.mode,
      locationOrLink: iv.locationOrLink || '',
      interviewer: iv.interviewer || '',
      prepNotes: iv.prepNotes || '',
      questionsAsked: iv.questionsAsked || '',
      feedback: iv.feedback || '',
      result: iv.result,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/interviews/${editing.id}`, form);
        showToast('Interview updated.', 'success');
      } else {
        await api.post('/interviews', form);
        showToast('Interview scheduled and synced to Calendar.', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this interview record?')) return;
    try {
      await api.delete(`/interviews/${id}`);
      showToast('Interview deleted.', 'success');
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Interviews</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Schedule rounds, organize prep notes, record questions asked, and track outcomes.
          </p>
        </div>
        <button type="button" onClick={openCreate} disabled={apps.length === 0} className="btn-primary">
          <Plus className="w-4 h-4" /> Schedule Interview
        </button>
      </div>

      <div className="flex gap-2">
        {(['all', 'upcoming', 'completed'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition ${
              tab === t
                ? 'bg-purple-600 text-white'
                : 'card-surface text-slate-500 dark:text-slate-300 hover:border-purple-500/40'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {apps.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Add an application first"
          description="Interviews link directly to your job applications so everything stays organized."
        />
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No interviews scheduled"
          description="Log upcoming HR, Technical, Coding, Managerial, or Final interview rounds here."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="w-4 h-4" /> Schedule Interview
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {interviews.map((iv) => (
            <div key={iv.id} className="card-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-400">
                    {iv.round} ROUND
                  </span>
                  <h3 className="text-base font-semibold mt-2">
                    {iv.position} — {iv.companyName}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    iv.result === 'PASSED'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : iv.result === 'FAILED'
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {iv.result}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-purple-400" />
                  {new Date(iv.interviewDate).toLocaleDateString()} {iv.interviewTime || ''}
                </div>
                <div className="flex items-center gap-1.5">
                  {iv.mode === 'ONLINE' ? (
                    <Video className="w-3.5 h-3.5 text-cyan-400" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  {iv.mode} {iv.locationOrLink ? `• ${iv.locationOrLink}` : ''}
                </div>
              </div>

              {iv.interviewer && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Interviewer: <span className="text-slate-300">{iv.interviewer}</span>
                </p>
              )}
              {iv.prepNotes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-obsidian-950/60 p-3 rounded-xl">
                  <strong>Prep:</strong> {iv.prepNotes}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => openEdit(iv)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(iv.id)}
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
        title={editing ? 'Edit Interview' : 'Schedule Interview'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <div>
              <label className="block text-xs font-medium mb-1">Round</label>
              <select
                value={form.round}
                onChange={(e) => setForm({ ...form, round: e.target.value as InterviewRound })}
                className="input-field"
              >
                <option value="HR">HR</option>
                <option value="TECHNICAL">Technical</option>
                <option value="CODING">Coding</option>
                <option value="MANAGERIAL">Managerial</option>
                <option value="FINAL">Final</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date *</label>
              <input
                type="date"
                required
                value={form.interviewDate}
                onChange={(e) => setForm({ ...form, interviewDate: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Time</label>
              <input
                type="time"
                value={form.interviewTime}
                onChange={(e) => setForm({ ...form, interviewTime: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mode</label>
              <select
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value as InterviewMode })}
                className="input-field"
              >
                <option value="ONLINE">Online</option>
                <option value="ONSITE">On-site</option>
                <option value="PHONE">Phone</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Result</label>
              <select
                value={form.result}
                onChange={(e) => setForm({ ...form, result: e.target.value as InterviewResult })}
                className="input-field"
              >
                <option value="PENDING">Pending</option>
                <option value="PASSED">Passed</option>
                <option value="FAILED">Failed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Meeting Link or Location</label>
              <input
                value={form.locationOrLink}
                onChange={(e) => setForm({ ...form, locationOrLink: e.target.value })}
                placeholder="https://meet.google.com/... or Office HQ"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Interviewer</label>
              <input
                value={form.interviewer}
                onChange={(e) => setForm({ ...form, interviewer: e.target.value })}
                placeholder="Engineering Manager"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Preparation Notes</label>
            <textarea
              rows={2}
              value={form.prepNotes}
              onChange={(e) => setForm({ ...form, prepNotes: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Questions Asked</label>
              <textarea
                rows={2}
                value={form.questionsAsked}
                onChange={(e) => setForm({ ...form, questionsAsked: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Interview Feedback</label>
              <textarea
                rows={2}
                value={form.feedback}
                onChange={(e) => setForm({ ...form, feedback: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" className="btn-primary">
              {editing ? 'Update Interview' : 'Schedule Interview'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
