import React from 'react';
import officialData from '../data/officialInfo.json';
import type { HelplineEntry } from '../types/api';

const helplines = officialData.helplines as HelplineEntry[];
const primaryHelpline = helplines.find((h) => h.is_primary) || helplines[0];
const otherHelplines = helplines.filter((h) => h !== primaryHelpline);

export const HelplinesPage: React.FC = () => {
  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Emergency helplines</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          Verified emergency contact numbers for India and Madhya Pradesh. Works offline without backend or map connectivity.
        </p>
      </div>

      {/* Primary 112 Card */}
      {primaryHelpline && (
        <section
          className="card"
          aria-label="Primary national emergency number 112"
          style={{
            border: '2px solid #dc2626',
            background: '#fef2f2',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase' }}>
                Primary National Emergency Number ({primaryHelpline.region})
              </div>
              <div style={{ fontSize: '2.4rem', fontWeight: 800, color: '#7f1d1d', lineHeight: 1.1, marginTop: '0.2rem' }}>
                <a href={primaryHelpline.tel_href} style={{ color: 'inherit', textDecoration: 'none' }}>
                  {primaryHelpline.number}
                </a>
              </div>
              <p style={{ fontSize: '0.92rem', color: '#7f1d1d', marginTop: '0.35rem' }}>
                {primaryHelpline.service}
              </p>
              <p style={{ fontSize: '0.78rem', color: '#991b1b', marginTop: '0.35rem' }}>
                Source:{' '}
                <a href={primaryHelpline.source_url} target="_blank" rel="noopener noreferrer">
                  {primaryHelpline.source_name}
                </a>{' '}
                · Last checked: {primaryHelpline.last_checked}
              </p>
            </div>
            <a href={primaryHelpline.tel_href} className="emergency-bar-call" style={{ fontSize: '1.15rem', padding: '0.65rem 1.25rem' }}>
              Call {primaryHelpline.number} now
            </a>
          </div>
        </section>
      )}

      {/* Other Verified Helplines */}
      <section className="card" aria-label="Verified state and national helplines">
        <h2 className="card-title">Verified helplines</h2>
        <div className="grid-cols-2">
          {otherHelplines.map((item) => (
            <div key={item.number} className="stat-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <a
                  href={item.tel_href}
                  style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)', textDecoration: 'none' }}
                >
                  {item.number}
                </a>
                <span className="badge-info">{item.region}</span>
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', marginTop: '0.35rem' }}>
                {item.service}
              </p>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.45rem' }}>
                Source:{' '}
                <a href={item.source_url} target="_blank" rel="noopener noreferrer">
                  {item.source_name}
                </a>
                {item.secondary_source_url && (
                  <>
                    {' '}
                    (
                    <a href={item.secondary_source_url} target="_blank" rel="noopener noreferrer">
                      second district page
                    </a>
                    )
                  </>
                )}
                <br />
                Last checked: {item.last_checked}
              </div>
              <div style={{ marginTop: '0.6rem' }}>
                <a href={item.tel_href} className="btn btn-secondary btn-sm">
                  Call {item.number}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
