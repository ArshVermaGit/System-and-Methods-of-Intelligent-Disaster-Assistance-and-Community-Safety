import React from 'react';
import { NavLink } from 'react-router';
import { useSystemStatus } from '../lib/SystemStatusContext';

export const Navbar: React.FC = () => {
  const { connectionState } = useSystemStatus();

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
            Dashboard
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/alerts"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Alerts
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/flood"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Flood
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/landslide"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Landslide
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/map"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Map
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/exposure"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Exposure
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/history"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            History
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/safety"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Safety
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/helplines"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            Helplines
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/about"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            About
          </NavLink>
        </li>
        <li>
          <NavLink
            to="/system"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            System
          </NavLink>
        </li>
      </ul>

      <div className="nav-status">
        <span
          className={`status-badge ${connectionState}`}
          role="status"
          aria-live="polite"
          data-testid="connection-status"
        >
          {connectionState === 'checking' && 'Checking backend'}
          {connectionState === 'connected' && 'Connected'}
          {connectionState === 'unreachable' && 'Backend unreachable'}
        </span>
      </div>
    </nav>
  );
};
