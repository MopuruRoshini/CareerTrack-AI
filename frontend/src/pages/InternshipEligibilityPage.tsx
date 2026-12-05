import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileUp,
  Filter,
  GitCompare,
  GraduationCap,
  History,
  Link2,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import {
  CompatibilityState,
  EligibilityCheckItem,
  EligibilityVerdict,
  OpportunityItem,
  OpportunityPaidStatus,
  StudentInternshipExpItem,
  StudentProfile,
  StudentProjectItem,
  WorkMode,
} from '../types';

type TabKey = 'checker' | 'profile' | 'opportunities' | 'history';
type InputMode = 'paste' | 'url' | 'upload' | 'saved';

function VerdictBadge({ verdict }: { verdict: EligibilityVerdict }) {
  if (verdict === 'ELIGIBLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Eligible
      </span>
    );
  }
  if (verdict === 'NOT_ELIGIBLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/35 px-3 py-1 text-xs font-semibold text-rose-400">
        <XCircle className="w-3.5 h-3.5" />
        Not Eligible
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-3 py-1 text-xs font-semibold text-amber-300">
      <AlertTriangle className="w-3.5 h-3.5" />
      Needs Manual Verification
    </span>
  );
}

function StatePill({ state }: { state: CompatibilityState }) {
  if (state === 'MATCH') {
    return (
      <span className="rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium">
        Match
      </span>
    );
  }
  if (state === 'MISMATCH') {
    return (
      <span className="rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 px-2 py-0.5 text-[11px] font-medium">
        Mismatch
      </span>
    );
  }
  return (
    <span className="rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[11px] font-medium">
      Unknown / Verify
    </span>
  );
}

function PaidBadge({ status }: { status: OpportunityPaidStatus }) {
  if (status === 'PAID') {
    return (
      <span className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
        Paid Internship
      </span>
    );
  }
  if (status === 'UNPAID') {
    return (
      <span className="rounded-full bg-slate-500/15 border border-slate-500/30 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
        Unpaid
      </span>
    );
  }
  return (
    <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
      Stipend Unknown
    </span>
  );
}

export function InternshipEligibilityPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<TabKey>('checker');
  const [loading, setLoading] = useState(true);

  // Data state
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [history, setHistory] = useState<EligibilityCheckItem[]>([]);
  const [currentCheck, setCurrentCheck] = useState<EligibilityCheckItem | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Opportunity input state
  const [inputMode, setInputMode] = useState<InputMode>('paste');
  const [rawDescription, setRawDescription] = useState('');
  const [applicationUrl, setApplicationUrl] = useState('');
  const [selectedOpportunityId, setSelectedOpportunityId] = useState('');
  const [companyHint, setCompanyHint] = useState('');
  const [roleHint, setRoleHint] = useState('');
  const [checking, setChecking] = useState(false);
  const [extractingFile, setExtractingFile] = useState(false);

  // Filter & Compare state
  const [paidFilter, setPaidFilter] = useState<string>('ALL');
  const [workModeFilter, setWorkModeFilter] = useState<string>('ALL');
  const [minStipendFilter, setMinStipendFilter] = useState<string>('');
  const [maxDurationFilter, setMaxDurationFilter] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [comparisonResult, setComparisonResult] = useState<
    Array<{
      opportunity: OpportunityItem;
      evaluation: {
        overallScore: number;
        verdict: EligibilityVerdict;
        skillsMatchPercent: number;
        missingSkills: string[];
        failedRequirements: string[];
      };
    }>
  >([]);

  // Editable Profile form state
  const [skillsInput, setSkillsInput] = useState('');
  const [certsInput, setCertsInput] = useState('');
  const [preferredRolesInput, setPreferredRolesInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, oppRes, histRes] = await Promise.all([
        api.get<{ profile: StudentProfile }>('/eligibility/profile'),
        api.get<{ opportunities: OpportunityItem[] }>('/eligibility/opportunities'),
        api.get<{ checks: EligibilityCheckItem[] }>('/eligibility/history'),
      ]);
      const p = profRes.data.profile;
      setProfile(p);
      setSkillsInput((p.technicalSkills || []).join(', '));
      setCertsInput((p.certifications || []).join(', '));
      setPreferredRolesInput((p.preferredRoles || []).join(', '));
      setOpportunities(oppRes.data.opportunities || []);
      setHistory(histRes.data.checks || []);
      if (histRes.data.checks?.length && !currentCheck) {
        setCurrentCheck(histRes.data.checks[0]);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load eligibility workspace'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const fetchFilteredOpportunities = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (paidFilter !== 'ALL') params.paidStatus = paidFilter;
      if (workModeFilter !== 'ALL') params.workMode = workModeFilter;
      if (minStipendFilter) params.minStipend = minStipendFilter;
      if (maxDurationFilter) params.maxDurationMonths = maxDurationFilter;
      if (searchFilter.trim()) params.search = searchFilter.trim();
      const res = await api.get<{ opportunities: OpportunityItem[] }>('/eligibility/opportunities', {
        params,
      });
      setOpportunities(res.data.opportunities || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to filter opportunities'), 'error');
    }
  }, [paidFilter, workModeFilter, minStipendFilter, maxDurationFilter, searchFilter, showToast]);

  useEffect(() => {
    if (!loading) {
      fetchFilteredOpportunities();
    }
  }, [paidFilter, workModeFilter, minStipendFilter, maxDurationFilter, searchFilter]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    try {
      const parseCsv = (val: string) =>
        val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const res = await api.put<{ profile: StudentProfile }>('/eligibility/profile', {
        ...profile,
        technicalSkills: parseCsv(skillsInput),
        certifications: parseCsv(certsInput),
        preferredRoles: parseCsv(preferredRolesInput),
      });
      setProfile(res.data.profile);
      showToast('Student eligibility profile saved', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update student profile'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (companyHint) formData.append('company', companyHint);
      if (roleHint) formData.append('role', roleHint);

      const res = await api.post<{ extracted: { rawDescription?: string; company?: string; role?: string } }>(
        '/eligibility/opportunities/extract',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setRawDescription(res.data.extracted.rawDescription || '');
      if (res.data.extracted.company && res.data.extracted.company !== 'Unspecified Company') {
        setCompanyHint(res.data.extracted.company);
      }
      if (res.data.extracted.role && res.data.extracted.role !== 'Unspecified Role') {
        setRoleHint(res.data.extracted.role);
      }
      setInputMode('paste');
      showToast(`Extracted job description from ${file.name}. Review and run check.`, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to extract document text'), 'error');
    } finally {
      setExtractingFile(false);
    }
  };

  const handleRunEligibilityCheck = async (overrideOpportunityId?: string) => {
    setChecking(true);
    setWarnings([]);
    try {
      const payload: Record<string, unknown> = { saveOpportunity: true };
      if (overrideOpportunityId) {
        payload.opportunityId = overrideOpportunityId;
      } else if (inputMode === 'saved') {
        if (!selectedOpportunityId) {
          showToast('Select a saved opportunity first', 'error');
          setChecking(false);
          return;
        }
        payload.opportunityId = selectedOpportunityId;
      } else {
        if (rawDescription.trim()) payload.rawDescription = rawDescription.trim();
        if (applicationUrl.trim()) payload.applicationUrl = applicationUrl.trim();
        if (companyHint.trim() || roleHint.trim()) {
          payload.opportunity = {
            ...(companyHint.trim() ? { company: companyHint.trim() } : {}),
            ...(roleHint.trim() ? { role: roleHint.trim() } : {}),
          };
        }
      }

      const res = await api.post<{
        check: EligibilityCheckItem;
        warnings?: string[];
      }>('/eligibility/check', payload);

      setCurrentCheck(res.data.check);
      setWarnings(res.data.warnings || []);
      setActiveTab('checker');
      await loadAllData();
      showToast('Eligibility analysis completed', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Eligibility check failed'), 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleAddToApplications = async (checkId: string) => {
    try {
      const res = await api.post<{ application: { id: string }; alreadyExists: boolean }>(
        `/eligibility/checks/${checkId}/add-to-applications`
      );
      if (res.data.alreadyExists) {
        showToast('This opportunity is already tracked in your Applications.', 'info');
      } else {
        showToast('Added opportunity to your Applications dashboard!', 'success');
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not add to applications'), 'error');
    }
  };

  const handleExportReport = async (checkId: string, format: 'md' | 'json') => {
    try {
      const res = await api.get(`/eligibility/checks/${checkId}/export`, {
        params: { format },
        responseType: 'blob',
      });
      const blob = new Blob([res.data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eligibility-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${format.toUpperCase()} eligibility report`, 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to export report'), 'error');
    }
  };

  const handleCompare = async () => {
    if (compareIds.length < 2) {
      showToast('Select at least 2 saved opportunities to compare', 'error');
      return;
    }
    try {
      const res = await api.post<{ comparison: typeof comparisonResult }>('/eligibility/compare', {
        opportunityIds: compareIds,
      });
      setComparisonResult(res.data.comparison || []);
      showToast('Generated side-by-side eligibility comparison', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Comparison failed'), 'error');
    }
  };

  const handleDeleteOpportunity = async (id: string) => {
    try {
      await api.delete(`/eligibility/opportunities/${id}`);
      setCompareIds((prev) => prev.filter((item) => item !== id));
      await fetchFilteredOpportunities();
      showToast('Saved opportunity removed', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const handleDeleteCheck = async (id: string) => {
    try {
      await api.delete(`/eligibility/history/${id}`);
      setHistory((prev) => prev.filter((h) => h.id !== id));
      if (currentCheck?.id === id) setCurrentCheck(null);
      showToast('Eligibility check removed', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  const chartData = currentCheck
    ? [
        { name: 'Overall', score: currentCheck.overallScore },
        { name: 'Skills', score: currentCheck.skillsMatchPercent },
        {
          name: 'Degree',
          score: currentCheck.degreeCompatible === 'MATCH' ? 100 : currentCheck.degreeCompatible === 'UNKNOWN' ? 50 : 15,
        },
        {
          name: 'CGPA',
          score: currentCheck.cgpaCompatible === 'MATCH' ? 100 : currentCheck.cgpaCompatible === 'UNKNOWN' ? 50 : 15,
        },
        {
          name: 'Backlogs',
          score: currentCheck.backlogCompatible === 'MATCH' ? 100 : currentCheck.backlogCompatible === 'UNKNOWN' ? 50 : 15,
        },
      ]
    : [];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-purple-500/10 border border-purple-500/25 px-3 py-1 text-xs font-semibold text-purple-300 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Mandatory vs Preferred Eligibility Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            Internship Eligibility Checker
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Verify academic cutoffs, skill alignment, backlogs, and paid internship filters against your saved profile.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'checker', label: 'Eligibility Check', icon: Sparkles },
              { key: 'profile', label: 'Student Profile', icon: GraduationCap },
              { key: 'opportunities', label: `Paid & Saved (${opportunities.length})`, icon: Filter },
              { key: 'history', label: `History (${history.length})`, icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition ${
                  activeTab === t.key
                    ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-glow-purple'
                    : 'btn-secondary'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CHECKER */}
      {activeTab === 'checker' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Input Panel */}
          <div className="xl:col-span-5 card-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Opportunity Input
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="text-xs text-cyan-400 hover:underline flex items-center gap-1"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {profile?.cgpa ? `CGPA ${profile.cgpa} · ${profile.branch || 'Profile Ready'}` : 'Complete Student Profile'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'paste', label: 'Paste JD', icon: ClipboardList },
                  { id: 'url', label: 'Job URL', icon: Link2 },
                  { id: 'upload', label: 'Upload JD', icon: FileUp },
                  { id: 'saved', label: 'Saved List', icon: Briefcase },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInputMode(m.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 text-xs font-medium border transition ${
                      inputMode === m.id
                        ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                        : 'border-slate-700/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Company (optional override)
                </label>
                <input
                  type="text"
                  value={companyHint}
                  onChange={(e) => setCompanyHint(e.target.value)}
                  placeholder="e.g., Razorpay"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Role (optional override)
                </label>
                <input
                  type="text"
                  value={roleHint}
                  onChange={(e) => setRoleHint(e.target.value)}
                  placeholder="e.g., Backend Intern"
                  className="input-field"
                />
              </div>
            </div>

            {inputMode === 'paste' && (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Paste Job / Internship Description
                </label>
                <textarea
                  rows={8}
                  value={rawDescription}
                  onChange={(e) => setRawDescription(e.target.value)}
                  placeholder="Paste eligibility requirements, CGPA cutoff, branch, graduation year, required skills, stipend, duration..."
                  className="input-field"
                />
              </div>
            )}

            {inputMode === 'url' && (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Job Application URL
                </label>
                <input
                  type="url"
                  value={applicationUrl}
                  onChange={(e) => setApplicationUrl(e.target.value)}
                  placeholder="https://careers.company.com/intern-role"
                  className="input-field"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  Public pages are fetched automatically; login-gated portals prompt you to paste the text directly.
                </p>
              </div>
            )}

            {inputMode === 'upload' && (
              <div className="border-2 border-dashed border-slate-700/80 rounded-2xl p-6 text-center space-y-2">
                <FileUp className="w-8 h-8 text-purple-400 mx-auto" />
                <p className="text-sm font-medium text-slate-200">
                  Upload PDF, DOCX, DOC, or TXT Job Description
                </p>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={handleFileUpload}
                  className="block mx-auto text-xs text-slate-400"
                />
                {extractingFile && <p className="text-xs text-cyan-400">Extracting document text...</p>}
              </div>
            )}

            {inputMode === 'saved' && (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Select Saved Opportunity
                </label>
                <select
                  value={selectedOpportunityId}
                  onChange={(e) => setSelectedOpportunityId(e.target.value)}
                  className="input-field"
                >
                  <option value="">-- Choose an opportunity --</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.company} — {opp.role} ({opp.paidStatus})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 space-y-1">
                {warnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={checking}
              onClick={() => handleRunEligibilityCheck()}
              className="btn-primary w-full"
            >
              <Sparkles className="w-4 h-4" />
              {checking ? 'Evaluating Mandatory & Skill Gates...' : 'Run Eligibility Check'}
            </button>
          </div>

          {/* Results Panel */}
          <div className="xl:col-span-7 space-y-5">
            {!currentCheck ? (
              <EmptyState
                icon={ShieldAlert}
                title="No Eligibility Analysis Yet"
                description="Paste an internship description, enter an application URL, or upload a JD document to evaluate mandatory cutoffs and skill alignment."
              />
            ) : (
              <div className="card-surface p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-800/80 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <VerdictBadge verdict={currentCheck.verdict} />
                      <PaidBadge status={currentCheck.paidClassification} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-2">
                      {currentCheck.role} · {currentCheck.company}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">{currentCheck.breakdown?.summary}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs text-slate-400">Overall Score</p>
                      <p className="text-3xl font-display font-bold bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
                        {currentCheck.overallScore}%
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions Row */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddToApplications(currentCheck.id)}
                    className="btn-primary text-xs py-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add to Applications
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport(currentCheck.id, 'md')}
                    className="btn-secondary text-xs py-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Markdown Report
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport(currentCheck.id, 'json')}
                    className="btn-secondary text-xs py-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                </div>

                {/* Compatibility Chart */}
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '12px',
                        }}
                      />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.score >= 70 ? '#22d3ee' : entry.score >= 45 ? '#a855f7' : '#f43f5e'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Mandatory Requirements Matrix */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Mandatory Eligibility Requirements
                  </h3>
                  <div className="space-y-2">
                    {(currentCheck.breakdown?.mandatory || []).map((row, i) => (
                      <div
                        key={i}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-obsidian-950/50 p-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-200">{row.criterion}</p>
                          <p className="text-xs text-slate-400 mt-0.5">{row.detail}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-400">
                            Req: <strong className="text-slate-200">{row.requiredValue}</strong> · You:{' '}
                            <strong className="text-slate-200">{row.studentValue}</strong>
                          </span>
                          <StatePill state={row.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preferred Requirements Matrix */}
                {(currentCheck.breakdown?.preferred || []).length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                      Preferred Criteria (Non-Blocking)
                    </h3>
                    <div className="space-y-2">
                      {currentCheck.breakdown.preferred.map((row, i) => (
                        <div
                          key={i}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-800/60 bg-obsidian-950/30 p-3"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-300">{row.criterion}</p>
                            <p className="text-xs text-slate-400 mt-0.5">{row.detail}</p>
                          </div>
                          <StatePill state={row.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Failed / Missing Skills / Recommendations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                      Failed Mandatory Gates & Missing Skills
                    </h4>
                    {currentCheck.failedRequirements.length === 0 && currentCheck.missingSkills.length === 0 ? (
                      <p className="text-xs text-emerald-300">No mandatory failures or missing required skills.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-rose-200 list-disc pl-4">
                        {currentCheck.failedRequirements.map((item, idx) => (
                          <li key={`f-${idx}`}>{item}</li>
                        ))}
                        {currentCheck.missingSkills.map((skill, idx) => (
                          <li key={`s-${idx}`}>Missing required skill: {skill}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      Verification Notes & Recommended Improvements
                    </h4>
                    <ul className="space-y-1 text-xs text-slate-200 list-disc pl-4">
                      {currentCheck.verificationNeededItems.map((item, idx) => (
                        <li key={`v-${idx}`} className="text-amber-200">
                          Verify: {item}
                        </li>
                      ))}
                      {currentCheck.recommendedImprovements.map((item, idx) => (
                        <li key={`r-${idx}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT PROFILE */}
      {activeTab === 'profile' && profile && (
        <form onSubmit={handleSaveProfile} className="card-surface p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Reusable Student Career Profile</h2>
              <p className="text-xs text-slate-400">
                Used automatically across Internship Eligibility Checks, Campus Placement matching, and AI Voice Assistant tools.
              </p>
            </div>
            <button type="submit" disabled={savingProfile} className="btn-primary">
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Student Profile'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
              <input
                required
                value={profile.fullName}
                onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Degree (e.g., B.Tech, MCA)</label>
              <input
                value={profile.degree || ''}
                onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
                placeholder="B.Tech"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Branch / Specialization</label>
              <input
                value={profile.branch || ''}
                onChange={(e) => setProfile({ ...profile, branch: e.target.value })}
                placeholder="Computer Science"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">College / University</label>
              <input
                value={profile.college || ''}
                onChange={(e) => setProfile({ ...profile, college: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Graduation Year</label>
              <input
                type="number"
                value={profile.graduationYear ?? ''}
                onChange={(e) =>
                  setProfile({ ...profile, graduationYear: e.target.value ? Number(e.target.value) : null })
                }
                placeholder="2026"
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Current CGPA</label>
                <input
                  type="number"
                  step="0.01"
                  max="10"
                  min="0"
                  value={profile.cgpa ?? ''}
                  onChange={(e) =>
                    setProfile({ ...profile, cgpa: e.target.value ? Number(e.target.value) : null })
                  }
                  placeholder="8.45"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Active Backlogs</label>
                <input
                  type="number"
                  min="0"
                  value={profile.activeBacklogs}
                  onChange={(e) =>
                    setProfile({ ...profile, activeBacklogs: Number(e.target.value) || 0 })
                  }
                  className="input-field"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Technical Skills (comma-separated)</label>
              <input
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="TypeScript, React, Node.js, PostgreSQL, Python"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Certifications (comma-separated)</label>
              <input
                value={certsInput}
                onChange={(e) => setCertsInput(e.target.value)}
                placeholder="AWS Cloud Practitioner, Google Data Analytics"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Preferred Job Roles (comma-separated)</label>
              <input
                value={preferredRolesInput}
                onChange={(e) => setPreferredRolesInput(e.target.value)}
                placeholder="Software Engineer Intern, Full Stack Intern"
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Preferred Work Mode</label>
                <select
                  value={profile.preferredWorkMode || ''}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      preferredWorkMode: (e.target.value || null) as WorkMode | null,
                    })
                  }
                  className="input-field"
                >
                  <option value="">Any</option>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ONSITE">On-site</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Min Stipend</label>
                <input
                  type="number"
                  min="0"
                  value={profile.minExpectedStipend ?? ''}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      minExpectedStipend: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="20000"
                  className="input-field"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.paidInternshipOnly}
                    onChange={(e) => setProfile({ ...profile, paidInternshipOnly: e.target.checked })}
                    className="rounded border-slate-600"
                  />
                  Paid Internships Only
                </label>
              </div>
            </div>
          </div>

          {/* Projects & Experience Editors */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3 rounded-xl border border-slate-800 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Projects</h3>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      projects: [
                        ...((profile.projects as StudentProjectItem[]) || []),
                        { title: '', description: '', techStack: [] },
                      ],
                    })
                  }
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Project
                </button>
              </div>
              {((profile.projects as StudentProjectItem[]) || []).map((proj, idx) => (
                <div key={idx} className="space-y-2 rounded-lg bg-obsidian-950/60 p-3 border border-slate-800">
                  <div className="flex gap-2">
                    <input
                      value={proj.title}
                      placeholder="Project title"
                      onChange={(e) => {
                        const next = [...((profile.projects as StudentProjectItem[]) || [])];
                        next[idx] = { ...proj, title: e.target.value };
                        setProfile({ ...profile, projects: next });
                      }}
                      className="input-field text-xs py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = ((profile.projects as StudentProjectItem[]) || []).filter((_, i) => i !== idx);
                        setProfile({ ...profile, projects: next });
                      }}
                      className="text-rose-400 p-1.5 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={Array.isArray(proj.techStack) ? proj.techStack.join(', ') : ''}
                    placeholder="Tech stack (comma-separated)"
                    onChange={(e) => {
                      const next = [...((profile.projects as StudentProjectItem[]) || [])];
                      next[idx] = {
                        ...proj,
                        techStack: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      };
                      setProfile({ ...profile, projects: next });
                    }}
                    className="input-field text-xs py-1.5"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-xl border border-slate-800 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Internship Experience</h3>
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      internshipExperience: [
                        ...((profile.internshipExperience as StudentInternshipExpItem[]) || []),
                        { company: '', role: '', durationMonths: 2, paid: true, description: '' },
                      ],
                    })
                  }
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Experience
                </button>
              </div>
              {((profile.internshipExperience as StudentInternshipExpItem[]) || []).map((exp, idx) => (
                <div key={idx} className="space-y-2 rounded-lg bg-obsidian-950/60 p-3 border border-slate-800">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={exp.company}
                      placeholder="Company"
                      onChange={(e) => {
                        const next = [...((profile.internshipExperience as StudentInternshipExpItem[]) || [])];
                        next[idx] = { ...exp, company: e.target.value };
                        setProfile({ ...profile, internshipExperience: next });
                      }}
                      className="input-field text-xs py-1.5"
                    />
                    <input
                      value={exp.role}
                      placeholder="Role"
                      onChange={(e) => {
                        const next = [...((profile.internshipExperience as StudentInternshipExpItem[]) || [])];
                        next[idx] = { ...exp, role: e.target.value };
                        setProfile({ ...profile, internshipExperience: next });
                      }}
                      className="input-field text-xs py-1.5"
                    />
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min="0"
                        value={exp.durationMonths}
                        placeholder="Months"
                        onChange={(e) => {
                          const next = [...((profile.internshipExperience as StudentInternshipExpItem[]) || [])];
                          next[idx] = { ...exp, durationMonths: Number(e.target.value) || 0 };
                          setProfile({ ...profile, internshipExperience: next });
                        }}
                        className="input-field text-xs py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = ((profile.internshipExperience as StudentInternshipExpItem[]) || []).filter(
                            (_, i) => i !== idx
                          );
                          setProfile({ ...profile, internshipExperience: next });
                        }}
                        className="text-rose-400 p-1.5 hover:bg-rose-500/10 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: PAID INTERNSHIP FILTER & SAVED OPPORTUNITIES */}
      {activeTab === 'opportunities' && (
        <div className="space-y-5">
          <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-500" />
                <input
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Company or role..."
                  className="input-field !pl-9"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Compensation</label>
              <select
                value={paidFilter}
                onChange={(e) => setPaidFilter(e.target.value)}
                className="input-field"
              >
                <option value="ALL">All (Paid Prioritized)</option>
                <option value="PAID">Paid Internships Only</option>
                <option value="UNPAID">Unpaid Internships</option>
                <option value="STIPEND_UNKNOWN">Stipend Unknown</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Work Mode</label>
              <select
                value={workModeFilter}
                onChange={(e) => setWorkModeFilter(e.target.value)}
                className="input-field"
              >
                <option value="ALL">All Work Modes</option>
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
                <option value="ONSITE">On-site</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Min Stipend</label>
              <input
                type="number"
                value={minStipendFilter}
                onChange={(e) => setMinStipendFilter(e.target.value)}
                placeholder="e.g. 15000"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Max Duration (mo)</label>
              <input
                type="number"
                value={maxDurationFilter}
                onChange={(e) => setMaxDurationFilter(e.target.value)}
                placeholder="e.g. 6"
                className="input-field"
              />
            </div>
            <button
              type="button"
              disabled={compareIds.length < 2}
              onClick={handleCompare}
              className="btn-primary text-xs py-2.5"
            >
              <GitCompare className="w-4 h-4" />
              Compare ({compareIds.length})
            </button>
          </div>

          {comparisonResult.length >= 2 && (
            <div className="card-surface p-5 space-y-3">
              <h3 className="text-base font-semibold text-white">
                Multi-Opportunity Comparison (Ranked by Eligibility & Paid Priority)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-4">Company & Role</th>
                      <th className="py-2 pr-4">Verdict</th>
                      <th className="py-2 pr-4">Score</th>
                      <th className="py-2 pr-4">Skills %</th>
                      <th className="py-2 pr-4">Compensation</th>
                      <th className="py-2">Key Gaps</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonResult.map((row) => (
                      <tr key={row.opportunity.id} className="border-b border-slate-800/60">
                        <td className="py-2.5 pr-4 font-medium text-white">
                          {row.opportunity.company} — {row.opportunity.role}
                        </td>
                        <td className="py-2.5 pr-4">
                          <VerdictBadge verdict={row.evaluation.verdict} />
                        </td>
                        <td className="py-2.5 pr-4 font-bold text-cyan-300">
                          {row.evaluation.overallScore}%
                        </td>
                        <td className="py-2.5 pr-4 text-slate-300">
                          {row.evaluation.skillsMatchPercent}%
                        </td>
                        <td className="py-2.5 pr-4">
                          <PaidBadge status={row.opportunity.paidStatus} />{' '}
                          <span className="text-slate-400 ml-1">{row.opportunity.stipendText || ''}</span>
                        </td>
                        <td className="py-2.5 text-rose-300">
                          {row.evaluation.failedRequirements[0] ||
                            (row.evaluation.missingSkills.length
                              ? `Missing: ${row.evaluation.missingSkills.join(', ')}`
                              : 'None')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {opportunities.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No Saved Opportunities Match Filters"
              description="Run an eligibility check from the Checker tab or relax your paid/stipend/work mode filters."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {opportunities.map((opp) => {
                const selected = compareIds.includes(opp.id);
                return (
                  <div key={opp.id} className="card-surface p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <PaidBadge status={opp.paidStatus} />
                          {opp.workMode && (
                            <span className="rounded-full bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 text-[11px] text-purple-300">
                              {opp.workMode}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-white">{opp.role}</h3>
                        <p className="text-xs text-slate-400">
                          {opp.company} {opp.stipendText ? `· ${opp.stipendText}` : ''}
                          {opp.internshipDuration ? ` · ${opp.internshipDuration}` : ''}
                        </p>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(e) =>
                            setCompareIds((prev) =>
                              e.target.checked ? [...prev, opp.id] : prev.filter((id) => id !== opp.id)
                            )
                          }
                        />
                        Compare
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {opp.requiredSkills.slice(0, 6).map((s) => (
                        <span
                          key={s}
                          className="rounded-lg bg-slate-800/80 border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/70">
                      <button
                        type="button"
                        onClick={() => handleRunEligibilityCheck(opp.id)}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Re-evaluate
                      </button>
                      <div className="flex items-center gap-2">
                        {opp.linkedApplicationId && (
                          <Link
                            to={`/applications/${opp.linkedApplicationId}`}
                            className="text-xs text-cyan-400 hover:underline flex items-center gap-1"
                          >
                            Tracked <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteOpportunity(opp.id)}
                          className="text-rose-400 p-1.5 hover:bg-rose-500/10 rounded-lg"
                          aria-label="Delete saved opportunity"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {history.length === 0 ? (
            <EmptyState
              icon={History}
              title="No Eligibility History Recorded"
              description="Every eligibility check you run is automatically saved here for comparison and report export."
            />
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="card-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <VerdictBadge verdict={item.verdict} />
                      <PaidBadge status={item.paidClassification} />
                      <span className="text-xs text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-1.5">
                      {item.role} · {item.company}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Score: <strong className="text-cyan-300">{item.overallScore}%</strong> · Skills:{' '}
                      {item.skillsMatchPercent}%
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentCheck(item);
                        setActiveTab('checker');
                      }}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      Open Report
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportReport(item.id, 'md')}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <Download className="w-3.5 h-3.5" /> MD
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddToApplications(item.id)}
                      className="btn-primary text-xs py-1.5 px-3"
                    >
                      Add to Apps
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCheck(item.id)}
                      className="text-rose-400 p-1.5 hover:bg-rose-500/10 rounded-lg"
                      aria-label="Delete history item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
