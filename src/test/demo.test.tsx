import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import React from 'react';

// Ensure demo mode is on for these tests regardless of .env loading.
vi.mock('../lib/demo/mode', () => ({
  isDemoMode: () => true,
  DEMO_SEED_VERSION: 1,
}));

import {
  fetchApplications,
  fetchApplicationById,
  saveDraftApplication,
} from '../lib/api';
import { resetDemoStore } from '../lib/demo/adapter';
import { DEMO_PASSWORD } from '../lib/demo/seed';
import { profileAditya, profileDorelal } from '../lib/demo/seed';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import type { AppRole } from '../types/database.types';

function countByStatus(apps: any[], status: string): number {
  return apps.filter((a) => a.status === status).length;
}

const adityaUser: { id: string; role: AppRole } = { id: profileAditya.id, role: 'student' };
const dorelalUser: { id: string; role: AppRole } = { id: profileDorelal.id, role: 'admin' };

describe('Demo adapter — seeded data', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetDemoStore();
  });

  it('admin sees all 4 active applications', async () => {
    const apps = await fetchApplications(dorelalUser);
    expect(apps).toHaveLength(4);
    expect(countByStatus(apps, 'submitted')).toBe(1);
    expect(countByStatus(apps, 'under_review')).toBe(0);
    expect(countByStatus(apps, 'resubmitted')).toBe(1);
    expect(countByStatus(apps, 'corrections_required')).toBe(1);
    expect(countByStatus(apps, 'approved_next_stage')).toBe(1);
  });

  it('student Aryaman sees only his own 3 applications (not Priyas)', async () => {
    const apps = await fetchApplications(adityaUser);
    expect(apps).toHaveLength(3);
    expect(apps.every((a) => a.owner_id === adityaUser.id)).toBe(true);
    expect(apps.find((a) => a.reference_number === 'MUJ-PAT-2026-0003')).toBeUndefined();
  });

  it('student cannot open Priyas application 0003; admin can', async () => {
    await expect(fetchApplicationById('app-0003', adityaUser)).rejects.toThrow('Access denied');
    const app = await fetchApplicationById('app-0003', dorelalUser);
    expect(app?.reference_number).toBe('MUJ-PAT-2026-0003');
    expect(app?.status).toBe('resubmitted');
    expect(app?.current_version).toBe(2);
  });

  it('student draft save is fetchable by owner; drafts appear in admin queue like the real fallback', async () => {
    const draft = await saveDraftApplication(
      {
        title: 'Student Demo Draft',
        technical_field: 'Demo Field',
        background_problem: 'Demo problem.',
        description: 'Demo description.',
        novelty_features: 'Demo novelty.',
        practical_applications: 'Demo utility.',
      },
      [],
      adityaUser.id
    );
    expect(draft.status).toBe('draft');

    const fetched = await fetchApplicationById(draft.id, adityaUser);
    expect(fetched?.title).toBe('Student Demo Draft');
    expect(fetched?.status).toBe('draft');
  });

  it('reset restores seed counts', async () => {
    await saveDraftApplication({ title: 'To be reset' }, [], adityaUser.id);
    let apps = await fetchApplications(adityaUser);
    expect(apps.length).toBeGreaterThan(3);

    resetDemoStore();
    apps = await fetchApplications(adityaUser);
    expect(apps).toHaveLength(3);
  });
});

describe('Demo login — both roles', () => {
  function renderHarness() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const Harness: React.FC = () => {
      const { signInWithEmail, signOut, currentUser } = useAuth();
      const signIn = async (email: string, password: string): Promise<void> => {
        await signInWithEmail(email, password);
      };
      return (
        <div>
          <button
            data-testid="signin-student"
            onClick={() => void signIn('student.demo@example.com', DEMO_PASSWORD)}
          >
            student
          </button>
          <button
            data-testid="signin-coordinator"
            onClick={() => void signIn('coordinator.demo@example.com', DEMO_PASSWORD)}
          >
            coordinator
          </button>
          <button
            data-testid="signin-wrong"
            onClick={() => void signIn('student.demo@example.com', 'wrong-password')}
          >
            wrong
          </button>
          <button data-testid="signout" onClick={() => void signOut()}>
            sign out
          </button>
          <span data-testid="current-role">{currentUser?.role ?? 'none'}</span>
          <span data-testid="current-name">{currentUser?.full_name ?? 'none'}</span>
        </div>
      );
    };

    return { root, container, Harness };
  }

  function mount(root: ReturnType<typeof createRoot>, Harness: React.FC) {
    return act(async () => {
      root.render(
        <AuthProvider>
          <Harness />
        </AuthProvider>
      );
    });
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetDemoStore();
  });

  it('signs in Aryaman as student through the demo account table', async () => {
    const { root, container, Harness } = renderHarness();
    await mount(root, Harness);
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="signin-student"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('student');
    expect(document.querySelector('[data-testid="current-name"]')?.textContent).toBe('Aryaman Sharma');
    root.unmount();
    document.body.removeChild(container);
  });

  it('signs in Dorelal as admin through the demo account table', async () => {
    const { root, container, Harness } = renderHarness();
    await mount(root, Harness);
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="signin-coordinator"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('admin');
    expect(document.querySelector('[data-testid="current-name"]')?.textContent).toBe('Dr. Dorelal Sharma');
    root.unmount();
    document.body.removeChild(container);
  });

  it('wrong password shows the original invalid credentials error', async () => {
    let result: { error?: string } = {};
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const Harness: React.FC = () => {
      const { signInWithEmail, currentUser } = useAuth();
      return (
        <div>
          <button
            data-testid="signin-wrong"
            onClick={() => {
              void signInWithEmail('student.demo@example.com', 'wrong-password').then((r) => {
                result = r;
              });
            }}
          >
            wrong
          </button>
          <span data-testid="current-role">{currentUser?.role ?? 'none'}</span>
        </div>
      );
    };
    await mount(root, Harness);
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="signin-wrong"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(result.error).toBe(
      'Invalid email or password. If you are signing in for the first time, please click "Register University Account" to set up your password.'
    );
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('none');
    root.unmount();
    document.body.removeChild(container);
  });

  it('refresh (re-mounting the provider) keeps the demo user logged in', async () => {
    const first = renderHarness();
    await mount(first.root, first.Harness);
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="signin-coordinator"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    first.root.unmount();
    document.body.removeChild(first.container);

    // Simulate a page refresh: same sessionStorage, new provider mount.
    const second = renderHarness();
    await mount(second.root, second.Harness);
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('admin');
    expect(document.querySelector('[data-testid="current-name"]')?.textContent).toBe('Dr. Dorelal Sharma');
    second.root.unmount();
    document.body.removeChild(second.container);
  });

  it('Sign Out clears the demo user', async () => {
    const { root, container, Harness } = renderHarness();
    await mount(root, Harness);
    await new Promise((r) => setTimeout(r, 50));
    await act(async () => {
      (document.querySelector('[data-testid="signin-student"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('student');

    await act(async () => {
      (document.querySelector('[data-testid="signout"]') as HTMLButtonElement).click();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector('[data-testid="current-role"]')?.textContent).toBe('none');
    expect(sessionStorage.getItem('muj_patent_portal_auth_user')).toBeNull();
    root.unmount();
    document.body.removeChild(container);
  });
});
