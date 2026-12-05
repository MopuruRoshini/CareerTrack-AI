import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ApplicationForm } from '../components/applications/ApplicationForm';
import { Skeleton } from '../components/ui/Skeleton';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';
import { Application } from '../types';

export function AddApplicationPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [initialData, setInitialData] = useState<Application | undefined>(undefined);
  const [loading, setLoading] = useState(isEdit);

  useEffect(() => {
    if (!id) return;
    api
      .get<{ application: Application }>(`/applications/${id}`)
      .then((res) => setInitialData(res.data.application))
      .catch((err) => showToast(getApiErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const handleSubmit = async (payload: Record<string, unknown>) => {
    try {
      if (isEdit && id) {
        await api.put(`/applications/${id}`, payload);
        showToast('Application updated successfully.', 'success');
        navigate(`/applications/${id}`);
      } else {
        const { data } = await api.post<{ application: Application }>('/applications', payload);
        showToast('Application added to your tracker.', 'success');
        navigate(`/applications/${data.application.id}`);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save application'), 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            to={isEdit && id ? `/applications/${id}` : '/applications'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-purple-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {isEdit ? 'Edit Application' : 'Add New Application'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isEdit
              ? 'Update role information, dates, recruiter contacts, or application stage.'
              : 'Track a new job or internship opportunity with full context.'}
          </p>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <ApplicationForm
          initialData={initialData}
          onSubmit={handleSubmit}
          submitLabel={isEdit ? 'Update Application' : 'Create Application'}
        />
      )}
    </div>
  );
}
