import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Rocket, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../lib/api';

const signUpSchema = z.object({
  name: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  targetRole: z.string().optional(),
});

type SignUpValues = z.infer<typeof signUpSchema>;

export function SignUpPage() {
  const { register: registerUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema) });

  const onSubmit = async (values: SignUpValues) => {
    try {
      await registerUser(values.name, values.email, values.password, values.targetRole);
      showToast('Account created! Welcome to CareerTrack AI.', 'success');
      navigate('/dashboard');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Registration failed'), 'error');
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

        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Create your account</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-6">
          Start organizing your job and internship applications in seconds.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Full Name</label>
            <input
              type="text"
              placeholder="Alex Rivera"
              className="input-field"
              {...register('name')}
            />
            {errors.name && <p className="text-xs text-rose-500 mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Email Address</label>
            <input
              type="email"
              placeholder="alex@university.edu"
              className="input-field"
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-rose-500 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Target Role (optional)</label>
            <input
              type="text"
              placeholder="Software Engineer Intern / Full-Stack Developer"
              className="input-field"
              {...register('targetRole')}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Password</label>
            <input
              type="password"
              placeholder="Minimum 8 characters"
              className="input-field"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-xs text-rose-500 mt-1">{errors.password.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3">
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                Create Account <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-purple-500 hover:text-purple-400">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
