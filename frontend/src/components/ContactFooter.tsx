import React from 'react';
import { DoubleRule } from './DoubleRule';

const REPOSITORY_URL =
  'https://github.com/ArshVermaGit/System-and-Methods-of-Intelligent-Disaster-Assistance-and-Community-Safety';

export const ContactFooter: React.FC = () => {
  return (
    <footer className="contact-footer" role="contentinfo">
      <DoubleRule />
      <h2 className="sub-heading">Contact</h2>
      <p className="prose">VIT Bhopal University student project</p>
      <p className="prose">
        <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
          GitHub Repository
        </a>
      </p>
      <p className="contact-footer-notice">
        NIRVYX is not an official warning service and is not affiliated with any government agency. In an emergency call 112.
      </p>
      <p className="contact-footer-credits">
        Satellite data: Copernicus Sentinel-1 · Permanent water baseline: EC JRC/Google (Pekel et al. 2016) · Map tiles: © OpenStreetMap contributors (ODbL 1.0) · Official alerts: NDMA SACHET
      </p>
    </footer>
  );
};
