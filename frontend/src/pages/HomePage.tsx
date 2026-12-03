import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import officialData from '../data/officialInfo.json';
import { fetchOfficialAlerts } from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type { HelplineEntry, OfficialAlertsResponse, SafetySection } from '../types/api';

const helplines = officialData.helplines as HelplineEntry[];
const safetySections = officialData.safety_sections as SafetySection[];

export const HomePage: React.FC = () => {
  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsUnavailable, setAlertsUnavailable] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function loadAlerts() {
      try {
        const res = await fetchOfficialAlerts('bhopal', 'area');
        if (ignore) return;
        setAlertsResp(res);
        setAlertsUnavailable(!res.available);
        setAlertsLoading(false);
      } catch {
        if (ignore) return;
        setAlertsResp(null);
        setAlertsUnavailable(true);
        setAlertsLoading(false);
      }
    }
    loadAlerts();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div>
      <section className="card" aria-label="Official alerts">
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          Official alerts (NDMA SACHET)
        </h1>

        {alertsLoading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Loading official alerts...</p>
        ) : alertsUnavailable || !alertsResp ? (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <p>
              <strong>Official alerts are not available.</strong> This does not mean the area is safe.
            </p>
            <p style={{ marginTop: '0.35rem' }}>
              <a
                href="https://sachet.ndma.gov.in/About"
                target="_blank"
                rel="noopener noreferrer"
              >
                NDMA SACHET Official Website
              </a>
            </p>
          </div>
        ) : alertsResp.data.alerts.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>
            No alerts were returned by the feed
            {alertsResp.updatedAt ? ` at ${formatIST(alertsResp.updatedAt)}` : ''}. This does not mean the area is safe.{' '}
            <a href={alertsResp.data.portal_url} target="_blank" rel="noopener noreferrer">
              NDMA SACHET
            </a>
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {alertsResp.data.alerts.slice(0, 5).map((alert) => (
              <div key={alert.identifier} className="stat-box">
                <div style={{ fontWeight: 700 }}>{alert.headline}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  Area: {alert.area_desc.join(', ') || 'See official alert'} · Issued:{' '}
                  {formatIST(alert.effective || alert.sent)} · Expires: {formatIST(alert.expires)}
                </div>
                <div style={{ marginTop: '0.25rem', fontSize: '0.85rem' }}>
                  <a href={alert.source_url} target="_blank" rel="noopener noreferrer">
                    Official CAP notice
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card" aria-label="Disasters">
        <h2 className="card-title">Disasters</h2>
        <div className="grid-cols-2">
          <div className="stat-box">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.35rem' }}>
              <Link to="/flood">Flood</Link>
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Reviewed past Sentinel-1 satellite observations of surface water and flood safety guidance.
            </p>
          </div>
          <div className="stat-box">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.35rem' }}>
              <Link to="/landslide">Landslide</Link>
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Official landslide resources and NDMA safety guidance. Satellite landslide detection is not yet available.
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-label="Basic safety guidelines">
        <h2 className="card-title">Safety guidance</h2>
        {safetySections.slice(0, 1).map((section) => (
          <div key={section.id}>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              <strong>{section.summary_label}</strong>{' '}
              {section.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && ' · '}
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.name}
                  </a>
                </React.Fragment>
              ))}{' '}
              (last checked {section.last_checked})
            </p>
            <div className="grid-cols-3">
              {section.groups.slice(0, 3).map((grp) => (
                <div key={grp.heading} className="stat-box">
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                    {grp.heading}
                  </h3>
                  <ul style={{ paddingLeft: '1.15rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {grp.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card" aria-label="Emergency helplines">
        <h2 className="card-title">Helplines</h2>
        <div className="grid-cols-2">
          {helplines.map((item) => (
            <div key={item.number} className="stat-box">
              <div>
                <a href={item.tel_href} style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                  {item.number}
                </a>{' '}
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  ({item.region})
                </span>
              </div>
              <p style={{ fontSize: '0.88rem', marginTop: '0.25rem' }}>{item.service}</p>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                Source:{' '}
                <a href={item.source_url} target="_blank" rel="noopener noreferrer">
                  {item.source_name}
                </a>{' '}
                · Last checked: {item.last_checked}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
