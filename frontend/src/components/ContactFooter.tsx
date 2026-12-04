import React from 'react';
import { DoubleRule } from './DoubleRule';

interface ContactFooterProps {
  repositoryUrl?: string;
}

export const ContactFooter: React.FC<ContactFooterProps> = ({ repositoryUrl }) => {
  const resolvedUrl =
    repositoryUrl !== undefined
      ? repositoryUrl
      : typeof __NIRVYX_REPO_URL__ === 'string'
        ? __NIRVYX_REPO_URL__
        : '';

  return (
    <div>
      <DoubleRule />
      <section className="section-block" aria-label="Contact" style={{ textAlign: 'center' }}>
        <h2 className="section-heading">Contact</h2>
        <p className="prose">VIT Bhopal University student project</p>
        {resolvedUrl ? (
          <p className="prose">
            <a href={resolvedUrl} target="_blank" rel="noopener noreferrer">
              GitHub Repository
            </a>
          </p>
        ) : (
          <p className="prose">Repository link is not available.</p>
        )}
      </section>

      <DoubleRule />
      <footer className="contact-footer" role="contentinfo">
        <p className="contact-footer-notice">
          NIRVYX is not an official warning service and is not affiliated with any government agency. In an emergency call 112.
        </p>
        <p className="contact-footer-credits">
          Satellite data: Copernicus Sentinel-1 · Permanent water baseline: EC JRC/Google (Pekel et al. 2016) · Map tiles: © OpenStreetMap contributors (ODbL 1.0) · Official alerts: NDMA SACHET · Places: GeoNames (CC BY 4.0) / LGD
        </p>
      </footer>
    </div>
  );
};
