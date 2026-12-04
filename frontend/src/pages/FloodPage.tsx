import React, { useEffect, useState } from 'react';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { CitySearch } from '../components/CitySearch';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { MapView } from '../components/MapView';
import { Placeholder, type PlaceholderStatus } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import officialData from '../data/officialInfo.json';
import {
  fetchAssessmentMaskGeoJson,
  fetchAssessments,
  fetchMonitoredAreas,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import { matchMonitoredAreaId } from '../lib/locations';
import type {
  Assessment,
  IndiaLocation,
  MonitoredArea,
  SafetySection,
} from '../types/api';

const floodSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'floods'
);

export const FloodPage: React.FC = () => {
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<IndiaLocation | null>(null);
  const [observations, setObservations] = useState<Assessment[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [dataStatus, setDataStatus] = useState<PlaceholderStatus>('loading');
  const [mapStatus, setMapStatus] = useState<PlaceholderStatus>('loading');
  const [unavailableMessage, setUnavailableMessage] = useState<string>('Flood data is not available.');

  useEffect(() => {
    fetchMonitoredAreas()
      .then((res) => setAreas(res.available ? res.data : []))
      .catch(() => setAreas([]));
  }, []);

  const selectedAreaId = matchMonitoredAreaId(selectedLocation, areas);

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
          setObservations([]);
          setSelectedId('');
          setUnavailableMessage('Flood data is not available.');
          setDataStatus('unavailable');
          setMapStatus('unavailable');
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
        setMapStatus('ready');
        if (published.length === 0) {
          setUnavailableMessage('Flood data is not available for this area.');
          setDataStatus('unavailable');
        } else {
          setDataStatus('ready');
        }
      } catch {
        if (!ignore) {
          setObservations([]);
          setSelectedId('');
          setUnavailableMessage('Flood data is not available.');
          setDataStatus('unavailable');
          setMapStatus('unavailable');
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
  const mapCenter: [number, number] | undefined = selectedLocation
    ? [selectedLocation.lat, selectedLocation.lon]
    : selectedArea
      ? [selectedArea.center[0], selectedArea.center[1]]
      : undefined;

  return (
    <div>
      <section className="section-block" aria-label="Flood header">
        <h1 className="section-heading">Flood</h1>
        <p className="prose">
          Past Sentinel-1 satellite observation of surface water. Not a forecast or live warning.
        </p>
      </section>

      <SingleRule />

      <CitySearch
        selectedLocation={selectedLocation}
        onSelectLocation={(loc) => {
          setDataStatus('loading');
          setMapStatus('loading');
          setSelectedLocation(loc);
        }}
        label="Search city in India"
      />

      {observations.length > 1 && (
        <div className="prose">
          <label htmlFor="scene-select" style={{ marginRight: '8px', fontWeight: 700 }}>
            Published scene:
          </label>
          <select
            id="scene-select"
            className="input-native"
            value={activeObservation?.assessment_id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {observations.map((obs) => (
              <option key={obs.assessment_id} value={obs.assessment_id}>
                {obs.source_name} ({formatIST(obs.acquisition_time || obs.processing_time)})
              </option>
            ))}
          </select>
        </div>
      )}

      <SingleRule />

      <section className="section-block" aria-label="Flood map">
        <MapView
          status={mapStatus}
          unavailableText="Map is not available."
          safetyNote="This does not mean the area is safe."
          officialSource={{
            label: 'CWC FloodWatch India',
            url: 'https://ffs.india-water.gov.in/',
          }}
          assessment={activeObservation}
          maskGeoJson={activeObservation?.is_georeferenced ? maskGeoJson : null}
          center={mapCenter}
        />

        <div className="legend-row">
          <strong>Map legend:</strong>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: '#0000EE' }} />
            Water outside usual water bodies
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: '#FFF8DC' }} />
            Permanent water (EC JRC/Google, 1984–2021)
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: '#DCDCDC' }} />
            No data (never counted as dry)
          </span>
        </div>
      </section>

      <SingleRule />

      <section className="section-block" aria-label="Flood data">
        <Placeholder
          status={dataStatus}
          variant="section"
          unavailableText={unavailableMessage}
          safetyNote="This does not mean the area is safe."
          officialSource={{
            label: 'NDMA SACHET Official Website',
            url: 'https://sachet.ndma.gov.in/About',
          }}
          timeoutMs={10000}
          timeoutKey={selectedAreaId || selectedLocation?.city || 'all'}
        >
          {activeObservation && <AssessmentResultView assessment={activeObservation} />}
        </Placeholder>
      </section>

      <DoubleRule />

      <HelplineLookupSection
        selectedLocation={selectedLocation}
        onSelectLocation={setSelectedLocation}
        showSearch={false}
        title="Flood & emergency helplines"
      />

      {floodSafety && (
        <>
          <DoubleRule />
          <section className="section-block" aria-label="Flood safety guidance">
            <h2 className="section-heading">Flood safety guidance</h2>
            <p className="prose">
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
            <div className="long-list-container">
              {floodSafety.groups.map((grp) => (
                <div key={grp.heading}>
                  <h3 className="long-list-subhead">{grp.heading}</h3>
                  <ul>
                    {grp.items.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
