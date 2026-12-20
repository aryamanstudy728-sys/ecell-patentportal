import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import * as SupabaseModule from '../lib/supabase';
import { isDemoMode } from '../lib/demo/mode';
import * as Demo from '../lib/demo/adapter';
import { LoginPage } from '../pages/LoginPage';
import {
  saveDraftApplication,
  submitApplication,
  fetchApplications,
  fetchApplicationById,
} from '../lib/api';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import type { Profile } from '../types/database.types';
import { profileAditya, profileDorelal, DEMO_PASSWORD, DEMO_ACCOUNTS } from '../lib/demo/seed';

// Force demo mode ON regardless of how the environment is configured.
vi.mock('../lib/demo/mode', () => ({
  isDemoMode: () => true,
  DEMO_SEED_VERSION: 1,
}));

const supabaseSpy = vi.spyOn(SupabaseModule, 'getSupabaseClient');
const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
  new Response(null, { status: 204, statusText: 'No Content' })
);

function renderAuth(roleProfile: Profile) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  const email =
    DEMO_ACCOUNTS.find((a) => a.profile.id === roleProfile.id)?.email ?? 'student.demo@example.com';

  const Harness: React.FC = () => {
    const { signInWithEmail, currentUser } = useAuth();
    return (
      <div>
        <button
          data-testid="demo-signin"
          onClick={() => void signInWithEmail(email, DEMO_PASSWORD)}
        >
          sign in
        </button>
        <span data-testid="current-role">{currentUser?.role ?? 'none'}</span>
      </div>
    );
  };

  return { root, container, Harness };
}

async function signInAs(roleProfile: Profile): Promise<void> {
  const { root, container, Harness } = renderAuth(roleProfile);
  await act(async () => {
    root.render(<AuthProvider><Harness /></AuthProvider>);
  });
  await new Promise((r) => setTimeout(r, 50));
  await act(async () => {
    (document.querySelector('[data-testid="demo-signin"]') as HTMLButtonElement).click();
  });
  await new Promise((r) => setTimeout(r, 150));
  expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe(
    roleProfile.role
  );
  root.unmount();
  document.body.removeChild(container);
}

describe('Demo mode — zero Supabase network calls', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Demo.resetDemoStore();
    supabaseSpy.mockClear();
    fetchSpy.mockClear();
    expect(isDemoMode()).toBe(true);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('makes no Supabase or fetch calls across the full demo workflow', async () => {
    const student = { id: profileAditya.id, role: 'student' as const };
    const admin = { id: profileDorelal.id, role: 'admin' as const };

    // Login as each role.
    await signInAs(profileAditya);
    await signInAs(profileDorelal);

    // Dashboard / My Patents (applications list).
    await fetchApplications(student);
    await fetchApplications(admin);

    // Registry / Docket (admin queue) and dossier (application by id).
    await fetchApplicationById('app-0001', student);
    await fetchApplicationById('app-0003', admin);

    // Submit a draft (draft -> submit).
    const draft = await saveDraftApplication(
      {
        title: 'Zero Network Demo Disclosure',
        technical_field: 'Demo Field',
        background_problem: 'Demo background.',
        description: 'Demo description.',
        novelty_features: 'Demo novelty.',
        practical_applications: 'Demo utility.',
      },
      [],
      student.id
    );
    await submitApplication(draft.id, student.id);

    // Reset keeps the demo store self-contained.
    Demo.resetDemoStore();

    // Neither the Supabase client factory nor global fetch may have been invoked.
    expect(supabaseSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  function renderRegistration() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const Harness: React.FC = () => {
      const { registerUniversityAccount, currentUser } = useAuth();
      return (
        <div>
          <button
            data-testid="register"
            onClick={() =>
              void registerUniversityAccount({
                email: 'new.student@muj.manipal.edu',
                password: 'password123',
                fullName: 'New Student',
                department: 'CSE',
              })
            }
          >
            register
          </button>
          <span data-testid="reg-status">
            {currentUser ? `${currentUser.role}:${currentUser.id}` : 'none'}
          </span>
        </div>
      );
    };
    return { root, container, Harness };
  }

  it('registration in demo succeeds via the demo store with zero Supabase/fetch calls', async () => {
    const { root, container, Harness } = renderRegistration();
    await act(async () => {
      root.render(
        <AuthProvider>
          <Harness />
        </AuthProvider>
      );
    });
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="register"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 150));
    expect(document.querySelector('[data-testid="reg-status"]')?.textContent).toContain(
      'student:'
    );
    expect(supabaseSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    root.unmount();
    document.body.removeChild(container);
  });

  it(
    'demo login page shows the original form with a demo accounts hint and zero Supabase/fetch calls',
    async () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <AuthProvider>
            <MemoryRouter initialEntries={['/login']}>
              <LoginPage />
            </MemoryRouter>
          </AuthProvider>
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      // Role select step, as in the original page.
      expect(container.textContent).toContain('Sign in as MUJ Student');
      expect(container.textContent).not.toContain('Continue as Student');
      expect(container.textContent).not.toContain('Priya Patel');

      // Pick the student role to reach the form.
      const studentBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Sign in as MUJ Student')
      ) as HTMLButtonElement;
      await act(async () => {
        studentBtn.click();
      });

      expect(container.querySelectorAll('input').length).toBeGreaterThan(0);
      expect(container.textContent).toContain('Register');
      expect(container.textContent).toContain('Forgot Password?');
      expect(container.textContent).toContain('Demo accounts');
      expect(container.textContent).toContain('student.demo@example.com');
      expect(container.textContent).toContain('coordinator.demo@example.com');
      expect(container.textContent).toContain(DEMO_PASSWORD);

      // Clicking a demo email fills the fields only: no submit, no role change.
      const emailBtn = Array.from(container.querySelectorAll('[data-testid="demo-accounts"] button')).find(
        (b) => b.textContent?.includes('coordinator.demo@example.com')
      ) as HTMLButtonElement;
      await act(async () => {
        emailBtn.click();
      });
      const inputs = container.querySelectorAll('input');
      expect((inputs[0] as HTMLInputElement).value).toBe('coordinator.demo@example.com');
      expect((inputs[1] as HTMLInputElement).value).toBe(DEMO_PASSWORD);
      expect(container.textContent).toContain('Student');
      expect(container.textContent).toContain('Sign In');
      expect(supabaseSpy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      root.unmount();
      document.body.removeChild(container);
    },
    15000
  );
});
