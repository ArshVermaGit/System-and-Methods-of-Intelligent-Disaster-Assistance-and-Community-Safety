import React, { useEffect, useState, useCallback } from 'react';
import { NavLink } from 'react-router';
import { fetchApiHealth, parseApiError, API_BASE_URL } from '../lib/api';
import type { ApiHealthResponse, ApiError } from '../types/api';

type ConnectionState = 'loading' | 'connected' | 'unreachable';

export const Dashboard: React.FC = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading');
  const [healthData, setHealthData] = useState<ApiHealthResponse | null>(null);
  const [errorDetails, setErrorDetails] = useState<ApiError | null>(null);

  const checkHealth = useCallback(async () => {
    setConnectionState('loading');
    setErrorDetails(null);
    try {
      const data = await fetchApiHealth();
      setHealthData(data);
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
        const data = await fetchApiHealth();
        if (!ignore) {
          setHealthData(data);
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
            <span className="status-dot" aria-hidden="true"></span>
            {connectionState === 'loading' && 'Checking Backend...'}
            {connectionState === 'connected' && 'Connected'}
            {connectionState === 'unreachable' && 'Backend Unreachable'}
          </span>
        </div>

        {connectionState === 'loading' && (
          <p style={{ color: 'var(--text-secondary)' }}>
            Attempting to establish connection with the NIRVYX FastAPI backend service at{' '}
            <code>{API_BASE_URL}</code>...
          </p>
        )}

        {connectionState === 'connected' && healthData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <p style={{ color: 'var(--success-text)', fontWeight: 500 }}>
              Operational connection established with NIRVYX API.
            </p>
            <div className="grid-cols-3" style={{ marginTop: '0.75rem' }}>
              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: 'var(--radius)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Application</span>
                <div style={{ fontWeight: 600 }}>{healthData.application}</div>
              </div>
              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: 'var(--radius)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>API Version</span>
                <div style={{ fontWeight: 600 }}>v{healthData.version}</div>
              </div>
              <div style={{ background: 'var(--bg-primary)', padding: '0.75rem', borderRadius: 'var(--radius)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Environment</span>
                <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{healthData.environment}</div>
              </div>
            </div>
          </div>
        )}

        {connectionState === 'unreachable' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p style={{ color: 'var(--error-text)' }}>
              Could not communicate with the backend at <code>{API_BASE_URL}</code>.
            </p>
            {errorDetails && (
              <div
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius)',
                  fontSize: '0.85rem',
                }}
              >
                <strong>Error Code:</strong> {errorDetails.code}
                <br />
                <strong>Details:</strong> {errorDetails.message}
              </div>
            )}
            <div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={checkHealth}
                aria-label="Retry connection to backend"
              >
                Retry Connection
              </button>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="modules-heading">
        <h2 id="modules-heading" style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>
          Disaster Assistance Modules
        </h2>
        <div className="grid-cols-2">
          <div className="card">
            <h3 className="card-title">🌊 Flood Hazard Analysis</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Sentinel-1 SAR radar imagery segmentation (VV/VH polarizations) for water extent mapping and surface water flood detection.
            </p>
            <NavLink to="/flood" className="btn btn-primary">
              Open Flood Module
            </NavLink>
          </div>

          <div className="card">
            <h3 className="card-title">⛰️ Landslide Hazard Analysis</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Multi-sensor optical (Sentinel-2) and topographic (DEM slope) segmentation for landslide scar detection and risk mapping.
            </p>
            <NavLink to="/landslide" className="btn btn-primary">
              Open Landslide Module
            </NavLink>
          </div>

          <div className="card">
            <h3 className="card-title">🗺️ Interactive Hazard Map</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Unified geospatial viewer with EPSG:4326/3857 map overlays and OpenStreetMap infrastructure layers.
            </p>
            <NavLink to="/map" className="btn btn-primary">
              View Map
            </NavLink>
          </div>

          <div className="card">
            <h3 className="card-title">🏘️ Exposure Assessment</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Calculates spatial overlap with roads, settlements, and community infrastructure to estimate potential impact.
            </p>
            <NavLink to="/exposure" className="btn btn-primary">
              View Exposure
            </NavLink>
          </div>
        </div>
      </section>
    </div>
  );
};
