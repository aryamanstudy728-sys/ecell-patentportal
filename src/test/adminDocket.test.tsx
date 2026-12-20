import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AdminDocket } from '../pages/AdminDocket';
import { useAuth } from '../features/auth/AuthContext';
import { profileDorelal } from '../lib/demo/seed';
import * as Adapter from '../lib/demo/adapter';

vi.mock('../features/auth/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/auth/AuthContext')>();
  return { ...actual, useAuth: vi.fn(() => ({ currentUser: null, isLoading: false })) };
});
vi.mock('../lib/demo/mode', () => ({ isDemoMode: () => true, DEMO_SEED_VERSION: 2 }));

const mockedUseAuth = vi.mocked(useAuth);
const origDemoFetchApplications = Adapter.demoFetchApplications;

describe('AdminDocket — demo mode, no infinite refetch', () => {
  beforeEach(() => {
    mockedUseAuth.mockReturnValue({
      currentUser: { id: profileDorelal.id, role: 'admin' },
      isLoading: false,
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderDocket() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    return { root, container };
  }

  it('fetches applications once, shows 4 rows, and loading settles', async () => {
    const fetchSpy = vi.spyOn(Adapter, 'demoFetchApplications');
    let calls = 0;
    fetchSpy.mockImplementation(async (user: any) => {
      calls += 1;
      return origDemoFetchApplications(user);
    });

    const { root, container } = renderDocket();
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/admin/docket']}>
          <Routes>
            <Route path="/admin/docket" element={<AdminDocket />} />
          </Routes>
        </MemoryRouter>
      );
    });
    // wait for the adapter delay (80ms) to resolve
    await new Promise((r) => setTimeout(r, 300));

    // Exactly one fetch per page load (no infinite re-fetch loop)
    expect(calls).toBe(1);

    // Loading settled: spinner gone, table present
    expect(container.querySelector('.spinner')).toBeNull();
    expect(container.querySelector('.admin-table-wrap')).not.toBeNull();

    // All 4 non-draft applications appear
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(4);

    root.unmount();
    document.body.removeChild(container);
  });

  it('changing the status param filters client-side without another fetch', async () => {
    const fetchSpy = vi.spyOn(Adapter, 'demoFetchApplications');
    let calls = 0;
    fetchSpy.mockImplementation(async (user: any) => {
      calls += 1;
      return origDemoFetchApplications(user);
    });

    const { root, container } = renderDocket();
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/admin/docket?status=submitted']}>
          <Routes>
            <Route path="/admin/docket" element={<AdminDocket />} />
          </Routes>
        </MemoryRouter>
      );
    });
    await new Promise((r) => setTimeout(r, 300));

    // Still exactly one fetch for this page load
    expect(calls).toBe(1);

    // Filter applied client-side to the fetched list: only submitted apps remain
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);

    const refCell = rows[0]?.querySelector('td')?.textContent ?? '';
    expect(refCell).toContain('MUJ-PAT-2026-0001');

    root.unmount();
    document.body.removeChild(container);
  });
});
