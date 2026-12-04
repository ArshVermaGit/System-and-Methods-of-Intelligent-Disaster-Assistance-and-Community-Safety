import React, { useEffect, useMemo, useState } from 'react';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { CitySearch } from '../components/CitySearch';
import { ColourBlocks, type ColourBlockItem } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { MapView } from '../components/MapView';
import { Placeholder, type PlaceholderStatus } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import officialData from '../data/officialInfo.json';
import {
  fetchAssessmentMaskGeoJson,
  fetchAssessments,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import { observationCoversCity } from '../lib/locations';
import type {
  Assessment,
  IndiaLocation,
  SafetySection,
} from '../types/api';

const floodSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'floods'
);

const CAPTION_MAP: Record<string, string> = {
  Prepare: 'Prepare',
  'When a flood is likely': 'When likely',
  Evacuating: 'Evacuating',
  After: 'After',
};

export const FloodPage: React.FC = () => {
  const [selectedLocation, setSelectedLocation] = useState<IndiaLocation | null>(null);
  const [allObservations, setAllObservations] = useState<Assessment[]>([]);
  const [fetchDone, setFetchDone] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadFloodObservations() {
      try {
        const res = await fetchAssessments({
          hazard_type: 'flood',
          limit: 100,
        });
        if (ignore) return;
        if (res.available) {
          setAllObservations(res.data.items || []);
        } else {
          setAllObservations([]);
        }
      } catch {
        if (!ignore) {
          setAllObservations([]);
        }
      } finally {
        if (!ignore) {
          setFetchDone(true);
        }
      }
    }
    loadFloodObservations();
    return () => {
      ignore = true;
    };
  }, []);

  const cityObservations = useMemo(() => {
    if (!selectedLocation) {
      return [];
    }
    return allObservations.filter((obs) => observationCoversCity(obs, selectedLocation));
  }, [allObservations, selectedLocation]);

  const activeObservation =
    cityObservations.find((item) => item.assessment_id === selectedId) ||
    cityObservations[0] ||
    null;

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

  const dataStatus: PlaceholderStatus = !selectedLocation
    ? 'unavailable'
    : !fetchDone
      ? 'loading'
      : activeObservation
        ? 'ready'
        : 'unavailable';

  const safetyBlocks: ColourBlockItem[] = useMemo(() => {
    if (!floodSafety) return [];
    return floodSafety.groups.slice(0, 4).map((grp) => ({
      id: grp.heading.toLowerCase().replace(/\s+/g, '-'),
      caption: CAPTION_MAP[grp.heading] || grp.heading,
      items: grp.items,
    }));
  }, []);

  return (
    <div>
      {/* City search and map */}
      <section className="section-block" aria-label="Flood city search and map">
        <h1 className="section-heading">Flood</h1>
        <p className="prose">Past satellite observation. Not a forecast or live warning.</p>

        <CitySearch
          selectedLocation={selectedLocation}
          onSelectLocation={(loc) => {
            setSelectedLocation(loc);
            setSelectedId('');
            setMaskGeoJson(null);
          }}
          label="Search city in India"
        />

        {!selectedLocation ? (
          <div className="placeholder placeholder-section" role="status">
            <p>
              <strong>Search for a city.</strong>
            </p>
          </div>
        ) : (
          <>
            {cityObservations.length > 1 && (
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
                  {cityObservations.map((obs) => (
                    <option key={obs.assessment_id} value={obs.assessment_id}>
                      {obs.source_name} ({formatIST(obs.acquisition_time || obs.processing_time)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <SingleRule />

            <MapView
              status="ready"
              assessment={activeObservation}
              maskGeoJson={activeObservation?.is_georeferenced ? maskGeoJson : null}
              center={[selectedLocation.lat, selectedLocation.lon]}
              zoom={11}
            />

            {activeObservation && (
              <p className="prose">
                <strong>Observation date:</strong>{' '}
                {formatIST(
                  activeObservation.acquisition_time || activeObservation.processing_time
                )}{' '}
                · <strong>Source:</strong> {activeObservation.source_name}
              </p>
            )}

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
                No data
              </span>
            </div>
            <p className="source-credit">&ldquo;No data&rdquo; is never counted as dry.</p>

            <SingleRule />

            <Placeholder
              status={dataStatus}
              variant="section"
              unavailableText={`Flood data is not available for ${selectedLocation.city}.`}
              safetyNote="This does not mean the area is safe."
              officialSource={{
                label: 'CWC FloodWatch India / NDMA SACHET',
                url: 'https://sachet.ndma.gov.in/About',
              }}
              timeoutMs={10000}
              timeoutKey={`${selectedLocation.city}-${selectedLocation.state}`}
            >
              {activeObservation && <AssessmentResultView assessment={activeObservation} />}
            </Placeholder>
          </>
        )}
      </section>

      {/* Flood safety guidance */}
      {floodSafety && (
        <>
          <DoubleRule />
          <section className="section-block" aria-label="Flood safety guidance">
            <h2 className="section-heading">Flood safety guidance</h2>
            <ColourBlocks blocks={safetyBlocks} columns={2} />
            <p className="source-credit">
              {floodSafety.summary_label}{' '}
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
          </section>
        </>
      )}

      <DoubleRule />

      {/* Flood helplines */}
      <HelplineLookupSection
        selectedLocation={selectedLocation}
        onSelectLocation={setSelectedLocation}
        showSearch={false}
        prioritizeCategory="flood"
        title="Flood helplines"
      />
    </div>
  );
};
