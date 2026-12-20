import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import * as SupabaseModule from '../lib/supabase';
import { isDemoMode } from '../lib/demo/mode';
import * as Demo from '../lib/demo/adapter';
import { fetchDeadlines, fetchAnnouncements, resubmitApplication } from '../lib/api';
import { AuthProvider } from '../features/auth/AuthContext';
import { StudentDashboard } from '../pages/StudentDashboard';
import { profileAditya } from '../lib/demo/seed';
import { STORAGE_KEYS } from '../config/constants';

// Force demo mode ON regardless of how the environment is configured.
vi.mock('../lib/demo/mode', () => ({
  isDemoMode: () => true,
  DEMO_SEED_VERSION: 3,
}));

const supabaseSpy = vi.spyOn(SupabaseModule, 'getSupabaseClient');
const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
  new Response(null, { status: 204, statusText: 'No Content' })
);

let mounted: Array<{ root: ReturnType<typeof createRoot>; container: HTMLElement }> = [];

async function flush() {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

async function renderDashboard() {
  sessionStorage.setItem(STORAGE_KEYS.AUTH_USER, profileAditya.id);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <StudentDashboard />
        </MemoryRouter>
      </AuthProvider>
    );
  });
  await flush();
  mounted.push({ root, container });
  return { root, container };
}

function cardRows(container: HTMLElement, cardIndex: number): HTMLElement[] {
  const cards = container.querySelectorAll('.sd-card');
  return Array.from(cards[cardIndex].querySelectorAll('.sd-row'));
}

function cardText(container: HTMLElement, cardIndex: number): string {
  const cards = container.querySelectorAll('.sd-card');
  return cards[cardIndex].textContent ?? '';
}

describe('Student dashboard — deadlines and announcements cards', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Demo.resetDemoStore();
    supabaseSpy.mockClear();
    fetchSpy.mockClear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0));
    mounted = [];
    expect(isDemoMode()).toBe(true);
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

  it('renders 3 deadlines and 3 announcements in order with counts, links and toggle state', async () => {
    const { container } = await renderDashboard();

    const deadlineRows = cardRows(container, 0);
    expect(deadlineRows).toHaveLength(3);
    expect(deadlineRows.map((r) => r.querySelector('.sd-row-link, .sd-row-title')?.textContent)).toEqual([
      'Respond to the correction notice for MUJ-PAT-2026-0002',
      'Submit prior-art declaration (sample)',
      'Prepare filing documents for MUJ-PAT-2026-0004',
    ]);

    const firstLink = deadlineRows[0].querySelector('a');
    expect(firstLink?.getAttribute('href')).toBe('/applications/app-0002/corrections');
    expect(deadlineRows[1].querySelector('a')).toBeNull();
    const thirdLink = deadlineRows[2].querySelector('a');
    expect(thirdLink?.getAttribute('href')).toBe('/applications/app-0004');

    expect(deadlineRows[0].textContent).toContain('Due 24 Dec 2026');
    expect(deadlineRows[0].textContent).toContain('in 5 days');
    expect(deadlineRows[1].textContent).toContain('in 12 days');
    expect(deadlineRows[2].textContent).toContain('in 18 days');

    const announcementRows = cardRows(container, 1);
    expect(announcementRows).toHaveLength(3);
    expect(announcementRows.map((r) => r.querySelector('.sd-ann-title')?.textContent)).toEqual([
      'Welcome to the E-Cell Patent Portal demo',
      'File your disclosure before going public',
      'Correction notices',
    ]);
    expect(announcementRows[0].textContent).toContain('Posted today');
    expect(announcementRows[1].textContent).toContain('Posted 3 days ago');
    expect(announcementRows[2].textContent).toContain('Posted 6 days ago');
    expect(announcementRows.every((r) => r.textContent?.includes('Directorate of Research & IPR Cell'))).toBe(true);

    const cards = container.querySelectorAll('.sd-card');
    expect(cards[0].querySelector('.sd-count')?.textContent).toBe('3');
    expect(cards[1].querySelector('.sd-count')?.textContent).toBe('3');

    // Toggle is a real button with aria-expanded and aria-controls; body uses hidden.
    const toggle = cards[0].querySelector('button.sd-toggle') as HTMLButtonElement;
    const body = cards[0].querySelector('#sd-deadlines-body') as HTMLElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('sd-deadlines-body');
    expect(body.hidden).toBe(false);
    expect(toggle.querySelector('.sd-chevron--collapsed')).toBeNull();

    await act(async () => {
      toggle.click();
    });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(body.hidden).toBe(true);
    expect(toggle.querySelector('.sd-chevron--collapsed')).not.toBeNull();
  });

  it('shows "Due today" for a deadline due today', async () => {
    const store = Demo.getDemoStore();
    store.deadlines[1].due_in_days = 0;
    const { container } = await renderDashboard();

    const rows = cardRows(container, 0);
    const todayRow = rows.find((r) => r.textContent?.includes('Submit prior-art declaration'))!;
    expect(todayRow.textContent).toContain('Due today');
    expect(todayRow.querySelector('.sd-chip')?.classList.contains('sd-chip--urgent')).toBe(true);
  });

  it('shows "Overdue by 1 day" with urgent styling for an overdue deadline', async () => {
    const store = Demo.getDemoStore();
    store.deadlines[1].due_in_days = -1;
    const { container } = await renderDashboard();

    const rows = cardRows(container, 0);
    const overdueRow = rows.find((r) => r.textContent?.includes('Submit prior-art declaration'))!;
    expect(overdueRow.textContent).toContain('Overdue by 1 day');
    expect(overdueRow.querySelector('.sd-chip')?.classList.contains('sd-chip--urgent')).toBe(true);
  });

  it('urgent orange styling only applies at 7 days or less', async () => {
    const store = Demo.getDemoStore();
    store.deadlines[1].due_in_days = 7;
    store.deadlines[2].due_in_days = 8;
    const { container } = await renderDashboard();

    const rows = cardRows(container, 0);
    const seven = rows.find((r) => r.textContent?.includes('Submit prior-art declaration'))!;
    const eight = rows.find((r) => r.textContent?.includes('Prepare filing documents'))!;
    expect(seven.textContent).toContain('in 7 days');
    expect(seven.querySelector('.sd-chip')?.classList.contains('sd-chip--urgent')).toBe(true);
    expect(eight.textContent).toContain('in 8 days');
    expect(eight.querySelector('.sd-chip')?.classList.contains('sd-chip--urgent')).toBe(false);
  });

  it('hides the correction deadline after the application status changes', async () => {
    const first = await renderDashboard();
    expect(cardText(first.container, 0)).toContain('Respond to the correction notice for MUJ-PAT-2026-0002');
    expect(first.container.querySelectorAll('.sd-card')[0].querySelector('.sd-count')?.textContent).toBe('3');

    await act(async () => {
      await resubmitApplication('app-0002', profileAditya.id);
    });

    // Re-open the dashboard: application data now shows resubmitted.
    const second = await renderDashboard();
    const text = cardText(second.container, 0);
    expect(text).not.toContain('Respond to the correction notice for MUJ-PAT-2026-0002');
    expect(text).toContain('Submit prior-art declaration (sample)');
    expect(text).toContain('Prepare filing documents for MUJ-PAT-2026-0004');
    expect(second.container.querySelectorAll('.sd-card')[0].querySelector('.sd-count')?.textContent).toBe('2');
  });

  it('shows original empty-state text when the store has no deadlines or announcements', async () => {
    const store = Demo.getDemoStore();
    store.deadlines = [];
    store.announcements = [];
    const { container } = await renderDashboard();

    expect(cardText(container, 0)).toContain('There are no deadlines to display.');
    expect(cardText(container, 1)).toContain('There are no announcements to display.');
    expect(container.querySelectorAll('.sd-card')[0].querySelector('.sd-count')?.textContent).toBe('0');
    expect(container.querySelectorAll('.sd-card')[1].querySelector('.sd-count')?.textContent).toBe('0');
  });

  it('an error in one card shows its empty text while the other card still renders', async () => {
    const store = Demo.getDemoStore();
    // Break only the announcements data so its adapter call rejects.
    (store as unknown as { announcements: unknown }).announcements = null;
    const { container } = await renderDashboard();

    expect(cardText(container, 1)).toContain('There are no announcements to display.');
    expect(container.querySelectorAll('.sd-card')[1].querySelector('.sd-count')?.textContent).toBe('0');

    const deadlineRows = cardRows(container, 0);
    expect(deadlineRows).toHaveLength(3);
    expect(cardText(container, 0)).toContain('Respond to the correction notice for MUJ-PAT-2026-0002');
    expect(container.querySelectorAll('.sd-card')[0].querySelector('.sd-count')?.textContent).toBe('3');
  });

  it('makes zero Supabase and fetch calls in demo mode', async () => {
    await renderDashboard();
    await fetchDeadlines(profileAditya.id);
    await fetchAnnouncements();
    expect(supabaseSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
