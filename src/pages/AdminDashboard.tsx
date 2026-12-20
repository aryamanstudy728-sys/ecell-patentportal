import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { fetchApplications } from '../lib/api';
import type { Application } from '../types/database.types';
import {
  filterAndSortApplications,
  getDocketParams,
  type DocketSort,
  type DocketStatusFilter,
} from '../lib/docketFilter';
import { Search } from 'lucide-react';
import { COORDINATOR, INSTITUTION } from '../config/constants';
import { PortalHero } from '../components/PortalHero';
import { SectionHeader } from '../components/SectionHeader';
import { DocketTable } from '../components/DocketTable';

export const AdminDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Initial values come from the URL once on load; unknown status/sort fall back
  // through getDocketParams.
  const initialParams = useMemo(() => getDocketParams(searchParams), []);

  const [applications, setApplications] = useState<Application[]>([]);
  // Immediate value for the controlled search input (no cursor jump or lag).
  const [searchInput, setSearchInput] = useState<string>(initialParams.q);
  // Debounced query applied to results and the URL.
  const [q, setQ] = useState<string>(initialParams.q);
  const [statusFilter, setStatusFilter] = useState<DocketStatusFilter>(initialParams.status);
  const [deptFilter, setDeptFilter] = useState<string>(initialParams.dept);
  const [sortBy, setSortBy] = useState<DocketSort>(initialParams.sort);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [hasUserChanged, setHasUserChanged] = useState<boolean>(false);

  const resultsRef = useRef<HTMLElement | null>(null);
  const panelWasVisible = useRef<boolean>(false);

  const userId = currentUser?.id;
  const userRole = currentUser?.role;

  useEffect(() => {
    if (!userId || !userRole) {
      setIsLoading(false);
      return;
    }
    const user = { id: userId, role: userRole };
    let cancelled = false;

    async function loadAdminData() {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const apps = await fetchApplications(user);
        if (cancelled) return;
        setApplications(apps);
      } catch (err: unknown) {
        if (cancelled) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load administrative applications'
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadAdminData();
    return () => {
      cancelled = true;
    };
  }, [userId, userRole, retryCount]);

  // Search input debounce: update applied query 250ms after typing stops.
  useEffect(() => {
    if (searchInput === q) return;
    const timer = setTimeout(() => {
      setQ(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, q]);

  // Keep URL in sync (replace: no history entries). Default values are removed;
  // unrelated params are kept.
  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (q.trim()) next.set('q', q.trim());
        else next.delete('q');
        if (statusFilter !== 'all') next.set('status', statusFilter);
        else next.delete('status');
        if (deptFilter !== 'all') next.set('dept', deptFilter);
        else next.delete('dept');
        if (sortBy !== 'waiting') next.set('sort', sortBy);
        else next.delete('sort');
        return next;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, statusFilter, deptFilter, sortBy]);

  // Shared filter/sort logic (also used by AdminDocket)
  const params = useMemo(
    () => ({ q, status: statusFilter, dept: deptFilter, sort: sortBy }),
    [q, statusFilter, deptFilter, sortBy]
  );

  const { items: matchingApps, departments, total } = useMemo(
    () => filterAndSortApplications(applications, params),
    [applications, params]
  );

  // Once the list is loaded, a dept value that is not in the known departments
  // falls back to "all". Before load, a valid ?dept= value is kept.
  useEffect(() => {
    if (isLoading) return;
    if (deptFilter !== 'all' && !departments.includes(deptFilter)) {
      setDeptFilter('all');
    }
  }, [isLoading, deptFilter, departments]);

  const submittedApps = useMemo(
    () => applications.filter((app) => app.status !== 'draft'),
    [applications]
  );

  // Metrics (from all submitted, unfiltered)
  const pendingScreeningCount = submittedApps.filter((a) => a.status === 'submitted').length;
  const underReviewCount = submittedApps.filter((a) => a.status === 'under_review').length;
  const correctionsDispatchedCount = submittedApps.filter((a) => a.status === 'corrections_required').length;
  const resubmittedCount = submittedApps.filter((a) => a.status === 'resubmitted').length;
  const approvedCount = submittedApps.filter((a) => a.status === 'approved_next_stage').length;

  const statLink = (status: string, label: string, className: string, note: string, count: number) => (
    <Link
      to={`/admin/docket?status=${status}`}
      className="admin-stat-link"
      style={{ textDecoration: 'none' }}
    >
      <div className={`admin-stat-item ${className}`}>
        <span className="admin-stat-label">{label}</span>
        <div className="admin-stat-value">{count}</div>
        <div className="admin-stat-note">{note}</div>
      </div>
    </Link>
  );

  const hasActiveFilter =
    q.trim() !== '' ||
    statusFilter !== 'all' ||
    deptFilter !== 'all' ||
    sortBy !== 'waiting';
  const showResults = hasActiveFilter || searchInput !== '';

  // Current non-default params, used for the Docket link.
  const docketSearch = new URLSearchParams();
  if (q.trim()) docketSearch.set('q', q.trim());
  if (statusFilter !== 'all') docketSearch.set('status', statusFilter);
  if (deptFilter !== 'all') docketSearch.set('dept', deptFilter);
  if (sortBy !== 'waiting') docketSearch.set('sort', sortBy);
  const docketQuery = docketSearch.toString();
  const docketLink = docketQuery ? `/admin/docket?${docketQuery}` : '/admin/docket';

  const markChanged = () => {
    if (!hasUserChanged) setHasUserChanged(true);
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    markChanged();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setSearchInput('');
      setQ('');
      markChanged();
    }
  };

  const handleStatusChange = (value: string) => {
    setStatusFilter(value as DocketStatusFilter);
    markChanged();
  };

  const handleDeptChange = (value: string) => {
    setDeptFilter(value);
    markChanged();
  };

  const handleSortChange = (value: string) => {
    setSortBy(value as DocketSort);
    markChanged();
  };

  const clearFilters = () => {
    setSearchInput('');
    setQ('');
    setStatusFilter('all');
    setDeptFilter('all');
    setSortBy('waiting');
    markChanged();
  };

  const handleRetry = () => {
    setErrorMessage(null);
    setRetryCount((n) => n + 1);
  };

  // On mobile (<640px), when the results panel first appears and is below the
  // fold, scroll it into view once. No other focus or scroll changes.
  useEffect(() => {
    const wasVisible = panelWasVisible.current;
    panelWasVisible.current = showResults;
    if (!showResults || wasVisible) return;
    if (typeof window === 'undefined' || window.innerWidth >= 640) return;
    const el = resultsRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= window.innerHeight) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  }, [showResults]);

  const liveMessage =
    hasUserChanged && !isLoading && !errorMessage
      ? `${matchingApps.length} applications match`
      : '';

  return (
    <div className="admin-registry-page">
      <PortalHero
        heading={`Welcome ${currentUser?.full_name} to the MUJ Patent Portal`}
        subtitle="Administrator Console"
        className="portal-hero--admin-bleed"
      />
      <div className="container admin-registry-body">
      {/* Coordinator Header */}
      <SectionHeader
        as="h2"
        variant="registry"
        eyebrow={`Coordinator Examination Docket · ${INSTITUTION.DEPARTMENTS.IPR_CELL} · ${COORDINATOR.FULL_NAME}`}
        title="Patent Screening & Examination Registry"
        description="Review statutory disclosures, issue itemized correction notices, evaluate prior public disclosures, and authorize internal patent drafting."
      />

      {errorMessage && (
        <div className="admin-docket-page admin-registry-error">
          <div className="alert alert-danger dk-error" role="alert">
            <div>{errorMessage}</div>
            <button
              type="button"
              className="btn btn-outline btn-sm dk-retry-btn"
              onClick={handleRetry}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Compact Examination Summary Strip */}
      <div className="admin-stats-strip">
        {statLink('submitted', 'Pending Screening', 'admin-stat-item--pending', 'Fresh submissions awaiting review', pendingScreeningCount)}
        {statLink('under_review', 'Under Examination', underReviewCount === 0 ? 'admin-stat-item--review-empty' : 'admin-stat-item--review', 'Active coordinator docket', underReviewCount)}
        {statLink('resubmitted', 'Resubmitted (V2+)', 'admin-stat-item--resubmitted', 'Corrections addressed by student', resubmittedCount)}
        {statLink('corrections_required', 'Corrections Dispatched', 'admin-stat-item--corrections', 'Awaiting applicant response', correctionsDispatchedCount)}
        {statLink('approved_next_stage', 'Approved Disclosures', 'admin-stat-item--approved', 'Cleared for drafting', approvedCount)}
      </div>

      {/* Filter and Search Controls */}
      <div className="card admin-filter-bar">
          <div className="admin-filter-controls">
            {/* Search Input */}
            <div className="admin-filter-search">
              <span className="admin-filter-search-icon">
                <Search size={15} />
              </span>
              <input
                type="search"
                inputMode="search"
                autoComplete="off"
                className="form-control admin-filter-search-input"
                placeholder="Search reference, applicant name, title, or keywords..."
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                onKeyDown={handleSearchKeyDown}
              />
            </div>

            {/* Status Filter */}
            <div className="admin-filter-field admin-filter-field--status">
              <select
                className="form-control admin-filter-select"
                autoComplete="off"
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                <option value="all">All Registry Items ({submittedApps.length})</option>
                <option value="needs_action">⚠️ Urgent: Needs Coordinator Action ({pendingScreeningCount + resubmittedCount})</option>
                <option value="submitted">Submitted (Fresh)</option>
                <option value="under_review">Under Review</option>
                <option value="resubmitted">Resubmitted with Corrections</option>
                <option value="corrections_required">Corrections Dispatched</option>
                <option value="approved_next_stage">Approved for Next Stage</option>
              </select>
            </div>

            {/* Department Filter */}
            {departments.length > 0 && (
              <div className="admin-filter-field">
                <select
                  className="form-control admin-filter-select"
                  autoComplete="off"
                  value={deptFilter}
                  onChange={(e) => handleDeptChange(e.target.value)}
                >
                  <option value="all">All Departments</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Sort Dropdown */}
            <div className="admin-filter-field">
              <select
                className="form-control admin-filter-select"
                autoComplete="off"
                value={sortBy}
                onChange={(e) => handleSortChange(e.target.value)}
              >
                <option value="waiting">Sort: Longest Waiting</option>
                <option value="updated">Sort: Recently Updated</option>
                <option value="submitted">Sort: Initial Submission</option>
              </select>
             </div>
            </div>
        </div>

      {/* Results panel (only when a filter is active or the search box has text) */}
      <p className="admin-sr-only" aria-live="polite">
        {liveMessage}
      </p>

      {showResults && (
        <section
          className="admin-docket-page admin-registry-results"
          ref={resultsRef}
          aria-label="Matching applications"
        >
          <div className="dk-card admin-table-wrap admin-results-card">
            <div className="admin-results-header">
              <SectionHeader
                as="h3"
                size="card"
                title={
                  <>
                    Matching applications{' '}
                    <span className="admin-results-count">
                      {matchingApps.length} of {total}
                    </span>
                  </>
                }
                actions={
                  <>
                    <Link to={docketLink} className="admin-results-link">
                      Open in Examination Docket →
                    </Link>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm admin-results-clear"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  </>
                }
              />
            </div>

            {isLoading ? (
              <p className="admin-results-loading">Loading applications…</p>
            ) : errorMessage ? null : matchingApps.length === 0 ? (
              <div className="admin-results-empty">
                <p className="admin-results-empty-text">No applications match your filters.</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <DocketTable applications={matchingApps} />
            )}
          </div>
        </section>
      )}
      </div>
    </div>
  );
};

<style>{`
  .admin-stat-link:focus {
    outline: 3px solid #0f766e;
    outline-offset: 2px;
    border-radius: 4px;
  }
`}</style>

export default AdminDashboard;
