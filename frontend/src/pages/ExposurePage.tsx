import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  computeAssessmentExposure,
  fetchAssessmentExposure,
  fetchAssessments,
  fetchLayers,
  parseApiError,
  uploadLayer,
} from '../lib/api';
import type {
  ApiError,
  Assessment,
  ExposureReport,
  LayerSummary,
  LayerType,
} from '../types/api';

const ALL_LAYERS: LayerType[] = [
  'roads',
  'buildings',
  'settlements',
  'admin_boundaries',
  'infrastructure',
];

export const ExposurePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAssessmentId = searchParams.get('assessment_id') || '';

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState(initialAssessmentId);
  const [selectedLayers, setSelectedLayers] = useState<LayerType[]>(ALL_LAYERS);
  const [exposureReport, setExposureReport] = useState<ExposureReport | null>(null);
  const [layersSummary, setLayersSummary] = useState<LayerSummary[]>([]);
  const [isLoadingAssessments, setIsLoadingAssessments] = useState(true);
  const [isComputing, setIsComputing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  // Layer upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadLayerType, setUploadLayerType] = useState<LayerType>('buildings');
  const [uploadSource, setUploadSource] = useState('© OpenStreetMap contributors');
  const [isUploadingLayer, setIsUploadingLayer] = useState(false);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<ApiError | null>(null);

  // Load completed georeferenced assessments and layer summaries on mount
  useEffect(() => {
    let ignore = false;
    async function loadInitialData() {
      try {
        const [assessData, summaries] = await Promise.all([
          fetchAssessments({ status: 'completed', limit: 100 }),
          fetchLayers().catch(() => []),
        ]);
        if (!ignore) {
          const georefOnes = assessData.items.filter((item) => item.is_georeferenced);
          setAssessments(georefOnes);
          setLayersSummary(summaries);
          if (initialAssessmentId && georefOnes.some((a) => a.assessment_id === initialAssessmentId)) {
            setSelectedAssessmentId(initialAssessmentId);
          } else if (georefOnes.length > 0) {
            setSelectedAssessmentId((prev) => prev || georefOnes[0].assessment_id);
          }
          setIsLoadingAssessments(false);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
          setIsLoadingAssessments(false);
        }
      }
    }
    loadInitialData();
    return () => {
      ignore = true;
    };
  }, [initialAssessmentId]);

  // When selected assessment changes, load existing report if available
  useEffect(() => {
    if (!selectedAssessmentId) {
      return;
    }

    setSearchParams({ assessment_id: selectedAssessmentId });
    let ignore = false;

    async function loadReport() {
      try {
        const report = await fetchAssessmentExposure(selectedAssessmentId);
        if (!ignore) {
          setExposureReport(report);
        }
      } catch {
        if (!ignore) {
          setExposureReport(null);
        }
      }
    }
    loadReport();
    return () => {
      ignore = true;
    };
  }, [selectedAssessmentId, setSearchParams]);

  const toggleLayer = (layer: LayerType) => {
    if (selectedLayers.includes(layer)) {
      setSelectedLayers(selectedLayers.filter((l) => l !== layer));
    } else {
      setSelectedLayers([...selectedLayers, layer]);
    }
  };

  const handleRunExposure = async () => {
    if (!selectedAssessmentId) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'Please choose a completed georeferenced assessment.',
      });
      return;
    }

    if (selectedLayers.length === 0) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'Please select at least one layer to evaluate.',
      });
      return;
    }

    setError(null);
    setIsComputing(true);
    try {
      const report = await computeAssessmentExposure(selectedAssessmentId, selectedLayers);
      setExposureReport(report);
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsComputing(false);
    }
  };

  const handleUploadLayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError({
        code: 'VALIDATION_ERROR',
        message: 'Please select a GeoJSON file to upload.',
      });
      return;
    }

    setUploadError(null);
    setUploadSuccessMessage(null);
    setIsUploadingLayer(true);

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('layer_type', uploadLayerType);
    formData.append('source', uploadSource.trim() || '© OpenStreetMap contributors');

    try {
      const result = await uploadLayer(formData);
      setUploadSuccessMessage(result.message);
      setUploadFile(null);
      const summaries = await fetchLayers().catch(() => []);
      setLayersSummary(summaries);
    } catch (err: unknown) {
      setUploadError(parseApiError(err));
    } finally {
      setIsUploadingLayer(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700 }}>Exposure Assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
          Evaluate spatial overlap between detected hazard inundation/landslide zones and community assets.
        </p>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Analysis Configuration Card */}
      <div className="card">
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '1rem' }}>
          1. Select Assessment & Layers
        </h2>

        {isLoadingAssessments ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading completed assessments...</p>
        ) : assessments.length === 0 ? (
          <div className="alert alert-warning">
            No completed georeferenced assessments found. Run a flood assessment or a georeferenced
            landslide assessment first before calculating exposure.
          </div>
        ) : (
          <div>
            <div className="form-group">
              <label className="form-label" htmlFor="assessment-select">
                Target Assessment *
              </label>
              <select
                id="assessment-select"
                className="form-select"
                value={selectedAssessmentId}
                onChange={(e) => setSelectedAssessmentId(e.target.value)}
                disabled={isComputing}
              >
                {assessments.map((a) => (
                  <option key={a.assessment_id} value={a.assessment_id}>
                    [{a.hazard_type.toUpperCase()}] {a.source_name} ({new Date(a.created_at).toLocaleDateString()}) - {a.assessment_id}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label className="form-label">Select Geographical Layers to Evaluate</label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.75rem',
                  marginTop: '0.25rem',
                }}
              >
                {ALL_LAYERS.map((lyr) => (
                  <label
                    key={lyr}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      background: 'var(--bg-primary)',
                      padding: '0.6rem 0.85rem',
                      borderRadius: 'var(--radius)',
                      cursor: 'pointer',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.9rem',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedLayers.includes(lyr)}
                      onChange={() => toggleLayer(lyr)}
                      disabled={isComputing}
                    />
                    <span style={{ textTransform: 'capitalize' }}>{lyr.replace('_', ' ')}</span>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRunExposure}
                disabled={isComputing || !selectedAssessmentId || selectedLayers.length === 0}
              >
                {isComputing ? 'Calculating Spatial Intersections...' : '▶ Calculate Exposure'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedLayers(ALL_LAYERS)}
                disabled={isComputing}
              >
                Select All
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Exposure Analysis Results */}
      {exposureReport && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600 }}>
              2. Exposure Assessment Report
            </h2>
            <a
              href={`http://127.0.0.1:8000/api/assessments/${selectedAssessmentId}/exposure.geojson`}
              download={`exposure_${selectedAssessmentId}.geojson`}
              className="btn btn-secondary btn-sm"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Download Exposed GeoJSON
            </a>
          </div>

          {/* Mandatory Standard Disclaimer */}
          <div className="alert alert-info" style={{ marginBottom: '1.25rem' }}>
            <div>
              <strong>Official Disclaimer</strong>
              <p style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
                {exposureReport.disclaimer}
              </p>
            </div>
          </div>

          {/* Layer Summary Cards */}
          <h3 style={{ fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            Layer Status Summaries
          </h3>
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
                    <span className="badge-nodata" title="No features loaded inside satellite footprint">
                      NO DATA
                    </span>
                  ) : (
                    <span className="badge-info">ANALYSED</span>
                  )}
                </div>

                {layer.data_status === 'no_data' ? (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                    No reference features loaded inside footprint.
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
          <h3 style={{ fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
            Exposed Features List ({exposureReport.features.length})
          </h3>
          {exposureReport.features.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
              No reference features in analysed layers overlap with the hazard mask.
            </p>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Layer</th>
                    <th>Feature Name</th>
                    <th>Geometry</th>
                    <th>Overlap Value</th>
                    <th>Exposure %</th>
                    <th>Footprint Coverage %</th>
                  </tr>
                </thead>
                <tbody>
                  {exposureReport.features.map((feat, idx) => (
                    <tr key={feat.feature_id || idx}>
                      <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                        {feat.layer_type.replace('_', ' ')}
                      </td>
                      <td>{feat.name || 'Unnamed Feature'}</td>
                      <td><code>{feat.geometry_type}</code></td>
                      <td>
                        {feat.measure === 'area_m2' && `${Math.round(feat.exposed_value).toLocaleString()} / ${Math.round(feat.total_value).toLocaleString()} m²`}
                        {feat.measure === 'length_m' && `${Math.round(feat.exposed_value).toLocaleString()} / ${Math.round(feat.total_value).toLocaleString()} m`}
                        {feat.measure === 'point' && 'Point Location'}
                      </td>
                      <td>
                        <strong style={{ color: feat.exposure_percent > 50 ? '#f87171' : 'var(--warning-text)' }}>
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
      )}

      {/* Reference Layer Upload Section */}
      <div className="card" style={{ marginTop: '2rem' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.5rem' }}>
          3. Manage Reference Geographical Layers
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
          Upload GeoJSON FeatureCollections in EPSG:4326 to populate or update reference layers
          (roads, buildings, settlements, admin boundaries, or infrastructure).
        </p>

        {/* Existing Loaded Layers Table */}
        {layersSummary.length > 0 && (
          <div style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
              Current Database Layer Counts
            </h4>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              {layersSummary.map((l) => (
                <div key={l.layer_type} className="stat-box" style={{ flex: '1 1 180px', padding: '0.75rem' }}>
                  <span className="stat-label">{l.layer_type.replace('_', ' ')}</span>
                  <span className="stat-value" style={{ fontSize: '1.2rem' }}>
                    {l.feature_count.toLocaleString()}
                  </span>
                  <span className="form-hint">
                    {l.sources.length > 0 ? l.sources.join(', ') : 'No data loaded'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <ErrorAlert error={uploadError} onDismiss={() => setUploadError(null)} />

        {uploadSuccessMessage && (
          <div className="alert alert-success">
            {uploadSuccessMessage}
          </div>
        )}

        <form onSubmit={handleUploadLayerSubmit}>
          <div className="grid-cols-2">
            <div className="form-group">
              <label className="form-label" htmlFor="upload-layer-type">
                Target Layer Type *
              </label>
              <select
                id="upload-layer-type"
                className="form-select"
                value={uploadLayerType}
                onChange={(e) => setUploadLayerType(e.target.value as LayerType)}
                disabled={isUploadingLayer}
              >
                {ALL_LAYERS.map((lyr) => (
                  <option key={lyr} value={lyr}>
                    {lyr.replace('_', ' ').toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="upload-source">
                Provenance / Source Attribution *
              </label>
              <input
                id="upload-source"
                className="form-input"
                type="text"
                value={uploadSource}
                onChange={(e) => setUploadSource(e.target.value)}
                disabled={isUploadingLayer}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="layer-file-input">
              GeoJSON File (.geojson, .json in EPSG:4326) *
            </label>
            <input
              id="layer-file-input"
              className="form-input"
              type="file"
              accept=".geojson,.json"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setUploadFile(e.target.files[0]);
                }
              }}
              disabled={isUploadingLayer}
            />
            <span className="form-hint">
              Must be valid GeoJSON FeatureCollection. Coordinates must strictly fall in [-180, 180], [-90, 90].
            </span>
          </div>

          <button
            type="submit"
            className="btn btn-secondary"
            disabled={isUploadingLayer || !uploadFile}
          >
            {isUploadingLayer ? 'Importing Layer...' : 'Upload & Import GeoJSON'}
          </button>
        </form>
      </div>
    </div>
  );
};
