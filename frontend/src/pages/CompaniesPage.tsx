import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Plus,
  Search,
  ExternalLink,
  MapPin,
  Mail,
  Edit3,
  Trash2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Company } from '../types';
import { Modal } from '../components/ui/Modal';
import { StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';

export function CompaniesPage() {
  const { showToast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);

  const [form, setForm] = useState({
    name: '',
    industry: '',
    website: '',
    careersPage: '',
    location: '',
    recruiterName: '',
    recruiterEmail: '',
    recruiterPhone: '',
    notes: '',
  });

  const loadCompanies = useCallback(async () => {
    try {
      const { data } = await api.get('/companies', { params: { search } });
      setCompanies(data.companies || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load companies'), 'error');
    }
  }, [search, showToast]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      industry: '',
      website: '',
      careersPage: '',
      location: '',
      recruiterName: '',
      recruiterEmail: '',
      recruiterPhone: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name,
      industry: c.industry || '',
      website: c.website || '',
      careersPage: c.careersPage || '',
      location: c.location || '',
      recruiterName: c.recruiterName || '',
      recruiterEmail: c.recruiterEmail || '',
      recruiterPhone: c.recruiterPhone || '',
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/companies/${editing.id}`, form);
        showToast('Company updated.', 'success');
      } else {
        await api.post('/companies', form);
        showToast('Company added.', 'success');
      }
      setModalOpen(false);
      loadCompanies();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete ${name} from your company database?`)) return;
    try {
      await api.delete(`/companies/${id}`);
      showToast('Company deleted.', 'success');
      loadCompanies();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Companies</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Your personal company database with recruiter contacts, career links, and application history.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Company
        </button>
      </div>

      <div className="card-surface p-4 relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-7 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search companies by name, industry, location..."
          className="input-field pl-10"
        />
      </div>

      {companies.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No companies saved yet"
          description="Companies are automatically added when you log applications, or you can curate target companies here."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Target Company
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {companies.map((c) => (
            <div key={c.id} className="card-surface p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{c.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {c.industry || 'Industry not specified'}
                    {c.location ? ` • ${c.location}` : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="p-2 rounded-lg text-slate-400 hover:text-purple-400"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id, c.name)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                {c.website && (
                  <a
                    href={c.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
                  >
                    Website <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {c.careersPage && (
                  <a
                    href={c.careersPage}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-purple-400 hover:underline"
                  >
                    Careers Page <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {c.recruiterEmail && (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Mail className="w-3 h-3" /> {c.recruiterName ? `${c.recruiterName}: ` : ''}
                    {c.recruiterEmail}
                  </span>
                )}
              </div>

              {c.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-obsidian-950/60 p-3 rounded-xl">
                  {c.notes}
                </p>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 mb-2">
                  Associated Applications ({c.applications?.length || 0})
                </p>
                {c.applications && c.applications.length > 0 ? (
                  <div className="space-y-1.5">
                    {c.applications.map((app) => (
                      <Link
                        key={app.id}
                        to={`/applications/${app.id}`}
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-obsidian-800/60 text-xs transition"
                      >
                        <span className="font-medium truncate">{app.jobTitle}</span>
                        <StatusBadge status={app.status} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No applications logged for this company.</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Company' : 'Add Company'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Company Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Industry</label>
              <input
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="Fintech / AI / Cloud"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Website</label>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Careers Page</label>
              <input
                value={form.careersPage}
                onChange={(e) => setForm({ ...form, careersPage: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Recruiter Name</label>
              <input
                value={form.recruiterName}
                onChange={(e) => setForm({ ...form, recruiterName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Recruiter Email</label>
              <input
                type="email"
                value={form.recruiterEmail}
                onChange={(e) => setForm({ ...form, recruiterEmail: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Recruiter Phone</label>
              <input
                value={form.recruiterPhone}
                onChange={(e) => setForm({ ...form, recruiterPhone: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Company Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary">
              {editing ? 'Update Company' : 'Save Company'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
