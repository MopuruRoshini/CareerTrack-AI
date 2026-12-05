import { useCallback, useEffect, useState } from 'react';
import { Target, Plus, Trash2, PlusCircle, MinusCircle, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CareerGoal } from '../types';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

const PRESETS = [
  { title: 'Apply to 10 jobs per week', category: 'APPLICATIONS', targetValue: 10, unit: 'applications' },
  { title: 'Complete 3 certifications', category: 'CERTIFICATIONS', targetValue: 3, unit: 'certifications' },
  { title: 'Attend 5 interviews', category: 'INTERVIEWS', targetValue: 5, unit: 'interviews' },
  { title: 'Complete a portfolio project', category: 'PROJECTS', targetValue: 1, unit: 'project' },
];

export function GoalsPage() {
  const { showToast } = useToast();
  const [goals, setGoals] = useState<CareerGoal[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'APPLICATIONS',
    targetValue: '10',
    currentValue: '0',
    unit: 'items',
    deadline: '',
  });

  const loadGoals = useCallback(async () => {
    try {
      const { data } = await api.get('/goals');
      setGoals(data.goals || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load goals'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const createGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/goals', {
        ...form,
        targetValue: Number(form.targetValue),
        currentValue: Number(form.currentValue),
        deadline: form.deadline || null,
      });
      showToast('Career goal created.', 'success');
      setModalOpen(false);
      loadGoals();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const adjustProgress = async (goalId: string, delta: number) => {
    try {
      await api.patch(`/goals/${goalId}/progress`, { delta });
      loadGoals();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const deleteGoal = async (id: string) => {
    if (!window.confirm('Delete this career goal?')) return;
    try {
      await api.delete(`/goals/${id}`);
      showToast('Goal deleted.', 'success');
      loadGoals();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const chartData = goals.map((g) => ({
    name: g.title.slice(0, 18),
    progress: Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Career Goals</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Set measurable milestones for applications, interviews, certifications, and projects.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({
              title: '',
              description: '',
              category: 'APPLICATIONS',
              targetValue: '10',
              currentValue: '0',
              unit: 'applications',
              deadline: '',
            });
            setModalOpen(true);
          }}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" /> New Goal
        </button>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.title}
            type="button"
            onClick={() => {
              setForm({
                title: p.title,
                description: '',
                category: p.category,
                targetValue: String(p.targetValue),
                currentValue: '0',
                unit: p.unit,
                deadline: '',
              });
              setModalOpen(true);
            }}
            className="btn-secondary !py-1.5 !px-3 text-xs"
          >
            + {p.title}
          </button>
        ))}
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No career goals yet"
          description="Use one of the presets above or create a custom career target to track your momentum."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
            {goals.map((g) => {
              const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
              return (
                <div key={g.id} className="card-surface p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                        {g.category}
                      </span>
                      <h3 className="text-base font-semibold mt-0.5 flex items-center gap-1.5">
                        {g.title}
                        {g.status === 'COMPLETED' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteGoal(g.id)}
                      className="text-slate-400 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {g.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{g.description}</p>
                  )}

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span>
                        {g.currentValue} / {g.targetValue} {g.unit}
                      </span>
                      <span className="font-semibold text-cyan-400">{pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 via-blue-500 to-cyan-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] text-slate-400">
                      {g.deadline ? `Target: ${new Date(g.deadline).toLocaleDateString()}` : 'Ongoing'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustProgress(g.id, -1)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                        aria-label="Decrease progress"
                      >
                        <MinusCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustProgress(g.id, 1)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-cyan-400"
                        aria-label="Increase progress"
                      >
                        <PlusCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card-surface p-5">
            <h2 className="text-base font-semibold mb-4">Goal Completion (%)</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical">
                  <XAxis type="number" domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                  <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} width={110} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="progress" fill="#10b981" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Career Goal">
        <form onSubmit={createGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Goal Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-field"
              >
                <option value="APPLICATIONS">Applications</option>
                <option value="INTERVIEWS">Interviews</option>
                <option value="CERTIFICATIONS">Certifications</option>
                <option value="SKILLS">Skills & Learning</option>
                <option value="PROJECTS">Portfolio Projects</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Unit</label>
              <input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Current Progress</label>
              <input
                type="number"
                min={0}
                value={form.currentValue}
                onChange={(e) => setForm({ ...form, currentValue: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Value *</label>
              <input
                type="number"
                min={1}
                required
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deadline (optional)</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary">
              Save Goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
