import React from 'react';
import { NavLink } from 'react-router';

export const Navbar: React.FC = () => {
  return (
    <header role="banner">
      <nav className="navbar" role="navigation" aria-label="Main Navigation">
        <NavLink to="/" className="nav-brand" aria-label="NIRVYX" end>
          NIRVYX
        </NavLink>

        <ul className="nav-links">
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
        </ul>
      </nav>
    </header>
  );
};
