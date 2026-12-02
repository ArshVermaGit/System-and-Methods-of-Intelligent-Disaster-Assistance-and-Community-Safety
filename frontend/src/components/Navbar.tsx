import React from 'react';
import { NavLink } from 'react-router';
import { useSystemStatus } from '../lib/SystemStatusContext';
import { useLanguage } from '../lib/i18n';

export const Navbar: React.FC = () => {
  const { connectionState } = useSystemStatus();
  const { language, setLanguage, t } = useLanguage();

  return (
    <nav className="navbar" role="navigation" aria-label="Main Navigation">
      <NavLink to="/" className="nav-brand" aria-label="NIRVYX">
        NIRVYX
      </NavLink>

      <ul className="nav-links">
        <li>
          <NavLink
            to="/"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            end
          >
            {t('nav_dashboard', 'Dashboard')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/alerts"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_alerts', 'Alerts')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/flood"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_flood', 'Flood')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/landslide"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_landslide', 'Landslide')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/map"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_map', 'Map')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/exposure"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_exposure', 'Exposure')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/history"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_history', 'History')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/safety"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_safety', 'Safety')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/helplines"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_helplines', 'Helplines')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/about"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            {t('nav_about', 'About')}
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/admin"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Team
          </NavLink>
        </li>
      </ul>

      <div className="nav-status" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <div className="lang-toggle" role="group" aria-label="Language selection">
          <button
            type="button"
            className="lang-btn"
            aria-pressed={language === 'en'}
            onClick={() => setLanguage('en')}
          >
            EN
          </button>
          <button
            type="button"
            className="lang-btn"
            aria-pressed={language === 'hi'}
            onClick={() => setLanguage('hi')}
          >
            हिन्दी
          </button>
        </div>

        <span
          className={`status-badge ${connectionState}`}
          role="status"
          aria-live="polite"
          data-testid="connection-status"
        >
          {connectionState === 'checking' && 'Checking service'}
          {connectionState === 'connected' && 'Connected'}
          {connectionState === 'unreachable' && 'Offline / unreachable'}
        </span>
      </div>
    </nav>
  );
};
