import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { SignUpPage } from '../pages/SignUpPage';
import { StatusBadge } from '../components/ui/Badge';
import { GmailSyncWidget } from '../components/gmail/GmailSyncWidget';
import { SettingsPage } from '../pages/SettingsPage';
import { AppRoutes } from '../App';
import { InternshipEligibilityPage } from '../pages/InternshipEligibilityPage';
import { VoiceAssistantPage } from '../pages/VoiceAssistantPage';
import { AppLayout } from '../components/layout/AppLayout';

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

  it('renders GmailSyncWidget and SettingsPage with Connect Gmail button and all 4 clickable stat cards', async () => {
    const { api } = await import('../lib/api');
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: {
        oauthConfigured: true,
        redirectUri: 'http://localhost:5000/api/gmail/oauth/callback',
        requiredScope: 'https://www.googleapis.com/auth/gmail.readonly',
        account: null,
        stats: {
          totalProcessed: 12,
          autoDetectedApps: 4,
          pendingVerificationCount: 2,
          duplicatesIgnored: 3,
        },
        recentSyncs: [],
      },
    });

    renderWithProviders(<SettingsPage />);
    await waitFor(() => {
      expect(screen.getByText(/Gmail Integration/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Connect Gmail/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Emails Processed/i })).toHaveAttribute(
        'href',
        '/gmail/activity'
      );
      expect(screen.getByRole('link', { name: /Auto-Detected Applications/i })).toHaveAttribute(
        'href',
        '/gmail/auto-detected'
      );
      expect(screen.getByRole('link', { name: /Pending Verification/i })).toHaveAttribute(
        'href',
        '/applications/pending'
      );
      expect(screen.getByRole('link', { name: /Duplicates Ignored/i })).toHaveAttribute(
        'href',
        '/gmail/duplicates'
      );
    });
  });

  it('renders AppLayout navigation links for Internship Eligibility and AI Voice Assistant without Campus Placements', async () => {
    const { api } = await import('../lib/api');
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { unreadCount: 0 } });

    renderWithProviders(
      <AppLayout>
        <div>Body</div>
      </AppLayout>
    );

    expect(screen.getByRole('link', { name: /Internship Eligibility/i })).toHaveAttribute(
      'href',
      '/internship-eligibility'
    );
    expect(screen.queryByRole('link', { name: /Campus Placements/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /AI Voice Assistant/i })).toHaveAttribute(
      'href',
      '/voice-assistant'
    );

    const sidebarLogo = screen.getByAltText('CareerTrack AI') as HTMLImageElement;
    expect(sidebarLogo.getAttribute('src')).toBe('/brand/careertrack-icon.png');
  });

  it('renders official wordmark logo on LoginPage and SignUpPage', () => {
    const { unmount } = renderWithProviders(<LoginPage />);
    const loginWordmark = screen.getByAltText('CareerTrack AI') as HTMLImageElement;
    expect(loginWordmark.getAttribute('src')).toBe('/brand/careertrack-wordmark.png');
    unmount();

    renderWithProviders(<SignUpPage />);
    const signupWordmark = screen.getByAltText('CareerTrack AI') as HTMLImageElement;
    expect(signupWordmark.getAttribute('src')).toBe('/brand/careertrack-wordmark.png');
  });

  it('renders InternshipEligibilityPage and VoiceAssistantPage cleanly', async () => {
    const { api } = await import('../lib/api');
    (api.get as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
      if (url === '/eligibility/profile') {
        return {
          data: {
            profile: {
              id: 'p1',
              userId: 'u1',
              fullName: 'Elena Student',
              degree: 'B.Tech',
              branch: 'Computer Science',
              graduationYear: 2026,
              cgpa: 8.5,
              cgpaScale: 10,
              activeBacklogs: 0,
              backlogHistoryCount: 0,
              technicalSkills: ['TypeScript', 'React'],
              certifications: [],
              preferredRoles: ['SDE Intern'],
              paidInternshipOnly: true,
              stipendCurrency: 'INR',
              updatedAt: new Date().toISOString(),
            },
          },
        };
      }
      if (url === '/eligibility/opportunities') return { data: { opportunities: [] } };
      if (url === '/eligibility/history') return { data: { checks: [] } };
      if (url === '/voice/status') {
        return {
          data: {
            configured: true,
            model: 'gemini-3.5-flash-lite',
            contextSnapshot: {
              totalApplications: 5,
              awaitingResponseCount: 2,
              upcomingInterviewsCount: 1,
              pendingAssessmentsCount: 1,
              eligibilityChecksCount: 2,
            },
          },
        };
      }
      if (url === '/voice/conversations') return { data: { conversations: [] } };
      return { data: {} };
    });

    const { unmount: unmount1 } = renderWithProviders(<InternshipEligibilityPage />);
    await waitFor(() => {
      expect(screen.getByText(/Internship Eligibility Checker/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Run Eligibility Check/i })).toBeInTheDocument();
    });
    unmount1();

    renderWithProviders(<VoiceAssistantPage />);
    await waitFor(() => {
      expect(screen.getByText(/AI Voice Assistant/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/text fallback/i)).toBeInTheDocument();
    });
  });
});
