import { useState } from 'react';
import { UserCircle, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';

export function ProfilePage() {
  const { user, setUserState } = useAuth();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || '',
    headline: user?.headline || '',
    bio: user?.bio || '',
    location: user?.location || '',
    targetRole: user?.targetRole || '',
    targetSalary: user?.targetSalary || '',
    portfolioUrl: user?.portfolioUrl || '',
    linkedinUrl: user?.linkedinUrl || '',
    githubUrl: user?.githubUrl || '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/profile', form);
      setUserState(data.user);
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-cyan-500 text-white text-2xl font-bold flex items-center justify-center shadow-glow-purple">
          {(user?.name || 'U').charAt(0).toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCircle className="w-6 h-6 text-purple-400" /> User Profile
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="card-surface p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Headline</label>
            <input
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="CS Grad '26 | Full-Stack & Cloud"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Role</label>
            <input
              value={form.targetRole}
              onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
              placeholder="Software Engineer"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Compensation</label>
            <input
              value={form.targetSalary}
              onChange={(e) => setForm({ ...form, targetSalary: e.target.value })}
              placeholder="$110k+ or $55/hr"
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
            <label className="block text-xs font-medium mb-1">Portfolio URL</label>
            <input
              value={form.portfolioUrl}
              onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">LinkedIn URL</label>
            <input
              value={form.linkedinUrl}
              onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">GitHub URL</label>
            <input
              value={form.githubUrl}
              onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
              className="input-field"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Bio / Career Summary</label>
          <textarea
            rows={4}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="input-field"
          />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" /> Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}
