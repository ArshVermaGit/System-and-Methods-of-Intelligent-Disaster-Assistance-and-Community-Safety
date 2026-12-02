import React, { useEffect, useState } from 'react';
import officialData from '../data/officialInfo.json';
import { fetchMonitoredAreas, fetchOfficialAlerts } from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type { MonitoredArea, OfficialAlertsResponse, OfficialPortalLink } from '../types/api';

const staticPortals = officialData.official_portals as OfficialPortalLink[];

export const AlertsPage: React.FC = () => {
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [areaId, setAreaId] = useState('bhopal');
  const [scope, setScope] = useState<'area' | 'all'>('area');
  const [loading, setLoading] = useState(true);
  const [alertsRes, setAlertsRes] = useState<OfficialAlertsResponse | null>(null);
  const [requestFailed, setRequestFailed] = useState(false);

  useEffect(() => {
    fetchMonitoredAreas()
      .then((list) => {
        setAreas(list);
        if (list.length > 0) {
          setAreaId(list[0].area_id);
        }
      })
      .catch(() => {});
  }, []);

  const loadAlerts = async (forceRefresh = false) => {
    setLoading(true);
    setRequestFailed(false);
    try {
      const data = await fetchOfficialAlerts(areaId, scope, forceRefresh);
      setAlertsRes(data);
    } catch {
      setAlertsRes(null);
      setRequestFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function fetchInitial() {
      try {
        const data = await fetchOfficialAlerts(areaId, scope, false);
        if (!ignore) {
          setAlertsRes(data);
          setRequestFailed(false);
          setLoading(false);
        }
      } catch {
        if (!ignore) {
          setAlertsRes(null);
          setRequestFailed(true);
          setLoading(false);
        }
      }
    }
    fetchInitial();
    return () => {
      ignore = true;
    };
  }, [areaId, scope]);

  const portals = alertsRes?.official_portals?.length ? alertsRes.official_portals : staticPortals;
  const isFeedUnavailable = requestFailed || alertsRes?.feed_status === 'unavailable';

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Official alerts</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.2rem' }}>
            Live Common Alerting Protocol (CAP) feed from NDMA SACHET and links to official Indian disaster portals.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            value={scope}
            onChange={(e) => {
              setLoading(true);
              setScope(e.target.value as 'area' | 'all');
            }}
            aria-label="Alert scope"
          >
            <option value="area">Selected area</option>
            <option value="all">All India</option>
          </select>

          {scope === 'area' && (
            <select
              className="form-select"
              value={areaId}
              onChange={(e) => {
                setLoading(true);
                setAreaId(e.target.value);
              }}
              aria-label="Alert monitoring area"
            >
              {areas.length === 0 ? (
                <option value="bhopal">Bhopal, Madhya Pradesh</option>
              ) : (
                areas.map((a) => (
                  <option key={a.area_id} value={a.area_id}>
                    {a.name}, {a.state}
                  </option>
                ))
              )}
            </select>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadAlerts(true)}
            disabled={loading}
          >
            {loading ? 'Checking...' : 'Refresh feed'}
          </button>
        </div>
      </div>

      {/* Live SACHET Feed Card */}
      <section className="card" aria-label="NDMA SACHET official alerts">
        <div className="card-title">
          <h2>NDMA SACHET CAP Feed</h2>
          {alertsRes && (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Last checked: {formatIST(alertsRes.last_checked)}
              {alertsRes.cached ? ' (ETag cached)' : ''}
            </span>
          )}
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Checking official NDMA SACHET CAP feed...</p>
        ) : isFeedUnavailable ? (
          <div className="alert alert-error" role="alert">
            <div>
              <strong>Information unavailable, check the official source.</strong>
              <p style={{ fontSize: '0.88rem', marginTop: '0.35rem' }}>
                {alertsRes?.error_message ||
                  'Could not retrieve live alerts from NDMA SACHET. A failed feed never means there are no alerts.'}
              </p>
              <div style={{ marginTop: '0.5rem' }}>
                <a
                  href="https://sachet.ndma.gov.in/About"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  Open NDMA SACHET Portal
                </a>
              </div>
            </div>
          </div>
        ) : alertsRes && alertsRes.alerts.length === 0 ? (
          <div className="alert alert-info">
            No active non-expired CAP alerts matching{' '}
            {scope === 'all' ? 'India' : alertsRes.area_name || areaId} were found in the current SACHET RSS feed (last checked{' '}
            {formatIST(alertsRes.last_checked)}).{' '}
            <a href={alertsRes.portal_url} target="_blank" rel="noopener noreferrer">
              Verify directly on SACHET
            </a>
            .
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {alertsRes?.alerts.map((alert) => (
              <article
                key={alert.identifier}
                className="stat-box"
                style={{ borderLeft: '4px solid #dc2626' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <span className="badge-nodata" style={{ marginRight: '0.5rem' }}>
                      {alert.severity || 'Official Alert'} · {alert.event || alert.category || 'Warning'}
                    </span>
                    {alert.urgency && (
                      <span className="badge-info">{alert.urgency}</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Source: {alert.sender}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.02rem', marginTop: '0.5rem', color: 'var(--text-primary)' }}>
                  {alert.headline}
                </h3>

                {alert.description && (
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    {alert.description}
                  </p>
                )}

                {alert.instruction && (
                  <p style={{ fontSize: '0.86rem', marginTop: '0.35rem' }}>
                    <strong>Instruction:</strong> {alert.instruction}
                  </p>
                )}

                {alert.area_desc.length > 0 && (
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    <strong>Area:</strong> {alert.area_desc.join('; ')}
                  </p>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginTop: '0.5rem',
                    fontSize: '0.78rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>
                    Issued: {formatIST(alert.sent)} | Expires: {formatIST(alert.expires)}
                  </span>
                  <a href={alert.source_url} target="_blank" rel="noopener noreferrer">
                    View official CAP XML
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Other Official Sources (Link-only until API access is confirmed) */}
      <section className="card" aria-label="Official warning portals">
        <h2 className="card-title">Official weather, river, and landslide portals</h2>
        <div className="grid-cols-2">
          {portals.map((portal) => (
            <div key={portal.id} className="stat-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <strong>{portal.name}</strong>
                <span className="badge-info">
                  {portal.access_mode === 'live_feed' ? 'Live CAP feed' : 'Official link'}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                {portal.description}
              </p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                {portal.coverage_note}
              </p>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.5rem', fontSize: '0.84rem' }}>
                <a href={portal.url} target="_blank" rel="noopener noreferrer">
                  Open official source
                </a>
                {portal.secondary_url && (
                  <a href={portal.secondary_url} target="_blank" rel="noopener noreferrer">
                    Secondary link
                  </a>
                )}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                Last checked: {portal.last_checked}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
