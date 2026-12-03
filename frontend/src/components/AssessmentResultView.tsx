import React from 'react';
import type { Assessment } from '../types/api';
import {
  getFileDownloadUrl,
  getMaskGeoJsonUrl,
  getOverlayImageUrl,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';

interface AssessmentResultViewProps {
  assessment: Assessment;
}

function formatArea(areaM2: number | null | undefined): string {
  if (areaM2 === null || areaM2 === undefined) return 'Not available';
  if (areaM2 > 1_000_000) return `${(areaM2 / 1_000_000).toFixed(2)} km²`;
  return `${Math.round(areaM2).toLocaleString()} m²`;
}

export const AssessmentResultView: React.FC<AssessmentResultViewProps> = ({ assessment }) => {
  const summary = assessment.summary;
  const isCompleted = assessment.status === 'completed';

  return (
    <div className="card" style={{ marginTop: '1.25rem' }}>
      <div
        style={{
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <h3 style={{ fontSize: '1.2rem', textTransform: 'capitalize' }}>
          {assessment.hazard_type} satellite observation
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.25rem' }}>
          Past satellite observation. Not a forecast or live warning.
        </p>
      </div>

      <div
        className="grid-cols-2"
        style={{
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border-color)',
          padding: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <span className="stat-label">Source</span>
          <p style={{ fontWeight: 600 }}>{assessment.source_name}</p>
        </div>
        <div>
          <span className="stat-label">Captured (IST)</span>
          <p style={{ fontWeight: 600 }}>{formatIST(assessment.acquisition_time)}</p>
        </div>
        {assessment.model_version && (
          <div>
            <span className="stat-label">Model</span>
            <p style={{ fontWeight: 600 }}>{assessment.model_version}</p>
          </div>
        )}
        {assessment.orbit_direction && (
          <div>
            <span className="stat-label">Orbit / Area</span>
            <p style={{ fontWeight: 600 }}>
              {assessment.orbit_direction} {assessment.area_id ? `(${assessment.area_id})` : ''}
            </p>
          </div>
        )}
      </div>

      {assessment.copernicus_credit && (
        <div
          style={{
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
            background: 'var(--bg-subtle)',
            padding: '0.5rem 0.75rem',
            marginBottom: '1.25rem',
          }}
        >
          <strong>Data Attribution:</strong> {assessment.copernicus_credit}
        </div>
      )}

      {isCompleted && summary && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>
            Results
          </h4>

          <div
            style={{
              padding: '0.65rem 0.85rem',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-color)',
              fontSize: '0.85rem',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span>
              <strong>Usable data:</strong>{' '}
              {summary.usable_data_percent !== undefined
                ? `${summary.usable_data_percent.toFixed(2)}%`
                : 'Not available'}
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              No-data pixels are never counted as dry land.
            </span>
          </div>

          <div className="grid-cols-3" style={{ marginBottom: '1rem' }}>
            <div className="stat-box">
              <span className="stat-label">Water outside usual water bodies</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                {formatArea(summary.inundated_water_area_m2 ?? summary.hazard_area_m2)}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Permanent water bodies (JRC GSW)</span>
              <span className="stat-value">
                {formatArea(summary.permanent_water_area_m2)}
              </span>
            </div>

            <div className="stat-box">
              <span className="stat-label">Total detected water</span>
              <span className="stat-value">
                {formatArea(summary.all_water_area_m2)}
              </span>
            </div>
          </div>

          {summary.permanent_water_attribution && (
            <div
              style={{
                fontSize: '0.82rem',
                color: 'var(--text-muted)',
                background: 'var(--bg-subtle)',
                padding: '0.5rem 0.75rem',
                marginBottom: '1rem',
              }}
            >
              <strong>Permanent Water Layer:</strong> {summary.permanent_water_attribution}.{' '}
              {summary.permanent_water_note}
            </div>
          )}
        </div>
      )}

      {isCompleted && (
        <div>
          <h4 style={{ fontSize: '0.95rem', marginBottom: '0.6rem', color: 'var(--text-secondary)' }}>
            Downloads
          </h4>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <a
              href={getOverlayImageUrl(assessment.assessment_id)}
              download={`${assessment.hazard_type}_${assessment.assessment_id}_overlay.png`}
              className="btn btn-secondary btn-sm"
              target="_blank"
              rel="noreferrer"
            >
              Overlay PNG
            </a>
            {assessment.is_georeferenced && (
              <a
                href={getMaskGeoJsonUrl(assessment.assessment_id)}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.geojson`}
                className="btn btn-secondary btn-sm"
                target="_blank"
                rel="noreferrer"
              >
                Mask GeoJSON
              </a>
            )}
          </div>
          <details style={{ fontSize: '0.86rem' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Advanced downloads (GeoTIFF rasters)
            </summary>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <a
                href={getFileDownloadUrl(assessment.assessment_id, 'mask')}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.tif`}
                className="btn btn-secondary btn-sm"
              >
                Mask GeoTIFF
              </a>
              <a
                href={getFileDownloadUrl(assessment.assessment_id, 'probability')}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_probability.tif`}
                className="btn btn-secondary btn-sm"
              >
                Probability GeoTIFF
              </a>
            </div>
          </details>
        </div>
      )}
    </div>
  );
};
