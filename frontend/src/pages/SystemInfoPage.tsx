import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { fetchSystemInfo, getTeamKey, parseApiError } from '../lib/api';
import type { ApiError, SystemInfoResponse } from '../types/api';

export const SystemInfoPage: React.FC = () => {
  const [info, setInfo] = useState<SystemInfoResponse | null>(null);
  const hasKey = Boolean(getTeamKey());
  const [loading, setLoading] = useState<boolean>(hasKey);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!hasKey) {
      return;
    }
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
  }, [hasKey]);

  if (!hasKey) {
    return (
      <div className="card">
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Team diagnostics restricted</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.5rem' }}>
          Backend database, server limits, and model runtime status are available only to authenticated team members.
        </p>
        <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1rem' }}>
          <Link to="/admin" className="btn btn-primary btn-sm">
            Go to Team Admin login
          </Link>
          <Link to="/about" className="btn btn-secondary btn-sm">
            Public methodology & limitations
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: '2rem', color: 'var(--text-muted)' }}>
        Loading system information...
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>System information</h1>
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error.message}
        </div>
      </div>
    );
  }

  if (!info) {
    return null;
  }

  const getModelDisplayStatus = (status: string) => {
    if (status === 'ready') return 'Ready';
    if (status === 'unavailable') return 'Not connected';
    return status;
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>System information</h1>
      </div>

      {/* Runtime Diagnostics */}
      <div className="card">
        <h2 className="card-title">Runtime</h2>
        <div className="grid-cols-3">
          <div className="stat-box">
            <div className="stat-label">Application</div>
            <div style={{ fontWeight: 600, fontSize: '1.1rem', marginTop: '0.25rem' }}>
              {info.application} v{info.version}
            </div>
            <div className="stat-sub">{info.environment}</div>
          </div>

          <div className="stat-box">
            <div className="stat-label">Database</div>
            <div style={{ marginTop: '0.25rem' }}>
              <span
                className={`status-badge ${
                  info.database.status === 'ready' ? 'ready' : 'unavailable'
                }`}
              >
                {info.database.status === 'ready' ? 'Ready' : info.database.status}
              </span>
            </div>
          </div>

          <div className="stat-box">
            <div className="stat-label">Upload limits</div>
            <div style={{ fontWeight: 600, fontSize: '1.1rem', marginTop: '0.25rem' }}>
              {info.limits.max_upload_mb} MB
            </div>
            <div className="stat-sub">Max {info.limits.max_pixels.toLocaleString()} pixels</div>
          </div>
        </div>
      </div>

      {/* Model Status */}
      <div className="card">
        <h2 className="card-title">Models</h2>
        <div className="grid-cols-2">
          {Object.entries(info.models).map(([hazard, model]) => (
            <div key={hazard} className="stat-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                  {hazard} model
                </span>
                <span
                  className={`status-badge ${
                    model.status === 'ready'
                      ? 'ready'
                      : 'not-connected'
                  }`}
                >
                  {getModelDisplayStatus(model.status)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Input Requirements */}
      <div className="card">
        <h2 className="card-title">Input requirements</h2>
        <div className="grid-cols-2">
          {Object.entries(info.input_specs).map(([hazard, spec]) => (
            <div key={hazard} className="stat-box">
              <div style={{ fontWeight: 600, textTransform: 'capitalize', marginBottom: '0.35rem' }}>
                {hazard} input
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <strong>Format:</strong> <code>{spec.format}</code>
              </div>
              <div style={{ fontSize: '0.85rem', marginTop: '0.15rem' }}>
                <strong>Bands:</strong> {spec.channels}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {spec.description}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Sources (plain list) */}
      <div className="card">
        <h2 className="card-title">Data sources & baselines</h2>
        <ul style={{ paddingLeft: '1.25rem', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <li>Sentinel-1 SAR: Synthetic Aperture Radar C-band backscatter (European Space Agency)</li>
          <li>Sentinel-2: Multispectral optical imagery (European Space Agency)</li>
          <li>ALOS PALSAR: Digital elevation model and slope data (Japan Aerospace Exploration Agency)</li>
          <li>JRC Global Surface Water: 30 m permanent water occurrence (1984–2021), Pekel et al. 2016 (Source: EC JRC/Google)</li>
          <li>
            OpenStreetMap: Buildings, roads, settlements, hospitals, schools, and emergency facilities under{' '}
            <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">
              ODbL 1.0
            </a>{' '}
            (© OpenStreetMap contributors,{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              copyright
            </a>
            ). OpenStreetMap data is crowd-sourced and may be incomplete.
          </li>
        </ul>
      </div>

      {/* Model Verification & Accuracy */}
      <div className="card">
        <h2 className="card-title">Model verification</h2>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Flood segmentation uses <strong>NIRVYX-U-Net-V2</strong> with decision threshold <code>0.35</code>.
          Per NIRVYX scientific honesty guidelines, benchmark accuracy metrics on the held-out Sen1Floods11
          test split are published only following full validation on held-out test chips without data leakage.
          Water outside usual water bodies represents potential surface water inundation.
        </p>
      </div>

      {/* Team (names and roles only) */}
      <div className="card">
        <h2 className="card-title">Team</h2>
        <ul style={{ paddingLeft: '1.25rem', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <li>Arsh Verma — Backend and geospatial analysis</li>
          <li>Ayush Gupta — Flood model</li>
          <li>Akshay Ujjwal — Landslide model</li>
        </ul>
      </div>
    </div>
  );
};
