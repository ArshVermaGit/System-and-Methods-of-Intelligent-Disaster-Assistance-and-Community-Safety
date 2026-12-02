import React from 'react';
import { Link } from 'react-router';

export const Footer: React.FC = () => {
  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-text">
        NIRVYX detects surface water in past satellite images; geographical overlap indicates potential exposure, not confirmed damage. It does not forecast events or replace official warning authorities.
      </div>
      <div className="footer-sub" style={{ marginTop: '0.35rem' }}>
        NIRVYX is a student project at VIT Bhopal University and is not affiliated with or endorsed by any government agency.{' '}
        <Link to="/about">How this works</Link> · <Link to="/safety">Safety</Link> ·{' '}
        <Link to="/helplines">Helplines</Link>
      </div>
    </footer>
  );
};
