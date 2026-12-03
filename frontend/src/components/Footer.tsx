import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-text">
        NIRVYX is not an official warning service and is not affiliated with any government agency. In an emergency call 112.
      </div>
      <div className="footer-sub" style={{ marginTop: '0.35rem' }}>
        VIT Bhopal University student project · Satellite data: Copernicus Sentinel-1 · Permanent water baseline: EC JRC/Google (Pekel et al. 2016) · Base map: © OpenStreetMap contributors (ODbL 1.0) · Official alerts: NDMA SACHET
      </div>
    </footer>
  );
};
