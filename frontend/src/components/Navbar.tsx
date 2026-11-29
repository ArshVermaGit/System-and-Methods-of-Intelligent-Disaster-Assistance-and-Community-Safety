import React from 'react';
import { NavLink } from 'react-router';

export const Navbar: React.FC = () => {
  return (
    <nav className="navbar" role="navigation" aria-label="Main Navigation">
      <NavLink to="/" className="nav-brand" aria-label="NIRVYX Home">
        <div className="brand-icon-box" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            <path d="M4.93 4.93a10 10 0 0 0 0 14.14" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M8.46 8.46a5 5 0 0 0 0 7.07" />
          </svg>
        </div>
        <span>NIRVYX</span>
        <span className="brand-badge">EPICS Phase I, VIT Bhopal</span>
      </NavLink>

      <ul className="nav-links">
        <li>
          <NavLink
            to="/"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="Dashboard"
            end
          >
            Dashboard
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/flood"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="Flood Assessment"
          >
            Flood Assessment
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/landslide"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="Landslide Assessment"
          >
            Landslide Assessment
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/map"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="Interactive Map"
          >
            GIS Map
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/exposure"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="Exposure Analysis"
          >
            Exposure Analysis
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/history"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="History"
          >
            History
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/system"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            aria-label="System Info"
          >
            System Info
          </NavLink>
        </li>
      </ul>

      <div className="nav-meta-group">
        <div className="nav-status-chip">
          <span className="status-dot pulsing" style={{ color: 'var(--color-success)' }} />
          <span>Backend connected</span>
        </div>

        <button
          type="button"
          className="nav-user-pill"
          aria-label="User Profile and Organization Settings"
          title="NIRVYX Research Team — VIT Bhopal"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </button>
      </div>
    </nav>
  );
};
