import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { StatusBadge } from '../components/ui/Badge';
import { GmailSyncWidget } from '../components/gmail/GmailSyncWidget';
import { AppRoutes } from '../App';

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api');
  return {
    ...actual,
    api: {
      get: vi.fn().mockRejectedValue(new Error('No session')),
      post: vi.fn().mockResolvedValue({ data: { user: { id: '1', name: 'Test User', email: 't@example.com', themePreference: 'dark' }, token: 'jwt-123' } }),
      put: vi.fn().mockResolvedValue({ data: {} }),
      patch: vi.fn().mockResolvedValue({ data: {} }),
      delete: vi.fn().mockResolvedValue({ data: {} }),
      interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
    },
  };
});

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('CareerTrack AI Frontend Components & Flows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders LandingPage with primary CTA and features', () => {
    renderWithProviders(<LandingPage />);
    expect(screen.getAllByText(/CareerTrack/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Visual Kanban Pipeline/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create Free Workspace/i })).toHaveAttribute(
      'href',
      '/signup'
    );
  });

  it('renders StatusBadge accurately', () => {
    render(<StatusBadge status="INTERVIEW" />);
    expect(screen.getByText('Interview')).toBeInTheDocument();
  });

  it('validates LoginPage form inputs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    const submitBtn = screen.getByRole('button', { name: /Sign In/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    });
  });

  it('redirects unauthenticated users from /dashboard to /login', async () => {
    renderWithProviders(<AppRoutes />, ['/dashboard']);
    await waitFor(() => {
      expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();
    });
  });

  it('renders GmailSyncWidget with Connect Gmail button when disconnected', async () => {
    const { api } = await import('../lib/api');
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      data: {
        oauthConfigured: false,
        redirectUri: 'http://localhost:5000/api/gmail/oauth/callback',
        requiredScope: 'https://www.googleapis.com/auth/gmail.readonly',
        account: null,
        stats: {
          totalProcessed: 0,
          autoDetectedApps: 0,
          pendingVerificationCount: 0,
          duplicatesIgnored: 0,
        },
        recentSyncs: [],
      },
    });

    renderWithProviders(<GmailSyncWidget />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Connect Gmail/i })).toBeInTheDocument();
    });
  });
});
