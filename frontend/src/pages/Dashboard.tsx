import React, { useEffect, useState, useCallback } from 'react';
import { Link, NavLink } from 'react-router';
import { MockBadge } from '../components/MockBadge';
import {
  API_BASE_URL,
  fetchApiHealth,
  fetchAssessments,
  fetchSystemInfo,
  parseApiError,
} from '../lib/api';
import type {
  ApiError,
  ApiHealthResponse,
  Assessment,
  SystemInfoResponse,
} from '../types/api';

type ConnectionState = 'loading' | 'connected' | 'unreachable';

export const Dashboard: React.FC = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading');
  const [healthData, setHealthData] = useState<ApiHealthResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [recentAssessments, setRecentAssessments] = useState<Assessment[]>([]);
  const [floodCount, setFloodCount] = useState(0);
  const [landslideCount, setLandslideCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [errorDetails, setErrorDetails] = useState<ApiError | null>(null);

  const checkHealthAndLoadData = useCallback(async () => {
    setConnectionState('loading');
    setErrorDetails(null);
    try {
      const [health, sys, recent, floods, landslides] = await Promise.all([
        fetchApiHealth(),
        fetchSystemInfo().catch(() => null),
        fetchAssessments({ limit: 5 }).catch(() => null),
        fetchAssessments({ hazard_type: 'flood', limit: 1 }).catch(() => null),
        fetchAssessments({ hazard_type: 'landslide', limit: 1 }).catch(() => null),
      ]);

      setHealthData(health);
      setSystemInfo(sys);
      if (recent) {
        setRecentAssessments(recent.items);
        setTotalCount(recent.total);
      }
      if (floods) setFloodCount(floods.total);
      if (landslides) setLandslideCount(landslides.total);

      setConnectionState('connected');
    } catch (err) {
      const parsed = parseApiError(err);
      setErrorDetails(parsed);
      setConnectionState('unreachable');
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function initCheck() {
      try {
        const [health, sys, recent, floods, landslides] = await Promise.all([
          fetchApiHealth(),
          fetchSystemInfo().catch(() => null),
          fetchAssessments({ limit: 5 }).catch(() => null),
          fetchAssessments({ hazard_type: 'flood', limit: 1 }).catch(() => null),
          fetchAssessments({ hazard_type: 'landslide', limit: 1 }).catch(() => null),
        ]);
        if (!ignore) {
          setHealthData(health);
          setSystemInfo(sys);
          if (recent) {
            setRecentAssessments(recent.items);
            setTotalCount(recent.total);
          }
          if (floods) setFloodCount(floods.total);
          if (landslides) setLandslideCount(landslides.total);
          setConnectionState('connected');
        }
      } catch (err) {
        if (!ignore) {
          const parsed = parseApiError(err);
          setErrorDetails(parsed);
          setConnectionState('unreachable');
        }
      }
    }
    initCheck();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div>
      {/* System Status Section */}
      <section className="card" aria-labelledby="status-heading">
        <div className="card-title">
          <h1 id="status-heading" style={{ fontSize: '1.4rem' }}>
            System Status
          </h1>
          <span
            className={`status-badge ${connectionState}`}
            role="status"
            aria-live="polite"
            data-testid="connection-status"
          >
            <span className="status-dot" aria-hidden="true" />
            {connectionState === 'loading' && 'Checking Backend...'}
            {connectionState === 'connected' && 'Connected'}
            {connectionState === 'unreachable' && 'Backend Unreachable'}
          </span>
        </div>

        {connectionState === 'loading' && (
          <p style={{ color: 'var(--text-secondary)' }}>
            Attempting to establish connection with NIRVYX backend service at{' '}
            <code>{API_BASE_URL}</code>...
          </p>
        )}

        {connectionState === 'connected' && healthData && (
          <div>
            <div className="grid-cols-3" style={{ marginBottom: '1rem' }}>
              <div className="stat-box">
                <span className="stat-label">API Health</span>
                <span className="stat-value" style={{ color: 'var(--success-text)', fontSize: '1.25rem' }}>
                  ● Operational
                </span>
                <span className="form-hint">v{healthData.version} ({healthData.environment})</span>
              </div>

              <div className="stat-box">
                <span className="stat-label">PostGIS Database</span>
                <span
                  className="stat-value"
                  style={{
                    fontSize: '1.25rem',
                    color:
                      systemInfo?.database?.status === 'ready'
                        ? 'var(--success-text)'
                        : 'var(--warning-text)',
                  }}
                >
                  {systemInfo?.database?.status === 'ready' ? '● Ready' : systemInfo?.database?.status || 'Unknown'}
                </span>
                <span className="form-hint">{systemInfo?.database?.message || 'Spatial PostgreSQL DB'}</span>
              </div>

              <div className="stat-box">
                <span className="stat-label">Inference Mode</span>
                <span className="stat-value" style={{ fontSize: '1.25rem' }}>
                  {systemInfo?.models?.flood?.status === 'mock' ? '⚠️ MOCK MODE' : '🤖 REAL MODELS'}
                </span>
                <span className="form-hint">
                  Flood: {systemInfo?.models?.flood?.status || 'n/a'} | Landslide: {systemInfo?.models?.landslide?.status || 'n/a'}
                </span>
              </div>
            </div>
          </div>
        )}

        {connectionState === 'unreachable' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p style={{ color: 'var(--error-text)' }}>
              Could not connect to the backend server. Please verify that the FastAPI backend service
              is running on <code>{API_BASE_URL}</code>.
            </p>
            {errorDetails && (
              <div
                style={{
                  background: 'rgba(0, 0, 0, 0.25)',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius)',
                  fontSize: '0.85rem',
                }}
              >
                <div>
                  <strong>Error Code:</strong> {errorDetails.code}
                </div>
                <div>
                  <strong>Message:</strong> {errorDetails.message}
                </div>
              </div>
            )}
            <div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={checkHealthAndLoadData}
                style={{ marginTop: '0.5rem' }}
              >
                ↻ Retry Connection
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Assessment Statistics & Quick Actions */}
      {connectionState === 'connected' && (
        <section style={{ marginBottom: '1.5rem' }}>
          <div className="grid-cols-3">
            <div className="card" style={{ marginBottom: 0 }}>
              <span className="stat-label">Total Assessments</span>
              <div className="stat-value" style={{ margin: '0.5rem 0' }}>
                {totalCount}
              </div>
              <Link to="/history" className="form-hint" style={{ color: 'var(--accent-primary)', textDecoration: 'none' }}>
                View complete assessment history →
              </Link>
            </div>

            <div className="card" style={{ marginBottom: 0, borderLeft: '4px solid #3b82f6' }}>
              <span className="stat-label">Flood Inundation</span>
              <div className="stat-value" style={{ margin: '0.5rem 0', color: '#60a5fa' }}>
                {floodCount}
              </div>
              <Link to="/flood" className="btn btn-primary btn-sm" style={{ marginTop: '0.25rem' }}>
                + New Flood Assessment
              </Link>
            </div>

            <div className="card" style={{ marginBottom: 0, borderLeft: '4px solid #ea580c' }}>
              <span className="stat-label">Landslide Susceptibility</span>
              <div className="stat-value" style={{ margin: '0.5rem 0', color: '#fb923c' }}>
                {landslideCount}
              </div>
              <Link
                to="/landslide"
                className="btn btn-primary btn-sm"
                style={{ backgroundColor: '#ea580c', marginTop: '0.25rem' }}
              >
                + New Landslide Assessment
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Recent Assessments Table */}
      {connectionState === 'connected' && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600 }}>Recent Assessments</h2>
            <Link to="/history" className="btn btn-secondary btn-sm">
              All History
            </Link>
          </div>

          {recentAssessments.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
              No disaster assessments have been recorded yet. Start by submitting imagery via the Flood or Landslide modules above.
            </p>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hazard</th>
                    <th>Source Name</th>
                    <th>Status</th>
                    <th>Mode</th>
                    <th>Created At</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAssessments.map((item) => (
                    <tr key={item.assessment_id}>
                      <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                        {item.hazard_type === 'flood' ? '🌊 Flood' : '⛰️ Landslide'}
                      </td>
                      <td>{item.source_name}</td>
                      <td>
                        <span
                          className={`status-badge ${
                            item.status === 'completed'
                              ? 'connected'
                              : item.status === 'failed'
                              ? 'unreachable'
                              : 'loading'
                          }`}
                        >
                          <span className="status-dot" />
                          {item.status}
                        </span>
                      </td>
                      <td>
                        {item.is_mock ? <MockBadge label="Mock" /> : <span className="badge-info">Real</span>}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                      <td>
                        <Link to={`/history/${item.assessment_id}`} className="btn btn-secondary btn-sm">
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Navigation Quick Links */}
      <section className="card">
        <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          NIRVYX Platform Modules
        </h2>
        <div className="grid-cols-3">
          <NavLink to="/map" className="btn btn-secondary" style={{ justifyContent: 'flex-start' }}>
            🗺️ Interactive GIS Map
          </NavLink>
          <NavLink to="/exposure" className="btn btn-secondary" style={{ justifyContent: 'flex-start' }}>
            📊 Exposure Assessment
          </NavLink>
          <NavLink to="/system" className="btn btn-secondary" style={{ justifyContent: 'flex-start' }}>
            ℹ️ System & Model Specs
          </NavLink>
        </div>
      </section>
    </div>
  );
};
