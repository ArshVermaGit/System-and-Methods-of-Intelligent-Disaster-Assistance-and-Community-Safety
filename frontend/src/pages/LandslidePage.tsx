import React from 'react';
import officialData from '../data/officialInfo.json';
import type { SafetySection } from '../types/api';

const landslideSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'landslides'
);

export const LandslidePage: React.FC = () => {
  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Landslide assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.9rem' }}>
          Landslide monitoring status and official safety guidance.
        </p>
      </div>

      <div className="alert alert-warning" role="status" style={{ marginBottom: '1.5rem', padding: '1rem' }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.25rem' }}>
          Satellite landslide assessment is not yet available
        </h2>
        <p style={{ fontSize: '0.9rem', lineHeight: 1.5, margin: 0 }}>
          Landslide detection is currently disconnected. This does not mean the area is safe.
        </p>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 className="card-title">Official information &amp; forecasts</h2>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
          For official landslide bulletins and national susceptibility maps across India:
        </p>
        <p>
          <a
            href="https://bhusanket.gsi.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
          >
            GSI Bhusanket Portal (Geological Survey of India)
          </a>
        </p>
      </div>

      {landslideSafety && (
        <div className="card">
          <h2 className="card-title">Landslide safety guidance</h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            <strong>{landslideSafety.summary_label}</strong>{' '}
            {landslideSafety.sources.map((src, idx) => (
              <React.Fragment key={src.url}>
                {idx > 0 && ' · '}
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.name}
                </a>
              </React.Fragment>
            ))}{' '}
            (last checked {landslideSafety.last_checked})
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1rem',
            }}
          >
            {landslideSafety.groups.map((grp) => (
              <div key={grp.heading} className="stat-box">
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                  {grp.heading}
                </h3>
                <ul
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                    paddingLeft: '1.25rem',
                    lineHeight: 1.6,
                  }}
                >
                  {grp.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
