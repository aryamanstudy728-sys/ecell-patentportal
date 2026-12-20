import { describe, it, expect } from 'vitest';
import type { Application, Profile } from '../types/database.types';
import { filterAndSortApplications, getDocketParams } from '../lib/docketFilter';

const profile = (id: string, name: string, dept: string): Profile => ({
  id,
  university_email: `${id}@muj.manipal.edu`,
  full_name: name,
  role: 'student',
  department: dept,
  registration_number: null,
  phone: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

const app = (overrides: Partial<Application>): Application => ({
  id: 'app-1',
  reference_number: 'MUJ-PAT-2026-0001',
  owner_id: 'owner-1',
  title: 'A Smart Sensor Invention',
  technical_field: 'Embedded Systems',
  background_problem: 'Battery life is short.',
  description: 'A sensor system.',
  novelty_features: 'Low power sensing.',
  practical_applications: 'Monitoring.',
  status: 'submitted',
  current_version: 1,
  submitted_at: '2026-01-10T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-10T00:00:00Z',
  profiles: profile('owner-1', 'Aditya Sharma', 'CSE'),
  ...overrides,
});

describe('Docket filter helper', () => {
  it('getDocketParams returns defaults with no params', () => {
    const p = getDocketParams(new URLSearchParams());
    expect(p.q).toBe('');
    expect(p.status).toBe('all');
    expect(p.dept).toBe('all');
    expect(p.sort).toBe('waiting');
  });

  it('getDocketParams parses valid params', () => {
    const p = getDocketParams(new URLSearchParams('q=sensor&status=under_review&dept=CSE&sort=updated'));
    expect(p.q).toBe('sensor');
    expect(p.status).toBe('under_review');
    expect(p.dept).toBe('CSE');
    expect(p.sort).toBe('updated');
  });

  it('getDocketParams falls back for invalid status and sort', () => {
    const p = getDocketParams(new URLSearchParams('status=bogus&sort=invalid'));
    expect(p.status).toBe('all');
    expect(p.sort).toBe('waiting');
  });

  it('getDocketParams accepts needs_action status', () => {
    const p = getDocketParams(new URLSearchParams('status=needs_action'));
    expect(p.status).toBe('needs_action');
  });

  it('filterAndSortApplications excludes drafts', () => {
    const apps = [
      app({ id: 'a1', status: 'submitted' }),
      app({ id: 'a2', status: 'draft' }),
    ];
    const { items, total } = filterAndSortApplications(apps, { q: '', status: 'all', dept: 'all', sort: 'waiting' });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('a1');
    expect(total).toBe(1);
  });

  it('filterAndSortApplications filters by status', () => {
    const apps = [
      app({ id: 'a1', status: 'submitted' }),
      app({ id: 'a2', status: 'corrections_required' }),
    ];
    const { items } = filterAndSortApplications(apps, { q: '', status: 'corrections_required', dept: 'all', sort: 'waiting' });
    expect(items).toHaveLength(1);
    expect(items[0].status).toBe('corrections_required');
  });

  it('filterAndSortApplications filters by department', () => {
    const apps = [
      app({ id: 'a1', profiles: profile('o1', 'A', 'CSE') }),
      app({ id: 'a2', profiles: profile('o2', 'B', 'EEE') }),
    ];
    const { items } = filterAndSortApplications(apps, { q: '', status: 'all', dept: 'EEE', sort: 'waiting' });
    expect(items).toHaveLength(1);
    expect(items[0].profiles?.department).toBe('EEE');
  });

  it('filterAndSortApplications filters by search query', () => {
    const apps = [
      app({ id: 'a1', title: 'Solar Panel System' }),
      app({ id: 'a2', title: 'Smart Sensor' }),
    ];
    const { items } = filterAndSortApplications(apps, { q: 'sensor', status: 'all', dept: 'all', sort: 'waiting' });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Smart Sensor');
  });

  it('filterAndSortApplications sorts by waiting (default)', () => {
    const apps = [
      app({ id: 'a1', status: 'submitted', submitted_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }),
      app({ id: 'a2', status: 'submitted', submitted_at: '2026-01-20T00:00:00Z', updated_at: '2026-01-20T00:00:00Z' }),
    ];
    const { items } = filterAndSortApplications(apps, { q: '', status: 'all', dept: 'all', sort: 'waiting' });
    // Longest waiting first: a1 (older) before a2
    expect(items[0].id).toBe('a1');
    expect(items[1].id).toBe('a2');
  });

  it('filterAndSortApplications sorts by submitted', () => {
    const apps = [
      app({ id: 'a1', submitted_at: '2026-01-01T00:00:00Z' }),
      app({ id: 'a2', submitted_at: '2026-01-20T00:00:00Z' }),
    ];
    const { items } = filterAndSortApplications(apps, { q: '', status: 'all', dept: 'all', sort: 'submitted' });
    // Newest submission first
    expect(items[0].id).toBe('a2');
    expect(items[1].id).toBe('a1');
  });

  it('filterAndSortApplications sorts by updated', () => {
    const apps = [
      app({ id: 'a1', updated_at: '2026-01-01T00:00:00Z' }),
      app({ id: 'a2', updated_at: '2026-01-20T00:00:00Z' }),
    ];
    const { items } = filterAndSortApplications(apps, { q: '', status: 'all', dept: 'all', sort: 'updated' });
    expect(items[0].id).toBe('a2');
    expect(items[1].id).toBe('a1');
  });

  it('searches technical_field, case-insensitive and trimmed', () => {
    const apps = [
      app({ id: 'a1', technical_field: 'Agricultural Engineering & Optoelectronics' }),
      app({ id: 'a2', title: 'Braille Display' }),
    ];
    const { items } = filterAndSortApplications(apps, {
      q: '  AGRI  ',
      status: 'all',
      dept: 'all',
      sort: 'waiting',
    });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('a1');
  });

  it('collapses whitespace in the search query', () => {
    const apps = [app({ id: 'a1', title: 'Smart Sensor Array' })];
    const { items: spaced } = filterAndSortApplications(apps, {
      q: '  smart   sensor ',
      status: 'all',
      dept: 'all',
      sort: 'waiting',
    });
    expect(spaced).toHaveLength(1);
  });

  it('handles a null technical_field without throwing', () => {
    const apps = [
      app({ id: 'a1', technical_field: null as unknown as string }),
      app({ id: 'a2', title: 'Braille Matrix' }),
    ];
    expect(() =>
      filterAndSortApplications(apps, { q: 'braille', status: 'all', dept: 'all', sort: 'waiting' })
    ).not.toThrow();
    const { items } = filterAndSortApplications(apps, {
      q: 'braille',
      status: 'all',
      dept: 'all',
      sort: 'waiting',
    });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('a2');
  });
});
