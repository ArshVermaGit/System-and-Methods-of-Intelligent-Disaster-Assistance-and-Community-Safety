import React, { useEffect, useId, useMemo, useState } from 'react';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { CitySearch } from '../components/CitySearch';
import { ColourBlocks } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { MapView } from '../components/MapView';
import { PhotoPair } from '../components/PhotoPair';
import { Placeholder, type PlaceholderStatus } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import officialData from '../data/officialInfo.json';
import {
  fetchAssessmentMaskGeoJson,
  fetchAssessments,
  fetchOfficialAlerts,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import { observationCoversCity } from '../lib/locations';
import type {
  Assessment,
  IndiaLocation,
  OfficialAlertsResponse,
  SafetySection,
} from '../types/api';

const safetySections = officialData.safety_sections as SafetySection[];
const INDIA_OVERVIEW_CENTER: [number, number] = [22.5, 79.0];

export const HomePage: React.FC = () => {
  const disasterSelectId = useId();

  // Section 2: Official alerts (NDMA SACHET)
  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsStatus, setAlertsStatus] = useState<PlaceholderStatus>('loading');
  const [alertsExpanded, setAlertsExpanded] = useState(false);

  // Section 4: Published Map Observations (City search + Flood/Landslide selector)
  const [selectedMapCity, setSelectedMapCity] = useState<IndiaLocation | null>(null);
  const [selectedDisaster, setSelectedDisaster] = useState<'flood' | 'landslide'>('flood');
  const [publishedObs, setPublishedObs] = useState<Assessment[]>([]);
  const [obsFetchDone, setObsFetchDone] = useState<boolean>(false);
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadAlerts() {
      try {
        const res = await fetchOfficialAlerts('bhopal', 'all');
        if (ignore) return;
        setAlertsResp(res);
        setAlertsStatus(res.available ? 'ready' : 'unavailable');
      } catch {
        if (ignore) return;
        setAlertsResp(null);
        setAlertsStatus('unavailable');
      }
    }
    loadAlerts();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadPublishedMapData() {
      try {
        const res = await fetchAssessments({ limit: 100 });
        if (ignore) return;
        if (res.available) {
          setPublishedObs(res.data.items || []);
        } else {
          setPublishedObs([]);
        }
      } catch {
        if (!ignore) {
          setPublishedObs([]);
        }
      } finally {
        if (!ignore) {
          setObsFetchDone(true);
        }
      }
    }
    loadPublishedMapData();
    return () => {
      ignore = true;
    };
  }, []);

  const matchingObservations = useMemo(() => {
    if (!selectedMapCity) {
      return [];
    }
    return publishedObs.filter(
      (obs) =>
        obs.hazard_type === selectedDisaster && observationCoversCity(obs, selectedMapCity)
    );
  }, [publishedObs, selectedMapCity, selectedDisaster]);

  const activeMapObservation = matchingObservations[0] || null;

  useEffect(() => {
    let ignore = false;
    if (!activeMapObservation?.is_georeferenced) {
      return;
    }
    fetchAssessmentMaskGeoJson(activeMapObservation.assessment_id)
      .then((geo) => {
        if (!ignore) setMaskGeoJson(geo);
      })
      .catch(() => {
        if (!ignore) setMaskGeoJson(null);
      });
    return () => {
      ignore = true;
    };
  }, [activeMapObservation]);

  const mapDataStatus: PlaceholderStatus = !selectedMapCity
    ? 'unavailable'
    : !obsFetchDone
      ? 'loading'
      : activeMapObservation
        ? 'ready'
        : 'unavailable';

  const alertsList = alertsResp?.data.alerts || [];
  const visibleAlerts = alertsExpanded ? alertsList : alertsList.slice(0, 3);

  const guidelineSources = useMemo(() => {
    const out: Array<{ name: string; url: string }> = [];
    const seen = new Set<string>();
    for (const sec of safetySections) {
      for (const src of sec.sources) {
        if (!seen.has(src.url)) {
          seen.add(src.url);
          out.push(src);
        }
      }
    }
    return out;
  }, []);

  return (
    <div>
      {/* 2. Official alerts (NDMA SACHET) */}
      <section className="section-block" aria-label="Official alerts">
        <h1 className="section-heading">Official alerts (NDMA SACHET)</h1>
        <Placeholder
          status={alertsStatus}
          variant="section"
          unavailableText="Official alerts are not available."
          safetyNote="This does not mean the area is safe."
          officialSource={{
            label: 'NDMA SACHET Official Website',
            url: 'https://sachet.ndma.gov.in/About',
          }}
          timeoutMs={10000}
        >
          {alertsResp && alertsList.length === 0 ? (
            <div className="prose">
              <p>
                No alerts were returned by the feed at {formatIST(alertsResp.updatedAt)}. This does
                not mean the area is safe.
              </p>
              <p>
                <a
                  href={alertsResp.data.portal_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  NDMA SACHET Official Website
                </a>
              </p>
            </div>
          ) : (
            <div className="long-list-container">
              <ul>
                {visibleAlerts.map((alert) => (
                  <li key={alert.identifier} style={{ marginBottom: '10px' }}>
                    <strong>{alert.headline}</strong>
                    <br />
                    Area: {alert.area_desc.join(', ') || 'See official alert'} · Severity:{' '}
                    {alert.severity || 'Not specified'}
                    <br />
                    Issued: {formatIST(alert.effective || alert.sent)} · Expires:{' '}
                    {formatIST(alert.expires)} ·{' '}
                    <a href={alert.source_url} target="_blank" rel="noopener noreferrer">
                      Official CAP notice
                    </a>
                  </li>
                ))}
              </ul>
              {alertsList.length > 3 && (
                <div style={{ textAlign: 'center', marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn-native"
                    onClick={() => setAlertsExpanded((prev) => !prev)}
                  >
                    {alertsExpanded
                      ? 'Show fewer alerts'
                      : `Show all ${alertsList.length} alerts`}
                  </button>
                </div>
              )}
            </div>
          )}
        </Placeholder>
      </section>

      <DoubleRule />

      {/* 3. Disasters */}
      <section className="section-block" aria-label="Disasters">
        <h2 className="section-heading">Disasters</h2>
        <PhotoPair
          items={[
            {
              id: 'flood',
              to: '/flood',
              caption: 'Flood',
              imageSrc: '/images/flood.jpg',
              imageAlt: 'Monsoon floodwaters in the Vaigai River, Tamil Nadu, India',
              credit: 'Photo: Sundaram Perumal (CC BY-SA 4.0, Wikimedia Commons)',
              placeholderText: 'Photo is not available.',
            },
            {
              id: 'landslide',
              to: '/landslide',
              caption: 'Landslide',
              imageSrc: '/images/landslide.jpg',
              imageAlt: 'Slope landslide along mountain road construction in the Himalaya, India',
              credit: 'Photo: A. J. T. Johnsingh, WWF-India & NCF (CC BY-SA 4.0, Wikimedia Commons)',
              placeholderText: 'Photo is not available.',
            },
          ]}
        />
        <p className="prose">
          Reviewed Sentinel-1 flood observations and landslide safety guidance across India.
        </p>
      </section>

      <DoubleRule />

      {/* 4. Map (Same city search + Flood/Landslide data selection as dedicated pages) */}
      <section className="section-block" aria-label="Map">
        <h2 className="section-heading">Map</h2>
        <p className="prose">Past satellite observation. Not a forecast or live warning.</p>

        <CitySearch
          selectedLocation={selectedMapCity}
          onSelectLocation={(loc) => {
            setSelectedMapCity(loc);
            setMaskGeoJson(null);
          }}
          label="Search city in India"
        />

        <div className="selector-row">
          <div className="selector-field">
            <label htmlFor={disasterSelectId} className="selector-label">
              Disaster
            </label>
            <select
              id={disasterSelectId}
              className="input-native"
              value={selectedDisaster}
              onChange={(e) => {
                setSelectedDisaster(e.target.value as 'flood' | 'landslide');
                setMaskGeoJson(null);
              }}
            >
              <option value="flood">Flood</option>
              <option value="landslide">Landslide</option>
            </select>
          </div>
        </div>

        <SingleRule />

        <MapView
          status="ready"
          assessment={activeMapObservation}
          maskGeoJson={activeMapObservation?.is_georeferenced ? maskGeoJson : null}
          center={
            selectedMapCity ? [selectedMapCity.lat, selectedMapCity.lon] : INDIA_OVERVIEW_CENTER
          }
          zoom={selectedMapCity ? 11 : 5}
        />

        {activeMapObservation && (
          <p className="prose">
            <strong>Observation date:</strong>{' '}
            {formatIST(
              activeMapObservation.acquisition_time || activeMapObservation.processing_time
            )}{' '}
            · <strong>Source:</strong> {activeMapObservation.source_name}
          </p>
        )}

        {selectedDisaster === 'flood' && (
          <>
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
          </>
        )}

        {selectedMapCity && (
          <>
            <SingleRule />

            <Placeholder
              status={mapDataStatus}
              variant="section"
              unavailableText={
                selectedDisaster === 'flood'
                  ? `Flood data is not available for ${selectedMapCity.city}.`
                  : `Landslide data is not available for ${selectedMapCity.city}.`
              }
              safetyNote="This does not mean the area is safe."
              officialSource={
                selectedDisaster === 'flood'
                  ? {
                      label: 'CWC FloodWatch India / NDMA SACHET',
                      url: 'https://sachet.ndma.gov.in/About',
                    }
                  : {
                      label: 'GSI Bhusanket Portal (Geological Survey of India)',
                      url: 'https://bhusanket.gsi.gov.in/',
                    }
              }
              timeoutMs={10000}
              timeoutKey={`${selectedDisaster}-${selectedMapCity.city}-${selectedMapCity.state}`}
            >
              {activeMapObservation && <AssessmentResultView assessment={activeMapObservation} />}
            </Placeholder>
          </>
        )}
      </section>

      <DoubleRule />

      {/* 5. Basic safety guidelines */}
      <section className="section-block" aria-label="Basic safety guidelines">
        <h2 className="section-heading">Basic safety guidelines</h2>
        <ColourBlocks
          blocks={[
            {
              id: 'before',
              caption: 'Before',
              items: [
                'Prepare an emergency kit, torch, first aid box, dry food, drinking water, and documents in waterproof bags.',
                'Learn the safe route to higher ground or shelter, and check weather updates before travelling.',
              ],
            },
            {
              id: 'during',
              caption: 'During',
              items: [
                'Follow official updates, ignore rumours, switch off mains power if instructed, and leave when told to.',
                'Do not walk or drive through moving floodwater or walk over loose landslide debris.',
              ],
            },
            {
              id: 'after',
              caption: 'After',
              items: [
                'Return only when officials say it is safe; drink boiled or chlorinated water.',
                'Watch for loose wires, broken poles, and sharp debris; avoid flames if gas may be leaking.',
              ],
            },
          ]}
        />
        <p className="source-credit">
          Summarised from official NDMA and IMD guidance:{' '}
          {guidelineSources.map((src, idx) => (
            <React.Fragment key={src.url}>
              {idx > 0 && ' · '}
              <a href={src.url} target="_blank" rel="noopener noreferrer">
                {src.name}
              </a>
            </React.Fragment>
          ))}{' '}
          (last checked {safetySections[0]?.last_checked || '2026-11-30'})
        </p>
      </section>

      <DoubleRule />

      {/* 6. Helplines (112 prominently first, then State & City selectors with search) */}
      <HelplineLookupSection />
    </div>
  );
};
