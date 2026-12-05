import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Sparkles, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Resume } from '../types';

type AiTab =
  | 'resume'
  | 'jd'
  | 'match'
  | 'interview'
  | 'cover-letter'
  | 'suggestions';

const TABS: Array<{ id: AiTab; label: string }> = [
  { id: 'resume', label: 'Resume Analysis' },
  { id: 'jd', label: 'JD Analysis' },
  { id: 'match', label: 'Resume-Job Match' },
  { id: 'interview', label: 'Interview Prep' },
  { id: 'cover-letter', label: 'Cover Letter' },
  { id: 'suggestions', label: 'Career Suggestions' },
];

export function AiAssistantPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const routeState = (location.state as { jobDescription?: string; resumeId?: string } | null) || null;
  const { showToast } = useToast();

  const [tab, setTab] = useState<AiTab>(routeState?.jobDescription ? 'match' : 'resume');
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; message: string } | null>(null);
  const [resumes, setResumes] = useState<Resume[]>([]);

  const [resumeId, setResumeId] = useState(routeState?.resumeId || '');
  const [resumeText, setResumeText] = useState('');
  const [companyName, setCompanyName] = useState(searchParams.get('company') || '');
  const [jobTitle, setJobTitle] = useState(searchParams.get('role') || '');
  const [jobDescription, setJobDescription] = useState(routeState?.jobDescription || '');
  const [targetRole, setTargetRole] = useState(searchParams.get('role') || '');
  const [currentSkills, setCurrentSkills] = useState('');
  const [skillGaps, setSkillGaps] = useState('');
  const [tone, setTone] = useState('professional');

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    api
      .get('/ai/status')
      .then((res) => setAiStatus(res.data))
      .catch((err) =>
        setAiStatus({
          configured: false,
          message: getApiErrorMessage(err, 'Unable to check AI configuration status.'),
        })
      );
    api.get('/documents').then((res) => setResumes(res.data.resumes || [])).catch(() => {});
  }, []);

  const runAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setResult(null);
    try {
      let endpoint = '/ai/analyze-resume';
      let payload: Record<string, unknown> = {};

      if (tab === 'resume') {
        endpoint = '/ai/analyze-resume';
        payload = { resumeId: resumeId || undefined, resumeText: resumeText || undefined, targetRole };
      } else if (tab === 'jd') {
        endpoint = '/ai/analyze-jd';
        payload = { jobDescription, jobTitle, companyName };
      } else if (tab === 'match') {
        endpoint = '/ai/match';
        payload = { resumeId: resumeId || undefined, resumeText: resumeText || undefined, jobDescription };
      } else if (tab === 'interview') {
        endpoint = '/ai/interview-prep';
        payload = { companyName, jobTitle, jobDescription };
      } else if (tab === 'cover-letter') {
        endpoint = '/ai/cover-letter';
        payload = {
          resumeId: resumeId || undefined,
          resumeText: resumeText || undefined,
          companyName,
          jobTitle,
          jobDescription,
          tone,
        };
      } else if (tab === 'suggestions') {
        endpoint = '/ai/career-suggestions';
        payload = { targetRole, currentSkills, skillGaps };
      }

      const { data } = await api.post(endpoint, payload);
      setResult(data.result);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'AI request failed'), 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-purple-400" /> AI Career Assistant
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Grounded Gemini analysis for resumes, job descriptions, compatibility scoring, interview prep, and cover letters.
        </p>
      </div>

      {aiStatus && (
        <div
          className={`card-surface p-4 flex items-start gap-3 text-sm ${
            aiStatus.configured
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-amber-500/40 bg-amber-500/10'
          }`}
        >
          {aiStatus.configured ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold">
              {aiStatus.configured ? 'Gemini API Connected' : 'Gemini API Key Not Configured'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{aiStatus.message}</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setResult(null);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white'
                : 'card-surface text-slate-500 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form onSubmit={runAction} className="card-surface p-6 space-y-4">
        {['resume', 'match', 'cover-letter'].includes(tab) && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Saved Resume (optional)</label>
                <select
                  value={resumeId}
                  onChange={(e) => setResumeId(e.target.value)}
                  className="input-field"
                >
                  <option value="">Paste text manually below...</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.versionLabel})
                    </option>
                  ))}
                </select>
              </div>
              {tab === 'resume' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Target Role (optional)</label>
                  <input
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Backend Engineer Intern"
                    className="input-field"
                  />
                </div>
              )}
              {tab === 'cover-letter' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Tone</label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="input-field"
                  >
                    <option value="professional">Professional</option>
                    <option value="enthusiastic">Enthusiastic</option>
                    <option value="concise">Concise & Direct</option>
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Resume Text {resumeId ? '(optional override)' : '*'}
              </label>
              <textarea
                rows={4}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your resume text here if not selecting an uploaded resume..."
                className="input-field"
              />
            </div>
          </div>
        )}

        {['jd', 'interview', 'cover-letter'].includes(tab) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Company Name</label>
              <input
                required={tab === 'interview' || tab === 'cover-letter'}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Job Title</label>
              <input
                required={tab === 'interview' || tab === 'cover-letter'}
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
        )}

        {['jd', 'match', 'interview', 'cover-letter'].includes(tab) && (
          <div>
            <label className="block text-xs font-medium mb-1">
              Job Description {tab === 'jd' || tab === 'match' ? '*' : '(optional)'}
            </label>
            <textarea
              rows={5}
              required={tab === 'jd' || tab === 'match'}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description..."
              className="input-field"
            />
          </div>
        )}

        {tab === 'suggestions' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Target Role *</label>
              <input
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Full-Stack Software Engineer"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Current Skills</label>
              <input
                value={currentSkills}
                onChange={(e) => setCurrentSkills(e.target.value)}
                placeholder="React, TypeScript, Node.js, PostgreSQL"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Identified Skill Gaps</label>
              <input
                value={skillGaps}
                onChange={(e) => setSkillGaps(e.target.value)}
                placeholder="Docker, Kubernetes, GraphQL"
                className="input-field"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={running} className="btn-primary">
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Run AI Analysis
          </button>
        </div>
      </form>

      {result && (
        <div className="card-surface p-6 space-y-4">
          <h2 className="text-base font-semibold text-cyan-400">AI Insights</h2>
          <div className="space-y-3 text-sm">
            {Object.entries(result).map(([key, val]) => (
              <div key={key} className="p-3.5 rounded-xl bg-slate-100 dark:bg-obsidian-950/70">
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-400 mb-1.5">
                  {key.replace(/([A-Z])/g, ' $1')}
                </p>
                {Array.isArray(val) ? (
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    {val.map((item, idx) => (
                      <li key={idx}>
                        {typeof item === 'object' && item !== null
                          ? Object.values(item).join(' — ')
                          : String(item)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                    {String(val)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
