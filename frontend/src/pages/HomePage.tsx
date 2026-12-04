import React, { useEffect, useId, useMemo, useState } from 'react';
import { ColourBlocks } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { MapView } from '../components/MapView';
import { PhotoPair } from '../components/PhotoPair';
import { Placeholder, type PlaceholderStatus } from '../components/Placeholder';
import officialData from '../data/officialInfo.json';
import {
  fetchAssessmentMaskGeoJson,
  fetchAssessments,
  fetchMonitoredAreas,
  fetchOfficialAlerts,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type {
  Assessment,
  MonitoredArea,
  OfficialAlertsResponse,
  SafetySection,
} from '../types/api';

const safetySections = officialData.safety_sections as SafetySection[];

function getObservationCityKey(obs: Assessment): string {
  return (obs.area_id || obs.source_name).trim();
}

function formatHazardLabel(hazardType: 'flood' | 'landslide'): string {
  return hazardType === 'flood' ? 'Flood' : 'Landslide';
}

export const HomePage: React.FC = () => {
  const citySelectId = useId();
  const disasterSelectId = useId();

  // Section 2: Official alerts (NDMA SACHET)
  const [alertsResp, setAlertsResp] = useState<OfficialAlertsResponse | null>(null);
  const [alertsStatus, setAlertsStatus] = useState<PlaceholderStatus>('loading');
  const [alertsExpanded, setAlertsExpanded] = useState(false);

  // Section 4: Published Map Observations
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [publishedObs, setPublishedObs] = useState<Assessment[]>([]);
  const [mapStatus, setMapStatus] = useState<PlaceholderStatus>('loading');
  const [chosenCityKey, setChosenCityKey] = useState<string>('');
  const [chosenDisaster, setChosenDisaster] = useState<string>('');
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
        const [areasRes, obsRes] = await Promise.allSettled([
          fetchMonitoredAreas(),
          fetchAssessments({ limit: 100 }),
        ]);
        if (ignore) return;

        if (areasRes.status === 'fulfilled' && areasRes.value.available) {
          setAreas(areasRes.value.data);
        }

        if (obsRes.status !== 'fulfilled' || !obsRes.value.available) {
          setPublishedObs([]);
          setMapStatus('unavailable');
          return;
        }

        const published = (obsRes.value.data.items || []).filter(
          (item) => item.publication_status === 'published' && item.status === 'completed'
        );
        setPublishedObs(published);
        setMapStatus(published.length > 0 ? 'ready' : 'unavailable');
      } catch {
        if (!ignore) {
          setPublishedObs([]);
          setMapStatus('unavailable');
        }
      }
    }
    loadPublishedMapData();
    return () => {
      ignore = true;
    };
  }, []);

  const cityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const obs of publishedObs) {
      const key = getObservationCityKey(obs);
      if (!map.has(key)) {
        const area = areas.find((a) => a.area_id === obs.area_id);
        map.set(key, area ? `${area.name}, ${area.state}` : key);
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [publishedObs, areas]);

  const activeCityKey =
    cityOptions.some((c) => c.key === chosenCityKey) ? chosenCityKey : cityOptions[0]?.key || '';

  const disasterOptions = useMemo(() => {
    if (!activeCityKey) return [];
    const seen = new Set<'flood' | 'landslide'>();
    for (const obs of publishedObs) {
      if (getObservationCityKey(obs) === activeCityKey) {
        seen.add(obs.hazard_type);
      }
    }
    return Array.from(seen);
  }, [publishedObs, activeCityKey]);

  const activeDisaster =
    disasterOptions.includes(chosenDisaster as 'flood' | 'landslide')
      ? (chosenDisaster as 'flood' | 'landslide')
      : disasterOptions[0] || '';

  const activeMapObservation = useMemo(() => {
    if (!activeCityKey || !activeDisaster) return null;
    return (
      publishedObs.find(
        (obs) =>
          getObservationCityKey(obs) === activeCityKey && obs.hazard_type === activeDisaster
      ) || null
    );
  }, [publishedObs, activeCityKey, activeDisaster]);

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

  const alertsList = alertsResp?.data.alerts || [];
  const visibleAlerts = alertsExpanded ? alertsList : alertsList.slice(0, 3);
  const selectorsDisabled = mapStatus !== 'ready' || cityOptions.length === 0;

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
                No alerts were returned by the feed at{' '}
                {formatIST(alertsResp.updatedAt)}. This does not mean the area is safe.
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

      {/* 4. Map */}
      <section className="section-block" aria-label="Map">
        <h2 className="section-heading">Map</h2>

        <div className="selector-row">
          <div className="selector-field">
            <label htmlFor={citySelectId} className="selector-label">
              City
            </label>
            <select
              id={citySelectId}
              className="input-native"
              value={activeCityKey}
              disabled={selectorsDisabled}
              onChange={(e) => {
                setChosenCityKey(e.target.value);
                setChosenDisaster('');
              }}
            >
              {selectorsDisabled ? (
                <option value="">No published city data</option>
              ) : (
                cityOptions.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="selector-field">
            <label htmlFor={disasterSelectId} className="selector-label">
              Disaster
            </label>
            <select
              id={disasterSelectId}
              className="input-native"
              value={activeDisaster}
              disabled={selectorsDisabled}
              onChange={(e) => setChosenDisaster(e.target.value)}
            >
              {selectorsDisabled ? (
                <option value="">No published hazard data</option>
              ) : (
                disasterOptions.map((haz) => (
                  <option key={haz} value={haz}>
                    {formatHazardLabel(haz)}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <MapView
          status={mapStatus}
          unavailableText="Map data is not available."
          safetyNote="This does not mean the area is safe."
          officialSource={{
            label: 'CWC FloodWatch India',
            url: 'https://ffs.india-water.gov.in/',
          }}
          assessment={activeMapObservation}
          maskGeoJson={activeMapObservation?.is_georeferenced ? maskGeoJson : null}
        />

        {mapStatus === 'ready' && activeMapObservation && (
          <p className="prose">
            <strong>Observation date:</strong>{' '}
            {formatIST(activeMapObservation.acquisition_time || activeMapObservation.processing_time)}{' '}
            · <strong>Source:</strong> {activeMapObservation.source_name}
          </p>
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
