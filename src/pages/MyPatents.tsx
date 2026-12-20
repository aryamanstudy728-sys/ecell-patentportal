import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useApplications } from "../features/applications/useApplications";
import { getStatusBadgeClass, getStatusDisplayName } from "../features/applications/workflow";
import { INSTITUTION } from "../config/constants";
import {
  PlusCircle,
  FileText,
  AlertTriangle,
  Search,
  Eye,
  FileEdit,
} from "lucide-react";

type FilterTab = "all" | "action_needed" | "review" | "draft" | "approved";

const STATUS_PARAM_TO_TAB: Record<string, FilterTab> = {
  "action-needed": "action_needed",
  "in-examination": "review",
  "drafts": "draft",
  "approved": "approved",
};

const TAB_TO_STATUS_PARAM: Record<FilterTab, string | null> = {
  all: null,
  action_needed: "action-needed",
  review: "in-examination",
  draft: "drafts",
  approved: "approved",
};

const formatUpdatedDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export const MyPatents: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState<string>("");

  const {
    applications,
    isLoading,
    errorMessage,
    totalCount,
    draftCount,
    inReviewCount,
    actionRequiredApps,
    approvedCount,
  } = useApplications();

  const rawStatus = searchParams.get("status");
  const filterTab: FilterTab = (rawStatus && STATUS_PARAM_TO_TAB[rawStatus]) || "all";

  const handleTabChange = (tab: FilterTab) => {
    const nextParams = new URLSearchParams(searchParams);
    const paramValue = TAB_TO_STATUS_PARAM[tab];
    if (paramValue) {
      nextParams.set("status", paramValue);
    } else {
      nextParams.delete("status");
    }
    setSearchParams(nextParams);
  };

  const filteredApps = applications.filter((app) => {
    if (filterTab === "action_needed" && app.status !== "corrections_required") return false;
    if (filterTab === "review" && !["submitted", "under_review", "resubmitted"].includes(app.status)) return false;
    if (filterTab === "draft" && app.status !== "draft") return false;
    if (filterTab === "approved" && app.status !== "approved_next_stage") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        app.reference_number?.toLowerCase().includes(q) ||
        app.title?.toLowerCase().includes(q) ||
        app.technical_field?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (isLoading) {
    return (
      <div className="portal-container" style={{ padding: "80px 0", textAlign: "center" }}>
        <div className="spinner" style={{ margin: "0 auto 16px" }} />
        <p style={{ color: "var(--text-muted)" }}>Loading your patent disclosures and examination telemetry...</p>
      </div>
    );
  }

  return (
    <div className="portal-container my-patents-page">
      <p className="my-patents-meta">
        {INSTITUTION.NAME} · {INSTITUTION.DEPARTMENTS.IPR_CELL}
      </p>
      <div className="mp-header">
        <h1 className="my-patents-title">My Patents</h1>
        <Link to="/applications/new" className="mp-new-btn">
          <PlusCircle size={15} aria-hidden="true" />
          New Disclosure
        </Link>
      </div>

      {errorMessage && (
        <div className="alert alert-danger" style={{ marginBottom: "24px" }}>
          <AlertTriangle size={18} />
          <div>{errorMessage}</div>
        </div>
      )}

      <p className="mp-count">
        Showing {filteredApps.length} of {applications.length} applications
      </p>

      {/* Filter + Search */}
      <div className="mp-toolbar">
        <div className="mp-tabs" role="group" aria-label="Filter applications">
          {([
            ["all", "All (" + totalCount + ")"],
            ["action_needed", "Action Needed (" + actionRequiredApps.length + ")"],
            ["review", "In Examination (" + inReviewCount + ")"],
            ["draft", "Drafts (" + draftCount + ")"],
            ["approved", "Approved (" + approvedCount + ")"],
          ] as [FilterTab, string][]).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleTabChange(tab)}
              aria-pressed={filterTab === tab}
              className={"btn btn-sm mp-tab " + (filterTab === tab ? (tab === "action_needed" ? "btn-danger" : "btn-primary") : "btn-outline")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mp-search">
          <span className="mp-search-icon" aria-hidden="true">
            <Search size={14} />
          </span>
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            className="form-control mp-search-input"
            aria-label="Search applications by title, reference or domain"
            placeholder="Search by title, reference or domain..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Card grid or empty states */}
      <div className="mp-grid-wrap">
        {filteredApps.length === 0 ? (
          <div
            style={{
              border: "1px dashed var(--border-medium)",
              borderRadius: "6px",
              padding: "48px 24px",
              textAlign: "center",
              color: "var(--text-muted)",
            }}
          >
            <FileText size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
            <p style={{ fontWeight: 600, color: "var(--text-primary)", margin: "0 0 6px" }}>
              {searchQuery || filterTab !== "all" ? "No Matching Disclosures Found" : "No Patent Applications Drafted Yet"}
            </p>
            <p style={{ fontSize: "0.875rem", margin: "0 0 20px" }}>
              {searchQuery || filterTab !== "all"
                ? "Try adjusting your search keywords or filter tab to find your application."
                : "Start your intellectual property journey by filing an invention disclosure through the E-Cell MUJ patent wizard."}
            </p>
            {!searchQuery && filterTab === "all" && (
              <Link to="/applications/new" className="btn btn-portal-primary btn-sm">
                <PlusCircle size={14} /> Draft First Disclosure
              </Link>
            )}
          </div>
        ) : (
          <div className="mp-grid">
            {filteredApps.map((app) => {
              const isCorrection = app.status === "corrections_required";
              const isDraft = app.status === "draft";
              const reference = app.reference_number || "No reference";
              const title = app.title || "Untitled Invention Draft";
              const pendingCorrections = app.correction_requests
                ? app.correction_requests.filter((c) => c.status === "pending").length
                : 0;
              const correctionText =
                pendingCorrections > 0
                  ? `${pendingCorrections} correction${pendingCorrections === 1 ? "" : "s"} requested by the Directorate`
                  : "Specific corrections requested by the Directorate of Research & IPR Cell";

              return (
                <article key={app.id} className="mp-card" data-status={app.status}>
                  <div className="mp-card-ref">
                    {reference} · V{app.current_version}
                  </div>

                  <h2 className="mp-card-title">
                    <Link
                      to={"/applications/" + app.id}
                      className="mp-card-title-link"
                      title={title}
                      aria-label={`View details for ${reference}: ${title}`}
                    >
                      {title}
                    </Link>
                  </h2>

                  <p className="mp-card-field">{app.technical_field || "\u00A0"}</p>

                  <div className="mp-card-status">
                    <span className={getStatusBadgeClass(app.status) + " mp-status-badge"}>
                      {getStatusDisplayName(app.status)}
                    </span>
                  </div>

                  {isCorrection && (
                    <div className="mp-corrections-note">
                      <AlertTriangle size={13} aria-hidden="true" />
                      <span>{correctionText}</span>
                    </div>
                  )}

                  <div className="mp-card-footer">
                    <span className="mp-card-date">Updated {formatUpdatedDate(app.updated_at)}</span>
                    {isDraft ? (
                      <Link
                        to={"/applications/" + app.id + "/edit"}
                        className="mp-btn mp-btn-outline"
                        aria-label={`Continue draft for ${reference}`}
                      >
                        <FileEdit size={13} aria-hidden="true" />
                        Continue Draft
                      </Link>
                    ) : isCorrection ? (
                      <Link
                        to={"/applications/" + app.id + "/corrections"}
                        className="mp-btn mp-btn-filled"
                        aria-label={`Address remarks for ${reference}`}
                      >
                        <AlertTriangle size={13} aria-hidden="true" />
                        Address Remarks
                      </Link>
                    ) : (
                      <Link
                        to={"/applications/" + app.id}
                        className="mp-btn mp-btn-outline"
                        aria-label={`View details for ${reference}`}
                      >
                        <Eye size={13} aria-hidden="true" />
                        View Details
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyPatents;
