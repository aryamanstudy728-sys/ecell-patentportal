import React from 'react';
import { Link } from 'react-router-dom';

export interface PageHeaderBreadcrumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  breadcrumb?: PageHeaderBreadcrumb[];
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  description,
  actions,
  meta,
  breadcrumb,
}) => {
  const eyebrowParts = eyebrow
    ? eyebrow
        .split('\u00b7')
        .map((part) => part.trim())
        .filter(Boolean)
    : [];
  const mainEyebrow = eyebrowParts[0];
  const restEyebrow = eyebrowParts.length > 1 ? eyebrowParts.slice(1).join(' \u00b7 ') : null;

  return (
    <header className="ph-band" role="region" aria-label={title}>
      <div className="ph-inner">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav className="ph-breadcrumb" aria-label="Breadcrumb">
            {breadcrumb.map((item, index) => {
              const isLast = index === breadcrumb.length - 1;
              return (
                <span className="ph-breadcrumb-item" key={`${item.label}-${index}`}>
                  {index > 0 && (
                    <span className="ph-breadcrumb-sep" aria-hidden="true">/</span>
                  )}
                  {isLast ? (
                    <span className="ph-breadcrumb-current" aria-current="page">
                      {item.label}
                    </span>
                  ) : item.to ? (
                    <Link to={item.to} className="ph-breadcrumb-link">
                      {item.label}
                    </Link>
                  ) : (
                    <span className="ph-breadcrumb-link">{item.label}</span>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        {mainEyebrow && <p className="ph-eyebrow">{mainEyebrow}</p>}

        <div className="ph-title-row">
          <div className="ph-title-col">
            <h1 className="ph-title">{title}</h1>
            {restEyebrow && <p className="ph-eyebrow-rest">{restEyebrow}</p>}
          </div>
          {actions && <div className="ph-actions">{actions}</div>}
        </div>

        {description && <p className="ph-description">{description}</p>}
        {meta && <div className="ph-meta">{meta}</div>}
      </div>
    </header>
  );
};

export default PageHeader;
