import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import {
  fetchApplicationById,
  downloadSecureDocument,
  addApplicationComment,
  fetchApplicationComments,
} from '../lib/api';
import type { Application, ApplicationComment } from '../types/database.types';
import { getStatusBadgeClass, getStatusDisplayName } from '../features/applications/workflow';
import {
  Layers,
  Download,
  AlertTriangle,
  ShieldCheck,
  GitCompare,
} from 'lucide-react';
import { VersionDiffViewer } from '../components/VersionDiffViewer';

export const ApplicationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useAuth();

  const [application, setApplication] = useState<Application | null>(null);
  const [comments, setComments] = useState<ApplicationComment[]>([]);
  const [newComment, setNewComment] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPostingComment, setIsPostingComment] = useState<boolean>(false);
  const [showDiffViewer, setShowDiffViewer] = useState<boolean>(false);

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
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load application details');
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [id, currentUser]);

  const handleDownloadDocument = async (docPath: string, filename: string) => {
    try {
      await downloadSecureDocument(docPath, filename);
    } catch {
      alert('Unable to download secure document.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !application || !currentUser) return;
    setIsPostingComment(true);
    try {
      await addApplicationComment(application.id, currentUser.id, newComment.trim(), 'general');
      const updated = await fetchApplicationComments(application.id, currentUser.role);
      setComments(updated);
      setNewComment('');
    } catch (err) {
      console.error('Failed to post comment:', err);
    } finally {
      setIsPostingComment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container" style={{ padding: '60px 0', textAlign: 'center' }}>
        <p>Loading application details and verified audit history...</p>
      </div>
    );
  }

  if (errorMessage || !application) {
    const isAdminUser = currentUser?.role === 'admin';
    return (
      <div className="container" style={{ padding: '40px 0' }}>
        <div className="alert alert-danger">{errorMessage || 'Application not found'}</div>
        <Link to={isAdminUser ? '/admin/docket' : '/my-patents'} className="btn btn-outline">
          &larr; {isAdminUser ? 'Return to Admin Console' : 'Back to My Patents'}
        </Link>
      </div>
    );
  }

  const isOwner = currentUser?.id === application.owner_id;
  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="container application-detail-page">
      {/* Header and Status Bar */}
      <div className="app-detail-header">
        <div className="app-detail-heading">
          <Link
            to={isAdmin ? '/admin/docket' : '/my-patents'}
            className="app-detail-back"
          >
            &larr; Back to {isAdmin ? 'Admin Console' : 'My Patents'}
          </Link>
          <div className="app-detail-title-row">
            <h1 className="app-detail-ref">{application.reference_number}</h1>
            <span className={getStatusBadgeClass(application.status)}>
              {getStatusDisplayName(application.status)}
            </span>
            <span className="app-version-chip">
              <Layers size={13} /> Version {application.current_version}
            </span>
          </div>
          <p className="app-detail-created">
            Created: {new Date(application.created_at).toLocaleDateString('en-IN')} | Last Updated:{' '}
            {new Date(application.updated_at).toLocaleDateString('en-IN')}
          </p>
        </div>

        {/* State-specific Actions */}
        <div className="app-detail-actions">
          {((application.application_versions && application.application_versions.length > 0) ||
            application.current_version > 1) && (
            <button
              type="button"
              onClick={() => setShowDiffViewer(!showDiffViewer)}
              className="btn btn-outline app-detail-action-btn"
              style={{
                borderColor: showDiffViewer ? '#0284c7' : 'var(--border-color)',
                color: showDiffViewer ? '#0284c7' : 'var(--text-primary)',
                backgroundColor: showDiffViewer ? '#f0f9ff' : 'transparent',
              }}
            >
              <GitCompare size={15} />
              {showDiffViewer ? 'Hide Version Diff' : 'Compare Revisions'}
            </button>
          )}

          {isOwner && application.status === 'draft' && (
            <Link to={`/applications/${application.id}/edit`} className="btn btn-primary app-detail-action-btn">
              Continue Editing Draft
            </Link>
          )}

          {isOwner && application.status === 'corrections_required' && (
            <Link to={`/applications/${application.id}/corrections`} className="btn btn-danger app-detail-action-btn">
              <AlertTriangle size={16} />
              Address Requested Corrections
            </Link>
          )}

          {isAdmin && (
            <Link to={`/admin/applications/${application.id}`} className="btn btn-secondary app-detail-action-btn">
              <ShieldCheck size={16} />
              Open Coordinator Decision Console
            </Link>
          )}
        </div>
      </div>

      {/* Version Diff Inspector */}
      {showDiffViewer && (
        <VersionDiffViewer
          application={application}
          versions={application.application_versions}
          onClose={() => setShowDiffViewer(false)}
        />
      )}

      {/* Active Correction Requests Banner */}
      {application.status === 'corrections_required' && (
        <div className="alert alert-danger" style={{ marginBottom: '28px' }}>
          <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ margin: '0 0 6px', color: 'var(--color-danger)' }}>
              Corrections Requested by Patent Coordinator
            </h4>
            <p style={{ margin: '0 0 10px', fontSize: '0.875rem' }}>
              The patent review cell has flagged specific items requiring modification or clarification before this disclosure can be approved.
            </p>
            {isOwner && (
              <Link to={`/applications/${application.id}/corrections`} className="btn btn-danger btn-sm">
                Open Correction Workspace &rarr;
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Main Grid: Details + Documents + History */}
      <div className="detail-layout-grid">
        {/* Left Column: Full Technical Disclosure */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', minWidth: 0 }}>
          {/* Invention Overview */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Technical Disclosure Overview</h3>
            </div>
            <div className="card-body">
              <div className="app-detail-section">
                <span className="app-field-label">
                  Invention Title
                </span>
                <h2 className="app-detail-title">
                  {application.title}
                </h2>
              </div>

              <div className="app-detail-section">
                <span className="app-field-label">
                  Technical Domain
                </span>
                <p className="app-detail-field-value">{application.technical_field}</p>
              </div>

              <div className="app-detail-section">
                <span className="app-field-label">
                  Problem Statement & Prior Art Limitations
                </span>
                <p className="app-detail-copy">{application.background_problem}</p>
              </div>

              <div className="app-detail-section">
                <span className="app-field-label">
                  Detailed Description of Invention
                </span>
                <p className="app-detail-copy">{application.description}</p>
              </div>

              <div className="app-detail-section">
                <span className="app-field-label">
                  Distinguishing Novel Features
                </span>
                <p className="app-detail-copy">{application.novelty_features}</p>
              </div>

              <div>
                <span className="app-field-label">
                  Proposed Industrial Applications & Utility
                </span>
                <p className="app-detail-copy">{application.practical_applications}</p>
              </div>
            </div>
          </div>

          {/* Inventors Registry */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Registered Inventors</h3>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Affiliation</th>
                      <th>Department</th>
                      <th>Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {application.inventors?.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{inv.full_name}</div>
                          <div className="app-inventor-meta">{inv.email}</div>
                        </td>
                        <td style={{ textTransform: 'capitalize' }}>{inv.affiliation_type}</td>
                        <td>{inv.department}</td>
                        <td>
                          {inv.is_primary ? (
                            <span className="app-inventor-role app-inventor-role--lead">
                              Lead Inventor
                            </span>
                          ) : (
                            <span className="app-inventor-role">Co-Inventor</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Collaboration Comments */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Application Notes & Comments</h3>
            </div>
            <div className="card-body">
              {comments.length === 0 ? (
                <p className="app-empty-text">
                  No comments logged yet for this disclosure.
                </p>
              ) : (
                <div className="app-comments-list">
                  {comments.map((comm) => (
                    <div
                      key={comm.id}
                      className="app-comment-item"
                    >
                      <div className="app-comment-meta">
                        <strong>{comm.author?.full_name || 'Coordinator'}</strong>
                        <span>{new Date(comm.created_at).toLocaleString('en-IN')}</span>
                      </div>
                      <p className="app-comment-body">{comm.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handlePostComment} className="app-comment-form">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Post an administrative note or question..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="submit"
                  className="btn btn-outline btn-sm app-comment-submit"
                  disabled={isPostingComment || !newComment.trim()}
                >
                  Post Note
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Right Column: Private Documents + Audit History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', minWidth: 0 }}>
          {/* Documents Card */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Private Documents</h3>
            </div>
            <div className="card-body">
              {application.application_documents && application.application_documents.length > 0 ? (
                <div className="app-docs-list">
                  {application.application_documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="app-doc-row"
                    >
                      <div className="app-doc-info">
                        <div
                          title={doc.original_filename}
                          className="app-doc-name"
                        >
                          {doc.original_filename}
                        </div>
                        <div className="app-doc-meta">
                          {doc.document_category} | {(doc.file_size_bytes / (1024 * 1024)).toFixed(2)} MB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadDocument(doc.storage_path, doc.original_filename)}
                        className="btn btn-outline btn-sm app-doc-download"
                        title="Download Document"
                        aria-label="Download Document"
                      >
                        <Download size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="app-empty-text">No attached documents found.</p>
              )}
            </div>
          </div>

          {/* Audit Trail Timeline */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Status Transition Audit Log</h3>
            </div>
            <div className="card-body" style={{ padding: '16px' }}>
              {application.application_status_history && application.application_status_history.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {application.application_status_history.map((hist) => (
                    <div
                      key={hist.id}
                      className="app-history-item"
                    >
                      <div className="app-history-status">
                        Status: {getStatusDisplayName(hist.to_status)}
                      </div>
                      <div className="app-history-reason">
                        {hist.reason || 'Transition recorded.'}
                      </div>
                      <div className="app-history-time">
                        {new Date(hist.created_at).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="app-empty-text">No transitions recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
