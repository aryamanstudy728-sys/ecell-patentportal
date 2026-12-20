import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

vi.mock('../lib/demo/mode', () => ({
  isDemoMode: () => true,
  DEMO_SEED_VERSION: 1,
}));

vi.mock('../features/auth/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/auth/AuthContext')>();
  return { ...actual, useAuth: vi.fn() };
});

vi.mock('../features/applications/useApplications', () => ({
  useApplications: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  fetchApplicationById: vi.fn().mockResolvedValue(null),
  saveDraftApplication: vi.fn(),
  submitApplication: vi.fn(),
  uploadDocument: vi.fn(),
}));

import { LoginPage } from '../pages/LoginPage';
import { MyPatents } from '../pages/MyPatents';
import { ApplicationFormPage } from '../pages/ApplicationFormPage';
import { useAuth } from '../features/auth/AuthContext';
import { useApplications } from '../features/applications/useApplications';

const mockedUseAuth = vi.mocked(useAuth);
const mockedUseApplications = vi.mocked(useApplications);

const studentProfile = {
  id: 'user-student-aditya',
  university_email: 'student.demo@example.com',
  full_name: 'Aryaman Sharma',
  role: 'student',
  department: 'Computer Science',
  registration_number: '219301045',
  phone: '+91 9876543210',
  created_at: '',
  updated_at: '',
};

const LocationDisplay: React.FC = () => {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
};

describe('Mobile accessibility and compact UI', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockedUseAuth.mockReset();
    mockedUseApplications.mockReset();
    mockedUseAuth.mockReturnValue({
      currentUser: null,
      isLoading: false,
      signInWithEmail: vi.fn(),
      registerUniversityAccount: vi.fn(),
    } as any);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.innerHTML = '';
  });

  it('makes the login password toggle reachable by Tab with the proper labels and state', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="*" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      );
    });

    const studentBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Sign in as MUJ Student')
    )!;
    await act(async () => {
      studentBtn.click();
    });

    const passwordInput = container.querySelector<HTMLInputElement>('.login-password-input')!;
    const toggle = container.querySelector<HTMLButtonElement>('.login-password-toggle')!;
    expect(passwordInput).not.toBeNull();
    expect(toggle).not.toBeNull();

    // Reachable with Tab: native button with tabIndex 0, not removed from order.
    expect(toggle.hasAttribute('tabindex')).toBe(false);
    expect(toggle.tabIndex).toBe(0);
    expect(toggle.disabled).toBe(false);
    expect(toggle.getAttribute('aria-hidden')).toBeNull();
    expect(toggle.getAttribute('aria-label')).toBe('Show password');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(passwordInput.type).toBe('password');

    // Toggle is after the input in DOM order, so Tab reaches it next.
    expect(
      passwordInput.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    toggle.focus();
    expect(document.activeElement).toBe(toggle);

    await act(async () => {
      toggle.click();
    });
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(passwordInput.type).toBe('text');
  });

  it('renders the My Patents filters as a group with aria-pressed and keeps URL params', async () => {
    const base = {
      technical_field: 'IoT',
      updated_at: '2026-12-01T10:00:00.000Z',
      current_version: 1,
      correction_requests: [],
    };
    const apps = [
      { ...base, id: 'app-1', reference_number: 'MUJ-PAT-2026-0001', title: 'Draft', status: 'draft' },
      { ...base, id: 'app-2', reference_number: 'MUJ-PAT-2026-0002', title: 'In review', status: 'submitted' },
      { ...base, id: 'app-3', reference_number: 'MUJ-PAT-2026-0003', title: 'Approved', status: 'approved_next_stage' },
    ];
    mockedUseApplications.mockReturnValue({
      applications: apps,
      isLoading: false,
      errorMessage: null,
      totalCount: 3,
      draftCount: 1,
      inReviewCount: 1,
      actionRequiredApps: [],
      approvedCount: 1,
    } as any);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/my-patents?status=in-examination']}>
          <Routes>
            <Route path="/my-patents" element={<><MyPatents /><LocationDisplay /></>} />
          </Routes>
        </MemoryRouter>
      );
    });

    const group = container.querySelector<HTMLElement>('[role="group"][aria-label="Filter applications"]')!;
    expect(group).not.toBeNull();
    expect(container.querySelector('[role="tablist"]')).toBeNull();

    const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.length).toBe(5);
    const pressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((b) => b.textContent)).toEqual(['In Examination (1)']);

    const actionNeeded = buttons.find((b) => b.textContent?.startsWith('Action Needed'))!;
    await act(async () => {
      actionNeeded.click();
    });

    expect(actionNeeded.getAttribute('aria-pressed')).toBe('true');
    const newlyPressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(newlyPressed).toEqual([actionNeeded]);
    expect(container.querySelector('[data-testid="location"]')?.textContent).toBe(
      '/my-patents?status=action-needed'
    );
  });

  it('shows the compact wizard step label and sticky action bar controls', async () => {
    mockedUseAuth.mockReturnValue({
      currentUser: studentProfile,
      isLoading: false,
      signInWithEmail: vi.fn(),
      registerUniversityAccount: vi.fn(),
    } as any);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/applications/new']}>
          <Routes>
            <Route path="/applications/new" element={<ApplicationFormPage />} />
          </Routes>
        </MemoryRouter>
      );
    });

    expect(container.querySelector('.wizard-compact-step')?.textContent).toBe(
      'Step 1 of 8 · Applicant'
    );
    expect(container.querySelector('.wizard-desktop-step')?.textContent).toBe(
      'Stage 1 of 8: Applicant'
    );

    const actionBar = container.querySelector<HTMLElement>('.wizard-action-bar')!;
    expect(actionBar).not.toBeNull();
    expect(actionBar.getAttribute('role')).toBe('group');
    expect(actionBar.getAttribute('aria-label')).toBe('Form actions');
    expect(actionBar.textContent).toContain('Back');
    expect(actionBar.textContent).toContain('Save Draft');
    expect(actionBar.textContent).toContain('Next');
  });
});
