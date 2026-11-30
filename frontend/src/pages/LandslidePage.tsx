import React from 'react';

export const LandslidePage: React.FC = () => {
  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Landslide assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.9rem' }}>
          Landslide susceptibility and satellite monitoring status.
        </p>
      </div>

      {/* Model Unavailable Notice */}
      <div className="alert alert-warning" role="status" style={{ marginBottom: '1.5rem', padding: '1rem' }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.25rem' }}>
          Satellite landslide assessment is not yet available
        </h2>
        <p style={{ fontSize: '0.9rem', lineHeight: 1.5, margin: 0 }}>
          The machine learning pipeline for satellite landslide detection is currently disconnected pending model checkpoint verification. No automated assessments are being published.
        </p>
      </div>

      {/* Official Geological Sources */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 className="card-title">Official information & forecasts</h2>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
          For authoritative landslide bulletins, real-time rainfall thresholds, and regional susceptibility maps across India, refer to the official portal:
        </p>
        <ul style={{ fontSize: '0.9rem', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
          <li>
            <a
              href="https://bhusanket.gsi.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-block', marginTop: '0.25rem' }}
            >
              GSI Bhusanket Portal (Geological Survey of India)
            </a>
            <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Official landslide early warning bulletins and national susceptibility maps. Note: National bulletins do not guarantee coverage for every individual district.
            </span>
          </li>
        </ul>
      </div>

      {/* Landslide Safety Guidance */}
      <div className="card">
        <h2 className="card-title">Landslide safety guidance</h2>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Summarised from{' '}
          <a
            href="https://ndma.gov.in/Natural-Hazards/Landslide/Dos-Donts"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: 'underline' }}
          >
            NDMA Landslides Do&apos;s and Don&apos;ts
          </a>
          . Read the original official advisory.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
          <div className="stat-box">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>Prepare and prevent</h3>
            <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
              <li>Check weather information and regional rainfall alerts before travelling to hilly areas.</li>
              <li>Avoid building or residing in vulnerable locations, near steep slopes or drainage channels.</li>
              <li>Keep drains and weep holes clear. Protect the base of slopes and plant trees to stabilise soil.</li>
            </ul>
          </div>

          <div className="stat-box">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>Warning signs</h3>
            <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
              <li>Cracks forming in soil, slope surfaces, or building structures.</li>
              <li>Rockfalls, leaning trees, or unusual sinking of the ground.</li>
              <li>Unusually muddy river water or rapid changes in water flow.</li>
              <li>Faint rumbling sounds of trees cracking or boulders knocking together. Move to safer ground immediately and alert local authorities.</li>
            </ul>
          </div>

          <div className="stat-box">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>During an event</h3>
            <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
              <li>Move quickly away from the path of the landslide and downstream valleys. Stay alert, awake, and active.</li>
              <li>Proceed to designated emergency shelters and stay together with family and companions.</li>
              <li>Do not walk over loose or freshly moved earth; avoid damaged electrical wires and poles.</li>
            </ul>
          </div>

          <div className="stat-box">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>After the slide</h3>
            <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
              <li>Check for injured and trapped individuals without entering immediate danger areas.</li>
              <li>Do not drink untreated water from local streams, springs, or contaminated open wells.</li>
              <li>Watch for secondary slides and flash flooding that often follow slope destabilisation.</li>
              <li>Follow verified updates from local district authorities; do not circulate rumours.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
