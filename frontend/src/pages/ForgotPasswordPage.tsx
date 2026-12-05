import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Rocket, KeyRound, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [devTokenNotice, setDevTokenNotice] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post<{ message: string; devResetToken?: string }>(
        '/auth/forgot-password',
        { email }
      );
      showToast(data.message, 'success');
      if (data.devResetToken) {
        setDevTokenNotice(data.devResetToken);
        setToken(data.devResetToken);
      }
      setStep('reset');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post<{ message: string }>('/auth/reset-password', {
        token,
        password,
      });
      showToast(data.message, 'success');
      navigate('/login');
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-slate-50 dark:bg-obsidian-950">
      <div className="w-full max-w-md card-surface p-8">
        <Link to="/" className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center text-white">
            <Rocket className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-lg">CareerTrack AI</span>
        </Link>

        <div className="flex items-center gap-2 mb-2">
          <KeyRound className="w-5 h-5 text-purple-400" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {step === 'request' ? 'Reset Password' : 'Enter Reset Token'}
          </h1>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          {step === 'request'
            ? 'Enter your account email to generate a secure password reset token.'
            : 'Provide your reset token and choose a new password (min 8 characters).'}
        </p>

        {devTokenNotice && (
          <div className="mb-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-700 dark:text-cyan-200">
            <div className="flex items-center gap-1.5 font-semibold mb-1">
              <CheckCircle2 className="w-4 h-4" /> Development Reset Token Generated
            </div>
            <p className="break-all font-mono">{devTokenNotice}</p>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Request Reset Token'}
            </button>
            <button
              type="button"
              onClick={() => setStep('reset')}
              className="w-full text-xs text-slate-500 hover:text-purple-400 transition"
            >
              Already have a reset token? Enter it here
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5">Reset Token</label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                className="input-field font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="input-field"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Update Password'}
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
