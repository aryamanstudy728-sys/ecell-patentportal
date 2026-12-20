import React from 'react';

interface SectionHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  size?: 'page' | 'card';
  variant?: 'default' | 'registry';
  as?: 'h2' | 'h3';
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  actions,
  eyebrow,
  size = 'page',
  variant = 'default',
  as: Heading = 'h2',
  className = '',
}) => {
  const classes = [
    'sh',
    size === 'card' ? 'sh--card' : '',
    variant === 'registry' ? 'sh--registry' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      <div className="sh-main">
        {eyebrow && <p className="sh-eyebrow">{eyebrow}</p>}
        <Heading className="sh-title">{title}</Heading>
        {description && <p className="sh-description">{description}</p>}
      </div>
      {actions && <div className="sh-actions">{actions}</div>}
    </div>
  );
};

export default SectionHeader;
