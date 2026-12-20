import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { fetchApplications } from '../lib/api';
import type { Application } from '../types/database.types';
import { getStatusDisplayName } from '../features/applications/workflow';
import {
  filterAndSortApplications,
  getDocketParams,
  type DocketParams,
} from '../lib/docketFilter';
import { Inbox } from 'lucide-react';
import { COORDINATOR, INSTITUTION } from '../config/constants';
import { PageHeader } from '../components/PageHeader';
import { DocketTable } from '../components/DocketTable';

/** Single source for the coordinator eyebrow parts (joined with " · "). */
const DOCKET_EYEBROW_PARTS = [
  'Coordinator Examination Docket',
  INSTITUTION.DEPARTMENTS.IPR_CELL,
  COORDINATOR.FULL_NAME,
] as const;

export const AdminDocket: React.FC = () => {
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [rawApplications, setRawApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  const userId = currentUser?.id;
  const userRole = currentUser?.role;

  // Derive params from searchParams; memoized on the serialized query string so
  // the object identity is stable unless the query string actually changes.
  const params: DocketParams = useMemo(
    () => getDocketParams(searchParams),
    [searchParams.toString()]
  );

  // Apply status / dept / search / sort client-side on the already-loaded list.
  // Filtering must never trigger a refetch; fetch happens once per user/retry.
  const { items: applications, total } = useMemo(
    () => filterAndSortApplications(rawApplications, params),
    [rawApplications, params]
  );

  // Fetch depends only on primitive values (user id, role, retry counter), so
  // filter changes never refetch and a fresh object identity never re-triggers it.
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
        setRawApplications(apps);
      } catch (err: unknown) {
        if (cancelled) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load examination docket applications'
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

  const handleRetry = () => {
    setErrorMessage(null);
    setRetryCount((n) => n + 1);
  };

  const clearFilters = () => {
    navigate('/admin/docket');
  };

  // "Change filters" returns to the Registry with the current non-default params.
  const registrySearch = new URLSearchParams();
  if (params.q.trim()) registrySearch.set('q', params.q.trim());
  if (params.status !== 'all') registrySearch.set('status', params.status);
  if (params.dept !== 'all') registrySearch.set('dept', params.dept);
  if (params.sort !== 'waiting') registrySearch.set('sort', params.sort);
  const registryQuery = registrySearch.toString();
  const changeFiltersTo = registryQuery ? `/admin/dashboard?${registryQuery}` : '/admin/dashboard';

  // Build the slim active-filters readout
  const activeFilters: Array<{ label: string; value: string }> = [];
  if (params.q.trim()) {
    activeFilters.push({ label: 'Search', value: params.q });
  }
  if (params.status === 'needs_action') {
    activeFilters.push({ label: 'Status', value: 'Needs Coordinator Action' });
  } else if (params.status !== 'all') {
    activeFilters.push({ label: 'Status', value: getStatusDisplayName(params.status) });
  }
  if (params.dept !== 'all') {
    activeFilters.push({ label: 'Department', value: params.dept });
  }

  const hasActiveFilters = activeFilters.length > 0;

  if (isLoading) {
    return (
      <div className="container" style={{ padding: '80px 0', textAlign: 'center' }}>
        <div className="spinner" style={{ margin: '0 auto 16px' }} />
        <p style={{ color: 'var(--text-muted)' }}>Loading {COORDINATOR.FULL_NAME} patent examination docket...</p>
      </div>
    );
  }

  return (
    <div className="admin-docket-page">
      <PageHeader
        eyebrow={DOCKET_EYEBROW_PARTS.join(' · ')}
        title="Examination Docket"
        actions={
          <Link to={changeFiltersTo} className="ph-action ph-action--outline">
            <span aria-hidden="true">←</span> Change filters
          </Link>
        }
      />

      <div className="container dk-body">
      {errorMessage && (
        <div
          className="alert alert-danger dk-error"
          role="alert"
        >
          <div>{errorMessage}</div>
          <button type="button" className="btn btn-outline btn-sm dk-retry-btn" onClick={handleRetry}>
            Try again
          </button>
        </div>
      )}

      {/* Card */}
      <div className="admin-table-wrap dk-card">
        <div className="dk-toolbar">
          <div className="dk-toolbar-left">
            {hasActiveFilters && (
              <>
                <span className="dk-active-filters-label">Active filters:</span>
                {activeFilters.map((f, idx) => (
                  <span key={idx} className="dk-filter-chip">
                    {f.label}: {f.value}
                  </span>
                ))}
                <a onClick={clearFilters} className="dk-clear-filters" role="button" tabIndex={0}>
                  Clear filters
                </a>
              </>
            )}
          </div>
          <p className="dk-count">
            Showing {applications.length} of {total} active applications
          </p>
        </div>

        {applications.length === 0 ? (
          <div className="empty-state dk-empty" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <Inbox size={40} color="#94a3b8" style={{ margin: '0 auto 12px' }} aria-hidden="true" />
            <h3 className="empty-state-title" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              No Applications Match Your Filters
            </h3>
            <p className="empty-state-description" style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              {params.q || params.status !== 'all' || params.dept !== 'all'
                ? 'Try clearing or relaxing your search criteria to see more applications.'
                : 'There are currently no invention disclosures submitted in the queue.'}
            </p>
          </div>
        ) : (
          <DocketTable applications={applications} />
        )}
      </div>
      </div>
    </div>
  );
};

export default AdminDocket;
