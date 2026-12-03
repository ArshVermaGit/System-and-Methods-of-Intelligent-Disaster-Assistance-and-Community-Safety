import React, { useEffect, useState } from 'react';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { HazardMap } from '../components/HazardMap';
import officialData from '../data/officialInfo.json';
import {
  fetchAssessmentMaskGeoJson,
  fetchAssessments,
  fetchMonitoredAreas,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type { Assessment, MonitoredArea, SafetySection } from '../types/api';

const floodSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'floods'
);

export const FloodPage: React.FC = () => {
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('');
  const [observations, setObservations] = useState<Assessment[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    fetchMonitoredAreas()
      .then((res) => setAreas(res.available ? res.data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadPublished() {
      try {
        const res = await fetchAssessments({
          hazard_type: 'flood',
          area_id: selectedAreaId || undefined,
          limit: 20,
        });
        if (ignore) return;
        if (!res.available) {
          setUnavailable(true);
          setObservations([]);
          setSelectedId('');
          setLoading(false);
          return;
        }
        const published = (res.data.items || []).filter(
          (item) => item.publication_status === 'published' && item.status === 'completed'
        );
        setObservations(published);
        setSelectedId((prev) =>
          published.some((item) => item.assessment_id === prev)
            ? prev
            : published[0]?.assessment_id || ''
        );
        setUnavailable(false);
        setLoading(false);
      } catch {
        if (!ignore) {
          setUnavailable(true);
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
    fetchAssessmentMaskGeoJson(activeObservation.assessment_id)
      .then((geo) => {
        if (!ignore) setMaskGeoJson(geo);
      })
      .catch(() => {
        if (!ignore) setMaskGeoJson(null);
      });
    return () => {
      ignore = true;
    };
  }, [activeObservation]);

  const selectedArea = areas.find((a) => a.area_id === selectedAreaId);
  const mapCenter: [number, number] | undefined = selectedArea
    ? [selectedArea.center[0], selectedArea.center[1]]
    : undefined;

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
            Past satellite observation. Not a forecast or live warning.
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

      <div className="card" style={{ padding: '0.85rem 1rem' }}>
        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.86rem' }}>Map legend:</strong>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-water" />
            Water outside usual water bodies
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-permanent" />
            Permanent water (EC JRC/Google, 1984–2021)
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-nodata" />
            No data (never counted as dry)
          </span>
        </div>
      </div>

      <section className="card" aria-label="Flood map">
        <HazardMap
          assessment={activeObservation}
          maskGeoJson={activeObservation?.is_georeferenced ? maskGeoJson : null}
          center={mapCenter}
        />
      </section>

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Loading published flood observations...
        </div>
      ) : unavailable ? (
        <div className="card">
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <strong>Flood data is not available.</strong> This does not mean the area is safe.
          </div>
        </div>
      ) : !activeObservation ? (
        <div className="card">
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <strong>Flood data is not available for this area.</strong> This does not mean the area is safe.
          </div>
        </div>
      ) : (
        <AssessmentResultView assessment={activeObservation} />
      )}

      {floodSafety && (
        <section className="card" style={{ marginTop: '1.25rem' }} aria-label="Flood safety guidance">
          <h2 className="card-title">Flood safety guidance</h2>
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
            {floodSafety.groups.map((grp) => (
              <div key={grp.heading} className="stat-box">
                <h3 style={{ fontSize: '0.92rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                  {grp.heading}
                </h3>
                <ul
                  style={{
                    paddingLeft: '1.15rem',
                    fontSize: '0.84rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.55,
                  }}
                >
                  {grp.items.map((pt) => (
                    <li key={pt}>{pt}</li>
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
