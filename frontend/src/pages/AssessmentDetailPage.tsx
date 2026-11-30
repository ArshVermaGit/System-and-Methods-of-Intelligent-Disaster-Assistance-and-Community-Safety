import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  computeAssessmentExposure,
  fetchAssessment,
  fetchAssessmentExposure,
  parseApiError,
} from '../lib/api';
import type { ApiError, Assessment, ExposureReport } from '../types/api';

export const AssessmentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [exposureReport, setExposureReport] = useState<ExposureReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isComputingExposure, setIsComputingExposure] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!id) return;
    let ignore = false;
    async function loadData() {
      try {
        const data = await fetchAssessment(id!);
        let exp: ExposureReport | null = null;
        if (data.status === 'completed' && data.is_georeferenced) {
          try {
            exp = await fetchAssessmentExposure(id!);
          } catch {
            exp = null;
          }
        }
        if (!ignore) {
          setAssessment(data);
          setExposureReport(exp);
          setError(null);
          setIsLoading(false);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
          setIsLoading(false);
        }
      }
    }
    loadData();
    return () => {
      ignore = true;
    };
  }, [id]);

  const handleComputeExposure = async () => {
    if (!id) return;
    setIsComputingExposure(true);
    setError(null);
    try {
      const exp = await computeAssessmentExposure(id);
      setExposureReport(exp);
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsComputingExposure(false);
    }
  };

  if (isLoading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
        Loading assessment details...
      </div>
    );
  }

  if (error && !assessment) {
    return (
      <div>
        <div style={{ marginBottom: '1rem' }}>
          <Link to="/history" className="btn btn-secondary btn-sm">
            Back to history
          </Link>
        </div>
        <ErrorAlert error={error} />
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
        <h3>Assessment not found</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
          No assessment with ID <code>{id}</code> exists.
        </p>
        <Link to="/history" className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
          Back to history
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link to="/history" className="btn btn-secondary btn-sm">
          Back to history
        </Link>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Recorded: {new Date(assessment.created_at).toLocaleString()}
        </span>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Primary Assessment Results View */}
      <AssessmentResultView assessment={assessment} showExposureLink={false} />

      {/* Exposure Analysis Section */}
      {assessment.status === 'completed' && assessment.is_georeferenced && (
        <section className="card" style={{ marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 600 }}>
                Exposure analysis
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Evaluates potential hazard overlap across OpenStreetMap reference layers.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleComputeExposure}
              disabled={isComputingExposure}
            >
              {isComputingExposure ? 'Analyzing overlap...' : exposureReport ? 'Recompute exposure' : 'Run exposure analysis'}
            </button>
          </div>

          {/* Mandatory Disclaimer */}
          <div className="alert alert-info" style={{ marginBottom: '1.25rem' }}>
            <div>
              <strong>Note</strong>
              <p style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
                {exposureReport?.disclaimer ||
                  'Overlap with a mapped hazard area indicates potential exposure, not confirmed damage. NIRVYX does not forecast events or replace official warnings.'}
              </p>
            </div>
          </div>

          {exposureReport ? (
            <div>
              {/* Layer Summaries Cards */}
              <h4 style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                Layer summaries
              </h4>
              <div className="grid-cols-3" style={{ marginBottom: '1.5rem' }}>
                {exposureReport.layers.map((layer) => (
                  <div
                    key={layer.layer_type}
                    className="stat-box"
                    style={{
                      borderLeft: layer.data_status === 'no_data' ? '4px solid #64748b' : '4px solid var(--accent-primary)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="stat-label" style={{ fontWeight: 700 }}>
                        {layer.layer_type.replace('_', ' ')}
                      </span>
                      {layer.data_status === 'no_data' ? (
                        <span className="badge-nodata">NO DATA</span>
                      ) : (
                        <span className="badge-info">ANALYSED</span>
                      )}
                    </div>

                    {layer.data_status === 'no_data' ? (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        No features of this layer are loaded inside the raster footprint.
                      </p>
                    ) : (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
                        <div>
                          <strong>{layer.features_exposed}</strong> of {layer.features_tested} features exposed
                        </div>
                        {layer.exposed_area_m2 > 0 && (
                          <div style={{ marginTop: '0.2rem', color: 'var(--text-secondary)' }}>
                            Area: {Math.round(layer.exposed_area_m2).toLocaleString()} m²
                          </div>
                        )}
                        {layer.exposed_length_m > 0 && (
                          <div style={{ marginTop: '0.2rem', color: 'var(--text-secondary)' }}>
                            Length: {Math.round(layer.exposed_length_m).toLocaleString()} m
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Exposed Features Table */}
              <h4 style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                Exposed features ({exposureReport.features.length})
              </h4>
              {exposureReport.features.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
                  No reference features overlapped with the hazard mask.
                </p>
              ) : (
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Layer</th>
                        <th>Feature name</th>
                        <th>Type</th>
                        <th>Metric overlap</th>
                        <th>Exposure %</th>
                        <th>Footprint coverage %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exposureReport.features.map((feat, index) => (
                        <tr key={feat.feature_id || index}>
                          <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                            {feat.layer_type.replace('_', ' ')}
                          </td>
                          <td>{feat.name || 'Unnamed feature'}</td>
                          <td><code>{feat.geometry_type}</code></td>
                          <td>
                            {feat.measure === 'area_m2' && (
                              <span>{Math.round(feat.exposed_value).toLocaleString()} / {Math.round(feat.total_value).toLocaleString()} m²</span>
                            )}
                            {feat.measure === 'length_m' && (
                              <span>{Math.round(feat.exposed_value).toLocaleString()} / {Math.round(feat.total_value).toLocaleString()} m</span>
                            )}
                            {feat.measure === 'point' && <span>Point</span>}
                          </td>
                          <td>
                            <strong style={{ color: feat.exposure_percent > 50 ? 'var(--status-error-text)' : 'inherit' }}>
                              {feat.exposure_percent.toFixed(1)}%
                            </strong>
                          </td>
                          <td style={{ color: 'var(--text-muted)' }}>
                            {feat.coverage_percent.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
              Exposure analysis has not been computed for this assessment yet. Click above to analyze potential hazard overlap.
            </div>
          )}
        </section>
      )}
    </div>
  );
};
