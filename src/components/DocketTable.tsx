import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Application } from '../types/database.types';
import { getStatusDisplayName } from '../features/applications/workflow';

/** Sentence case for the docket status pill only (formatting, not rewording). */
function formatStatusLabel(label: string): string {
  if (!label) return label;
  return label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
}

interface DocketTableProps {
  applications: Application[];
}

/**
 * Shared docket table. Used by the Examination Docket page and the Registry
 * results panel. Markup and classes are identical on both pages.
 */
export const DocketTable: React.FC<DocketTableProps> = ({ applications }) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [shadows, setShadows] = useState({ left: false, right: false });

  const updateShadows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setShadows({ left: false, right: false });
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    const hasOverflow = maxScroll > 1;
    setShadows({
      left: hasOverflow && el.scrollLeft > 1,
      right: hasOverflow && el.scrollLeft < maxScroll - 1,
    });
  }, []);

  useEffect(() => {
    updateShadows();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateShadows, { passive: true });
    window.addEventListener('resize', updateShadows);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateShadows);
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
    }
    return () => {
      el.removeEventListener('scroll', updateShadows);
      window.removeEventListener('resize', updateShadows);
      observer?.disconnect();
    };
  }, [applications, updateShadows]);

  return (
    <div className="dk-table-wrap">
      <div className="dk-table-scroll" ref={scrollRef}>
        <table className="dk-table" role="table">
          <colgroup>
            <col className="dk-col-ref" />
            <col className="dk-col-title" />
            <col className="dk-col-applicant" />
            <col className="dk-col-status" />
            <col className="dk-col-action" />
          </colgroup>
          <thead className="dk-thead" role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader" className="dk-th">Reference &amp; SLA</th>
              <th scope="col" role="columnheader" className="dk-th">Invention title &amp; field</th>
              <th scope="col" role="columnheader" className="dk-th">Applicant &amp; department</th>
              <th scope="col" role="columnheader" className="dk-th">Status</th>
              <th scope="col" role="columnheader" className="dk-th dk-th-action">Action</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {applications.map((app) => {
              const daysWaiting = app.status === 'submitted' ? app.submitted_at : app.updated_at;
              const waitDays = daysWaiting
                ? Math.max(0, Math.floor((Date.now() - new Date(daysWaiting).getTime()) / 86400000))
                : 0;
              const isOverdueWait = waitDays > 5;
              const waitLabel = waitDays === 0 ? 'Today' : `${waitDays}d waiting`;

              return (
                <tr key={app.id} role="row">
                  <td role="cell" className="dk-td dk-cell-ref">
                    <div className="dk-ref-number">{app.reference_number}</div>
                    <div className="dk-ref-meta">
                      V{app.current_version} ·{' '}
                      <span className={isOverdueWait ? 'dk-wait dk-wait--overdue' : 'dk-wait'}>
                        {waitLabel}
                      </span>
                    </div>
                  </td>

                  <td role="cell" className="dk-td dk-cell-title">
                    <Link
                      to={`/admin/applications/${app.id}`}
                      className="dk-title-link"
                      title={app.title}
                    >
                      {app.title}
                    </Link>
                    {app.technical_field && (
                      <div className="dk-field" title={app.technical_field}>
                        {app.technical_field}
                      </div>
                    )}
                  </td>

                  <td role="cell" className="dk-td dk-cell-applicant">
                    <div className="dk-applicant-name">{app.profiles?.full_name || 'Applicant'}</div>
                    <div
                      className="dk-applicant-dept"
                      title={app.profiles?.department || 'Department unassigned'}
                    >
                      {app.profiles?.department || 'Department unassigned'}
                    </div>
                  </td>

                  <td role="cell" className="dk-td dk-cell-status">
                    <span className={`dk-pill dk-pill--${app.status}`}>
                      <span className="dk-pill-dot" aria-hidden="true" />
                      <span className="dk-pill-text">
                        {formatStatusLabel(getStatusDisplayName(app.status))}
                      </span>
                    </span>
                  </td>

                  <td role="cell" className="dk-td dk-cell-action">
                    <Link
                      to={`/admin/applications/${app.id}`}
                      className="dk-action-btn"
                      aria-label={`Examine dossier ${app.reference_number}`}
                    >
                      <span className="dk-action-long">Examine Dossier</span>
                      <span className="dk-action-short" aria-hidden="true">Examine</span>
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <span
        aria-hidden="true"
        className={
          'dk-scroll-shadow dk-scroll-shadow--left' + (shadows.left ? ' is-visible' : '')
        }
      />
      <span
        aria-hidden="true"
        className={
          'dk-scroll-shadow dk-scroll-shadow--right' + (shadows.right ? ' is-visible' : '')
        }
      />
    </div>
  );
};

export default DocketTable;
