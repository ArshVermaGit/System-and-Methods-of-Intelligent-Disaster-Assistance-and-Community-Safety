import React from 'react';
import { Link } from 'react-router';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="app-container">
      <div className="emergency-bar" role="region" aria-label="Emergency notice">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <a href="tel:112" className="emergency-bar-call">
            Call 112
          </a>
          <span>
            <strong>Emergency? Call 112.</strong> NIRVYX is not an official warning service.
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.84rem' }}>
          <Link to="/helplines" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            Helplines
          </Link>
          <Link to="/safety" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            Safety guide
          </Link>
          <Link to="/alerts" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            Official alerts
          </Link>
        </div>
      </div>
      <Navbar />
      <main className="main-content" id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </div>
  );
};
