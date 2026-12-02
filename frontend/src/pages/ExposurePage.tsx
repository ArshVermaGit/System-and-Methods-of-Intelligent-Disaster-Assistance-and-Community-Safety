import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  API_BASE_URL,
  computeAssessmentExposure,
  fetchAssessmentExposure,
  fetchAssessments,
  fetchLayers,
  fetchMonitoredAreas,
  getTeamKey,
  parseApiError,
  syncOsmLayers,
  uploadLayer,
} from '../lib/api';
import type {
  ApiError,
  Assessment,
  ExposureReport,
  LayerSummary,
  LayerType,
  MonitoredArea,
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

  // Layer upload & OSM sync state
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [syncAreaId, setSyncAreaId] = useState('bhopal');
  const [isSyncingOsm, setIsSyncingOsm] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadLayerType, setUploadLayerType] = useState<LayerType>('buildings');
  const [uploadSource, setUploadSource] = useState('');
  const [isUploadingLayer, setIsUploadingLayer] = useState(false);
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<ApiError | null>(null);
  const hasTeamAccess = Boolean(getTeamKey());

  // Load completed georeferenced assessments, areas, and layer summaries on mount
  useEffect(() => {
    let ignore = false;
    async function loadInitialData() {
      try {
        const [assessData, summaries, areaList] = await Promise.all([
          fetchAssessments({ status: 'completed', limit: 100 }),
          fetchLayers().catch(() => []),
          fetchMonitoredAreas().catch(() => []),
        ]);
        if (!ignore) {
          const georefOnes = assessData.items.filter((item) => item.is_georeferenced);
          setAssessments(georefOnes);
          setLayersSummary(summaries);
          setAreas(areaList);
          if (areaList.length > 0) {
            setSyncAreaId(areaList[0].area_id);
          }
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

    if (!uploadSource.trim()) {
      setUploadError({
        code: 'VALIDATION_ERROR',
        message: 'Please enter a data source name.',
      });
      return;
    }

    setUploadError(null);
    setUploadSuccessMessage(null);
    setIsUploadingLayer(true);

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('layer_type', uploadLayerType);
    formData.append('source', uploadSource.trim());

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

  const handleSyncOsm = async () => {
    setUploadError(null);
    setUploadSuccessMessage(null);
    setIsSyncingOsm(true);
    try {
      const res = await syncOsmLayers(syncAreaId);
      const total = Object.values(res.imported_counts).reduce((a, b) => a + b, 0);
      setUploadSuccessMessage(
        `Synced ${total.toLocaleString()} OpenStreetMap features for ${res.area_name}` +
          (res.extract_date ? ` (Extract: ${new Date(res.extract_date).toLocaleString()})` : '') +
          (res.errors.length > 0 ? `. Warnings: ${res.errors.join('; ')}` : '.')
      );
      const summaries = await fetchLayers().catch(() => []);
      setLayersSummary(summaries);
    } catch (err: unknown) {
      setUploadError(parseApiError(err));
    } finally {
      setIsSyncingOsm(false);
    }
  };

  const formatExtractDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Potential exposure assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.9rem' }}>
          Evaluate spatial overlap between detected water outside usual water bodies and OpenStreetMap features (buildings, roads, settlements, hospitals, schools, and emergency facilities).
        </p>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Analysis Configuration Card */}
      <div className="card">
        <h2 className="card-title">Select assessment and layers</h2>

        {isLoadingAssessments ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading completed assessments...</p>
        ) : assessments.length === 0 ? (
          <div className="alert alert-warning">
            No completed georeferenced assessments found. Run a flood assessment or a georeferenced
            landslide assessment first.
          </div>
        ) : (
          <div>
            <div className="form-group">
              <label className="form-label" htmlFor="assessment-select">
                Target assessment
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
                    {a.source_name} ({a.hazard_type === 'flood' ? 'Flood' : 'Landslide'}, {new Date(a.created_at).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginTop: '0.75rem' }}>
              <label className="form-label">Reference layers to evaluate</label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.5rem',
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
                      background: 'var(--bg-subtle)',
                      padding: '0.45rem 0.65rem',
                      borderRadius: 'var(--radius)',
                      cursor: 'pointer',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.85rem',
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

            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRunExposure}
                disabled={isComputing || !selectedAssessmentId || selectedLayers.length === 0}
              >
                {isComputing ? 'Calculating...' : 'Calculate potential exposure'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedLayers(ALL_LAYERS)}
                disabled={isComputing}
              >
                Select all
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Exposure Analysis Results */}
      {exposureReport && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <div>
              <h2 className="card-title" style={{ margin: 0 }}>
                Potential exposure report
              </h2>
              {exposureReport.hazard_scope && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Scope: {exposureReport.hazard_scope}
                </p>
              )}
            </div>
            <a
              href={`${API_BASE_URL}/api/assessments/${selectedAssessmentId}/exposure.geojson`}
              download={`potential_exposure_${selectedAssessmentId}.geojson`}
              className="btn btn-secondary btn-sm"
              target="_blank"
              rel="noreferrer"
            >
              Download potential exposure GeoJSON
            </a>
          </div>

          {/* Server disclaimer & OSM completeness / ODbL notice */}
          <div className="alert alert-info" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
            <div>
              <strong>Potential exposure disclaimer:</strong> {exposureReport.disclaimer}
              <div style={{ marginTop: '0.35rem', color: 'var(--text-secondary)' }}>
                {exposureReport.completeness_note ||
                  'OpenStreetMap is crowd-sourced and may be incomplete, particularly for rural buildings, unmapped roads, and smaller facilities.'}
              </div>
              <div style={{ marginTop: '0.25rem', fontSize: '0.8rem' }}>
                Attribution:{' '}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  © OpenStreetMap contributors
                </a>{' '}
                (
                <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">
                  ODbL 1.0
                </a>
                )
              </div>
            </div>
          </div>

          {/* Facility breakdown badges if present */}
          {exposureReport.facility_counts && Object.keys(exposureReport.facility_counts).length > 0 && (
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {Object.entries(exposureReport.facility_counts).map(([cat, cnt]) => (
                <span key={cat} className="badge-nodata" style={{ textTransform: 'capitalize' }}>
                  {cat}: {cnt} potentially exposed
                </span>
              ))}
            </div>
          )}

          {/* Layer Summary Cards */}
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
            Layer status summaries
          </h3>
          <div className="grid-cols-3" style={{ marginBottom: '1.25rem' }}>
            {exposureReport.layers.map((layer) => (
              <div
                key={layer.layer_type}
                className="stat-box"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="stat-label">
                    {layer.layer_type.replace('_', ' ')}
                  </span>
                  {layer.data_status === 'no_data' ? (
                    <span className="badge-nodata" title="No reference data loaded inside footprint">
                      NO DATA
                    </span>
                  ) : (
                    <span className="badge-info">ANALYSED</span>
                  )}
                </div>

                {layer.data_status === 'no_data' ? (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                    No data — no reference features loaded inside footprint.
                  </p>
                ) : (
                  <div style={{ marginTop: '0.35rem', fontSize: '0.85rem' }}>
                    <div>
                      <strong>{layer.features_exposed}</strong> of {layer.features_tested} potentially exposed
                    </div>
                    {layer.exposed_area_m2 > 0 && (
                      <div style={{ marginTop: '0.15rem', color: 'var(--text-secondary)' }}>
                        Potentially exposed area: {Math.round(layer.exposed_area_m2).toLocaleString()} m²
                      </div>
                    )}
                    {layer.exposed_length_m > 0 && (
                      <div style={{ marginTop: '0.15rem', color: 'var(--text-secondary)' }}>
                        Potentially exposed length: {Math.round(layer.exposed_length_m).toLocaleString()} m
                      </div>
                    )}
                    {layer.extract_date && (
                      <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Extract date: {formatExtractDate(layer.extract_date)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Potentially Exposed Features Table */}
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
            Potentially exposed features ({exposureReport.features.length})
          </h3>
          {exposureReport.features.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '0.75rem 0' }}>
              No reference features in analysed layers overlap with detected water outside usual water bodies.
            </p>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Layer</th>
                    <th>Feature name</th>
                    <th>Category</th>
                    <th>Geometry</th>
                    <th>Potential overlap</th>
                    <th>Potential exposure %</th>
                    <th>Footprint coverage %</th>
                  </tr>
                </thead>
                <tbody>
                  {exposureReport.features.map((feat, idx) => (
                    <tr key={feat.feature_id || idx}>
                      <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                        {feat.layer_type.replace('_', ' ')}
                      </td>
                      <td>{feat.name || 'Unnamed feature'}</td>
                      <td style={{ textTransform: 'capitalize', color: 'var(--text-secondary)' }}>
                        {feat.facility_category || '—'}
                      </td>
                      <td><code>{feat.geometry_type}</code></td>
                      <td>
                        {feat.measure === 'area_m2' && `${Math.round(feat.exposed_value).toLocaleString()} / ${Math.round(feat.total_value).toLocaleString()} m²`}
                        {feat.measure === 'length_m' && `${Math.round(feat.exposed_value).toLocaleString()} / ${Math.round(feat.total_value).toLocaleString()} m`}
                        {feat.measure === 'point' && 'Point location'}
                      </td>
                      <td>
                        <strong>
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

      {/* Reference Layer Provenance & Team Sync/Upload Section */}
      <div className="card">
        <h2 className="card-title">
          Reference map data (OpenStreetMap)
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1rem' }}>
          Data © OpenStreetMap contributors (ODbL 1.0). OpenStreetMap may be incomplete.
        </p>

        {/* Existing Loaded Layers Table */}
        {layersSummary.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Database layer counts & extract dates
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {layersSummary.map((l) => (
                <div key={l.layer_type} className="stat-box" style={{ flex: '1 1 170px', padding: '0.65rem' }}>
                  <div className="stat-label">{l.layer_type.replace('_', ' ')}</div>
                  <div className="stat-value" style={{ fontSize: '1.1rem' }}>
                    {l.feature_count > 0 ? l.feature_count.toLocaleString() : 'No data'}
                  </div>
                  <div className="stat-sub">
                    {l.sources.length > 0 ? l.sources.join(', ') : 'No data'}
                  </div>
                  {l.extract_date && (
                    <div className="stat-sub" style={{ fontSize: '0.72rem' }}>
                      Extract: {formatExtractDate(l.extract_date)}
                    </div>
                  )}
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

        {hasTeamAccess && (
          <div
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius)',
              padding: '0.85rem',
              marginBottom: '1.25rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <div>
              <strong>Sync real OpenStreetMap extract (Team-only)</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Fetch buildings, roads, settlements, hospitals, schools, and emergency facilities from Overpass API.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                className="form-select"
                value={syncAreaId}
                onChange={(e) => setSyncAreaId(e.target.value)}
                disabled={isSyncingOsm}
                aria-label="OSM sync monitoring area"
              >
                {areas.length === 0 ? (
                  <option value="bhopal">Bhopal, Madhya Pradesh</option>
                ) : (
                  areas.map((a) => (
                    <option key={a.area_id} value={a.area_id}>
                      {a.name}, {a.state}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSyncOsm}
                disabled={isSyncingOsm}
              >
                {isSyncingOsm ? 'Syncing OSM...' : 'Sync OSM Extract'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleUploadLayerSubmit}>
          <div className="grid-cols-2">
            <div className="form-group">
              <label className="form-label" htmlFor="upload-layer-type">
                Target layer type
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
                    {lyr.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="upload-source">
                Data source
              </label>
              <input
                id="upload-source"
                className="form-input"
                type="text"
                placeholder="e.g. © OpenStreetMap contributors (ODbL 1.0)"
                value={uploadSource}
                onChange={(e) => setUploadSource(e.target.value)}
                disabled={isUploadingLayer}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="layer-file-input">
              GeoJSON file (.geojson, .json in EPSG:4326)
            </label>
            <input
              id="layer-file-input"
              className="form-file-input"
              type="file"
              accept=".geojson,.json"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setUploadFile(e.target.files[0]);
                }
              }}
              disabled={isUploadingLayer}
            />
          </div>

          <button
            type="submit"
            className="btn btn-secondary"
            disabled={isUploadingLayer || !uploadFile}
          >
            {isUploadingLayer ? 'Importing...' : 'Upload and import GeoJSON'}
          </button>
        </form>
      </div>
    </div>
  );
};
