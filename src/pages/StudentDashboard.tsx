import React, { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { useApplications } from "../features/applications/useApplications";
import { useDashboardExtras } from "../features/dashboard/useDashboardExtras";
import { COORDINATOR, INSTITUTION } from "../config/constants";
import { PortalHero } from "../components/PortalHero";
import { SectionHeader } from "../components/SectionHeader";
import {
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
  Bell,
  ChevronDown,
} from "lucide-react";

const formatDateOnly = (isoDate: string): string => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const startOfToday = (): Date => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

const localDateAtMidnight = (isoDate: string): Date => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const calendarDaysUntil = (isoDate: string): number =>
  Math.round((localDateAtMidnight(isoDate).getTime() - startOfToday().getTime()) / 86400000);

const calendarDaysSince = (isoDate: string): number =>
  Math.max(0, Math.round((startOfToday().getTime() - localDateAtMidnight(isoDate).getTime()) / 86400000));

const deadlineChipLabel = (days: number): string => {
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `in ${days} days`;
  const overdue = Math.abs(days);
  return overdue === 1 ? "Overdue by 1 day" : `Overdue by ${overdue} days`;
};

const postedLabel = (days: number): string => {
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted 1 day ago";
  return `Posted ${days} days ago`;
};

interface DashboardCardProps {
  id: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const DashboardCard: React.FC<DashboardCardProps> = ({
  id,
  title,
  count,
  open,
  onToggle,
  children,
}) => (
  <section className="portal-section sd-card">
    <div className="sd-card-header">
      <SectionHeader
        as="h2"
        size="card"
        title={
          <>
            {title} <span className="sd-count">{count}</span>
          </>
        }
        actions={
          <button
            type="button"
            className="sd-toggle"
            aria-expanded={open}
            aria-controls={id}
            aria-label={`Toggle ${title}`}
            onClick={onToggle}
          >
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`sd-chevron${open ? "" : " sd-chevron--collapsed"}`}
            />
          </button>
        }
      />
    </div>
    <div id={id} className="sd-card-body" hidden={!open}>
      {children}
    </div>
  </section>
);

export const StudentDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const location = useLocation();
  const {
    applications,
    notifications,
    isLoading,
    errorMessage,
    totalCount,
    inReviewCount,
    actionRequiredApps,
    approvedCount,
  } = useApplications();
  const { deadlines, announcements } = useDashboardExtras();
  const [deadlinesOpen, setDeadlinesOpen] = useState(true);
  const [announcementsOpen, setAnnouncementsOpen] = useState(true);

  const visibleDeadlines = deadlines.filter((deadline) => {
    if (!deadline.application_id || !deadline.required_status) return true;
    const app = applications.find((a) => a.id === deadline.application_id);
    return app?.status === deadline.required_status;
  });

  if (location.hash === "#my-patents") {
    return <Navigate to="/my-patents" replace />;
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="portal-container" style={{ padding: "80px 0", textAlign: "center" }}>
        <div className="spinner" style={{ margin: "0 auto 16px" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading your patent disclosures and examination telemetry...</p>
      </div>
    );
  }

  return (
    <>
      <PortalHero heading={`Welcome ${currentUser?.full_name} to the MUJ Patent Portal`} subtitle={`${INSTITUTION.NAME} • ${INSTITUTION.DEPARTMENTS.IPR_CELL}`} />

      {/* -- Page body ----------------------------------------------------- */}
      <div className="portal-container student-dashboard-page" style={{ paddingTop: "24px" }}>

        {/* Notification banner */}
        {notifications.some((n) => !n.is_read) && (
          <div className="alert alert-info" style={{ marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px" }}>
            <Bell size={18} style={{ flexShrink: 0 }} />
            <div className="student-notice-text">
              <strong>Recent Update:</strong> {notifications.find((n) => !n.is_read)?.message}
            </div>
          </div>
        )}

        {/* Error banner */}
        {errorMessage && (
          <div className="alert alert-danger" style={{ marginBottom: "24px" }}>
            <AlertTriangle size={18} />
            <div>{errorMessage}</div>
          </div>
        )}

        {/* Action required banner */}
        {actionRequiredApps.length > 0 && (
          <div className="student-action-banner">
            <div className="student-action-banner-inner">
              <div style={{ backgroundColor: "#fee2e2", color: "#dc2626", padding: "8px", borderRadius: "6px", flexShrink: 0 }}>
                <ShieldAlert size={22} />
              </div>
              <div>
                <div style={{ fontWeight: 700, color: "#991b1b", fontSize: "0.95rem" }}>
                  Action Required: Revisions Requested on {actionRequiredApps.length} Disclosure{actionRequiredApps.length > 1 ? "s" : ""}
                </div>
                <div className="student-action-copy">
                  Patent Coordinator <strong>{COORDINATOR.FULL_NAME}</strong> has reviewed your filing and provided itemized feedback. Please review and resubmit to continue examination.
                </div>
              </div>
            </div>
            <Link
              to={"/applications/" + actionRequiredApps[0].id + "/corrections"}
              className="btn btn-danger btn-sm student-resolve-btn"
            >
              Resolve Remarks Now <ArrowRight size={14} />
            </Link>
          </div>
        )}

        {/* -- KPI stats strip ---------------------------------------------- */}
        <div className="student-stats-strip">
          {[
            { label: "Total Disclosures", value: totalCount, sub: "Recorded in university registry", modifier: "student-stat-item--total", to: "/my-patents" },
            { label: "Under Examination", value: inReviewCount, sub: "Under active coordinator review", modifier: "student-stat-item--review", to: "/my-patents?status=in-examination" },
            { label: "Action Required", value: actionRequiredApps.length, sub: "Awaiting student resolution", modifier: "student-stat-item--action", to: "/my-patents?status=action-needed" },
            { label: "Approved for Filing", value: approvedCount, sub: "Forwarded for drafting", modifier: "student-stat-item--approved", to: "/my-patents?status=approved" },
          ].map((kpi) => (
            <Link
              key={kpi.label}
              to={kpi.to}
              className={`student-stat-item ${kpi.modifier}`}
              aria-label={`${kpi.label}: ${kpi.value}`}
            >
              <span className="student-stat-label">
                {kpi.label}
              </span>
              <div className={`student-stat-value${kpi.value === 0 ? " student-stat-value--zero" : ""}`}>
                {kpi.value}
              </div>
              <div className="student-stat-note">
                {kpi.sub}
              </div>
            </Link>
          ))}
        </div>

        <div className="student-strip-footer">
          <Link to="/my-patents" className="student-view-all-link">
            View all my patents &rarr;
          </Link>
        </div>

        {/* -- Deadlines and announcements cards ----------------------------- */}
        <div className="sd-cards">
          <DashboardCard
            id="sd-deadlines-body"
            title="Upcoming Deadlines"
            count={visibleDeadlines.length}
            open={deadlinesOpen}
            onToggle={() => setDeadlinesOpen((v) => !v)}
          >
            {visibleDeadlines.length === 0 ? (
              <div className="sd-empty">There are no deadlines to display.</div>
            ) : (
              <ul className="sd-list">
                {visibleDeadlines.map((deadline) => {
                  const days = calendarDaysUntil(deadline.due_date);
                  const urgent = days <= 7;
                  return (
                    <li className="sd-row" key={deadline.id}>
                      {deadline.link ? (
                        <Link to={deadline.link} className="sd-row-link">
                          {deadline.title}
                        </Link>
                      ) : (
                        <span className="sd-row-title">{deadline.title}</span>
                      )}
                      <div className="sd-row-meta">
                        <span>Due {formatDateOnly(deadline.due_date)}</span>
                        <span
                          className={`sd-chip${urgent ? " sd-chip--urgent" : ""}`}
                        >
                          {deadlineChipLabel(days)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </DashboardCard>

          <DashboardCard
            id="sd-announcements-body"
            title="Announcements"
            count={announcements.length}
            open={announcementsOpen}
            onToggle={() => setAnnouncementsOpen((v) => !v)}
          >
            {announcements.length === 0 ? (
              <div className="sd-empty">There are no announcements to display.</div>
            ) : (
              <ul className="sd-list">
                {announcements.map((announcement) => (
                  <li className="sd-row" key={announcement.id}>
                    <span className="sd-ann-title">{announcement.title}</span>
                    <div className="sd-row-meta">
                      <span>
                        {postedLabel(calendarDaysSince(announcement.posted_date))} ·{" "}
                        {announcement.posted_by}
                      </span>
                    </div>
                    <p className="sd-ann-body">{announcement.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

      </div>
    </>
  );
};

export default StudentDashboard;
