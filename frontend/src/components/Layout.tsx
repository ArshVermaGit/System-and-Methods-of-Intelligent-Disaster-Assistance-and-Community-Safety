import React from 'react';
import { Link } from 'react-router';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { useLanguage } from '../lib/i18n';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { t, hindiUnpublishedNotice } = useLanguage();

  return (
    <div className="app-container">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="emergency-bar" role="region" aria-label="Emergency notice">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <a href="tel:112" className="emergency-bar-call">
            Call 112
          </a>
          <span>
            <strong>
              {t(
                'emergency_bar_text',
                'Emergency? Call 112. NIRVYX is not an official warning service.'
              )}
            </strong>
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.84rem' }}>
          <Link to="/helplines" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            {t('nav_helplines', 'Helplines')}
          </Link>
          <Link to="/safety" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            {t('nav_safety', 'Safety')} guide
          </Link>
          <Link to="/alerts" style={{ fontWeight: 600, color: '#7f1d1d' }}>
            Official alerts
          </Link>
        </div>
      </div>
      <Navbar />
      {hindiUnpublishedNotice && (
        <div
          className="alert alert-warning"
          role="status"
          style={{ margin: '0.5rem 1rem 0', borderRadius: '6px', fontSize: '0.85rem' }}
        >
          <strong>Translation review pending:</strong> {hindiUnpublishedNotice}
        </div>
      )}
      <main className="main-content" id="main-content" tabIndex={-1}>
        {children}
        <Footer />
      </main>
    </div>
  );
};
