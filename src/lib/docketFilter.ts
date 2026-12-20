import type { Application, ApplicationStatus } from '../types/database.types';

export type DocketSort = 'waiting' | 'updated' | 'submitted';
export type DocketStatusFilter = 'all' | 'needs_action' | ApplicationStatus;

export interface DocketParams {
  q: string;
  status: DocketStatusFilter;
  dept: string;
  sort: DocketSort;
}

const VALID_STATUSES: ApplicationStatus[] = [
  'draft',
  'submitted',
  'under_review',
  'corrections_required',
  'resubmitted',
  'approved_next_stage',
];
const VALID_SORTS: DocketSort[] = ['waiting', 'updated', 'submitted'];

export function getDocketParams(searchParams: URLSearchParams): DocketParams {
  const q = searchParams.get('q') || '';
  const rawStatus = searchParams.get('status') || 'all';
  const status: DocketStatusFilter =
    rawStatus === 'all' ||
    rawStatus === 'needs_action' ||
    VALID_STATUSES.includes(rawStatus as ApplicationStatus)
      ? (rawStatus as DocketStatusFilter)
      : 'all';
  const dept = searchParams.get('dept') || 'all';
  const sort: DocketSort = VALID_SORTS.includes(searchParams.get('sort') as DocketSort)
    ? (searchParams.get('sort') as DocketSort)
    : 'waiting';
  return { q, status, dept, sort };
}

export function filterAndSortApplications(
  apps: Application[],
  params: DocketParams
): { items: Application[]; departments: string[]; total: number } {
  // Exclude unsubmitted drafts from the coordinator queue
  const submittedApps = apps.filter((app) => app.status !== 'draft');

  const departments = Array.from(
    new Set(
      submittedApps
        .map((a) => a.profiles?.department)
        .filter((d): d is string => Boolean(d))
    )
  ).sort();

  const getWaitingDays = (dateStr?: string | null) => {
    if (!dateStr) return 0;
    const diffMs = Date.now() - new Date(dateStr).getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  };

  let items = submittedApps.filter((app) => {
    // Status filter
    if (params.status === 'needs_action' && !['submitted', 'resubmitted'].includes(app.status)) {
      return false;
    }
    if (params.status !== 'all' && params.status !== 'needs_action' && app.status !== params.status) {
      return false;
    }

    // Department filter
    if (params.dept !== 'all' && app.profiles?.department !== params.dept) {
      return false;
    }

    // Search query: reference, title, technical field, applicant name, email, department.
    // Case-insensitive, trimmed, whitespace-collapsed; null/missing fields never throw.
    const query = params.q.trim().replace(/\s+/g, ' ').toLowerCase();
    if (query) {
      const matchesRef = app.reference_number?.toLowerCase().includes(query);
      const matchesTitle = app.title?.toLowerCase().includes(query);
      const matchesField = app.technical_field?.toLowerCase().includes(query);
      const matchesOwner = app.profiles?.full_name?.toLowerCase().includes(query);
      const matchesEmail = app.profiles?.university_email?.toLowerCase().includes(query);
      const matchesDept = app.profiles?.department?.toLowerCase().includes(query);
      return Boolean(matchesRef || matchesTitle || matchesField || matchesOwner || matchesEmail || matchesDept);
    }

    return true;
  });

  items = [...items].sort((a, b) => {
    if (params.sort === 'waiting') {
      const waitA = getWaitingDays(a.status === 'submitted' ? a.submitted_at : a.updated_at);
      const waitB = getWaitingDays(b.status === 'submitted' ? b.submitted_at : b.updated_at);
      return waitB - waitA;
    }
    if (params.sort === 'submitted') {
      const timeA = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
      const timeB = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
      return timeB - timeA;
    }
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  return { items, departments, total: submittedApps.length };
}
