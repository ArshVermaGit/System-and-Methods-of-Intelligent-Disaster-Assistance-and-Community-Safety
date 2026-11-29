import React, { useEffect, useState } from 'react';
import { fetchSystemInfo, parseApiError } from '../lib/api';
import type { SystemInfoResponse, ApiError } from '../types/api';

export const SystemInfoPage: React.FC = () => {
  const [info, setInfo] = useState<SystemInfoResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    async function loadInfo() {
      try {
        const data = await fetchSystemInfo();
        setInfo(data);
      } catch (err) {
        setError(parseApiError(err));
      } finally {
        setLoading(false);
      }
    }
    loadInfo();
  }, []);

  if (loading) {
    return (
      <div className="card">
        <h2>System Information</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Loading system diagnostics from backend...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <h2>System Information</h2>
        <p style={{ color: 'var(--error-text)' }}>Failed to load system diagnostics: {error.message}</p>
      </div>
    );
  }

  if (!info) {
    return null;
  }

  return (
    <div>
      <div className="card">
        <h1 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>System Information & Contracts</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
          Live system status, database configuration, model availability, and sensor input specifications.
        </p>

        <div className="grid-cols-2" style={{ marginBottom: '1.5rem' }}>
          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Database Status</h3>
            <p>
              <strong>Status:</strong>{' '}
              <span style={{ color: info.database.status === 'ready' ? 'var(--success-text)' : 'var(--warning-text)' }}>
                {info.database.status}
              </span>
            </p>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{info.database.message}</p>
          </div>

          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Platform Limits</h3>
            <p><strong>Max Upload:</strong> {info.limits.max_upload_mb} MB</p>
            <p><strong>Max Pixels:</strong> {info.limits.max_pixels.toLocaleString()} pixels</p>
          </div>
        </div>

        <h2 style={{ fontSize: '1.2rem', marginBottom: '0.75rem' }}>Hazard Models Status</h2>
        <div className="grid-cols-2" style={{ marginBottom: '1.5rem' }}>
          {Object.entries(info.models).map(([name, model]) => (
            <div
              key={name}
              style={{
                background: 'var(--bg-primary)',
                padding: '1rem',
                borderRadius: 'var(--radius)',
                borderLeft: `4px solid ${model.status === 'ready' ? 'var(--success-text)' : 'var(--warning-text)'}`,
              }}
            >
              <h4 style={{ textTransform: 'capitalize' }}>{name} Model</h4>
              <p><strong>Status:</strong> {model.status}</p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{model.reason}</p>
            </div>
          ))}
        </div>

        <h2 style={{ fontSize: '1.2rem', marginBottom: '0.75rem' }}>Input Channel Specifications</h2>
        <div className="grid-cols-2">
          {Object.entries(info.input_specs).map(([name, spec]) => (
            <div key={name} style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
              <h4 style={{ textTransform: 'capitalize' }}>{name} Input</h4>
              <p><strong>Format:</strong> {spec.format}</p>
              <p><strong>Bands / Channels:</strong> {spec.channels}</p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{spec.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
