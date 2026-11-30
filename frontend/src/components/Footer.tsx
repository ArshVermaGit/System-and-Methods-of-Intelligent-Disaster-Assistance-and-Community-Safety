import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-text">
        Overlap with a mapped hazard area indicates potential exposure, not confirmed damage. NIRVYX does not forecast events or replace official warnings.
      </div>
      <div className="footer-sub">
        NIRVYX · VIT Bhopal University
      </div>
    </footer>
  );
};
