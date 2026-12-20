import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import * as SupabaseModule from '../lib/supabase';
import * as Adapter from '../lib/demo/adapter';
import { AdminDashboard } from '../pages/AdminDashboard';
import { AdminDocket } from '../pages/AdminDocket';
import { useAuth } from '../features/auth/AuthContext';
import { profileDorelal } from '../lib/demo/seed';

vi.mock('../features/auth/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/auth/AuthContext')>();
  return { ...actual, useAuth: vi.fn(() => ({ currentUser: null, isLoading: false })) };
});
vi.mock('../lib/demo/mode', () => ({ isDemoMode: () => true, DEMO_SEED_VERSION: 3 }));

const mockedUseAuth = vi.mocked(useAuth);
const supabaseSpy = vi.spyOn(SupabaseModule, 'getSupabaseClient');
const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
  new Response(null, { status: 204, statusText: 'No Content' })
);

let mounted: Array<{ root: Root; container: HTMLElement }> = [];

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{loc.pathname + loc.search}</div>;
}

async function flush(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

async function renderRegistry(entry = '/admin/dashboard') {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route
            path="/admin/dashboard"
            element={
              <>
                <AdminDashboard />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    );
  });
  await flush();
  mounted.push({ root, container });
  return { root, container };
}

async function renderDocket(entry: string) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/admin/docket" element={<AdminDocket />} />
        </Routes>
      </MemoryRouter>
    );
  });
  await flush();
  mounted.push({ root, container });
  return { root, container };
}

function locationText(container: HTMLElement): string {
  return container.querySelector('[data-testid="location"]')?.textContent ?? '';
}

function rowCount(container: HTMLElement): number {
  return container.querySelectorAll('.admin-registry-results tbody tr').length;
}

function rowText(container: HTMLElement): string {
  return container.querySelector('.admin-registry-results tbody')?.textContent ?? '';
}

function statusSelect(container: HTMLElement): HTMLSelectElement {
  return Array.from(container.querySelectorAll('select')).find((s) =>
    Array.from(s.options).some((o) => o.value === 'needs_action')
  ) as HTMLSelectElement;
}

function sortSelect(container: HTMLElement): HTMLSelectElement {
  return Array.from(container.querySelectorAll('select')).find((s) =>
    Array.from(s.options).some((o) => o.value === 'updated')
  ) as HTMLSelectElement;
}

function deptSelect(container: HTMLElement): HTMLSelectElement {
  return Array.from(container.querySelectorAll('select')).find((s) =>
    Array.from(s.options).some((o) => o.value === 'all' && o.textContent?.includes('All Departments'))
  ) as HTMLSelectElement;
}

async function setSelect(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function typeSearch(container: HTMLElement, value: string) {
  const input = container.querySelector('.admin-filter-bar input') as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Admin Registry — in-place filters and results panel', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Adapter.resetDemoStore();
    supabaseSpy.mockClear();
    fetchSpy.mockClear();
    mounted = [];
    mockedUseAuth.mockReturnValue({
      currentUser: { id: profileDorelal.id, role: 'admin' },
      isLoading: false,
    } as any);
  });

  afterEach(() => {
    mounted.forEach(({ root, container }) => {
      act(() => {
        root.unmount();
      });
      container.remove();
    });
    mounted = [];
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows no results panel and no announcement on a clean page', async () => {
    const { container } = await renderRegistry();
    expect(container.querySelector('.admin-registry-results')).toBeNull();
    expect(locationText(container)).toBe('/admin/dashboard');
    expect(container.querySelector('.admin-sr-only')?.textContent).toBe('');
    expect(supabaseSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('changing a status dropdown filters in place and does not navigate', async () => {
    const { container } = await renderRegistry();
    expect(container.querySelectorAll('.admin-stats-strip .admin-stat-link').length).toBe(5);

    await setSelect(statusSelect(container), 'submitted');
    await flush(1);

    expect(locationText(container)).toBe('/admin/dashboard?status=submitted');
    expect(container.querySelector('.admin-registry-results')).not.toBeNull();
    expect(rowCount(container)).toBe(1);
    expect(rowText(container)).toContain('MUJ-PAT-2026-0001');
    expect(container.querySelector('.admin-results-count')?.textContent).toContain('1 of 4');
    // Announcement updates after a user change.
    expect(container.querySelector('.admin-sr-only')?.textContent).toBe('1 applications match');
  });

  it('sort-only change shows the results panel and updates the URL', async () => {
    const { container } = await renderRegistry();
    expect(container.querySelector('.admin-registry-results')).toBeNull();

    await setSelect(sortSelect(container), 'updated');
    await flush(1);

    expect(container.querySelector('.admin-registry-results')).not.toBeNull();
    expect(rowCount(container)).toBe(4);
    expect(locationText(container)).toBe('/admin/dashboard?sort=updated');
    expect(container.querySelector('.admin-results-count')?.textContent).toContain('4 of 4');
  });

  it('typing in the search box filters only after the 250ms delay', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();

    await typeSearch(container, 'braille');
    // Input updates at once; results still show all rows before the delay.
    expect((container.querySelector('.admin-filter-bar input') as HTMLInputElement).value).toBe('braille');
    expect(rowCount(container)).toBe(4);

    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(rowCount(container)).toBe(4);

    await act(async () => {
      vi.advanceTimersByTime(50);
    });
    expect(rowCount(container)).toBe(1);
    expect(rowText(container)).toContain('MUJ-PAT-2026-0004');
    expect(locationText(container)).toBe('/admin/dashboard?q=braille');

    // Escape clears the search box and the results panel.
    const input = container.querySelector('.admin-filter-bar input') as HTMLInputElement;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(input.value).toBe('');
    expect(container.querySelector('.admin-registry-results')).toBeNull();
    expect(locationText(container)).toBe('/admin/dashboard');
  });

  it('matches "agri" to application 0002 via technical field', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();
    await typeSearch(container, 'agri');
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(rowCount(container)).toBe(1);
    expect(rowText(container)).toContain('MUJ-PAT-2026-0002');
  });

  it('matches trimmed queries with leading and trailing spaces', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();
    await typeSearch(container, '  braille  ');
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(rowCount(container)).toBe(1);
    expect(rowText(container)).toContain('MUJ-PAT-2026-0004');
    expect(locationText(container)).toBe('/admin/dashboard?q=braille');
  });

  it('shows the empty state for no matches, and Clear filters resets all controls', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();
    await setSelect(statusSelect(container), 'submitted');
    await setSelect(sortSelect(container), 'updated');
    await typeSearch(container, 'zzz-no-match');
    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    expect(container.querySelectorAll('.admin-registry-results tbody tr').length).toBe(0);
    expect(container.querySelector('.admin-results-empty')?.textContent).toContain(
      'No applications match your filters.'
    );
    expect(container.querySelector('.admin-results-count')?.textContent).toContain('0 of 4');

    const clearBtn = container.querySelector('.admin-results-empty button') as HTMLButtonElement;
    await act(async () => {
      clearBtn.click();
    });
    expect(container.querySelector('.admin-registry-results')).toBeNull();
    expect((container.querySelector('.admin-filter-bar input') as HTMLInputElement).value).toBe('');
    expect(statusSelect(container).value).toBe('all');
    expect(deptSelect(container).value).toBe('all');
    expect(sortSelect(container).value).toBe('waiting');
    expect(locationText(container)).toBe('/admin/dashboard');
  });

  it('Open in Examination Docket link carries the current params', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();
    await setSelect(statusSelect(container), 'submitted');
    await setSelect(sortSelect(container), 'updated');
    await typeSearch(container, ' sensor ');
    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    const link = container.querySelector('.admin-results-link') as HTMLAnchorElement;
    expect(link.textContent).toBe('Open in Examination Docket →');
    const href = new URL(link.getAttribute('href')!, 'http://localhost');
    expect(href.pathname).toBe('/admin/docket');
    expect(href.searchParams.get('q')).toBe('sensor');
    expect(href.searchParams.get('status')).toBe('submitted');
    expect(href.searchParams.get('sort')).toBe('updated');
    expect(href.searchParams.get('dept')).toBeNull();
  });

  it('refresh with ?status=submitted shows filtered results and the selected dropdown', async () => {
    const { container } = await renderRegistry('/admin/dashboard?status=submitted');
    expect(statusSelect(container).value).toBe('submitted');
    expect(container.querySelector('.admin-registry-results')).not.toBeNull();
    expect(rowCount(container)).toBe(1);
    expect(rowText(container)).toContain('MUJ-PAT-2026-0001');
    expect(container.querySelector('.admin-results-count')?.textContent).toContain('1 of 4');
    // First load from URL is not a user change: no announcement.
    expect(container.querySelector('.admin-sr-only')?.textContent).toBe('');
  });

  it('refresh keeps a valid ?dept= value and filters by it', async () => {
    const dept = 'Computer Science and Engineering';
    const { container } = await renderRegistry(
      `/admin/dashboard?dept=${encodeURIComponent(dept)}`
    );
    expect(deptSelect(container).value).toBe(dept);
    expect(container.querySelector('.admin-registry-results')).not.toBeNull();
    expect(rowCount(container)).toBe(3);
    const loc = new URL(locationText(container), 'http://localhost');
    expect(loc.searchParams.get('dept')).toBe(dept);
  });

  it('unknown status and dept values fall back to all', async () => {
    const { container } = await renderRegistry('/admin/dashboard?status=bogus&dept=Unknown%20Dept');
    expect(statusSelect(container).value).toBe('all');
    expect(deptSelect(container).value).toBe('all');
    expect(container.querySelector('.admin-registry-results')).toBeNull();
    expect(locationText(container)).toBe('/admin/dashboard');
  });

  it('keeps unrelated params while removing default filter params', async () => {
    const { container } = await renderRegistry('/admin/dashboard?status=submitted&foo=bar');
    await setSelect(statusSelect(container), 'all');
    await flush(1);
    const loc = new URL(locationText(container), 'http://localhost');
    expect(loc.pathname).toBe('/admin/dashboard');
    expect(loc.searchParams.get('foo')).toBe('bar');
    expect(loc.searchParams.get('status')).toBeNull();
  });

  it('shows a loading line, not the empty message, while the list loads', async () => {
    const pending = new Promise<never>(() => {});
    const spy = vi.spyOn(Adapter, 'demoFetchApplications').mockImplementation(() => pending as any);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/admin/dashboard?status=submitted']}>
          <Routes>
            <Route
              path="/admin/dashboard"
              element={
                <>
                  <AdminDashboard />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      );
    });
    mounted.push({ root, container });

    const panelText = container.querySelector('.admin-registry-results')?.textContent ?? '';
    expect(panelText).toContain('Loading applications');
    expect(panelText).not.toContain('No applications match your filters.');
    spy.mockRestore();
  });

  it('makes zero Supabase and fetch calls in demo mode', async () => {
    const { container } = await renderRegistry();
    vi.useFakeTimers();
    await setSelect(statusSelect(container), 'submitted');
    await typeSearch(container, 'braille');
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    await act(async () => {
      (container.querySelector('.admin-results-clear') as HTMLButtonElement).click();
    });
    expect(supabaseSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('AdminDocket — Change filters link', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Adapter.resetDemoStore();
    mounted = [];
    mockedUseAuth.mockReturnValue({
      currentUser: { id: profileDorelal.id, role: 'admin' },
      isLoading: false,
    } as any);
  });

  afterEach(() => {
    mounted.forEach(({ root, container }) => {
      act(() => {
        root.unmount();
      });
      container.remove();
    });
    mounted = [];
    localStorage.clear();
    sessionStorage.clear();
  });

  it('returns to the Registry with the current non-default params', async () => {
    const { container } = await renderDocket(
      '/admin/docket?q=sensor&status=submitted&sort=updated'
    );
    const link = container.querySelector('a.ph-action') as HTMLAnchorElement;
    const href = new URL(link.getAttribute('href')!, 'http://localhost');
    expect(href.pathname).toBe('/admin/dashboard');
    expect(href.searchParams.get('q')).toBe('sensor');
    expect(href.searchParams.get('status')).toBe('submitted');
    expect(href.searchParams.get('sort')).toBe('updated');
    expect(href.searchParams.get('dept')).toBeNull();
  });

  it('goes to a clean /admin/dashboard when no filters are active', async () => {
    const { container } = await renderDocket('/admin/docket');
    const link = container.querySelector('a.ph-action') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/admin/dashboard');
  });
});
