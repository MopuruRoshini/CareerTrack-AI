import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  Trash2,
  Eye,
  Star,
  Plus,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, DocumentCategory, DocumentItem, Resume } from '../types';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export function DocumentsPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('RESUME');
  const [version, setVersion] = useState('v1.0');
  const [targetRole, setTargetRole] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [uploading, setUploading] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; mime: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    try {
      const [docRes, appRes] = await Promise.all([
        api.get('/documents', { params: { category: categoryFilter } }),
        api.get('/applications', { params: { limit: 100 } }),
      ]);
      setDocuments(docRes.data.documents || []);
      setResumes(docRes.data.resumes || []);
      setApps(appRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load documents'), 'error');
    }
  }, [categoryFilter, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select a PDF, DOC, or DOCX file.', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title || file.name);
      fd.append('category', category);
      fd.append('version', version);
      if (targetRole) fd.append('targetRole', targetRole);
      if (applicationId) fd.append('applicationId', applicationId);

      await api.post('/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('Document uploaded securely.', 'success');
      setUploadOpen(false);
      setFile(null);
      setTitle('');
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Upload failed'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: DocumentItem, inline = false) => {
    try {
      const response = await api.get(`/documents/${doc.id}/download?inline=${inline}`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: doc.mimeType || 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      if (inline) {
        setPreviewDoc({ title: doc.title, url, mime: doc.mimeType });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.originalName;
        a.click();
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download file'), 'error');
    }
  };

  const handleDelete = async (doc: DocumentItem) => {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;
    try {
      await api.delete(`/documents/${doc.id}`);
      showToast('Document deleted.', 'success');
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const setDefaultResume = async (resumeId: string) => {
    try {
      await api.put(`/documents/resumes/${resumeId}/default`);
      showToast('Default resume updated.', 'success');
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Documents & Resumes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Securely manage resume versions, cover letters, certificates, and offer letters (PDF, DOC, DOCX).
          </p>
        </div>
        <button type="button" onClick={() => setUploadOpen(true)} className="btn-primary">
          <Upload className="w-4 h-4" /> Upload Document
        </button>
      </div>

      {/* Resume Versions */}
      <div className="card-surface p-5 space-y-3">
        <h2 className="text-base font-semibold">Resume Versions ({resumes.length})</h2>
        {resumes.length === 0 ? (
          <p className="text-xs text-slate-400">
            Upload a file under the RESUME category to track resume versions and link them to applications.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {resumes.map((r) => (
              <div
                key={r.id}
                className={`p-3.5 rounded-xl border ${
                  r.isDefault
                    ? 'border-purple-500/50 bg-purple-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold truncate">{r.title}</p>
                  <span className="text-[11px] font-mono text-cyan-400">{r.versionLabel}</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Used in {r._count?.applications || 0} applications
                </p>
                <div className="mt-3 flex justify-between items-center">
                  {r.isDefault ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-400">
                      <Star className="w-3.5 h-3.5 fill-current" /> Default Resume
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDefaultResume(r.id)}
                      className="text-xs text-slate-400 hover:text-purple-400"
                    >
                      Set as Default
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {['ALL', 'RESUME', 'COVER_LETTER', 'CERTIFICATE', 'OFFER_LETTER', 'OTHER'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              categoryFilter === cat
                ? 'bg-purple-600 text-white'
                : 'card-surface text-slate-500 dark:text-slate-300'
            }`}
          >
            {cat.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Documents List */}
      {documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents uploaded"
          description="Upload your resumes, cover letters, certificates, or offer letters privately."
          action={
            <button type="button" onClick={() => setUploadOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Upload First File
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div key={doc.id} className="card-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-cyan-400">
                    {doc.category.replace('_', ' ')} • {doc.version}
                  </span>
                  <h3 className="text-sm font-semibold truncate mt-0.5">{doc.title}</h3>
                  <p className="text-xs text-slate-400 truncate">{doc.originalName}</p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {(doc.sizeBytes / 1024).toFixed(1)} KB
                </span>
              </div>

              {doc.application && (
                <p className="text-xs text-purple-400 truncate">
                  Linked: {doc.application.companyName} — {doc.application.jobTitle}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {doc.mimeType === 'application/pdf' && (
                  <button
                    type="button"
                    onClick={() => handleDownload(doc, true)}
                    className="btn-secondary !py-1.5 !px-2.5 text-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownload(doc, false)}
                  className="btn-secondary !py-1.5 !px-2.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(doc)}
                  className="btn-secondary !py-1.5 !px-2.5 text-xs text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Secure Document">
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">File (PDF, DOC, DOCX — max 10MB) *</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Document Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Software Engineer Resume"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="input-field"
              >
                <option value="RESUME">Resume</option>
                <option value="COVER_LETTER">Cover Letter</option>
                <option value="CERTIFICATE">Certificate</option>
                <option value="OFFER_LETTER">Offer Letter</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Version</label>
              <input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v1.0"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Role (optional)</label>
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Full-Stack Engineer"
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Link to Application (optional)</label>
            <select
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
              className="input-field"
            >
              <option value="">None</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.companyName} — {a.jobTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={uploading} className="btn-primary">
              {uploading ? 'Uploading...' : 'Upload Privately'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => {
          if (previewDoc) window.URL.revokeObjectURL(previewDoc.url);
          setPreviewDoc(null);
        }}
        title={previewDoc?.title || 'Document Preview'}
        maxWidth="max-w-4xl"
      >
        {previewDoc && (
          <iframe
            src={previewDoc.url}
            title={previewDoc.title}
            className="w-full h-[70vh] rounded-xl border border-slate-700"
          />
        )}
      </Modal>
    </div>
  );
}
