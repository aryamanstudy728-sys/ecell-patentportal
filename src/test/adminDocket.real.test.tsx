import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StrictMode } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AdminDocket } from '../pages/AdminDocket';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import { DEMO_PASSWORD } from '../lib/demo/seed';
import * as Demo from '../lib/demo/adapter';

async function waitFor(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('waitFor timed out');
    }
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

function Gate() {
  const { currentUser, signInWithEmail, isLoading } = useAuth();
  if (isLoading && !currentUser) {
    return <div data-testid="auth-loading">auth loading</div>;
  }
  if (!currentUser) {
    return (
      <button
        data-testid="signin-coordinator"
        onClick={() => void signInWithEmail('coordinator.demo@example.com', DEMO_PASSWORD)}
      >
        sign in coordinator
      </button>
    );
  }
  return <AdminDocket />;
}

function renderApp() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter initialEntries={['/admin/docket']}>
            <Routes>
              <Route path="/admin/docket" element={<Gate />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>
    );
  });
  return { root, container };
}

async function cleanup(root: Root, container: HTMLElement): Promise<void> {
  await act(async () => {
    root.unmount();
  });
  document.body.removeChild(container);
}

async function click(container: HTMLElement, testId: string): Promise<void> {
  const el = container.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement | null;
  if (!el) throw new Error(`missing ${testId}`);
  await act(async () => {
    el.click();
  });
}

describe('AdminDocket — real seed and real adapter (StrictMode)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Demo.resetDemoStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows loading then 4 rows from the real seed, and loading disappears', async () => {
    const { root, container } = renderApp();
    await click(container, 'signin-coordinator');

    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);

    expect(container.querySelector('.spinner')).toBeNull();
    expect(container.textContent).not.toContain('Loading');
    expect(container.querySelectorAll('tbody tr').length).toBe(4);
    expect(container.textContent).toContain('MUJ-PAT-2026-0001');
    expect(container.textContent).toContain('MUJ-PAT-2026-0003');

    await cleanup(root, container);
  });

  it('gives each row an Examine dossier control with its real reference in the aria-label', async () => {
    const { root, container } = renderApp();
    await click(container, 'signin-coordinator');
    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);

    const rows = Array.from(container.querySelectorAll('tbody tr'));
    const refs = ['MUJ-PAT-2026-0001', 'MUJ-PAT-2026-0002', 'MUJ-PAT-2026-0003', 'MUJ-PAT-2026-0004'];
    for (const ref of refs) {
      const row = rows.find((r) => r.textContent?.includes(ref));
      expect(row).toBeTruthy();
      const action = row!.querySelector(`[aria-label="Examine dossier ${ref}"]`);
      expect(action).toBeTruthy();
    }

    await cleanup(root, container);
  });

  it('renders the reference and version/waiting text in the same cell', async () => {
    const { root, container } = renderApp();
    await click(container, 'signin-coordinator');
    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);

    const rows = Array.from(container.querySelectorAll('tbody tr'));
    const row0004 = rows.find((r) => r.textContent?.includes('MUJ-PAT-2026-0004'));
    const firstCell = row0004?.querySelector('td');
    expect(firstCell?.textContent).toContain('MUJ-PAT-2026-0004');
    expect(firstCell?.textContent).toMatch(/V1\s*·\s*8d waiting/);

    await cleanup(root, container);
  });

  it('shows an adapter error with Try again, and Try again reloads the list', async () => {
    // Reject every call while the error state is shown (StrictMode runs the
    // effect twice in development). Restore the real adapter before retrying.
    const spy = vi
      .spyOn(Demo, 'demoFetchApplications')
      .mockRejectedValue(new Error('Adapter exploded'));

    const { root, container } = renderApp();
    await click(container, 'signin-coordinator');

    await waitFor(() => container.textContent?.includes('Adapter exploded') === true);

    expect(container.querySelector('.spinner')).toBeNull();
    expect(container.textContent).not.toContain('Loading');
    const tryAgain = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Try again'
    );
    expect(tryAgain).toBeTruthy();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();

    await act(async () => {
      tryAgain!.click();
    });
    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);

    expect(container.textContent).not.toContain('Adapter exploded');
    expect(container.querySelector('.spinner')).toBeNull();

    await cleanup(root, container);
  });

  it('recovers from a corrupted stored store by rebuilding from the seed', async () => {
    // Simulate a fresh page load with unreadable JSON in sessionStorage.
    vi.resetModules();
    sessionStorage.setItem('demo_muj_portal_store', '{not valid json');
    const ReactFresh = await import('react');
    const { createRoot: createRootFresh } = await import('react-dom/client');
    const { MemoryRouter: MR, Routes: R, Route: Rt } = await import('react-router-dom');
    const { AuthProvider: AP, useAuth: useAuthFresh } = await import('../features/auth/AuthContext');
    const { AdminDocket: AD } = await import('../pages/AdminDocket');
    const Seed = await import('../lib/demo/seed');
    const Mode = await import('../lib/demo/mode');

    function FreshGate() {
      const { currentUser, signInWithEmail } = useAuthFresh();
      if (!currentUser) {
        return (
          <button
            data-testid="signin-coordinator"
            onClick={() => void signInWithEmail('coordinator.demo@example.com', Seed.DEMO_PASSWORD)}
          >
            sign in coordinator
          </button>
        );
      }
      return <AD />;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRootFresh(container);
    await ReactFresh.act(async () => {
      root.render(
        <ReactFresh.StrictMode>
          <AP>
            <MR initialEntries={['/admin/docket']}>
              <R>
                <Rt path="/admin/docket" element={<FreshGate />} />
              </R>
            </MR>
          </AP>
        </ReactFresh.StrictMode>
      );
    });

    const btn = container.querySelector('[data-testid="signin-coordinator"]') as HTMLButtonElement;
    await ReactFresh.act(async () => {
      btn.click();
    });

    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);
    expect(container.querySelector('.spinner')).toBeNull();
    expect(container.querySelectorAll('tbody tr').length).toBe(4);
    // The rebuilt store was written back in the current seed version.
    const stored = JSON.parse(sessionStorage.getItem('demo_muj_portal_store') || 'null');
    expect(stored?.seed_version).toBe(Mode.DEMO_SEED_VERSION);

    await ReactFresh.act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('rebuilds from the seed when the stored demo store has an old version or shape', async () => {
    vi.resetModules();
    sessionStorage.setItem(
      'demo_muj_portal_store',
      JSON.stringify({ seed_version: 1, profiles: [], applications: null })
    );
    const ReactFresh = await import('react');
    const { createRoot: createRootFresh } = await import('react-dom/client');
    const { MemoryRouter: MR, Routes: R, Route: Rt } = await import('react-router-dom');
    const { AuthProvider: AP, useAuth: useAuthFresh } = await import('../features/auth/AuthContext');
    const { AdminDocket: AD } = await import('../pages/AdminDocket');
    const Seed = await import('../lib/demo/seed');

    function FreshGate() {
      const { currentUser, signInWithEmail } = useAuthFresh();
      if (!currentUser) {
        return (
          <button
            data-testid="signin-coordinator"
            onClick={() => void signInWithEmail('coordinator.demo@example.com', Seed.DEMO_PASSWORD)}
          >
            sign in coordinator
          </button>
        );
      }
      return <AD />;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRootFresh(container);
    await ReactFresh.act(async () => {
      root.render(
        <ReactFresh.StrictMode>
          <AP>
            <MR initialEntries={['/admin/docket']}>
              <R>
                <Rt path="/admin/docket" element={<FreshGate />} />
              </R>
            </MR>
          </AP>
        </ReactFresh.StrictMode>
      );
    });

    const btn = container.querySelector('[data-testid="signin-coordinator"]') as HTMLButtonElement;
    await ReactFresh.act(async () => {
      btn.click();
    });

    await waitFor(() => container.querySelectorAll('tbody tr').length === 4);
    expect(container.querySelectorAll('tbody tr').length).toBe(4);

    await ReactFresh.act(async () => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
