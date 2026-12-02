import React from 'react';
import { Link } from 'react-router';
import { useLanguage } from '../lib/i18n';

export const Footer: React.FC = () => {
  const { t } = useLanguage();

  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-text">
        NIRVYX detects surface water in past satellite images; geographical overlap indicates potential exposure, not confirmed damage. It does not forecast events or replace official warning authorities.
      </div>
      <div className="footer-sub" style={{ marginTop: '0.35rem' }}>
        {t(
          'footer_disclaimer',
          'NIRVYX is a student project at VIT Bhopal University and is not affiliated with or endorsed by any government agency.'
        )}{' '}
        <Link to="/about">How this works</Link> · <Link to="/safety">Safety</Link> ·{' '}
        <Link to="/helplines">Helplines</Link> · <Link to="/admin">Team area</Link>
      </div>
    </footer>
  );
};
