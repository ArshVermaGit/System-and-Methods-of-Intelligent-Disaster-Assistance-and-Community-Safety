import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSystemStatus } from '../lib/SystemStatusContext';
import { useLanguage } from '../lib/i18n';
import {
  fetchAssessmentExposure,
  fetchAssessments,
  fetchMonitoredAreas,
  fetchOfficialAlerts,
  getOverlayImageUrl,
} from '../lib/api';
import { formatIST, formatAge } from '../lib/formatDate';
import type { Assessment, ExposureReport, MonitoredArea, OfficialAlertsResponse } from '../types/api';

function formatAreaValue(m2?: number | null): string {
  if (m2 == null || !Number.isFinite(m2)) return 'Not calculated';
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`;
  const hectares = m2 / 10_000;
  return `${hectares.toFixed(1)} ha (${Math.round(m2).toLocaleString()} m²)`;
}

export const Dashboard: React.FC = () => {
  const { connectionState, publicConfig } = useSystemStatus();
  const { t } = useLanguage();

  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  const [publishedAssessments, setPublishedAssessments] = useState<Assessment[] | null>(null);
  const [latestExposure, setLatestExposure] = useState<ExposureReport | null>(null);
  const [recentError, setRecentError] = useState(false);

  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState(false);
  const [renderTimeMs] = useState<number>(() => Date.now());

  const stalenessDays = publicConfig?.observation_staleness_days ?? 14;

  useEffect(() => {
    fetchMonitoredAreas()
      .then((data) => setAreas(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadAlerts() {
      try {
        const res = await fetchOfficialAlerts(selectedAreaId || 'bhopal', 'area');
        if (ignore) return;
        setAlertsResp(res);
        setAlertsError(false);
        setAlertsLoading(false);
      } catch {
        if (ignore) return;
        setAlertsResp(null);
        setAlertsError(true);
        setAlertsLoading(false);
      }
    }
    loadAlerts();
    return () => {
      ignore = true;
    };
  }, [selectedAreaId]);

  useEffect(() => {
    let ignore = false;
    if (connectionState === 'connected') {
      async function fetchPublishedObservations() {
        try {
          const areaFilter = selectedAreaId ? { area_id: selectedAreaId } : {};
          const res = await fetchAssessments({
            ...areaFilter,
            publication_status: 'published',
            limit: 10,
          });
          if (ignore) return;
          const published = (res.items || []).filter(
            (a) => a.publication_status === 'published' && a.status === 'completed'
          );
          setPublishedAssessments(published);
          setRecentError(false);

          if (published.length > 0 && published[0].is_georeferenced) {
            fetchAssessmentExposure(published[0].assessment_id)
              .then((rep) => {
                if (!ignore) setLatestExposure(rep);
              })
              .catch(() => {
                if (!ignore) setLatestExposure(null);
              });
          } else {
            setLatestExposure(null);
          }
        } catch {
          if (ignore) return;
          setRecentError(true);
          setPublishedAssessments(null);
          setLatestExposure(null);
        }
      }
      fetchPublishedObservations();
    }
    return () => {
      ignore = true;
    };
  }, [connectionState, selectedAreaId]);

  const latestObs = publishedAssessments && publishedAssessments.length > 0 ? publishedAssessments[0] : null;
  const latestTimestamp = latestObs ? latestObs.acquisition_time || latestObs.processing_time : null;
  const isObservationStale = (() => {
    if (!latestTimestamp) return true;
    const ms = renderTimeMs - new Date(latestTimestamp).getTime();
    if (Number.isNaN(ms)) return true;
    return ms > stalenessDays * 24 * 60 * 60 * 1000;
  })();

  const selectedAreaObj = areas.find((a) => a.area_id === selectedAreaId);
  const displayAreaName = selectedAreaObj
    ? `${selectedAreaObj.name}, ${selectedAreaObj.state}`
    : 'All Monitored Areas';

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
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>{t('nav_dashboard', 'Dashboard')}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.2rem' }}>
            Official alerts and published past Sentinel-1 satellite observations for surface water. Not a forecast or live warning system.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <label htmlFor="dashboard-area-filter" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Monitoring Area:
          </label>
          <select
            id="dashboard-area-filter"
            className="form-select"
            value={selectedAreaId}
            onChange={(e) => setSelectedAreaId(e.target.value)}
            style={{ minWidth: '200px' }}
          >
            <option value="">All Monitored Areas</option>
            {areas.map((area) => (
              <option key={area.area_id} value={area.area_id}>
                {area.name}, {area.state}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Block 1: Official alerts first */}
      <section className="card" aria-label="Official alerts">
        <div className="card-title">
          <h2>Official alerts (NDMA SACHET)</h2>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link to="/alerts" className="btn btn-secondary btn-sm">
              All official alerts
            </Link>
            <Link to="/safety" className="btn btn-secondary btn-sm">
              Safety guides
            </Link>
            <Link to="/helplines" className="btn btn-secondary btn-sm">
              Helplines
            </Link>
          </div>
        </div>
        {alertsLoading ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Checking NDMA SACHET official alert feed...
          </div>
        ) : alertsError || !alertsResp || alertsResp.feed_status === 'unavailable' ? (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <strong>{t('alerts_unavailable', 'Information unavailable, check the official source.')}</strong>{' '}
            {alertsResp?.error_message ? `${alertsResp.error_message} ` : ''}
            <a
              href={alertsResp?.portal_url || 'https://sachet.ndma.gov.in/About'}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
            >
              NDMA SACHET Official Website ↗
            </a>
          </div>
        ) : alertsResp.alerts.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            No active NDMA SACHET CAP alerts matching this monitored area.{' '}
            <Link to="/alerts" style={{ fontWeight: 600 }}>
              View nationwide alerts or official IMD/CWC/GSI portals →
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {alertsResp.alerts.slice(0, 3).map((alert) => (
              <div
                key={alert.identifier}
                style={{
                  padding: '0.65rem 0.85rem',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  background: '#fafbfc',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{alert.headline}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  <strong>Area:</strong> {alert.area_desc.join(', ') || 'See official CAP alert'} ·{' '}
                  <strong>Issued:</strong> {formatIST(alert.effective || alert.sent)} ·{' '}
                  <strong>Expires:</strong> {formatIST(alert.expires)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Staleness / Missing observation warning */}
      {connectionState === 'connected' &&
        publishedAssessments !== null &&
        (!latestObs || isObservationStale) && (
          <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
            <strong>
              {t('stale_warning', 'No recent observation for this area. This does not mean the area is safe.')}
            </strong>{' '}
            {latestObs
              ? `Latest published satellite scene for ${displayAreaName} is older than ${stalenessDays} days.`
              : `No satellite observation has been published yet for ${displayAreaName}.`}
          </div>
        )}

      {/* Block 2: Latest published satellite observation + text summary */}
      <section className="card" aria-label="Latest published satellite observation">
        <div className="card-title">
          <h2>Latest published satellite observation</h2>
          {latestObs && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Link to="/flood" className="btn btn-secondary btn-sm">
                Full flood analysis
              </Link>
              <Link to={`/map?assessment=${latestObs.assessment_id}`} className="btn btn-secondary btn-sm">
                Open on map
              </Link>
            </div>
          )}
        </div>

        {recentError || connectionState === 'unreachable' ? (
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <strong>Information unavailable, check the official source.</strong>{' '}
            Could not load satellite observations. <Link to="/safety">View offline safety guides</Link> or{' '}
            <Link to="/helplines">emergency helplines</Link>.
          </div>
        ) : publishedAssessments === null ? (
          <div style={{ color: 'var(--text-muted)' }}>Loading published observations...</div>
        ) : !latestObs ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            No published satellite observation is available for {displayAreaName}.{' '}
            <Link to="/alerts">Check official SACHET/IMD alerts</Link> and{' '}
            <Link to="/safety">safety guidance</Link>.
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.75rem',
                fontSize: '0.86rem',
                color: 'var(--text-secondary)',
                marginBottom: '1rem',
              }}
            >
              <span>
                <strong>Scene:</strong> {latestObs.source_name}
              </span>
              <span>
                <strong>Captured (IST):</strong> {formatIST(latestObs.acquisition_time)} (
                {formatAge(latestObs.acquisition_time || latestObs.processing_time)})
              </span>
              {latestObs.model_version && (
                <span>
                  <strong>Model:</strong> {latestObs.model_version}
                </span>
              )}
            </div>

            {latestObs.summary && (
              <div className="grid-cols-4" style={{ marginBottom: '1rem' }}>
                <div className="stat-box">
                  <div className="stat-label">Water outside permanent water</div>
                  <div className="stat-value" style={{ fontSize: '1.1rem' }}>
                    {formatAreaValue(latestObs.summary.inundated_water_area_m2 ?? latestObs.summary.hazard_area_m2)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Permanent water (JRC)</div>
                  <div className="stat-value" style={{ fontSize: '1.1rem' }}>
                    {formatAreaValue(latestObs.summary.permanent_water_area_m2)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">All detected water</div>
                  <div className="stat-value" style={{ fontSize: '1.1rem' }}>
                    {formatAreaValue(latestObs.summary.all_water_area_m2)}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Usable data</div>
                  <div className="stat-value" style={{ fontSize: '1.1rem' }}>
                    {latestObs.summary.usable_data_percent != null
                      ? `${latestObs.summary.usable_data_percent.toFixed(1)}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>
            )}

            {/* Visual overlay + text summary side-by-side */}
            <div className="grid-cols-2" style={{ alignItems: 'start' }}>
              <div className="preview-box" style={{ margin: 0 }}>
                <img
                  src={getOverlayImageUrl(latestObs.assessment_id)}
                  alt={`Satellite detected water mask for ${latestObs.source_name}`}
                  loading="lazy"
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '1rem',
                    flexWrap: 'wrap',
                    marginTop: '0.5rem',
                  }}
                >
                  <span className="legend-item">
                    <span className="legend-swatch legend-swatch-water" />
                    Water outside permanent water
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch legend-swatch-permanent" />
                    Permanent water (JRC)
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch legend-swatch-nodata" />
                    No data
                  </span>
                </div>
              </div>

              <div className="stat-box" aria-label="Text summary of latest map observation">
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                  Map & exposure text summary
                </h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  In Sentinel-1 scene <strong>{latestObs.source_name}</strong> captured on{' '}
                  <strong>{formatIST(latestObs.acquisition_time)}</strong>,{' '}
                  {latestObs.summary?.usable_data_percent != null
                    ? `${latestObs.summary.usable_data_percent.toFixed(1)}% of pixels had usable radar data`
                    : 'valid radar pixels were analysed'}
                  . Detected water outside usual JRC permanent water bodies covered{' '}
                  <strong>
                    {formatAreaValue(
                      latestObs.summary?.inundated_water_area_m2 ?? latestObs.summary?.hazard_area_m2
                    )}
                  </strong>
                  . This is not confirmed flooding — newer reservoirs (post-2021) or smooth dry surfaces can also register as water.
                </p>

                {latestExposure ? (
                  <div style={{ marginTop: '0.65rem', fontSize: '0.84rem' }}>
                    <strong>Potential exposure overlap:</strong>{' '}
                    {latestExposure.layers
                      .map((l) =>
                        l.data_status === 'no_data'
                          ? `${l.layer_type}: No data`
                          : `${l.layer_type}: ${l.features_exposed}`
                      )
                      .join(' · ')}{' '}
                    <Link to={`/exposure?assessment=${latestObs.assessment_id}`}>View exposure report →</Link>
                  </div>
                ) : (
                  <div style={{ marginTop: '0.65rem', fontSize: '0.84rem' }}>
                    <Link to={`/exposure?assessment=${latestObs.assessment_id}`}>
                      Open potential exposure breakdown →
                    </Link>
                  </div>
                )}

                {latestObs.copernicus_credit && (
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.65rem' }}>
                    {latestObs.copernicus_credit} · Permanent water baseline: EC JRC/Google (Pekel et al. 2016)
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Block 3: Published observations history */}
      <section className="card" aria-label="Published observations">
        <div className="card-title">
          <h2>Published observations</h2>
          <Link to="/history" className="btn btn-secondary btn-sm">
            View all history
          </Link>
        </div>

        {recentError || connectionState === 'unreachable' ? (
          <div style={{ padding: '0.5rem 0', color: 'var(--text-secondary)' }}>Unavailable</div>
        ) : publishedAssessments === null ? (
          <div style={{ padding: '0.5rem 0', color: 'var(--text-muted)' }}>Loading...</div>
        ) : publishedAssessments.length === 0 ? (
          <div style={{ padding: '0.5rem 0', color: 'var(--text-secondary)' }}>
            No published observations yet.
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hazard</th>
                  <th>Scene</th>
                  <th>Captured (IST)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {publishedAssessments.slice(0, 5).map((item) => (
                  <tr key={item.assessment_id}>
                    <td>{item.hazard_type === 'flood' ? 'Flood' : 'Landslide'}</td>
                    <td>{item.source_name}</td>
                    <td>
                      <div>{formatIST(item.acquisition_time || item.processing_time)}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatAge(item.acquisition_time || item.processing_time)}
                      </div>
                    </td>
                    <td>
                      <Link
                        to={`/history/${item.assessment_id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
