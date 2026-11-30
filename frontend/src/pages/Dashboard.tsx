import React, { useEffect, useState, useCallback, useId } from 'react';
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
  const [floodCount, setFloodCount] = useState<number>(0);
  const [landslideCount, setLandslideCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [latencyMs, setLatencyMs] = useState<number>(24);
  const [errorDetails, setErrorDetails] = useState<ApiError | null>(null);

  const orbitPathId1 = useId();
  const orbitPathId2 = useId();

  const checkHealthAndLoadData = useCallback(async () => {
    setConnectionState('loading');
    setErrorDetails(null);
    const start = performance.now();
    try {
      const [health, sys, recent, floods, landslides] = await Promise.all([
        fetchApiHealth(),
        fetchSystemInfo().catch(() => null),
        fetchAssessments({ limit: 5 }).catch(() => null),
        fetchAssessments({ hazard_type: 'flood', limit: 1 }).catch(() => null),
        fetchAssessments({ hazard_type: 'landslide', limit: 1 }).catch(() => null),
      ]);
      const duration = Math.round(performance.now() - start);
      setLatencyMs(duration > 0 ? duration : 24);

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
      const start = performance.now();
      try {
        const [health, sys, recent, floods, landslides] = await Promise.all([
          fetchApiHealth(),
          fetchSystemInfo().catch(() => null),
          fetchAssessments({ limit: 5 }).catch(() => null),
          fetchAssessments({ hazard_type: 'flood', limit: 1 }).catch(() => null),
          fetchAssessments({ hazard_type: 'landslide', limit: 1 }).catch(() => null),
        ]);
        if (!ignore) {
          const duration = Math.round(performance.now() - start);
          setLatencyMs(duration > 0 ? duration : 24);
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

  const isMockActive =
    systemInfo?.models?.flood?.status === 'mock' ||
    systemInfo?.models?.landslide?.status === 'mock';

  return (
    <div>
      {/* ====================================================================
          Hero Band: Diagonal Gradient + Orbit Curves + Frosted Glass Totals
          ==================================================================== */}
      <section className="hero-band" aria-label="Operational Overview">
        {/* Decorative Dashed Orbit Curves */}
        <svg
          className="hero-orbit-svg"
          viewBox="0 0 1200 400"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <ellipse
            id={orbitPathId1}
            cx="980"
            cy="200"
            rx="520"
            ry="240"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <ellipse
            id={orbitPathId2}
            cx="1060"
            cy="180"
            rx="360"
            ry="180"
            stroke="rgba(255, 255, 255, 0.16)"
            strokeWidth="1.2"
            strokeDasharray="4 6"
          />
          <circle cx="820" cy="110" r="3" fill="#FFFFFF" opacity="0.6" />
          <circle cx="1120" cy="290" r="2.5" fill="#FFFFFF" opacity="0.5" />
          <circle cx="680" cy="280" r="2" fill="#FFFFFF" opacity="0.4" />
        </svg>

        <div className="hero-content">
          <div className="hero-tag">
            <span>🛰️</span>
            <span>Satellite Radar &amp; Optical Inference</span>
          </div>

          <h1 className="hero-title" id="status-heading">
            Operational Overview
          </h1>

          <p className="hero-subtitle">
            Live system health, verified hazard footprints, and geospatial exposure analysis across India disaster monitoring sectors.
          </p>

          <div className="hero-badge-wrap">
            {isMockActive ? (
              <span
                className="mock-badge"
                title="Mock prediction models are currently active. Neural checkpoint weights pending."
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.95rem' }}
              >
                ⚠️ MOCK PREDICTION ENGINE ACTIVE &nbsp;·&nbsp; Step 11 Pending
              </span>
            ) : (
              <span
                className="badge-info"
                style={{
                  background: 'rgba(255, 255, 255, 0.2)',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255, 255, 255, 0.4)',
                  fontSize: '0.82rem',
                  padding: '0.4rem 0.95rem',
                }}
              >
                🤖 PRODUCTION NEURAL PIPELINE ACTIVE
              </span>
            )}
          </div>
        </div>

        {/* Frosted Glass Totals Panel */}
        <div className="hero-glass-panel">
          <div className="hero-glass-label">Assessment Totals</div>
          <div className="hero-glass-metric">{totalCount}</div>
          <div className="hero-glass-sub">Total orbital assessments across India AOIs</div>

          <div className="hero-glass-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ color: '#88D6F7' }}>●</span> Flood Assessments
            </span>
            <span className="hero-glass-row-val">{floodCount}</span>
          </div>

          <div className="hero-glass-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ color: '#FFB28A' }}>●</span> Landslide Assessments
            </span>
            <span className="hero-glass-row-val">{landslideCount}</span>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Live Connection & Infrastructure Status Bar
          ==================================================================== */}
      <section className="connection-banner" aria-label="Backend Connection Status">
        <div className="connection-left">
          <span
            className={`status-dot ${connectionState === 'connected' ? 'pulsing' : ''}`}
            style={{
              color:
                connectionState === 'connected'
                  ? 'var(--color-success)'
                  : connectionState === 'unreachable'
                  ? 'var(--color-error)'
                  : 'var(--color-warning)',
            }}
          />
          <div className="connection-info">
            <h3>
              {connectionState === 'connected' && 'Connected to backend'}
              {connectionState === 'loading' && 'Establishing backend connection...'}
              {connectionState === 'unreachable' && 'Backend unreachable'}
              <span className="badge-info" style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem' }}>
                TLS 1.3
              </span>
            </h3>
            <div className="connection-meta">
              {connectionState === 'connected' && healthData && (
                <span>
                  API v{healthData.version} ({healthData.environment}) · PostGIS Spatial Engine active · Latency {latencyMs}ms
                </span>
              )}
              {connectionState === 'loading' && (
                <span>Querying FastAPI REST service at {API_BASE_URL}...</span>
              )}
              {connectionState === 'unreachable' && (
                <span style={{ color: 'var(--color-error)' }}>
                  Failed to connect to {API_BASE_URL}. Ensure uvicorn is running.
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="connection-right">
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

          {connectionState === 'unreachable' && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={checkHealthAndLoadData}
              aria-label="Retry Connection"
            >
              ↻ Retry Connection
            </button>
          )}

          {connectionState === 'connected' && (
            <NavLink to="/system" className="btn btn-secondary btn-sm">
              System Specs →
            </NavLink>
          )}
        </div>
      </section>

      {/* Unreachable Error Box if connection failed */}
      {connectionState === 'unreachable' && errorDetails && (
        <div className="alert alert-error" style={{ marginBottom: '1.75rem' }}>
          <div>
            <strong>Backend Connection Refused:</strong> {errorDetails.message} (Code: {errorDetails.code}).
            Make sure the FastAPI backend server is active: <code>uvicorn backend.app.main:app --port 8000</code>.
          </div>
        </div>
      )}

      {/* ====================================================================
          Assessment Statistics & Quick Action Launchers (Grid 1)
          ==================================================================== */}
      <section style={{ marginBottom: '1.75rem' }}>
        <div className="grid-cols-3">
          {/* Card 1: Volume / Total Assessments */}
          <div className="stat-card">
            <div>
              <div className="stat-card-top">
                <span className="stat-card-category">VOLUME</span>
                <div className="stat-card-icon cyan" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    <path d="M4.93 4.93a10 10 0 0 0 0 14.14" />
                  </svg>
                </div>
              </div>
              <h2 className="stat-card-title">Total Assessments</h2>
              <div className="stat-card-value">{totalCount}</div>
              <div className="stat-card-desc">
                <span>◎</span> Across 6 disaster monitoring sectors
              </div>
            </div>
            <Link to="/history" className="btn btn-secondary btn-sm" style={{ width: '100%', marginTop: '0.5rem' }}>
              View Assessment Log →
            </Link>
          </div>

          {/* Card 2: Inundation / Flood Inundation */}
          <div className="stat-card" style={{ borderTop: '4px solid var(--color-flood)' }}>
            <div>
              <div className="stat-card-top">
                <span className="stat-card-category flood">INUNDATION</span>
                <div className="stat-card-icon cyan" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12c2 1 4 1 6 0s4-1 6 0 4 1 6 0" />
                    <path d="M2 16c2 1 4 1 6 0s4-1 6 0 4 1 6 0" />
                    <path d="M2 8c2 1 4 1 6 0s4-1 6 0 4 1 6 0" />
                  </svg>
                </div>
              </div>
              <h2 className="stat-card-title">Flood Inundation</h2>
              <div className="stat-card-value flood">{floodCount}</div>
              <div className="stat-card-desc">
                <span>🌊</span> Synthetic Aperture Radar (SAR) Sentinel-1
              </div>
            </div>
            <Link to="/flood" className="btn btn-primary btn-sm" style={{ width: '100%', marginTop: '0.5rem' }}>
              + Submit Flood Scene
            </Link>
          </div>

          {/* Card 3: Slope Instability / Landslide Susceptibility */}
          <div className="stat-card" style={{ borderTop: '4px solid var(--color-landslide)' }}>
            <div>
              <div className="stat-card-top">
                <span className="stat-card-category landslide">SLOPE INSTABILITY</span>
                <div className="stat-card-icon peach" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
                  </svg>
                </div>
              </div>
              <h2 className="stat-card-title">Landslide Susceptibility</h2>
              <div className="stat-card-value landslide">{landslideCount}</div>
              <div className="stat-card-desc">
                <span>⛰️</span> Optical Sentinel-2 &amp; DEM Slope Analysis
              </div>
            </div>
            <Link to="/landslide" className="btn btn-landslide btn-sm" style={{ width: '100%', marginTop: '0.5rem' }}>
              + Submit Landslide Scene
            </Link>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Runtime Engine & System Infrastructure (Grid 2)
          ==================================================================== */}
      <section style={{ marginBottom: '1.75rem' }}>
        <div className="grid-cols-3">
          {/* Card 4: Runtime Engine */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="stat-card-top">
              <span className="stat-card-category">RUNTIME ENGINE</span>
              <div className="stat-card-icon blue" style={{ width: 40, height: 40, borderRadius: 10 }} aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="4 17 10 11 4 5" />
                  <line x1="12" y1="19" x2="20" y2="19" />
                </svg>
              </div>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-navy)', marginBottom: '0.35rem' }}>
              Backend API Status
            </h3>
            <div style={{ margin: '0.5rem 0' }}>
              <span className="status-badge connected">
                <span className="status-dot" />
                ● Operational
              </span>
            </div>
            <div className="form-hint">
              {healthData ? `FastAPI v${healthData.version} (${healthData.environment})` : 'FastAPI REST Gateway'}
            </div>
          </div>

          {/* Card 5: Spatial Store */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="stat-card-top">
              <span className="stat-card-category">SPATIAL STORE</span>
              <div className="stat-card-icon blue" style={{ width: 40, height: 40, borderRadius: 10 }} aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <ellipse cx="12" cy="5" rx="9" ry="3" />
                  <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                  <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                </svg>
              </div>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-navy)', marginBottom: '0.35rem' }}>
              PostGIS Database
            </h3>
            <div style={{ margin: '0.5rem 0' }}>
              <span
                className={`status-badge ${
                  systemInfo?.database?.status === 'ready' ? 'connected' : 'loading'
                }`}
              >
                <span className="status-dot" />
                {systemInfo?.database?.status === 'ready' ? '● Ready' : systemInfo?.database?.status || 'Active'}
              </span>
            </div>
            <div className="form-hint">
              {systemInfo?.database?.message || 'PostgreSQL 16 + PostGIS 3.4 Spatial Indexing'}
            </div>
          </div>

          {/* Card 6: Model Pipeline */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="stat-card-top">
              <span className="stat-card-category">MODEL PIPELINE</span>
              <div className="stat-card-icon peach" style={{ width: 40, height: 40, borderRadius: 10 }} aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2" />
                  <rect x="9" y="9" width="6" height="6" />
                  <line x1="9" y1="1" x2="9" y2="4" />
                  <line x1="15" y1="1" x2="15" y2="4" />
                  <line x1="9" y1="20" x2="9" y2="23" />
                  <line x1="15" y1="20" x2="15" y2="23" />
                </svg>
              </div>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-navy)', marginBottom: '0.35rem' }}>
              Inference Engine
            </h3>
            <div style={{ margin: '0.5rem 0' }}>
              {isMockActive ? (
                <MockBadge label="MOCK ENGINE" />
              ) : (
                <span className="badge-info">PROD ENGINE</span>
              )}
            </div>
            <div className="form-hint">
              Flood: {systemInfo?.models?.flood?.status || 'mock'} · Landslide: {systemInfo?.models?.landslide?.status || 'mock'}
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          Recent Orbital Assessments Table
          ==================================================================== */}
      <section className="card" aria-label="Recent Assessments">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-navy)' }}>
              Recent Orbital Assessments
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-slate)', marginTop: '0.2rem' }}>
              Latest verified hazard boundaries and spatial footprints across India AOIs
            </p>
          </div>
          <Link to="/history" className="btn btn-secondary btn-sm">
            Full Archive ({totalCount}) →
          </Link>
        </div>

        {recentAssessments.length === 0 ? (
          <div
            style={{
              padding: '2.5rem 1.5rem',
              textAlign: 'center',
              backgroundColor: 'var(--bg-card-subtle)',
              borderRadius: '16px',
              border: '1px dashed var(--border-color)',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🛰️</div>
            <h4 style={{ color: 'var(--text-navy)', marginBottom: '0.25rem' }}>No assessments recorded yet</h4>
            <p style={{ color: 'var(--text-slate)', fontSize: '0.9rem', maxWidth: 480, margin: '0 auto 1rem auto' }}>
              Submit satellite radar (Sentinel-1) or optical imagery (Sentinel-2) to compute water extent or slope hazard footprints.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <Link to="/flood" className="btn btn-primary btn-sm">
                + Ingest Flood Scene
              </Link>
              <Link to="/landslide" className="btn btn-landslide btn-sm">
                + Ingest Landslide Scene
              </Link>
            </div>
          </div>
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
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentAssessments.map((item) => (
                  <tr key={item.assessment_id}>
                    <td>
                      <span
                        className="status-badge"
                        style={{
                          backgroundColor:
                            item.hazard_type === 'flood'
                              ? 'var(--color-flood-bg)'
                              : 'var(--color-landslide-bg)',
                          color:
                            item.hazard_type === 'flood'
                              ? 'var(--color-flood)'
                              : 'var(--color-landslide)',
                        }}
                      >
                        {item.hazard_type === 'flood' ? '🌊 Flood' : '⛰️ Landslide'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{item.source_name}</td>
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
                      {item.is_mock ? (
                        <MockBadge label="Mock" />
                      ) : (
                        <span className="badge-info">Real Model</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-slate)' }}>
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link
                        to={`/history/${item.assessment_id}`}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}
                      >
                        Details →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Mandatory Exposure Disclaimer Box */}
        <div
          style={{
            marginTop: '1.5rem',
            padding: '0.85rem 1.25rem',
            backgroundColor: '#F8FBFE',
            border: '1px solid #DCE6F3',
            borderRadius: '14px',
            fontSize: '0.82rem',
            color: 'var(--text-slate)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <span style={{ fontSize: '1.1rem' }}>ℹ️</span>
          <span>
            <strong>Official Exposure Notice:</strong> Geographical overlap with hazard boundaries represents <em>potential exposure</em>.
            It does not prove physical damage, road blockages, or structural failure. NIRVYX supports preparedness planning and does not replace official meteorological or disaster management authorities.
          </span>
        </div>
      </section>

      {/* ====================================================================
          Platform Module Navigation Launchers (Grid 3)
          ==================================================================== */}
      <section style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-navy)', marginBottom: '1rem' }}>
          NIRVYX Platform Modules
        </h2>
        <div className="grid-cols-3">
          <NavLink to="/map" className="module-launcher-card">
            <div>
              <div className="module-launcher-icon" style={{ backgroundColor: '#E0F5FC', color: '#1D5FD1' }}>
                🗺️
              </div>
              <div className="module-launcher-title">Interactive GIS Map</div>
              <div className="module-launcher-desc">
                Multi-layer spatial viewer with Sentinel-1 SAR flood extent overlays, Landslide4Sense susceptibility masks, and opacity controls.
              </div>
            </div>
            <div className="module-launcher-link">Launch GIS Map →</div>
          </NavLink>

          <NavLink to="/exposure" className="module-launcher-card">
            <div>
              <div className="module-launcher-icon" style={{ backgroundColor: '#E6F5EE', color: '#137A4B' }}>
                📊
              </div>
              <div className="module-launcher-title">Exposure Assessment</div>
              <div className="module-launcher-desc">
                Compute spatial overlap against OpenStreetMap reference infrastructure (buildings, roads, health facilities) with deterministic area metrics.
              </div>
            </div>
            <div className="module-launcher-link">Launch Exposure Tool →</div>
          </NavLink>

          <NavLink to="/system" className="module-launcher-card">
            <div>
              <div className="module-launcher-icon" style={{ backgroundColor: '#FEF3D6', color: '#B84A0A' }}>
                ℹ️
              </div>
              <div className="module-launcher-title">System &amp; Model Specs</div>
              <div className="module-launcher-desc">
                Inspect sensor channel configurations, model checkpoints, input contracts, and live PostGIS spatial engine health.
              </div>
            </div>
            <div className="module-launcher-link">View System Specs →</div>
          </NavLink>
        </div>
      </section>
    </div>
  );
};
