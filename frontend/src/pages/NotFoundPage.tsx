import React from 'react';
import { NavLink } from 'react-router';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
      <h1 style={{ fontSize: '2.5rem', color: 'var(--error-text)', marginBottom: '0.5rem' }}>404</h1>
      <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Page Not Found</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
        The requested URL was not found on the NIRVYX platform.
      </p>
      <NavLink to="/" className="btn btn-primary">
        Return to Dashboard
      </NavLink>
    </div>
  );
};
