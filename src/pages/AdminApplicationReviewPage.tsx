import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import {
  fetchApplicationById,
  downloadSecureDocument,
  transitionApplicationStatus,
  createCorrectionRequest,
  addApplicationComment,
  fetchApplicationComments,
} from '../lib/api';
import type { Application, ApplicationComment } from '../types/database.types';
import {
  getStatusBadgeClass,
  getStatusDisplayName,
} from '../features/applications/workflow';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Download,
  Send,
  PlusCircle,
  MessageSquare,
  KeyRound,
  GitCompare,
  X,
} from 'lucide-react';
import { COORDINATOR } from '../config/constants';
import { VersionDiffViewer } from '../components/VersionDiffViewer';
import { PageHeader } from '../components/PageHeader';
import { useDialogA11y } from '../hooks/useDialogA11y';

export const AdminApplicationReviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { currentUser, isAal2, verifyTotpMfa } = useAuth();

  const [application, setApplication] = useState<Application | null>(null);
  const [comments, setComments] = useState<ApplicationComment[]>([]);
  const [newComment, setNewComment] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Correction Modal State
  const [showCorrectionModal, setShowCorrectionModal] = useState<boolean>(false);
  const [correctionField, setCorrectionField] = useState<string>('description');
  const [correctionComment, setCorrectionComment] = useState<string>('');
  const [correctionsList, setCorrectionsList] = useState<{ field: string; comment: string }[]>([]);

  // Approval Modal State
  const [showApproveModal, setShowApproveModal] = useState<boolean>(false);
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [mfaCode, setMfaCode] = useState<string>('');
  const [mfaError, setMfaError] = useState<string | null>(null);

  // Version Diff Inspector State
  const [showDiffViewer, setShowDiffViewer] = useState<boolean>(false);

  const correctionDialogRef = useRef<HTMLDivElement | null>(null);
  const correctionCloseRef = useRef<HTMLButtonElement | null>(null);
  const approveDialogRef = useRef<HTMLDivElement | null>(null);
  const approveCloseRef = useRef<HTMLButtonElement | null>(null);

  useDialogA11y({
    open: showCorrectionModal,
    onClose: () => setShowCorrectionModal(false),
    dialogRef: correctionDialogRef,
    initialFocusRef: correctionCloseRef,
  });
  useDialogA11y({
    open: showApproveModal,
    onClose: () => setShowApproveModal(false),
    dialogRef: approveDialogRef,
    initialFocusRef: approveCloseRef,
  });

  useEffect(() => {
    async function loadData() {
      if (!id || !currentUser) return;
      setIsLoading(true);
      try {
        const app = await fetchApplicationById(id, currentUser);
        setApplication(app);
        if (app) {
          const comms = await fetchApplicationComments(app.id, currentUser.role);
          setComments(comms);
        }
      } catch (err: unknown) {
        setFeedbackMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to load application',
        });
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [id, currentUser]);

  const handleDownloadDoc = async (path: string, filename: string) => {
    try {
      await downloadSecureDocument(path, filename);
    } catch {
      alert('Unable to download secure document.');
    }
  };

  const handleStartReview = async () => {
    if (!application || !currentUser) return;
    setIsActionLoading(true);
    try {
      const updated = await transitionApplicationStatus(
        application.id,
        'under_review',
        currentUser,
        `${COORDINATOR.FULL_NAME} commenced active examination.`
      );
      setApplication(updated);
      setFeedbackMessage({
        type: 'success',
        text: 'Application status changed to Under Review.',
      });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Status update failed',
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleAddCorrectionItem = () => {
    if (!correctionComment.trim()) return;
    setCorrectionsList([...correctionsList, { field: correctionField, comment: correctionComment.trim() }]);
    setCorrectionComment('');
  };

  const handleSendCorrectionRequests = async () => {
    if (!application || !currentUser) return;
    const itemsToSend = [...correctionsList];
    if (itemsToSend.length === 0 && correctionComment.trim()) {
      itemsToSend.push({ field: correctionField, comment: correctionComment.trim() });
    }
    if (itemsToSend.length === 0) return;

    setIsActionLoading(true);
    setFeedbackMessage(null);

    try {
      for (const item of itemsToSend) {
        await createCorrectionRequest(application.id, currentUser.id, item.comment, item.field);
      }

      const updated = await transitionApplicationStatus(
        application.id,
        'corrections_required',
        currentUser,
        `${COORDINATOR.FULL_NAME} requested ${itemsToSend.length} itemized correction(s).`
      );

      setApplication(updated);
      setShowCorrectionModal(false);
      setCorrectionsList([]);
      setCorrectionComment('');
      setFeedbackMessage({
        type: 'success',
        text: 'Corrections successfully dispatched to the student with notification.',
      });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to request corrections',
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleConfirmApproval = async () => {
    if (!application || !currentUser) return;
    setMfaError(null);

    // If AAL2 step-up required, verify code
    if (!isAal2) {
      if (!mfaCode.trim()) {
        setMfaError('Please enter your 6-digit TOTP coordinator authenticator code.');
        return;
      }
      const verified = await verifyTotpMfa(mfaCode.trim());
      if (!verified) {
        setMfaError('Invalid TOTP authenticator code. In demo mode, use 123456.');
        return;
      }
    }

    setIsActionLoading(true);
    try {
      const updated = await transitionApplicationStatus(
        application.id,
        'approved_next_stage',
        currentUser,
        approvalNotes.trim() || `Approved by ${COORDINATOR.FULL_NAME} for statutory patent drafting.`
      );
      setApplication(updated);
      setShowApproveModal(false);
      setFeedbackMessage({
        type: 'success',
        text: 'Application approved for the next internal stage. Disclosure forwarded to IPR filing cell.',
      });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Approval failed',
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handlePostAdminComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !application || !currentUser) return;
    try {
      await addApplicationComment(application.id, currentUser.id, newComment.trim(), 'general');
      const updated = await fetchApplicationComments(application.id, currentUser.role);
      setComments(updated);
      setNewComment('');
    } catch (err) {
      console.error('Failed to post comment', err);
    }
  };

  if (isLoading) {
    return (
      <div className="container" style={{ padding: '60px 0', textAlign: 'center' }}>
        <p>Loading application review dossier...</p>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="container" style={{ padding: '40px 0' }}>
        <div className="alert alert-danger">Application not found or inaccessible.</div>
        <Link to="/admin/docket" className="btn btn-outline">
          &larr; Return to Coordinator Registry
        </Link>
      </div>
    );
  }

  return (
    <div className="admin-review-page">
      <PageHeader
        breadcrumb={[
          { label: 'Examination Docket', to: '/admin/docket' },
          { label: application.reference_number },
        ]}
        title={application.title}
        actions={(
          <>
            <Link to="/admin/docket" className="btn btn-outline btn-sm ph-action--outline">
              &larr; Back to Screening Registry
            </Link>

            {((application.application_versions && application.application_versions.length > 0) ||
              application.current_version > 1) && (
              <button
                type="button"
                onClick={() => setShowDiffViewer(!showDiffViewer)}
                className="btn btn-outline btn-sm ph-action--outline"
                aria-pressed={showDiffViewer}
              >
                <GitCompare size={14} />
                {showDiffViewer ? 'Hide Version Diff' : 'Compare Versions (Diff)'}
              </button>
            )}

            {application.status === 'submitted' && (
              <button
                type="button"
                onClick={handleStartReview}
                className="btn btn-primary btn-sm"
                disabled={isActionLoading}
              >
                Commence Active Review
              </button>
            )}

            {(application.status === 'under_review' ||
              application.status === 'submitted' ||
              application.status === 'resubmitted') && (
              <>
                <button
                  type="button"
                  onClick={() => setShowCorrectionModal(true)}
                  className="btn btn-danger btn-sm ph-action--corrections"
                  disabled={isActionLoading}
                >
                  Request Corrections
                </button>
                <button
                  type="button"
                  onClick={() => setShowApproveModal(true)}
                  className="btn btn-primary btn-sm ph-action--approve"
                  disabled={isActionLoading}
                >
                  <CheckCircle2 size={14} />
                  Approve for Next Stage
                </button>
              </>
            )}
          </>
        )}
      />

      <div className="container admin-review-body">
      {feedbackMessage && (
        <div
          className={`alert ${feedbackMessage.type === 'success' ? 'alert-success' : 'alert-danger'}`}
          style={{ marginBottom: '20px' }}
        >
          {feedbackMessage.text}
        </div>
      )}

      {/* Version Diff Inspector */}
      {showDiffViewer && (
        <VersionDiffViewer
          application={application}
          versions={application.application_versions}
          onClose={() => setShowDiffViewer(false)}
        />
      )}

      {/* Main Review Card */}
      <div className="card review-main-card" style={{ marginBottom: '24px' }}>
        <div className="card-header review-main-header">
          <div className="review-status-row">
            <strong className="review-ref">{application.reference_number}</strong>
            <span className={getStatusBadgeClass(application.status)}>
              {getStatusDisplayName(application.status)}
            </span>
            <span className="review-version-meta">
              Version {application.current_version}
            </span>
          </div>

          <div className="review-applicant-block">
            <div className="review-applicant-name">
              {application.profiles?.full_name}
            </div>
            <div className="review-applicant-meta">
              {application.profiles?.university_email} | {application.profiles?.department || 'Department Unassigned'}
            </div>
          </div>
        </div>

        <div className="card-body">
          {/* Technical Field */}
          <div className="review-section">
            <span className="review-field-label">Technical Field</span>
            <div className="review-field-value">
              {application.technical_field}
            </div>
          </div>

          {/* Background Problem */}
          <div className="review-section">
            <span className="review-field-label">Background Problem &amp; Prior Art Deficiencies</span>
            <div className="review-text-block">
              {application.background_problem}
            </div>
          </div>

          {/* Detailed Description */}
          <div className="review-section">
            <span className="review-field-label">Detailed Technical Description</span>
            <div className="review-text-block">
              {application.description}
            </div>
          </div>

          {/* Novelty Features */}
          <div className="review-section">
            <span className="review-field-label">Novelty &amp; Inventive Step</span>
            <div className="review-text-block">
              {application.novelty_features}
            </div>
          </div>

          {/* Practical Applications */}
          {application.practical_applications && (
            <div className="review-section">
              <span className="review-field-label">Practical Applications &amp; Utility</span>
              <div className="review-text-block">
                {application.practical_applications}
              </div>
            </div>
          )}

          {/* Inventors Section */}
          <div className="review-section">
            <h3 className="review-subheading">Inventors Roster</h3>
            <div className="review-inventors-grid">
              {(application.inventors || []).map((inv, idx) => (
                <div
                  key={inv.id || idx}
                  className={
                    'review-inventor-card' +
                    (inv.is_primary ? ' review-inventor-card--primary' : '')
                  }
                >
                  <div className="review-inventor-name">
                    {inv.full_name} {inv.is_primary && '(Lead Applicant)'}
                  </div>
                  <div className="review-inventor-meta">
                    {inv.email}
                  </div>
                  <div className="review-inventor-sub">
                    {inv.affiliation_type} &bull; {inv.department}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attached Technical Documents */}
          <div>
            <h3 className="review-subheading">Submitted Files &amp; Drawings</h3>
            {application.application_documents && application.application_documents.length > 0 ? (
              <div className="review-docs-list">
                {application.application_documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="review-doc-row"
                  >
                    <div className="review-doc-info">
                      <strong className="review-doc-name">{doc.original_filename}</strong>
                      <span className="review-doc-meta">
                        ({doc.document_category} &bull; {(doc.file_size_bytes / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadDoc(doc.storage_path, doc.original_filename)}
                      className="btn btn-outline btn-sm review-doc-btn"
                    >
                      <Download size={13} /> Secure Download
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="review-empty-text">
                No technical specifications or drawings uploaded.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Internal Notes & Status History */}
      <div className="grid-2 review-lower-grid">
        {/* Verification Status Audit Log */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Verified Audit Trail</h3>
          </div>
          <div className="card-body review-history-scroll">
            <ul className="review-history-list">
              {(application.application_status_history || []).map((hist) => (
                <li
                  key={hist.id}
                  className="review-history-item"
                >
                  <div className="review-history-head">
                    <strong>{getStatusDisplayName(hist.to_status)}</strong>
                    <span className="review-history-time">
                      {new Date(hist.created_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {hist.reason && (
                    <div className="review-history-reason">
                      {hist.reason}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Review Notes & Coordinator Comments */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Coordinator Review Notes</h3>
          </div>
          <div className="card-body">
            <div className="review-comments-scroll">
              {comments.length === 0 ? (
                <p className="review-empty-text" style={{ margin: 0 }}>
                  No internal notes recorded yet.
                </p>
              ) : (
                comments.map((comm) => (
                  <div
                    key={comm.id}
                    className="review-comment-item"
                  >
                    <div className="review-comment-author">
                      {comm.author?.full_name || 'Coordinator'}:
                    </div>
                    <div className="review-comment-content">
                      {comm.content}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handlePostAdminComment}>
              <div className="form-group" style={{ marginBottom: '8px' }}>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Record an internal examination note..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <button type="submit" className="btn btn-outline btn-sm review-add-note-btn">
                <MessageSquare size={13} /> Add Note
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* CORRECTION REQUEST MODAL */}
      {showCorrectionModal && (
        <div className="confirm-overlay">
          <div
            ref={correctionDialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="correction-dialog-title"
            className="card confirm-modal confirm-modal--correction"
          >
            <div className="card-header confirm-header">
              <div className="confirm-title-wrap confirm-title-wrap--danger">
                <AlertTriangle size={18} />
                <h3 id="correction-dialog-title" className="card-title confirm-title confirm-title--danger">
                  Author Itemized Correction Request
                </h3>
              </div>
              <button
                ref={correctionCloseRef}
                type="button"
                onClick={() => setShowCorrectionModal(false)}
                className="confirm-close-btn"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="card-body confirm-body">
              <p className="confirm-copy">
                Specify targeted feedback on technical fields or documents. The application will be unlocked for the student with your notes displayed.
              </p>

              {/* Items to send list */}
              {correctionsList.length > 0 && (
                <div style={{ marginBottom: '16px' }}>
                  <span className="confirm-staged-label">
                    Staged Correction Items ({correctionsList.length}):
                  </span>
                  <div className="confirm-staged-list">
                    {correctionsList.map((c, idx) => (
                      <div
                        key={idx}
                        className="confirm-staged-item"
                      >
                        <strong>Field: {c.field}</strong> &bull; {c.comment}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Target Section / Field</label>
                <select
                  className="form-control"
                  value={correctionField}
                  onChange={(e) => setCorrectionField(e.target.value)}
                  autoComplete="off"
                >
                  <option value="title">Title of Invention</option>
                  <option value="technical_field">Technical Field</option>
                  <option value="background_problem">Background Problem &amp; Prior Art</option>
                  <option value="description">Detailed Description</option>
                  <option value="novelty_features">Novelty &amp; Inventive Steps</option>
                  <option value="practical_applications">Practical Applications</option>
                  <option value="inventors">Inventors Roster</option>
                  <option value="complete_specification">Attached Specification Document</option>
                  <option value="drawings">Technical Drawings / Diagrams</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Reviewer Instructions / Defect Description</label>
                <textarea
                  className="form-control"
                  rows={3}
                  placeholder="e.g. Please clarify the dynamic impedance tuning mechanism and include quantitative experimental metrics."
                  value={correctionComment}
                  onChange={(e) => setCorrectionComment(e.target.value)}
                  autoComplete="off"
                />
              </div>

              <div className="confirm-add-row">
                <button
                  type="button"
                  onClick={handleAddCorrectionItem}
                  className="btn btn-outline btn-sm confirm-add-btn"
                  disabled={!correctionComment.trim()}
                >
                  <PlusCircle size={14} /> Add Another Remark
                </button>
              </div>
            </div>

            <div className="card-footer confirm-footer">
              <button
                type="button"
                onClick={() => setShowCorrectionModal(false)}
                className="btn btn-outline"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendCorrectionRequests}
                className="btn btn-danger"
                disabled={isActionLoading || (correctionsList.length === 0 && !correctionComment.trim())}
              >
                <Send size={14} /> Dispatch Correction Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APPROVAL MODAL */}
      {showApproveModal && (
        <div className="confirm-overlay">
          <div
            ref={approveDialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="approval-dialog-title"
            className="card confirm-modal confirm-modal--approval"
          >
            <div className="card-header confirm-header">
              <div className="confirm-title-wrap confirm-title-wrap--success">
                <CheckCircle2 size={20} />
                <h3 id="approval-dialog-title" className="card-title confirm-title confirm-title--success">
                  Authorize Statutory Next Stage
                </h3>
              </div>
              <button
                ref={approveCloseRef}
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="confirm-close-btn"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="card-body confirm-body">
              <p className="confirm-copy">
                You are approving application <strong>{application.reference_number}</strong>. This confirms that {COORDINATOR.FULL_NAME} has vetted the technical disclosure and authorized forwarding to the IPR drafting attorney cell.
              </p>

              {mfaError && (
                <div className="alert alert-danger" style={{ marginBottom: '12px' }}>
                  <AlertCircle size={16} />
                  <span>{mfaError}</span>
                </div>
              )}

              {/* AAL2 MFA Check */}
              {!isAal2 && (
                <div className="confirm-mfa-box">
                  <div className="confirm-mfa-title">
                    <KeyRound size={15} color="var(--accent-teal)" />
                    <span>AAL2 Coordinator Authentication Required</span>
                  </div>
                  <p className="confirm-mfa-help">
                    Enter 6-digit TOTP code to authorize this statutory transition (Demo: 123456).
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]*"
                    maxLength={6}
                    className="form-control confirm-mfa-input"
                    placeholder="123456"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                  />
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Coordinator Clearance Note (Optional)</label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder={COORDINATOR.APPROVAL_REASON_DEFAULT}
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="card-footer confirm-footer">
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="btn btn-outline"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApproval}
                className="btn btn-primary"
                disabled={isActionLoading}
              >
                <CheckCircle2 size={14} /> Confirm Statutory Approval
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
