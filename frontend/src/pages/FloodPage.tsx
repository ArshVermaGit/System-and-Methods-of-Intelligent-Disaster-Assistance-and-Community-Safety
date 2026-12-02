import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { ErrorAlert } from '../components/ErrorAlert';
import officialData from '../data/officialInfo.json';
import { fetchAssessmentExposure, fetchAssessments, fetchMonitoredAreas, parseApiError } from '../lib/api';
import { formatAge, formatIST } from '../lib/formatDate';
import type { ApiError, Assessment, ExposureReport, MonitoredArea, SafetySection } from '../types/api';

const floodSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'floods'
);

export const FloodPage: React.FC = () => {
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  const [observations, setObservations] = useState<Assessment[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [exposure, setExposure] = useState<ExposureReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    fetchMonitoredAreas()
      .then((list) => setAreas(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadPublished() {
      try {
        const res = await fetchAssessments({
          hazard_type: 'flood',
          publication_status: 'published',
          area_id: selectedAreaId || undefined,
          limit: 20,
        });
        if (ignore) return;
        const published = (res.items || []).filter(
          (item) => item.publication_status === 'published' && item.status === 'completed'
        );
        setObservations(published);
        setSelectedId((prev) =>
          published.some((item) => item.assessment_id === prev)
            ? prev
            : published[0]?.assessment_id || ''
        );
        setError(null);
        setLoading(false);
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
          setObservations([]);
          setSelectedId('');
          setLoading(false);
        }
      }
    }
    loadPublished();
    return () => {
      ignore = true;
    };
  }, [selectedAreaId]);

  const activeObservation =
    observations.find((item) => item.assessment_id === selectedId) || observations[0] || null;

  useEffect(() => {
    let ignore = false;
    if (!activeObservation?.is_georeferenced) {
      return;
    }
    fetchAssessmentExposure(activeObservation.assessment_id)
      .then((report) => {
        if (!ignore) setExposure(report);
      })
      .catch(() => {
        if (!ignore) setExposure(null);
      });
    return () => {
      ignore = true;
    };
  }, [activeObservation]);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Published flood observations</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.9rem' }}>
            Reviewed Sentinel-1 surface water detections with permanent water comparison (JRC GSW) and potential exposure. Not a flood forecast.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-select"
            value={selectedAreaId}
            onChange={(e) => {
              setLoading(true);
              setSelectedAreaId(e.target.value);
            }}
            aria-label="Filter flood observations by area"
            style={{ minWidth: '185px' }}
          >
            <option value="">All Monitored Areas</option>
            {areas.map((a) => (
              <option key={a.area_id} value={a.area_id}>
                {a.name}, {a.state}
              </option>
            ))}
          </select>

          {observations.length > 1 && (
            <select
              className="form-select"
              value={activeObservation?.assessment_id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label="Select published flood scene"
              style={{ minWidth: '220px' }}
            >
              {observations.map((obs) => (
                <option key={obs.assessment_id} value={obs.assessment_id}>
                  {obs.source_name} ({formatIST(obs.acquisition_time || obs.processing_time)})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Non-color-alone Legend */}
      <div className="card" style={{ padding: '0.85rem 1rem' }}>
        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.86rem' }}>Map legend:</strong>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-water" />
            Detected water outside usual water bodies
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-permanent" />
            Permanent water (EC JRC/Google, 1984–2021)
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-nodata" />
            No data / outside valid radar coverage (never counted as dry)
          </span>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Loading published flood observations...
        </div>
      ) : !activeObservation ? (
        <div className="card">
          <div className="alert alert-warning" style={{ marginBottom: '0.75rem' }}>
            <strong>No recent observation for this area. This does not mean the area is safe.</strong>
          </div>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Only observations reviewed and published by the monitoring team are visible here. Team operators can run or publish scenes in the{' '}
            <Link to="/admin">Team admin area</Link>.
          </p>
        </div>
      ) : (
        <div>
          {/* Overlay bounds & text summary beside result */}
          <div className="card" aria-label="Published observation spatial metadata">
            <div className="grid-cols-2" style={{ alignItems: 'start' }}>
              <div>
                <h2 className="card-title" style={{ marginBottom: '0.4rem' }}>
                  Spatial coverage & capture time
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <strong>Satellite capture (IST):</strong>{' '}
                  {formatIST(activeObservation.acquisition_time)} (
                  {formatAge(activeObservation.acquisition_time || activeObservation.processing_time)})
                  <br />
                  <strong>Overlay bounds (lat, lon):</strong>{' '}
                  {activeObservation.overlay_bounds
                    ? `[${activeObservation.overlay_bounds[0].map((v) => v.toFixed(4)).join(', ')}] to [${activeObservation.overlay_bounds[1].map((v) => v.toFixed(4)).join(', ')}]`
                    : 'Not georeferenced'}
                </p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                  <Link
                    to={`/map?assessment=${activeObservation.assessment_id}`}
                    className="btn btn-primary btn-sm"
                  >
                    Open on interactive map
                  </Link>
                  <Link
                    to={`/exposure?assessment=${activeObservation.assessment_id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Full exposure report
                  </Link>
                </div>
              </div>

              <div className="stat-box" aria-label="Potential exposure quick summary">
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                  Potential exposure summary
                </h3>
                {!exposure ? (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    No precomputed exposure report loaded yet. Open the exposure report above to view overlap metrics.
                  </p>
                ) : (
                  <ul style={{ paddingLeft: '1.1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {exposure.layers.map((layer) => (
                      <li key={layer.layer_type}>
                        <strong style={{ textTransform: 'capitalize' }}>
                          {layer.layer_type.replace('_', ' ')}:
                        </strong>{' '}
                        {layer.data_status === 'no_data'
                          ? 'No data'
                          : `${layer.features_exposed} potentially exposed (out of ${layer.features_tested} tested)`}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <AssessmentResultView assessment={activeObservation} />

          {/* Past observations */}
          {observations.length > 0 && (
            <section className="card" style={{ marginTop: '1.25rem' }}>
              <h2 className="card-title">Past published flood observations</h2>
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Scene</th>
                      <th>Captured (IST)</th>
                      <th>Usable data</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {observations.map((obs) => (
                      <tr key={obs.assessment_id}>
                        <td>{obs.source_name}</td>
                        <td>{formatIST(obs.acquisition_time || obs.processing_time)}</td>
                        <td>
                          {obs.summary?.usable_data_percent != null
                            ? `${obs.summary.usable_data_percent.toFixed(1)}%`
                            : 'N/A'}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSelectedId(obs.assessment_id)}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Flood Safety Guidance Summary */}
      {floodSafety && (
        <section className="card" style={{ marginTop: '1.25rem' }} aria-label="Flood safety guidance">
          <div className="card-title">
            <h2>Flood safety guidance</h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Link to="/safety" className="btn btn-secondary btn-sm">
                All safety guides
              </Link>
              <Link to="/helplines" className="btn btn-secondary btn-sm">
                Helplines
              </Link>
            </div>
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            <strong>{floodSafety.summary_label}</strong>{' '}
            {floodSafety.sources.map((src, idx) => (
              <React.Fragment key={src.url}>
                {idx > 0 && ' · '}
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.name}
                </a>
              </React.Fragment>
            ))}{' '}
            (last checked {floodSafety.last_checked})
          </p>
          <div className="grid-cols-2">
            {floodSafety.groups.slice(0, 2).map((grp) => (
              <div key={grp.heading} className="stat-box">
                <h3 style={{ fontSize: '0.92rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                  {grp.heading}
                </h3>
                <ul style={{ paddingLeft: '1.15rem', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {grp.items.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
