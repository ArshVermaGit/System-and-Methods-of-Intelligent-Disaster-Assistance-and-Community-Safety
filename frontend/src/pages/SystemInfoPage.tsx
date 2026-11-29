import React, { useEffect, useState } from 'react';
import { fetchSystemInfo, parseApiError } from '../lib/api';
import type { ApiError, SystemInfoResponse } from '../types/api';

export const SystemInfoPage: React.FC = () => {
  const [info, setInfo] = useState<SystemInfoResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    async function loadInfo() {
      try {
        const data = await fetchSystemInfo();
        setInfo(data);
      } catch (err: unknown) {
        setError(parseApiError(err));
      } finally {
        setLoading(false);
      }
    }
    loadInfo();
  }, []);

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
        Loading system diagnostics and specifications from backend...
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <h2>System Information</h2>
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          <strong>Connection Error:</strong> {error.message}
        </div>
      </div>
    );
  }

  if (!info) {
    return null;
  }

  return (
    <div>
      <div className="card">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          System Information & Specifications
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
          Diagnostic status, runtime configuration limits, sensor input channels, data provenance, and project governance.
        </p>

        {/* Runtime Diagnostics */}
        <div className="grid-cols-3" style={{ marginBottom: '1.5rem' }}>
          <div className="stat-box">
            <span className="stat-label">Application</span>
            <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{info.application}</div>
            <span className="form-hint">Version {info.version} ({info.environment})</span>
          </div>

          <div className="stat-box">
            <span className="stat-label">PostGIS Database</span>
            <div
              style={{
                fontWeight: 700,
                fontSize: '1.15rem',
                color: info.database.status === 'ready' ? 'var(--success-text)' : 'var(--warning-text)',
              }}
            >
              {info.database.status === 'ready' ? '● Ready' : info.database.status}
            </div>
            <span className="form-hint">{info.database.message}</span>
          </div>

          <div className="stat-box">
            <span className="stat-label">Upload Limits</span>
            <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>
              {info.limits.max_upload_mb} MB
            </div>
            <span className="form-hint">Max {info.limits.max_pixels.toLocaleString()} pixels</span>
          </div>
        </div>

        {/* Model Inference Status */}
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Hazard Model Engines
        </h2>
        <div className="grid-cols-2" style={{ marginBottom: '1.75rem' }}>
          {Object.entries(info.models).map(([hazard, model]) => (
            <div
              key={hazard}
              style={{
                background: 'var(--bg-primary)',
                padding: '1rem 1.25rem',
                borderRadius: 'var(--radius)',
                borderLeft: `4px solid ${
                  model.status === 'ready'
                    ? 'var(--success-text)'
                    : model.status === 'mock'
                    ? '#f59e0b'
                    : '#ef4444'
                }`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ textTransform: 'capitalize', fontSize: '1.05rem', fontWeight: 600 }}>
                  {hazard} Model
                </h3>
                <span
                  style={{
                    fontSize: '0.75rem',
                    padding: '0.15rem 0.5rem',
                    borderRadius: '4px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    backgroundColor:
                      model.status === 'ready'
                        ? 'var(--success-bg)'
                        : model.status === 'mock'
                        ? '#78350f'
                        : '#7f1d1d',
                    color:
                      model.status === 'ready'
                        ? 'var(--success-text)'
                        : model.status === 'mock'
                        ? '#fbbf24'
                        : '#f87171',
                  }}
                >
                  {model.status}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
                {model.reason}
              </p>
            </div>
          ))}
        </div>

        {/* Sensor Input Specifications */}
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Input Channel Specifications
        </h2>
        <div className="grid-cols-2" style={{ marginBottom: '1.75rem' }}>
          {Object.entries(info.input_specs).map(([hazard, spec]) => (
            <div
              key={hazard}
              style={{
                background: 'var(--bg-primary)',
                padding: '1rem 1.25rem',
                borderRadius: 'var(--radius)',
              }}
            >
              <h3 style={{ textTransform: 'capitalize', fontSize: '1.05rem', fontWeight: 600 }}>
                {hazard} Input Contract
              </h3>
              <p style={{ fontSize: '0.85rem', marginTop: '0.4rem' }}>
                <strong>Format:</strong> <code>{spec.format}</code>
              </p>
              <p style={{ fontSize: '0.85rem' }}>
                <strong>Channels / Bands:</strong> {spec.channels}
              </p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {spec.description}
              </p>
            </div>
          ))}
        </div>

        {/* Data Sources and Provenance */}
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Data Sources & Provenance
        </h2>
        <div style={{ background: 'var(--bg-primary)', padding: '1rem 1.25rem', borderRadius: 'var(--radius)', marginBottom: '1.75rem', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <ul style={{ paddingLeft: '1.25rem' }}>
            <li>
              <strong>Sentinel-1 SAR:</strong> Synthetic Aperture Radar C-band backscatter (VV and VH polarizations in dB) via European Space Agency (ESA) Copernicus Sentinel Open Access Hub.
            </li>
            <li>
              <strong>Sentinel-2 Multispectral:</strong> Optical Bands B1–B12 via ESA Copernicus program.
            </li>
            <li>
              <strong>ALOS PALSAR:</strong> Digital Elevation Model (DEM) and slope gradients provided by Japan Aerospace Exploration Agency (JAXA).
            </li>
            <li>
              <strong>OpenStreetMap (OSM):</strong> Geographical reference layers (roads, buildings, settlements, administrative boundaries, critical infrastructure) under the Open Database License (ODbL) 1.0 (© OpenStreetMap contributors).
            </li>
          </ul>
        </div>

        {/* Project Team & Governance */}
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.75rem' }}>
          Project Team & Module Ownership
        </h2>
        <div className="grid-cols-3" style={{ marginBottom: '1.75rem' }}>
          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
            <span className="stat-label">System Architect & Backend</span>
            <h4 style={{ fontSize: '1.1rem', margin: '0.25rem 0' }}>Arsh Verma</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Backend architecture, PostGIS geospatial engine, exposure analysis, REST APIs, web dashboard, and system integration.
            </p>
          </div>

          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
            <span className="stat-label">Flood Model Owner</span>
            <h4 style={{ fontSize: '1.1rem', margin: '0.25rem 0' }}>Ayush Gupta</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Sentinel-1 SAR surface inundation segmentation deep learning pipeline (<code>flood/</code>).
            </p>
          </div>

          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: 'var(--radius)' }}>
            <span className="stat-label">Landslide Model Owner</span>
            <h4 style={{ fontSize: '1.1rem', margin: '0.25rem 0' }}>Akshay Ujjwal</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              14-band Landslide4Sense multispectral and terrain classification pipeline (<code>landslide/</code>).
            </p>
          </div>
        </div>

        {/* Platform Legal & Scientific Disclaimer */}
        <div className="alert alert-warning">
          <div>
            <strong>Platform Disclaimer & Operational Scope</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '0.3rem', lineHeight: 1.5 }}>
              {info.disclaimer} Overlap of a hazard mask with building footprints, roadways, or settlements represents potential exposure and geographical risk. It does not certify structural destruction or physical inaccessibility. NIRVYX does not replace official meteorological warning agencies.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
