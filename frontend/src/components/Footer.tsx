import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="footer" role="contentinfo">
      <div className="disclaimer-box">
        <strong>Official Scientific Disclaimer:</strong> Geographical overlap indicates <em>potential exposure</em>.
        It does not prove damage, accessibility failure, or building collapse. NIRVYX supports disaster preparedness and rapid assessment;
        it does not forecast future events and does not replace official meteorological or national disaster response authorities.
      </div>
      <div style={{ marginTop: '1rem', fontSize: '0.85rem', color: 'var(--text-slate)', fontWeight: 500 }}>
        NIRVYX · VIT Bhopal University — EPICS Phase I | Intelligent Disaster Assistance &amp; Community Safety
      </div>
    </footer>
  );
};
