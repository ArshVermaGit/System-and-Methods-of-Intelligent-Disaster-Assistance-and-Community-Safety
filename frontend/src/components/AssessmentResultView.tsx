import React, { useState } from 'react';
import { Link } from 'react-router';
import type { Assessment } from '../types/api';
import {
  getFileDownloadUrl,
  getMaskGeoJsonUrl,
  getOverlayImageUrl,
  getTeamKey,
  publishAssessment,
  withdrawAssessment,
} from '../lib/api';

interface AssessmentResultViewProps {
  assessment: Assessment;
  showExposureLink?: boolean;
  onStatusUpdated?: (updated: Assessment) => void;
}

export const AssessmentResultView: React.FC<AssessmentResultViewProps> = ({
  assessment,
  showExposureLink = true,
  onStatusUpdated,
}) => {
  const [updatedAssessment, setUpdatedAssessment] = useState<Assessment | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const current =
    updatedAssessment && updatedAssessment.assessment_id === assessment.assessment_id
      ? updatedAssessment
      : assessment;
  const summary = current.summary;
  const isCompleted = current.status === 'completed';
  const isFailed = current.status === 'failed';
  const hasTeamKey = Boolean(getTeamKey());

  const handlePublish = async () => {
    setIsUpdatingStatus(true);
    try {
      const updated = await publishAssessment(current.assessment_id, { reviewer: 'team_member' });
      setUpdatedAssessment(updated);
      onStatusUpdated?.(updated);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleWithdraw = async () => {
    setIsUpdatingStatus(true);
    try {
      const updated = await withdrawAssessment(current.assessment_id, {
        reviewer: 'team_member',
        reason: 'Withdrawn after team review',
      });
      setUpdatedAssessment(updated);
      onStatusUpdated?.(updated);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const pubStatus = current.publication_status || 'pending_review';
  const pubBadgeClass =
    pubStatus === 'published'
      ? 'connected'
      : pubStatus === 'withdrawn'
      ? 'unreachable'
      : 'loading';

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
              {current.hazard_type} assessment result
            </h3>
            {!current.is_georeferenced && (
              <span className="badge-nodata" title="Raster lacks CRS / spatial georeferencing">
                Non-georeferenced
              </span>
            )}
            <span
              className={`status-badge ${
                isCompleted ? 'connected' : isFailed ? 'unreachable' : 'loading'
              }`}
            >
              {current.status}
            </span>
            <span className={`status-badge ${pubBadgeClass}`} title="Publication review status">
              {pubStatus === 'pending_review'
                ? 'Pending Review'
                : pubStatus === 'published'
                ? 'Published'
                : 'Withdrawn'}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            ID: <code style={{ color: 'var(--text-secondary)' }}>{current.assessment_id}</code>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {hasTeamKey && isCompleted && pubStatus !== 'published' && (
            <button
              type="button"
              onClick={handlePublish}
              disabled={isUpdatingStatus}
              className="btn btn-primary btn-sm"
            >
              {isUpdatingStatus ? 'Updating...' : 'Publish Assessment'}
            </button>
          )}
          {hasTeamKey && pubStatus === 'published' && (
            <button
              type="button"
              onClick={handleWithdraw}
              disabled={isUpdatingStatus}
              className="btn btn-secondary btn-sm"
            >
              {isUpdatingStatus ? 'Updating...' : 'Withdraw'}
            </button>
          )}
          {isCompleted && current.is_georeferenced && (
            <>
              <Link
                to={`/map?assessment=${current.assessment_id}`}
                className="btn btn-secondary btn-sm"
              >
                View on map
              </Link>
              {showExposureLink && (
                <Link
                  to={`/exposure?assessment_id=${current.assessment_id}`}
                  className="btn btn-primary btn-sm"
                >
                  Run exposure analysis
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {/* Non-Georeferenced Warning Banner */}
      {!assessment.is_georeferenced && (
        <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
          <div>
            <strong>Note: Non-georeferenced input</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
              This input does not include a coordinate reference system (CRS). Spatial overlays and exposure overlap calculations are disabled. Pixel predictions and preview downloads remain available below.
            </p>
          </div>
        </div>
      )}

      {/* Failure Error Alert */}
      {isFailed && assessment.error && (
        <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
          <div>
            <strong>Assessment failed</strong>
            <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>{assessment.error.message}</p>
          </div>
        </div>
      )}

      {/* Metadata Attributes Grid */}
      <div
        className="grid-cols-2"
        style={{
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border-color)',
          padding: '1rem',
          borderRadius: 'var(--radius)',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <span className="stat-label">Source name</span>
          <p style={{ fontWeight: 600 }}>{current.source_name || 'Not provided'}</p>
        </div>
        <div>
          <span className="stat-label">Model version</span>
          <p style={{ fontWeight: 600 }}>{current.model_version || 'Not provided'}</p>
        </div>
        <div>
          <span className="stat-label">Acquisition time</span>
          <p style={{ fontWeight: 600 }}>
            {current.acquisition_time
              ? new Date(current.acquisition_time).toLocaleString()
              : 'Not provided'}
          </p>
        </div>
        <div>
          <span className="stat-label">Processing duration</span>
          <p style={{ fontWeight: 600 }}>
            {current.processing_duration_ms !== null && current.processing_duration_ms !== undefined
              ? `${current.processing_duration_ms.toLocaleString()} ms`
              : 'Not provided'}
          </p>
        </div>
        {current.product_id && (
          <div>
            <span className="stat-label">Sentinel-1 Product ID</span>
            <p style={{ fontWeight: 600, fontSize: '0.82rem', wordBreak: 'break-all' }}>
              {current.product_id}
            </p>
          </div>
        )}
        {current.orbit_direction && (
          <div>
            <span className="stat-label">Orbit / Area</span>
            <p style={{ fontWeight: 600 }}>
              {current.orbit_direction} {current.area_id ? `(${current.area_id})` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Copernicus Sentinel Credit Notice */}
      {current.copernicus_credit && (
        <div
          style={{
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
            background: 'var(--bg-subtle)',
            padding: '0.5rem 0.75rem',
            borderRadius: 'var(--radius)',
            borderLeft: '3px solid var(--accent-primary)',
            marginBottom: '1.25rem',
          }}
        >
          <strong>Data Attribution:</strong> {current.copernicus_credit}
        </div>
      )}

      {/* Statistical Summary Metrics */}
      {isCompleted && summary && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-secondary)' }}>
            Results
          </h4>

          {/* Usable Data Banner */}
          <div
            style={{
              padding: '0.65rem 0.85rem',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius)',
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
                : '100%'}
              {' '}({summary.valid_pixel_count.toLocaleString()} valid /{' '}
              {(summary.total_pixel_count || summary.valid_pixel_count).toLocaleString()} total pixels)
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              No-data pixels (value 255) are strictly never counted as dry land.
            </span>
          </div>

          {assessment.hazard_type === 'flood' ? (
            <>
              <div className="grid-cols-3" style={{ marginBottom: '1rem' }}>
                <div className="stat-box">
                  <span className="stat-label">Water outside usual water bodies</span>
                  <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                    {summary.inundated_water_area_m2 !== null && summary.inundated_water_area_m2 !== undefined
                      ? summary.inundated_water_area_m2 > 1_000_000
                        ? `${(summary.inundated_water_area_m2 / 1_000_000).toFixed(2)} km²`
                        : `${Math.round(summary.inundated_water_area_m2).toLocaleString()} m²`
                      : summary.hazard_area_m2 !== null
                      ? summary.hazard_area_m2 > 1_000_000
                        ? `${(summary.hazard_area_m2 / 1_000_000).toFixed(2)} km²`
                        : `${Math.round(summary.hazard_area_m2).toLocaleString()} m²`
                      : 'N/A'}
                  </span>
                  <span className="form-hint" style={{ marginTop: '0.25rem' }}>
                    Potential inundation area
                  </span>
                </div>

                <div className="stat-box">
                  <span className="stat-label">Permanent water bodies (JRC GSW)</span>
                  <span className="stat-value" style={{ color: '#00a8cc' }}>
                    {summary.permanent_water_area_m2 !== null && summary.permanent_water_area_m2 !== undefined
                      ? summary.permanent_water_area_m2 > 1_000_000
                        ? `${(summary.permanent_water_area_m2 / 1_000_000).toFixed(2)} km²`
                        : `${Math.round(summary.permanent_water_area_m2).toLocaleString()} m²`
                      : '0 m²'}
                  </span>
                  <span className="form-hint" style={{ marginTop: '0.25rem' }}>
                    Baseline cutoff ≥ {summary.permanent_water_threshold ?? 80}%
                  </span>
                </div>

                <div className="stat-box">
                  <span className="stat-label">Total detected water</span>
                  <span className="stat-value">
                    {summary.all_water_area_m2 !== null && summary.all_water_area_m2 !== undefined
                      ? summary.all_water_area_m2 > 1_000_000
                        ? `${(summary.all_water_area_m2 / 1_000_000).toFixed(2)} km²`
                        : `${Math.round(summary.all_water_area_m2).toLocaleString()} m²`
                      : 'N/A'}
                  </span>
                  <span className="form-hint" style={{ marginTop: '0.25rem' }}>
                    Model threshold: {summary.threshold}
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
                    borderRadius: 'var(--radius)',
                    borderLeft: '3px solid #00a8cc',
                    marginBottom: '1rem',
                  }}
                >
                  <strong>Permanent Water Layer:</strong> {summary.permanent_water_attribution}.{' '}
                  {summary.permanent_water_note ||
                    'Water outside usual water bodies represents potential surface water / inundation; newer reservoirs may not be captured in the baseline.'}
                </div>
              )}
            </>
          ) : (
            <div className="grid-cols-3">
              <div className="stat-box">
                <span className="stat-label">Area detected (% of valid pixels)</span>
                <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                  {(summary.hazard_fraction * 100).toFixed(2)}%
                </span>
              </div>
              <div className="stat-box">
                <span className="stat-label">Hazard area</span>
                <span className="stat-value">
                  {summary.hazard_area_m2 !== null
                    ? summary.hazard_area_m2 > 1_000_000
                      ? `${(summary.hazard_area_m2 / 1_000_000).toFixed(2)} km²`
                      : `${Math.round(summary.hazard_area_m2).toLocaleString()} m²`
                    : 'N/A'}
                </span>
              </div>
              <div className="stat-box">
                <span className="stat-label">Hazard / valid pixels</span>
                <span className="stat-value" style={{ fontSize: '1.25rem' }}>
                  {summary.hazard_pixel_count.toLocaleString()} / {summary.valid_pixel_count.toLocaleString()}
                </span>
                <span className="form-hint">Threshold: {summary.threshold}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Overlay Image Preview */}
      {isCompleted && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
            Hazard mask preview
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
