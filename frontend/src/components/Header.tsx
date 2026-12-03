import React from 'react';
import { Link, NavLink } from 'react-router';
import { SingleRule } from './SingleRule';

export const Header: React.FC = () => {
  return (
    <header role="banner">
      <SingleRule />
      <div className="site-title">
        <Link to="/" className="site-title-link" aria-label="NIRVYX Home">
          NIRVYX
        </Link>
      </div>
      <SingleRule />
      <nav className="site-nav" aria-label="Main navigation">
        <NavLink
          to="/flood"
          className={({ isActive }) => `site-nav-link ${isActive ? 'active' : ''}`}
        >
          Flood
        </NavLink>
        <span aria-hidden="true"> | </span>
        <NavLink
          to="/landslide"
          className={({ isActive }) => `site-nav-link ${isActive ? 'active' : ''}`}
        >
          Landslide
        </NavLink>
      </nav>
      <SingleRule />
    </header>
  );
};
