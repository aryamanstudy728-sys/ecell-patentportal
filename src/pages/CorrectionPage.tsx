import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import {
  fetchApplicationById,
  saveDraftApplication,
  resubmitApplication,
  uploadDocument,
} from '../lib/api';
import type { Application, CorrectionRequest, DocumentCategory } from '../types/database.types';
import {
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Upload,
  Send,
} from 'lucide-react';

export const CorrectionPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [application, setApplication] = useState<Application | null>(null);
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Editable fields
  const [title, setTitle] = useState<string>('');
  const [technicalField, setTechnicalField] = useState<string>('');
  const [backgroundProblem, setBackgroundProblem] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [noveltyFeatures, setNoveltyFeatures] = useState<string>('');
  const [practicalApplications, setPracticalApplications] = useState<string>('');
  const [resubmissionNotes, setResubmissionNotes] = useState<string>('');

  // Confirmation checklist
  const [confirmedChecklist, setConfirmedChecklist] = useState<boolean>(false);
  const [replacingDocCategory, setReplacingDocCategory] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      if (!id || !currentUser) return;
      setIsLoading(true);
      try {
        const app = await fetchApplicationById(id, currentUser);
        if (!app) {
          navigate('/my-patents', { replace: true });
          return;
        }

        if (app.status !== 'corrections_required') {
          // If not in corrections_required, redirect to detail
          navigate(`/applications/${id}`, { replace: true });
          return;
        }

        setApplication(app);
        setTitle(app.title);
        setTechnicalField(app.technical_field);
        setBackgroundProblem(app.background_problem);
        setDescription(app.description);
        setNoveltyFeatures(app.novelty_features);
        setPracticalApplications(app.practical_applications);

        const pending = (app.correction_requests || []).filter((c) => c.status === 'pending');
        setCorrections(pending.length > 0 ? pending : (app.correction_requests || []));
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
  }, [id, currentUser, navigate]);

  const handleDocumentReplace = async (category: DocumentCategory, file: File) => {
    if (!application || !currentUser) return;
    setReplacingDocCategory(category);
    try {
      await uploadDocument(application.id, file, category, currentUser.id);
      setFeedbackMessage({
        type: 'success',
        text: `Replacement document "${file.name}" uploaded successfully for category "${category}".`,
      });
      // Refresh application
      const updated = await fetchApplicationById(application.id, currentUser);
      setApplication(updated);
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload replacement document',
      });
    } finally {
      setReplacingDocCategory(null);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!application || !currentUser) return;

    if (!confirmedChecklist) {
      setFeedbackMessage({
        type: 'error',
        text: 'Please confirm that you have addressed all requested corrections before resubmitting.',
      });
      return;
    }

    setIsSubmitting(true);
    setFeedbackMessage(null);

    try {
      // 1. Update application fields
      await saveDraftApplication(
        {
          id: application.id,
          title,
          technical_field: technicalField,
          background_problem: backgroundProblem,
          description,
          novelty_features: noveltyFeatures,
          practical_applications: practicalApplications,
        },
        application.inventors || [],
        currentUser.id
      );

      // 2. Resubmit
      await resubmitApplication(
        application.id,
        currentUser.id,
        resubmissionNotes.trim() || 'Student resolved all itemized correction requests.'
      );

      navigate(`/applications/${application.id}`, { replace: true });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Resubmission failed',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container" style={{ padding: '60px 0', textAlign: 'center' }}>
        <p>Loading correction workspace...</p>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="container" style={{ padding: '40px 0' }}>
        <div className="alert alert-danger">{feedbackMessage?.text || 'Application not found'}</div>
        <Link to="/my-patents" className="btn btn-outline">
          &larr; Back to My Patents
        </Link>
      </div>
    );
  }

  return (
    <div className="container container-narrow correction-page">
      <div style={{ marginBottom: '24px' }}>
        <Link to={`/applications/${application.id}`} className="correction-back-link">
          &larr; Back to Application Details
        </Link>
        <h1 className="correction-title">Correction Resolution Workspace</h1>
        <p className="correction-ref">
          Application Reference: <strong style={{ fontFamily: 'var(--font-mono)' }}>{application.reference_number}</strong> | Version: {application.current_version}
        </p>
      </div>

      {feedbackMessage && (
        <div
          className={`alert ${feedbackMessage.type === 'success' ? 'alert-success' : 'alert-danger'}`}
          style={{ marginBottom: '24px' }}
        >
          {feedbackMessage.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <div style={{ overflowWrap: 'anywhere' }}>{feedbackMessage.text}</div>
        </div>
      )}

      {/* Reviewer Feedback Summary Card */}
      <div
        className="card"
        style={{
          borderLeft: '4px solid var(--color-danger)',
          marginBottom: '28px',
        }}
      >
        <div className="card-header" style={{ backgroundColor: 'var(--color-danger-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-danger)' }}>
            <AlertTriangle size={18} />
            <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--color-danger)' }}>
              Coordinator Correction Requests ({corrections.length} item{corrections.length === 1 ? '' : 's'})
            </h3>
          </div>
        </div>
        <div className="card-body">
          <p style={{ fontSize: '0.875rem', marginBottom: '16px' }}>
            The patent review coordinator has reviewed Version {application.current_version} and requested the following modifications:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {corrections.map((corr, idx) => (
              <div
                key={corr.id}
                style={{
                  padding: '12px 16px',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div className="correction-item-head">
                  <strong className="correction-item-title">
                    Item #{idx + 1}: {corr.field_name ? `Field: ${corr.field_name}` : 'Document Replacement'}
                  </strong>
                  <span className="correction-item-date">
                    {new Date(corr.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>
                  "{corr.comment}"
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Correction Form */}
      <form onSubmit={handleResubmit}>
        <div className="card" style={{ marginBottom: '28px' }}>
          <div className="card-header">
            <h3 className="card-title">Modify Flagged Disclosure Fields</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label className="form-label">Invention Title</label>
              <input
                type="text"
                className="form-control"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Technical Field</label>
              <input
                type="text"
                className="form-control"
                value={technicalField}
                onChange={(e) => setTechnicalField(e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Problem Statement</label>
              <textarea
                className="form-control"
                rows={5}
                value={backgroundProblem}
                onChange={(e) => setBackgroundProblem(e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Detailed Description</label>
              <textarea
                className="form-control"
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Novelty Characteristics</label>
              <textarea
                className="form-control"
                rows={5}
                value={noveltyFeatures}
                onChange={(e) => setNoveltyFeatures(e.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Practical & Commercial Utility</label>
              <textarea
                className="form-control"
                rows={4}
                value={practicalApplications}
                onChange={(e) => setPracticalApplications(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        </div>

        {/* Replace Documents Card */}
        <div className="card" style={{ marginBottom: '28px' }}>
          <div className="card-header">
            <h3 className="card-title">Replace Attached Documents (If Requested)</h3>
          </div>
          <div className="card-body">
            <p style={{ fontSize: '0.875rem', marginBottom: '16px' }}>
              If the patent review cell requested revised drawings or updated specifications, upload the new files below.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Spec Replacement */}
              <div className="upload-slot correction-upload-slot">
                <label className="upload-slot-main">
                  <span className="upload-slot-info">
                    <strong className="upload-slot-title">Replace Technical Specification</strong>
                    <span className="upload-slot-help">PDF, DOCX (Max 25MB)</span>
                  </span>
                  <span className="btn btn-outline btn-sm upload-slot-btn">
                    <Upload size={14} />
                    {replacingDocCategory === 'complete_specification' ? 'Uploading...' : 'Upload Revision'}
                  </span>
                  <input
                    type="file"
                    className="upload-slot-input"
                    accept=".pdf,.doc,.docx"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        handleDocumentReplace('complete_specification', e.target.files[0]);
                      }
                    }}
                  />
                </label>
              </div>

              {/* Drawings Replacement */}
              <div className="upload-slot correction-upload-slot">
                <label className="upload-slot-main">
                  <span className="upload-slot-info">
                    <strong className="upload-slot-title">Replace Technical Drawings</strong>
                    <span className="upload-slot-help">PDF, PNG, JPEG</span>
                  </span>
                  <span className="btn btn-outline btn-sm upload-slot-btn">
                    <Upload size={14} />
                    {replacingDocCategory === 'drawings' ? 'Uploading...' : 'Upload Revision'}
                  </span>
                  <input
                    type="file"
                    className="upload-slot-input"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        handleDocumentReplace('drawings', e.target.files[0]);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Resubmission Notes and Checklist */}
        <div className="card" style={{ marginBottom: '28px' }}>
          <div className="card-header">
            <h3 className="card-title">Resubmission Summary & Confirmation</h3>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label className="form-label">
                Summary of Changes Made (For Coordinator Review) <span className="required">*</span>
              </label>
              <textarea
                className="form-control"
                rows={3}
                placeholder="Explain how each item requested by the patent review cell was addressed in this revision."
                value={resubmissionNotes}
                onChange={(e) => setResubmissionNotes(e.target.value)}
                required
                autoComplete="off"
              />
            </div>

            <div className="correction-checkbox-row">
              <input
                id="confirmCorrections"
                type="checkbox"
                className="correction-checkbox"
                checked={confirmedChecklist}
                onChange={(e) => setConfirmedChecklist(e.target.checked)}
                required
              />
              <label htmlFor="confirmCorrections" className="correction-checkbox-label">
                I confirm that I have addressed all requested modifications in full and verified that the replacement information is technically accurate.
              </label>
            </div>
          </div>
          <div className="card-footer">
            <Link to={`/applications/${application.id}`} className="btn btn-outline">
              Cancel
            </Link>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || !confirmedChecklist}
            >
              <Send size={16} />
              {isSubmitting ? 'Resubmitting Version...' : `Resubmit Application as Version ${application.current_version + 1}`}
            </button>
          </div>
        </div>
        <div className="correction-action-bar" role="group" aria-label="Correction form actions">
          <Link to={`/applications/${application.id}`} className="btn btn-outline">
            Cancel
          </Link>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || !confirmedChecklist}
          >
            <Send size={16} />
            {isSubmitting ? 'Resubmitting Version...' : `Resubmit Application as Version ${application.current_version + 1}`}
          </button>
        </div>
      </form>
    </div>
  );
};
