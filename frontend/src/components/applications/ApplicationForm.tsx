import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { api } from '../../lib/api';
import { Application, ApplicationStatus, JobType, Priority, Resume, WorkMode } from '../../types';

export interface ApplicationFormValues {
  companyName: string;
  jobTitle: string;
  jobDescription: string;
  jobType: JobType;
  jobLocation: string;
  workMode: WorkMode;
  companyWebsite: string;
  jobPostingUrl: string;
  applicationSource: string;
  applicationDate: string;
  deadline: string;
  salaryMin: string;
  salaryMax: string;
  salaryRange: string;
  stipend: string;
  currency: string;
  status: ApplicationStatus;
  customStatusLabel: string;
  priority: Priority;
  recruiterName: string;
  recruiterEmail: string;
  recruiterPhone: string;
  notes: string;
  tags: string;
  resumeId: string;
  resumeUsed: string;
  coverLetter: string;
  nextFollowUpDate: string;
}

const STATUSES: ApplicationStatus[] = [
  'WISHLIST',
  'PREPARING',
  'APPLIED',
  'ASSESSMENT',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
];

function toDateInput(val?: string | null): string {
  if (!val) return '';
  return val.slice(0, 10);
}

export function ApplicationForm({
  initialData,
  onSubmit,
  submitLabel = 'Save Application',
}: {
  initialData?: Application;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
  submitLabel?: string;
}) {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState<ApplicationFormValues>({
    companyName: initialData?.companyName || '',
    jobTitle: initialData?.jobTitle || '',
    jobDescription: initialData?.jobDescription || '',
    jobType: initialData?.jobType || 'FULL_TIME',
    jobLocation: initialData?.jobLocation || '',
    workMode: initialData?.workMode || 'HYBRID',
    companyWebsite: initialData?.companyWebsite || '',
    jobPostingUrl: initialData?.jobPostingUrl || '',
    applicationSource: initialData?.applicationSource || '',
    applicationDate: toDateInput(initialData?.applicationDate),
    deadline: toDateInput(initialData?.deadline),
    salaryMin: initialData?.salaryMin != null ? String(initialData.salaryMin) : '',
    salaryMax: initialData?.salaryMax != null ? String(initialData.salaryMax) : '',
    salaryRange: initialData?.salaryRange || '',
    stipend: initialData?.stipend || '',
    currency: initialData?.currency || 'USD',
    status: initialData?.status || 'APPLIED',
    customStatusLabel: initialData?.customStatusLabel || '',
    priority: initialData?.priority || 'MEDIUM',
    recruiterName: initialData?.recruiterName || '',
    recruiterEmail: initialData?.recruiterEmail || '',
    recruiterPhone: initialData?.recruiterPhone || '',
    notes: initialData?.notes || '',
    tags: initialData?.tags?.map((t) => t.name).join(', ') || '',
    resumeId: initialData?.resumeId || '',
    resumeUsed: initialData?.resumeUsed || '',
    coverLetter: initialData?.coverLetter || '',
    nextFollowUpDate: toDateInput(initialData?.nextFollowUpDate),
  });

  useEffect(() => {
    api
      .get<{ resumes: Resume[] }>('/documents')
      .then((res) => setResumes(res.data.resumes || []))
      .catch(() => {});
  }, []);

  const update = (field: keyof ApplicationFormValues, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const selectedResume = resumes.find((r) => r.id === form.resumeId);
      const payload = {
        ...form,
        salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : null,
        applicationDate: form.applicationDate || null,
        deadline: form.deadline || null,
        nextFollowUpDate: form.nextFollowUpDate || null,
        resumeId: form.resumeId || null,
        resumeUsed:
          form.resumeUsed ||
          (selectedResume ? `${selectedResume.title} (${selectedResume.versionLabel})` : null),
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
      await onSubmit(payload);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="card-surface p-6 space-y-5">
        <h2 className="text-base font-semibold border-b border-slate-200 dark:border-slate-800 pb-3">
          Role & Company Details
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Company Name *</label>
            <input
              required
              value={form.companyName}
              onChange={(e) => update('companyName', e.target.value)}
              placeholder="e.g. Stripe, Google, Linear"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Job Title *</label>
            <input
              required
              value={form.jobTitle}
              onChange={(e) => update('jobTitle', e.target.value)}
              placeholder="e.g. Software Engineer Intern"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Job Type</label>
            <select
              value={form.jobType}
              onChange={(e) => update('jobType', e.target.value)}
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
            <label className="block text-xs font-medium mb-1.5">Work Mode</label>
            <select
              value={form.workMode}
              onChange={(e) => update('workMode', e.target.value)}
              className="input-field"
            >
              <option value="REMOTE">Remote</option>
              <option value="HYBRID">Hybrid</option>
              <option value="ONSITE">On-site</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Location</label>
            <input
              value={form.jobLocation}
              onChange={(e) => update('jobLocation', e.target.value)}
              placeholder="San Francisco, CA / Bengaluru / Remote"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Application Source</label>
            <input
              value={form.applicationSource}
              onChange={(e) => update('applicationSource', e.target.value)}
              placeholder="LinkedIn, Referral, Company Careers, Wellfound"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Company Website</label>
            <input
              value={form.companyWebsite}
              onChange={(e) => update('companyWebsite', e.target.value)}
              placeholder="https://company.com"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Job Posting URL</label>
            <input
              value={form.jobPostingUrl}
              onChange={(e) => update('jobPostingUrl', e.target.value)}
              placeholder="https://careers.company.com/jobs/123"
              className="input-field"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5">Job Description</label>
          <textarea
            rows={4}
            value={form.jobDescription}
            onChange={(e) => update('jobDescription', e.target.value)}
            placeholder="Paste job responsibilities & required skills (used for AI Resume Match & Interview Prep)..."
            className="input-field"
          />
        </div>
      </div>

      <div className="card-surface p-6 space-y-5">
        <h2 className="text-base font-semibold border-b border-slate-200 dark:border-slate-800 pb-3">
          Stage, Dates & Compensation
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Application Status</label>
            <select
              value={form.status}
              onChange={(e) => update('status', e.target.value)}
              className="input-field"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Custom Stage Label (optional)</label>
            <input
              value={form.customStatusLabel}
              onChange={(e) => update('customStatusLabel', e.target.value)}
              placeholder="e.g. Recruiter Screen, Team Match"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Priority</label>
            <select
              value={form.priority}
              onChange={(e) => update('priority', e.target.value)}
              className="input-field"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Application Date</label>
            <input
              type="date"
              value={form.applicationDate}
              onChange={(e) => update('applicationDate', e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Application Deadline</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => update('deadline', e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Next Follow-Up Date</label>
            <input
              type="date"
              value={form.nextFollowUpDate}
              onChange={(e) => update('nextFollowUpDate', e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Currency</label>
            <select
              value={form.currency}
              onChange={(e) => update('currency', e.target.value)}
              className="input-field"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
              <option value="CAD">CAD ($)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Salary Range</label>
            <input
              value={form.salaryRange}
              onChange={(e) => update('salaryRange', e.target.value)}
              placeholder="e.g. $120k - $145k"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Internship Stipend</label>
            <input
              value={form.stipend}
              onChange={(e) => update('stipend', e.target.value)}
              placeholder="e.g. $7,500 / month"
              className="input-field"
            />
          </div>
        </div>
      </div>

      <div className="card-surface p-6 space-y-5">
        <h2 className="text-base font-semibold border-b border-slate-200 dark:border-slate-800 pb-3">
          Recruiter, Documents & Notes
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Recruiter Name</label>
            <input
              value={form.recruiterName}
              onChange={(e) => update('recruiterName', e.target.value)}
              placeholder="Jane Doe"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Recruiter Email</label>
            <input
              type="email"
              value={form.recruiterEmail}
              onChange={(e) => update('recruiterEmail', e.target.value)}
              placeholder="jane@company.com"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Recruiter Phone</label>
            <input
              value={form.recruiterPhone}
              onChange={(e) => update('recruiterPhone', e.target.value)}
              placeholder="+1 555 0192"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Linked Resume Version</label>
            <select
              value={form.resumeId}
              onChange={(e) => update('resumeId', e.target.value)}
              className="input-field"
            >
              <option value="">Select saved resume...</option>
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.versionLabel})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Resume Label / Filename</label>
            <input
              value={form.resumeUsed}
              onChange={(e) => update('resumeUsed', e.target.value)}
              placeholder="e.g. SWE_Resume_v2.pdf"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Tags (comma separated)</label>
            <input
              value={form.tags}
              onChange={(e) => update('tags', e.target.value)}
              placeholder="backend, fintech, referral"
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Cover Letter</label>
            <textarea
              rows={4}
              value={form.coverLetter}
              onChange={(e) => update('coverLetter', e.target.value)}
              placeholder="Cover letter text or notes..."
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Personal Notes</label>
            <textarea
              rows={4}
              value={form.notes}
              onChange={(e) => update('notes', e.target.value)}
              placeholder="Referral details, prep ideas, compensation notes..."
              className="input-field"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={submitting} className="btn-primary px-6 py-3">
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
