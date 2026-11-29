import React from 'react';
import { Link } from 'react-router';
import type { Assessment } from '../types/api';
import { MockBadge } from './MockBadge';
import {
  getFileDownloadUrl,
  getMaskGeoJsonUrl,
  getOverlayImageUrl,
} from '../lib/api';

interface AssessmentResultViewProps {
  assessment: Assessment;
  showExposureLink?: boolean;
}

export const AssessmentResultView: React.FC<AssessmentResultViewProps> = ({
  assessment,
  showExposureLink = true,
}) => {
  const summary = assessment.summary;
  const isCompleted = assessment.status === 'completed';
  const isFailed = assessment.status === 'failed';

  return (
    <div className="card" style={{ marginTop: '1.5rem' }}>
      {/* Header with Title and Badges */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '1rem',
          marginBottom: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: '1.35rem', textTransform: 'capitalize' }}>
              {assessment.hazard_type} Assessment Result
            </h3>
            {assessment.is_mock && <MockBadge />}
            {!assessment.is_georeferenced && (
              <span className="badge-nodata" title="Raster lacks CRS / spatial georeferencing">
                Non-Georeferenced
              </span>
            )}
            <span
              className={`status-badge ${
                isCompleted ? 'connected' : isFailed ? 'unreachable' : 'loading'
              }`}
            >
              <span className="status-dot" />
              {assessment.status.toUpperCase()}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            ID: <code style={{ color: 'var(--text-secondary)' }}>{assessment.assessment_id}</code>
          </p>
        </div>

        {isCompleted && assessment.is_georeferenced && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link
              to={`/map?assessment=${assessment.assessment_id}`}
              className="btn btn-secondary btn-sm"
            >
              🗺️ View on Map
            </Link>
            {showExposureLink && (
              <Link
                to={`/exposure?assessment_id=${assessment.assessment_id}`}
                className="btn btn-primary btn-sm"
              >
                📊 Run Exposure Analysis
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Non-Georeferenced Warning Banner */}
      {!assessment.is_georeferenced && (
        <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
          <div>
            <strong>Notice: Non-Georeferenced Input</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
              This input (e.g. Landslide4Sense HDF5 patch) does not include a coordinate reference
              system (CRS). Spatial overlays and exposure overlap calculations are disabled.
              Pixel predictions and preview downloads remain available below.
            </p>
          </div>
        </div>
      )}

      {/* Failure Error Alert */}
      {isFailed && assessment.error && (
        <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
          <div>
            <strong>Assessment Failed [{assessment.error.code}]</strong>
            <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>{assessment.error.message}</p>
          </div>
        </div>
      )}

      {/* Metadata Attributes Grid */}
      <div
        className="grid-cols-2"
        style={{
          background: 'rgba(15, 23, 42, 0.4)',
          padding: '1rem',
          borderRadius: 'var(--radius)',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <span className="stat-label">Source Name</span>
          <p style={{ fontWeight: 600 }}>{assessment.source_name || 'Not provided'}</p>
        </div>
        <div>
          <span className="stat-label">Model Version</span>
          <p style={{ fontWeight: 600 }}>{assessment.model_version || 'Not provided'}</p>
        </div>
        <div>
          <span className="stat-label">Acquisition Time</span>
          <p style={{ fontWeight: 600 }}>
            {assessment.acquisition_time
              ? new Date(assessment.acquisition_time).toLocaleString()
              : 'Not provided'}
          </p>
        </div>
        <div>
          <span className="stat-label">Processing Duration</span>
          <p style={{ fontWeight: 600 }}>
            {assessment.processing_duration_ms !== null && assessment.processing_duration_ms !== undefined
              ? `${assessment.processing_duration_ms.toLocaleString()} ms`
              : 'Not provided'}
          </p>
        </div>
      </div>

      {/* Statistical Summary Metrics */}
      {isCompleted && summary && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>
            Detection Statistics
          </h4>
          <div className="grid-cols-3">
            <div className="stat-box">
              <span className="stat-label">Hazard Fraction</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                {(summary.hazard_fraction * 100).toFixed(2)}%
              </span>
              <span className="form-hint">of valid raster pixels</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Hazard Area</span>
              <span className="stat-value">
                {summary.hazard_area_m2 !== null
                  ? summary.hazard_area_m2 > 1_000_000
                    ? `${(summary.hazard_area_m2 / 1_000_000).toFixed(2)} km²`
                    : `${Math.round(summary.hazard_area_m2).toLocaleString()} m²`
                  : 'N/A'}
              </span>
              <span className="form-hint">UTM metric projected area</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Hazard / Valid Pixels</span>
              <span className="stat-value" style={{ fontSize: '1.25rem' }}>
                {summary.hazard_pixel_count.toLocaleString()} / {summary.valid_pixel_count.toLocaleString()}
              </span>
              <span className="form-hint">Threshold: {summary.threshold}</span>
            </div>
          </div>
        </div>
      )}

      {/* Overlay Image Preview */}
      {isCompleted && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
            Hazard Mask Visual Preview
          </h4>
          <div className="preview-box">
            <img
              src={getOverlayImageUrl(assessment.assessment_id)}
              alt={`${assessment.hazard_type} overlay mask preview`}
              loading="lazy"
            />
          </div>
        </div>
      )}

      {/* Download Links Toolbar */}
      {isCompleted && (
        <div>
          <h4 style={{ fontSize: '0.95rem', marginBottom: '0.6rem', color: 'var(--text-secondary)' }}>
            Asset Downloads
          </h4>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <a
              href={getOverlayImageUrl(assessment.assessment_id)}
              download={`${assessment.hazard_type}_${assessment.assessment_id}_overlay.png`}
              className="btn btn-secondary btn-sm"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Overlay PNG
            </a>
            {assessment.is_georeferenced && (
              <a
                href={getMaskGeoJsonUrl(assessment.assessment_id)}
                download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.geojson`}
                className="btn btn-secondary btn-sm"
                target="_blank"
                rel="noreferrer"
              >
                ⬇ Mask GeoJSON
              </a>
            )}
            <a
              href={getFileDownloadUrl(assessment.assessment_id, 'mask')}
              download={`${assessment.hazard_type}_${assessment.assessment_id}_mask.tif`}
              className="btn btn-secondary btn-sm"
            >
              ⬇ Mask GeoTIFF
            </a>
            <a
              href={getFileDownloadUrl(assessment.assessment_id, 'probability')}
              download={`${assessment.hazard_type}_${assessment.assessment_id}_probability.tif`}
              className="btn btn-secondary btn-sm"
            >
              ⬇ Probability GeoTIFF
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
