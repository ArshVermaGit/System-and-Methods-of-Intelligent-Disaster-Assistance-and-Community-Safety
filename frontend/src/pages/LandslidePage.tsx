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
import { fetchAssessmentMaskGeoJson, fetchAssessments } from '../lib/api';
import { formatIST } from '../lib/formatDate';
import { observationCoversCity } from '../lib/locations';
import type { Assessment, IndiaLocation, SafetySection } from '../types/api';

const landslideSafety = (officialData.safety_sections as SafetySection[]).find(
  (s) => s.id === 'landslides'
);

const INDIA_OVERVIEW_CENTER: [number, number] = [22.5, 79.0];

const CAPTION_MAP: Record<string, string> = {
  'Prepare and prevent': 'Prepare',
  'Warning signs': 'Warning signs',
  During: 'During',
  After: 'After',
};

export const LandslidePage: React.FC = () => {
  const [selectedLocation, setSelectedLocation] = useState<IndiaLocation | null>(null);
  const [allObservations, setAllObservations] = useState<Assessment[]>([]);
  const [fetchDone, setFetchDone] = useState<boolean>(false);
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadLandslideObservations() {
      try {
        const res = await fetchAssessments({
          hazard_type: 'landslide',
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
    loadLandslideObservations();
    return () => {
      ignore = true;
    };
  }, []);

  const cityObservations = useMemo(() => {
    if (!selectedLocation) {
      return [];
    }
    return allObservations.filter(
      (obs) => obs.hazard_type === 'landslide' && observationCoversCity(obs, selectedLocation)
    );
  }, [allObservations, selectedLocation]);

  const activeObservation = cityObservations[0] || null;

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
    if (!landslideSafety) return [];
    return landslideSafety.groups.slice(0, 4).map((grp) => ({
      id: grp.heading.toLowerCase().replace(/\s+/g, '-'),
      caption: CAPTION_MAP[grp.heading] || grp.heading,
      items: grp.items,
    }));
  }, []);

  return (
    <div>
      {/* City search and map */}
      <section className="section-block" aria-label="Landslide city search and map">
        <h1 className="section-heading">Landslide</h1>
        <p className="prose">
          Landslide monitoring status and official safety guidance. Automated landslide model
          detection is disconnected pending checkpoint verification.
        </p>

        <CitySearch
          selectedLocation={selectedLocation}
          onSelectLocation={(loc) => {
            setSelectedLocation(loc);
            setMaskGeoJson(null);
          }}
          label="Search city in India"
        />

        <SingleRule />

        <MapView
          status="ready"
          assessment={selectedLocation ? activeObservation : null}
          maskGeoJson={
            selectedLocation && activeObservation?.is_georeferenced ? maskGeoJson : null
          }
          center={
            selectedLocation
              ? [selectedLocation.lat, selectedLocation.lon]
              : INDIA_OVERVIEW_CENTER
          }
          zoom={selectedLocation ? 11 : 5}
        />

        {selectedLocation && activeObservation && (
          <p className="prose">
            <strong>Observation date:</strong>{' '}
            {formatIST(
              activeObservation.acquisition_time || activeObservation.processing_time
            )}{' '}
            · <strong>Source:</strong> {activeObservation.source_name}
          </p>
        )}

        {selectedLocation && (
          <>
            <SingleRule />

            <Placeholder
              status={dataStatus}
              variant="section"
              unavailableText={`Landslide data is not available for ${selectedLocation.city}.`}
              safetyNote="This does not mean the area is safe."
              officialSource={{
                label: 'GSI Bhusanket Portal (Geological Survey of India)',
                url: 'https://bhusanket.gsi.gov.in/',
              }}
              timeoutMs={10000}
              timeoutKey={`${selectedLocation.city}-${selectedLocation.state}`}
            >
              {activeObservation && <AssessmentResultView assessment={activeObservation} />}
            </Placeholder>
          </>
        )}
      </section>

      {/* Landslide safety guidance */}
      {landslideSafety && (
        <>
          <DoubleRule />
          <section className="section-block" aria-label="Landslide safety guidance">
            <h2 className="section-heading">Landslide safety guidance</h2>
            <ColourBlocks blocks={safetyBlocks} columns={2} />
            <p className="source-credit">
              {landslideSafety.summary_label}{' '}
              {landslideSafety.sources.map((src, idx) => (
                <React.Fragment key={src.url}>
                  {idx > 0 && ' · '}
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.name}
                  </a>
                </React.Fragment>
              ))}{' '}
              (last checked {landslideSafety.last_checked})
            </p>
          </section>
        </>
      )}

      <DoubleRule />

      {/* Landslide helplines */}
      <HelplineLookupSection
        selectedLocation={selectedLocation}
        onSelectLocation={setSelectedLocation}
        showSearch={false}
        prioritizeCategory="landslide"
        title="Landslide helplines"
      />
    </div>
  );
};
