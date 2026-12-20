import React, { useState } from 'react';
import type { Application, ApplicationVersion } from '../types/database.types';
import { GitCompare, ArrowLeft, Clock } from 'lucide-react';

interface VersionDiffViewerProps {
  application: Application;
  versions?: ApplicationVersion[];
  onClose: () => void;
}

export const VersionDiffViewer: React.FC<VersionDiffViewerProps> = ({
  application,
  versions = [],
  onClose,
}) => {
  // Sort versions by version_number ascending
  const sortedVersions = [...versions].sort((a, b) => a.version_number - b.version_number);

  // If there are versions, default base to first (or second to last) and compare to latest
  const defaultBase = sortedVersions.length >= 2 ? sortedVersions[sortedVersions.length - 2].version_number : 1;
  const defaultCompare = sortedVersions.length >= 1 ? sortedVersions[sortedVersions.length - 1].version_number : application.current_version;

  const [baseVerNum, setBaseVerNum] = useState<number>(defaultBase);
  const [compareVerNum, setCompareVerNum] = useState<number>(defaultCompare);
  const [activePane, setActivePane] = useState<'base' | 'compare'>('compare');

  const getSnapshotForVersion = (verNum: number): Partial<Application> => {
    if (verNum === application.current_version) {
      return application;
    }
    const found = sortedVersions.find((v) => v.version_number === verNum);
    return (found?.snapshot_data as Partial<Application>) || {};
  };

  const baseData = getSnapshotForVersion(baseVerNum);
  const compareData = getSnapshotForVersion(compareVerNum);

  const compareVersionObj = sortedVersions.find((v) => v.version_number === compareVerNum);

  const fieldsToCompare: { label: string; field: keyof Application }[] = [
    { label: 'Invention Title', field: 'title' },
    { label: 'Technical Field & Domain', field: 'technical_field' },
    { label: 'Background Problem & Deficiencies in Prior Art', field: 'background_problem' },
    { label: 'Detailed Working Description', field: 'description' },
    { label: 'Novelty & Inventive Step', field: 'novelty_features' },
    { label: 'Practical Utility & Applications', field: 'practical_applications' },
  ];

  return (
    <div className="card vd-card" style={{ marginBottom: '24px', border: '2px solid #0284c7' }}>
      <div className="card-header vd-header">
        <div className="vd-heading">
          <div className="vd-icon">
            <GitCompare size={18} />
          </div>
          <div>
            <h3 className="vd-title">
              Side-by-Side Version Diff &amp; Amendment Inspector
            </h3>
            <span className="vd-subtitle">
              Inspect technical disclosure modifications made across resubmission cycles
            </span>
          </div>
        </div>

        <div className="vd-exit-wrap">
          <button type="button" onClick={onClose} className="btn btn-outline btn-sm vd-exit-btn">
            <ArrowLeft size={13} /> Exit Diff Inspector
          </button>
        </div>
      </div>

      <div className="card-body">
        {/* Version Selector Bar */}
        <div className="vd-version-bar">
          <div className="vd-version-field">
            <span className="vd-version-label">Base Version:</span>
            <select
              className="vd-select"
              value={baseVerNum}
              onChange={(e) => setBaseVerNum(Number(e.target.value))}
              aria-label="Base version"
            >
              {sortedVersions.map((v) => (
                <option key={`base-${v.version_number}`} value={v.version_number}>
                  Version {v.version_number} ({new Date(v.submitted_at).toLocaleDateString('en-IN')})
                </option>
              ))}
              {!sortedVersions.some((v) => v.version_number === application.current_version) && (
                <option value={application.current_version}>
                  Version {application.current_version} (Current)
                </option>
              )}
            </select>
          </div>

          <div className="vd-arrow">&rarr;</div>

          <div className="vd-version-field">
            <span className="vd-version-label vd-version-label--compare">Compare With:</span>
            <select
              className="vd-select vd-select--compare"
              value={compareVerNum}
              onChange={(e) => setCompareVerNum(Number(e.target.value))}
              aria-label="Compare with version"
            >
              {sortedVersions.map((v) => (
                <option key={`compare-${v.version_number}`} value={v.version_number}>
                  Version {v.version_number} ({new Date(v.submitted_at).toLocaleDateString('en-IN')})
                </option>
              ))}
              {!sortedVersions.some((v) => v.version_number === application.current_version) && (
                <option value={application.current_version}>
                  Version {application.current_version} (Current)
                </option>
              )}
            </select>
          </div>

          <div className="vd-pane-toggle" role="group" aria-label="Version shown">
            <button
              type="button"
              className={'vd-toggle-btn' + (activePane === 'base' ? ' is-active' : '')}
              aria-pressed={activePane === 'base'}
              onClick={() => setActivePane('base')}
            >
              Base Version
            </button>
            <button
              type="button"
              className={'vd-toggle-btn' + (activePane === 'compare' ? ' is-active' : '')}
              aria-pressed={activePane === 'compare'}
              onClick={() => setActivePane('compare')}
            >
              Compare With
            </button>
          </div>

          {compareVersionObj?.submission_notes && (
            <div className="vd-notes">
              <Clock size={12} className="text-slate-500" />
              <span>
                <strong>Applicant Notes:</strong> {compareVersionObj.submission_notes}
              </span>
            </div>
          )}
        </div>

        {/* Comparison Tables / Panels */}
        <div className="vd-list">
          {fieldsToCompare.map(({ label, field }) => {
            const baseVal = String(baseData[field] || '').trim();
            const compareVal = String(compareData[field] || '').trim();
            const hasChanged = baseVal !== compareVal;

            return (
              <div
                key={field}
                className="vd-field"
                style={{ border: hasChanged ? '1px solid #fed7aa' : '1px solid #e2e8f0' }}
              >
                <div
                  className="vd-field-head"
                  style={{ backgroundColor: hasChanged ? '#fff7ed' : '#f8fafc' }}
                >
                  <strong className={'vd-field-label' + (hasChanged ? ' vd-field-label--changed' : '')}>
                    {label}
                  </strong>
                  {hasChanged ? (
                    <span className="vd-field-badge">
                      Modified in Version {compareVerNum}
                    </span>
                  ) : (
                    <span className="vd-field-unchanged">Unchanged</span>
                  )}
                </div>

                <div className="vd-grid">
                  {/* Base Version Panel */}
                  <div
                    className={
                      'vd-pane vd-pane--base' +
                      (activePane === 'base' ? ' is-active' : '') +
                      (hasChanged ? ' vd-pane--changed-base' : '')
                    }
                  >
                    <div className="vd-pane-label">
                      Version {baseVerNum} (Original)
                    </div>
                    {baseVal || <em style={{ color: '#cbd5e1' }}>No content provided</em>}
                  </div>

                  {/* Compare Version Panel */}
                  <div
                    className={
                      'vd-pane vd-pane--compare' +
                      (activePane === 'compare' ? ' is-active' : '') +
                      (hasChanged ? ' vd-pane--changed-compare' : '')
                    }
                  >
                    <div
                      className={
                        'vd-pane-label' +
                        (hasChanged ? ' vd-pane-label--changed' : '')
                      }
                    >
                      Version {compareVerNum} (Updated)
                    </div>
                    {compareVal || <em style={{ color: '#cbd5e1' }}>No content provided</em>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
