import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSystemStatus } from '../lib/SystemStatusContext';
import { fetchAssessments, fetchMonitoredAreas, fetchOfficialAlerts } from '../lib/api';
import { formatIST, formatAge } from '../lib/formatDate';
import type { Assessment, MonitoredArea, OfficialAlertsResponse } from '../types/api';

type CountState = number | 'Unavailable' | 'Checking';

export const Dashboard: React.FC = () => {
  const { connectionState, systemInfo, refresh } = useSystemStatus();

  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  const [recentAssessments, setRecentAssessments] = useState<Assessment[] | null>(null);
  const [totalCount, setTotalCount] = useState<CountState>('Checking');
  const [floodCount, setFloodCount] = useState<CountState>('Checking');
  const [landslideCount, setLandslideCount] = useState<CountState>('Checking');
  const [recentError, setRecentError] = useState(false);

  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState(false);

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
      async function fetchDashboardData() {
        try {
          const areaFilter = selectedAreaId ? { area_id: selectedAreaId } : {};
          const [recentRes, floodRes, landslideRes] = await Promise.all([
            fetchAssessments({ ...areaFilter, limit: 5 }),
            fetchAssessments({ ...areaFilter, hazard_type: 'flood', limit: 1 }),
            fetchAssessments({ ...areaFilter, hazard_type: 'landslide', limit: 1 }),
          ]);
          if (ignore) return;
          setRecentAssessments(recentRes.items);
          setTotalCount(recentRes.total);
          setFloodCount(floodRes.total);
          setLandslideCount(landslideRes.total);
          setRecentError(false);
        } catch {
          if (ignore) return;
          setRecentError(true);
          setRecentAssessments(null);
          setTotalCount('Unavailable');
          setFloodCount('Unavailable');
          setLandslideCount('Unavailable');
        }
      }
      fetchDashboardData();
    }
    return () => {
      ignore = true;
    };
  }, [connectionState, selectedAreaId]);

  const displayTotal = connectionState === 'unreachable' ? 'Unavailable' : totalCount;
  const displayFlood = connectionState === 'unreachable' ? 'Unavailable' : floodCount;
  const displayLandslide = connectionState === 'unreachable' ? 'Unavailable' : landslideCount;

  // Model and database status formatting
  const getDatabaseStatusText = () => {
    if (connectionState === 'checking') return 'Checking';
    if (connectionState === 'unreachable') return 'Unavailable';
    if (!systemInfo) return 'Unknown';
    if (systemInfo.database.status === 'ready') return 'Ready';
    if (systemInfo.database.status === 'not_configured') return 'Not configured';
    return 'Unavailable';
  };

  const getModelStatusText = (type: 'flood' | 'landslide') => {
    if (connectionState === 'checking') return 'Checking';
    if (connectionState === 'unreachable') return 'Unavailable';
    if (!systemInfo) return 'Unknown';
    const status = systemInfo.models[type]?.status;
    if (status === 'ready') return 'Ready';
    if (status === 'unavailable') return 'Not connected';
    return 'Unknown';
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Dashboard</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <label htmlFor="dashboard-area-filter" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Monitoring Area:
          </label>
          <select
            id="dashboard-area-filter"
            className="form-select"
            value={selectedAreaId}
            onChange={(e) => setSelectedAreaId(e.target.value)}
            style={{ minWidth: '180px' }}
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

      {/* Official alerts first — Section 9 ordering */}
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
            <strong>Information unavailable, check the official source.</strong>{' '}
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
                  <strong>Area:</strong> {alert.area_desc} · <strong>Issued:</strong>{' '}
                  {formatIST(alert.effective || alert.sent)} · <strong>Expires:</strong>{' '}
                  {formatIST(alert.expires)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Warning banner when no recent published observation exists */}
      {connectionState === 'connected' &&
        recentAssessments !== null &&
        recentAssessments.filter((a) => a.publication_status === 'published').length === 0 && (
          <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
            <strong>No recent observation for this area. This does not mean the area is safe.</strong>{' '}
            Public view only shows assessments reviewed and published by the monitoring team.
          </div>
        )}

      {/* Block 1: Assessment counts */}
      <section className="card" aria-label="Assessment counts">
        <h2 className="card-title">Assessment counts</h2>
        <div className="grid-cols-3">
          <div className="stat-box">
            <div className="stat-label">Total assessments</div>
            <div className="stat-value">{displayTotal}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Flood assessments</div>
            <div className="stat-value">{displayFlood}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Landslide assessments</div>
            <div className="stat-value">{displayLandslide}</div>
          </div>
        </div>
      </section>

      {/* Block 2: System status */}
      <section className="card" aria-label="System status">
        <div className="card-title">
          <h2>System status</h2>
          {connectionState === 'unreachable' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={refresh}
            >
              Retry connection
            </button>
          )}
        </div>
        <div className="grid-cols-4">
          <div className="stat-box">
            <div className="stat-label">Backend API</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span className={`status-badge ${connectionState}`}>
                {connectionState === 'checking' && 'Checking'}
                {connectionState === 'connected' && 'Connected'}
                {connectionState === 'unreachable' && 'Unreachable'}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Database</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getDatabaseStatusText() === 'Ready'
                    ? 'ready'
                    : getDatabaseStatusText() === 'Checking'
                    ? 'checking'
                    : 'unavailable'
                }`}
              >
                {getDatabaseStatusText()}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Flood model</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getModelStatusText('flood') === 'Ready'
                    ? 'ready'
                    : getModelStatusText('flood') === 'Checking'
                    ? 'checking'
                    : 'not-connected'
                }`}
              >
                {getModelStatusText('flood')}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Landslide model</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getModelStatusText('landslide') === 'Ready'
                    ? 'ready'
                    : getModelStatusText('landslide') === 'Checking'
                    ? 'checking'
                    : 'not-connected'
                }`}
              >
                {getModelStatusText('landslide')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Block 3: Recent assessments table */}
      <section className="card" aria-label="Recent assessments">
        <div className="card-title">
          <h2>Recent assessments</h2>
          <Link to="/history" className="btn btn-secondary btn-sm">
            History
          </Link>
        </div>

        {recentError || connectionState === 'unreachable' ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-secondary)' }}>
            Unavailable
          </div>
        ) : recentAssessments === null ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-muted)' }}>
            Loading assessments...
          </div>
        ) : recentAssessments.length === 0 ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-secondary)' }}>
            No assessments yet.
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hazard</th>
                  <th>Source name</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentAssessments.map((item) => (
                  <tr key={item.assessment_id}>
                    <td>{item.hazard_type === 'flood' ? 'Flood' : 'Landslide'}</td>
                    <td>{item.source_name}</td>
                    <td>
                      <span className={`status-badge ${item.status}`}>
                        {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      <div>{formatIST(item.created_at)}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatAge(item.created_at)}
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
