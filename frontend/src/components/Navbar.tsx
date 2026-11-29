import React from 'react';
import { NavLink } from 'react-router';

export const Navbar: React.FC = () => {
  return (
    <nav className="navbar" role="navigation" aria-label="Main Navigation">
      <NavLink to="/" className="nav-brand" aria-label="NIRVYX Home">
        <span>NIRVYX</span>
        <span className="brand-badge">EPICS Phase I</span>
      </NavLink>

      <ul className="nav-links">
        <li>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end>
            Dashboard
          </NavLink>
        </li>
        <li>
          <NavLink to="/flood" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Flood Assessment
          </NavLink>
        </li>
        <li>
          <NavLink to="/landslide" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Landslide Assessment
          </NavLink>
        </li>
        <li>
          <NavLink to="/map" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Interactive Map
          </NavLink>
        </li>
        <li>
          <NavLink to="/exposure" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Exposure Analysis
          </NavLink>
        </li>
        <li>
          <NavLink to="/history" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            History
          </NavLink>
        </li>
        <li>
          <NavLink to="/system" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            System Info
          </NavLink>
        </li>
      </ul>
    </nav>
  );
};
