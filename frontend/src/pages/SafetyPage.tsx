import React from 'react';
import { Link } from 'react-router';
import officialData from '../data/officialInfo.json';
import type { SafetySection } from '../types/api';

const safetySections = officialData.safety_sections as SafetySection[];

export const SafetyPage: React.FC = () => {
  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Safety guidance</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Offline-ready emergency preparedness guidance summarised from official National Disaster Management Authority (NDMA) and IMD guidelines.
        </p>
      </div>

      <div className="alert alert-info" style={{ marginBottom: '1.25rem', fontSize: '0.88rem' }}>
        These points are summaries, not official wording. Always follow instructions from local district authorities and check{' '}
        <Link to="/helplines" style={{ fontWeight: 600 }}>
          verified helplines
        </Link>
        .
      </div>

      {safetySections.map((section) => (
        <section key={section.id} className="card" aria-label={`${section.title} safety guidance`}>
          <div className="card-title">
            <h2>{section.title}</h2>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Last checked: {section.last_checked} ({section.review_status.replace('_', ' ')})
            </span>
          </div>

          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            <strong>{section.summary_label}</strong>{' '}
            {section.sources.map((src, idx) => (
              <React.Fragment key={src.url}>
                {idx > 0 && ' · '}
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.name}
                </a>
              </React.Fragment>
            ))}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1rem',
            }}
          >
            {section.groups.map((grp) => (
              <div key={grp.heading} className="stat-box">
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                  {grp.heading}
                </h3>
                <ul
                  style={{
                    fontSize: '0.86rem',
                    color: 'var(--text-secondary)',
                    paddingLeft: '1.2rem',
                    lineHeight: 1.6,
                  }}
                >
                  {grp.items.map((item) => (
                    <li key={item} style={{ marginBottom: '0.25rem' }}>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
