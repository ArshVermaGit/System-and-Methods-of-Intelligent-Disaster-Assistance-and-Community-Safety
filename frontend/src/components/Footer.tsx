import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="footer" role="contentinfo">
      <div className="disclaimer-box">
        <strong>Official Disclaimer:</strong> Geographical overlap indicates potential exposure.
        It does not prove damage or inaccessibility. NIRVYX supports preparedness and decision-making;
        it does not forecast future events and does not replace official meteorological or disaster warning authorities.
      </div>
      <div style={{ marginTop: '0.75rem', fontSize: '0.8rem' }}>
        VIT Bhopal University — EPICS Phase I | Intelligent Disaster Assistance and Community Safety
      </div>
    </footer>
  );
};
