import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Settings as SettingsIcon, Save, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { GmailSyncWidget } from '../components/gmail/GmailSyncWidget';

export function SettingsPage() {
  const { user, setUserState, theme, toggleTheme } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const gmailParam = searchParams.get('gmail');
    if (gmailParam === 'connected') {
      showToast('Gmail connected and initial sync started!', 'success');
      setSearchParams({}, { replace: true });
    } else if (gmailParam === 'error') {
      const reason = searchParams.get('reason') || 'Authorization failed';
      showToast(`Gmail connection error: ${reason}`, 'error');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, showToast]);

  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user?.notificationsEnabled ?? false
  );
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(
    user?.emailRemindersEnabled ?? false
  );
  const [deadlineReminderDays, setDeadlineReminderDays] = useState(
    String(user?.deadlineReminderDays ?? 2)
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const { data } = await api.put('/profile/settings', {
        themePreference: theme,
        notificationsEnabled,
        emailRemindersEnabled,
        deadlineReminderDays: Number(deadlineReminderDays),
      });
      setUserState(data.user);
      showToast('Preferences saved.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-purple-400" /> Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Manage appearance, notification permissions, Gmail sync, and account security.
        </p>
      </div>

      <GmailSyncWidget />

      <form onSubmit={handleSavePrefs} className="card-surface p-6 space-y-5">
        <h2 className="text-base font-semibold border-b border-slate-200 dark:border-slate-800 pb-3">
          Appearance & Notifications
        </h2>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Interface Theme</p>
            <p className="text-xs text-slate-400">
              Currently using {theme === 'dark' ? 'Dark Obsidian' : 'Light'} mode.
            </p>
          </div>
          <button type="button" onClick={toggleTheme} className="btn-secondary">
            Switch to {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Enable In-App Notifications</p>
            <p className="text-xs text-slate-400">
              Allow reminders for deadlines, interviews, assessments, and completed goals.
            </p>
          </div>
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
            className="w-4 h-4 accent-purple-500"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Email Reminder Preference</p>
            <p className="text-xs text-slate-400">Opt in to reminder digests when configured.</p>
          </div>
          <input
            type="checkbox"
            checked={emailRemindersEnabled}
            onChange={(e) => setEmailRemindersEnabled(e.target.checked)}
            className="w-4 h-4 accent-purple-500"
          />
        </label>

        <div className="max-w-xs">
          <label className="block text-xs font-medium mb-1">
            Notify Days Before Application Deadline
          </label>
          <input
            type="number"
            min={1}
            max={30}
            value={deadlineReminderDays}
            onChange={(e) => setDeadlineReminderDays(e.target.value)}
            className="input-field"
          />
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={savingPrefs} className="btn-primary">
            <Save className="w-4 h-4" /> Save Preferences
          </button>
        </div>
      </form>

      <form onSubmit={handleChangePassword} className="card-surface p-6 space-y-4">
        <h2 className="text-base font-semibold flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <KeyRound className="w-4 h-4 text-cyan-400" /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="input-field"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={savingPassword} className="btn-secondary">
            Update Password
          </button>
        </div>
      </form>
    </div>
  );
}
