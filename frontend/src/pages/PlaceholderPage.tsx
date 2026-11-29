import React from 'react';
import { NavLink } from 'react-router';

interface PlaceholderPageProps {
  title: string;
  description: string;
  scheduledStep: string;
  hazardDomain?: string;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  title,
  description,
  scheduledStep,
  hazardDomain,
}) => {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
      <h1 style={{ fontSize: '1.75rem', marginBottom: '0.75rem' }}>{title}</h1>
      <p style={{ color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 1.5rem auto' }}>
        {description}
      </p>

      <div
        style={{
          display: 'inline-block',
          background: 'var(--bg-primary)',
          border: '1px solid var(--border-color)',
          padding: '1rem 2rem',
          borderRadius: 'var(--radius)',
          marginBottom: '2rem',
          fontSize: '0.9rem',
        }}
      >
        <span style={{ color: 'var(--warning-text)', fontWeight: 600 }}>Development Status:</span>{' '}
        This component is scheduled for implementation in <strong>{scheduledStep}</strong>.
        {hazardDomain && (
          <div style={{ marginTop: '0.5rem', color: 'var(--text-muted)' }}>
            Domain: {hazardDomain}
          </div>
        )}
      </div>

      <div>
        <NavLink to="/" className="btn btn-primary">
          Return to Dashboard
        </NavLink>
      </div>
    </div>
  );
};
