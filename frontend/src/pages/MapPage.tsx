import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import L, { type LatLngBoundsExpression, type LeafletMouseEvent } from 'leaflet';
import {
  MapContainer,
  TileLayer,
  ImageOverlay,
  GeoJSON as LeafletGeoJSON,
  CircleMarker,
  Popup,
  ScaleControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

import {
  fetchAssessment,
  fetchAssessments,
  fetchAssessmentExposureGeoJson,
  fetchAssessmentMaskGeoJson,
  fetchLayerFeatures,
  getOverlayImageUrl,
  parseApiError,
} from '../lib/api';
import type {
  ApiError,
  Assessment,
  LayerFeatureCollection,
  LayerType,
} from '../types/api';
import { ErrorAlert } from '../components/ErrorAlert';

// Configurable map default center and zoom (defaults to Bhopal, India if unset)
const DEFAULT_CENTER_LAT = Number(import.meta.env.VITE_MAP_DEFAULT_LAT ?? 23.2599);
const DEFAULT_CENTER_LNG = Number(import.meta.env.VITE_MAP_DEFAULT_LNG ?? 77.4126);
const DEFAULT_CENTER: [number, number] = [
  isNaN(DEFAULT_CENTER_LAT) ? 23.2599 : DEFAULT_CENTER_LAT,
  isNaN(DEFAULT_CENTER_LNG) ? 77.4126 : DEFAULT_CENTER_LNG,
];
const DEFAULT_ZOOM = Number(import.meta.env.VITE_MAP_DEFAULT_ZOOM ?? 12) || 12;
const MIN_ZOOM_FOR_LAYERS = 13;

const BASE_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors (<a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">ODbL 1.0</a>)';

const LAYER_COLORS: Record<LayerType, string> = {
  roads: '#94a3b8',
  buildings: '#38bdf8',
  settlements: '#a855f7',
  admin_boundaries: '#06b6d4',
  infrastructure: '#ec4899',
};

// Sub-component: Handles click on map to inspect coordinates
interface ClickHandlerProps {
  onLocationSelect: (lat: number, lng: number) => void;
}

const MapClickHandler: React.FC<ClickHandlerProps> = ({ onLocationSelect }) => {
  useMapEvents({
    click(e: LeafletMouseEvent) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

// Sub-component: Listens to map move/zoom and informs parent of viewport bbox and zoom
interface ViewportSyncProps {
  onViewportChange: (bbox: [number, number, number, number], zoom: number) => void;
}

const MapViewportSync: React.FC<ViewportSyncProps> = ({ onViewportChange }) => {
  const map = useMap();

  useEffect(() => {
    const handleMoveEnd = () => {
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      const west = Math.max(-180, bounds.getWest());
      const south = Math.max(-90, bounds.getSouth());
      const east = Math.min(180, bounds.getEast());
      const north = Math.min(90, bounds.getNorth());
      onViewportChange([west, south, east, north], zoom);
    };

    map.on('moveend', handleMoveEnd);
    handleMoveEnd(); // initial run

    return () => {
      map.off('moveend', handleMoveEnd);
    };
  }, [map, onViewportChange]);

  return null;
};

// Sub-component: Programmatically fits map bounds
interface FitBoundsHandlerProps {
  bounds: LatLngBoundsExpression | null;
}

const FitBoundsHandler: React.FC<FitBoundsHandlerProps> = ({ bounds }) => {
  const map = useMap();

  useEffect(() => {
    if (bounds) {
      try {
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
      } catch {
        // Ignore invalid bounds
      }
    }
  }, [map, bounds]);

  return null;
};

export const MapPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlAssessmentId = searchParams.get('assessment');

  // Assessments list
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>(urlAssessmentId || '');
  const [selectedAssessment, setSelectedAssessment] = useState<Assessment | null>(null);

  // Overlay and mask data
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.75);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [showMaskPolygons, setShowMaskPolygons] = useState<boolean>(true);
  const [showFootprint, setShowFootprint] = useState<boolean>(true);
  const [showExposedHighlights, setShowExposedHighlights] = useState<boolean>(true);
  const [maskGeoJson, setMaskGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [exposedGeoJson, setExposedGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);

  // Coordinate selection state
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [inputLat, setInputLat] = useState<string>('');
  const [inputLng, setInputLng] = useState<string>('');
  const [manualFitBounds, setManualFitBounds] = useState<LatLngBoundsExpression | null>(null);

  // Reference layers state
  const [activeLayers, setActiveLayers] = useState<Record<LayerType, boolean>>({
    roads: false,
    buildings: false,
    settlements: false,
    admin_boundaries: false,
    infrastructure: false,
  });
  const [layerFeatures, setLayerFeatures] = useState<Partial<Record<LayerType, LayerFeatureCollection>>>({});
  const [isLoadingLayers, setIsLoadingLayers] = useState<boolean>(false);
  const [isTruncated, setIsTruncated] = useState<boolean>(false);
  const [currentZoom, setCurrentZoom] = useState<number>(DEFAULT_ZOOM);

  // Error state
  const [error, setError] = useState<ApiError | null>(null);

  // Load all assessments for selection
  useEffect(() => {
    let ignore = false;
    async function loadAssessmentsList() {
      try {
        const data = await fetchAssessments({ limit: 100 });
        if (!ignore) {
          setAssessments(data.items);
          if (!selectedAssessmentId && data.items.length > 0) {
            const firstGeoref = data.items.find((a) => a.is_georeferenced && a.status === 'completed');
            if (firstGeoref) {
              setSelectedAssessmentId(firstGeoref.assessment_id);
            }
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
        }
      }
    }
    loadAssessmentsList();
    return () => {
      ignore = true;
    };
  }, [selectedAssessmentId]);

  // When assessment selection changes, fetch detail, mask GeoJSON, and exposure report
  useEffect(() => {
    setSearchParams(selectedAssessmentId ? { assessment: selectedAssessmentId } : {});
    let ignore = false;

    async function loadSelectedAssessment() {
      if (!selectedAssessmentId) {
        if (!ignore) {
          setSelectedAssessment(null);
          setMaskGeoJson(null);
          setExposedGeoJson(null);
        }
        return;
      }

      try {
        const assess = await fetchAssessment(selectedAssessmentId);
        if (ignore) return;
        setSelectedAssessment(assess);

        if (assess.is_georeferenced && assess.status === 'completed') {
          // Fit map to assessment overlay bounds
          if (assess.overlay_bounds) {
            setManualFitBounds(assess.overlay_bounds as LatLngBoundsExpression);
          }

          // Fetch mask polygons and exposed features in parallel
          const [maskData, expGeoData] = await Promise.all([
            fetchAssessmentMaskGeoJson(selectedAssessmentId).catch(() => null),
            fetchAssessmentExposureGeoJson(selectedAssessmentId).catch(() => null),
          ]);

          if (!ignore) {
            setMaskGeoJson(maskData);
            setExposedGeoJson(expGeoData);
          }
        } else {
          if (!ignore) {
            setMaskGeoJson(null);
            setExposedGeoJson(null);
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
        }
      }
    }

    loadSelectedAssessment();
    return () => {
      ignore = true;
    };
  }, [selectedAssessmentId, setSearchParams]);

  // Debounced query of active reference layers when map viewport moves
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleViewportChange = useMemo(
    () => (bbox: [number, number, number, number], zoom: number) => {
      setCurrentZoom(zoom);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(async () => {
        const enabledTypes = (Object.keys(activeLayers) as LayerType[]).filter(
          (t) => activeLayers[t]
        );

        if (enabledTypes.length === 0 || zoom < MIN_ZOOM_FOR_LAYERS) {
          setLayerFeatures({});
          setIsTruncated(false);
          return;
        }

        setIsLoadingLayers(true);
        let anyTruncated = false;
        const newFeatures: Partial<Record<LayerType, LayerFeatureCollection>> = {};

        try {
          await Promise.all(
            enabledTypes.map(async (layerType) => {
              try {
                const res = await fetchLayerFeatures(layerType, bbox, 1000);
                newFeatures[layerType] = res;
                if (res.truncated) {
                  anyTruncated = true;
                }
              } catch {
                // Ignore layer fetch failure
              }
            })
          );
          setLayerFeatures(newFeatures);
          setIsTruncated(anyTruncated);
        } finally {
          setIsLoadingLayers(false);
        }
      }, 300);
    },
    [activeLayers]
  );

  const handleLocationSelect = (lat: number, lng: number) => {
    setSelectedCoords({ lat, lng });
    setInputLat(lat.toFixed(5));
    setInputLng(lng.toFixed(5));
  };

  const handleManualCoordsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(inputLat);
    const lng = parseFloat(inputLng);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      setSelectedCoords({ lat, lng });
      setManualFitBounds([[lat - 0.01, lng - 0.01], [lat + 0.01, lng + 0.01]]);
    }
  };

  const toggleLayer = (layerType: LayerType) => {
    setActiveLayers((prev) => ({ ...prev, [layerType]: !prev[layerType] }));
  };

  // Convert overlay_bounds to Leaflet LatLngBoundsExpression
  const leafletOverlayBounds: LatLngBoundsExpression | null = useMemo(() => {
    if (!selectedAssessment?.overlay_bounds) return null;
    return selectedAssessment.overlay_bounds as LatLngBoundsExpression;
  }, [selectedAssessment]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Map</h1>
      </div>

      {assessments.length === 0 && !error && (
        <div className="alert alert-warning" style={{ marginBottom: '0.25rem' }}>
          <strong>No recent observation for this area. This does not mean the area is safe.</strong>
        </div>
      )}

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Main Layout: Sidebar Stacks Above Map on Narrow Screens */}
      <div className="map-page-layout">
        {/* Controls Sidebar */}
        <div className="map-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Assessment Selector Card */}
          <div className="card" style={{ padding: '1rem', margin: 0 }}>
            <h2 className="card-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>
              Assessment selection
            </h2>
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label className="form-label" htmlFor="assessment-select">
                Active assessment
              </label>
              <select
                id="assessment-select"
                className="form-select"
                value={selectedAssessmentId}
                onChange={(e) => setSelectedAssessmentId(e.target.value)}
              >
                <option value="">-- Select an assessment --</option>
                {assessments.map((a) => (
                  <option key={a.assessment_id} value={a.assessment_id}>
                    {a.source_name} ({a.hazard_type === 'flood' ? 'Flood' : 'Landslide'}{!a.is_georeferenced ? ', non-georeferenced' : ''})
                  </option>
                ))}
              </select>
            </div>

            {selectedAssessment && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  <span className="stat-label" style={{ textTransform: 'capitalize' }}>
                    {selectedAssessment.hazard_type}
                  </span>
                  {!selectedAssessment.is_georeferenced && (
                    <span className="badge-nodata">Non-Georeferenced</span>
                  )}
                </div>

                {!selectedAssessment.is_georeferenced ? (
                  <div className="alert alert-warning" style={{ padding: '0.75rem', fontSize: '0.85rem' }}>
                    <strong>Non-georeferenced Assessment</strong>
                    <p style={{ marginTop: '0.25rem' }}>
                      This input lacks geographical coordinates (CRS) and cannot be displayed on a spatial map.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                      <div><strong>Source:</strong> {selectedAssessment.source_name}</div>
                      <div>
                        <strong>Hazard Area:</strong>{' '}
                        {selectedAssessment.summary?.hazard_area_m2
                          ? `${(selectedAssessment.summary.hazard_area_m2 / 1_000_000).toFixed(2)} km²`
                          : 'N/A'}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '100%', marginBottom: '0.75rem' }}
                      onClick={() => {
                        if (selectedAssessment.overlay_bounds) {
                          setManualFitBounds(selectedAssessment.overlay_bounds as LatLngBoundsExpression);
                        }
                      }}
                    >
                      Zoom to assessment
                    </button>

                    {/* Layer Toggles for Selected Assessment */}
                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', fontSize: '0.85rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={showOverlay}
                          onChange={(e) => setShowOverlay(e.target.checked)}
                        />
                        <span>Raster overlay ({selectedAssessment.hazard_type})</span>
                      </label>

                      {showOverlay && (
                        <div style={{ paddingLeft: '1.5rem', marginBottom: '0.5rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            <span>Opacity</span>
                            <span>{Math.round(overlayOpacity * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0.1"
                            max="1"
                            step="0.05"
                            value={overlayOpacity}
                            onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                            style={{ width: '100%' }}
                          />
                        </div>
                      )}

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={showMaskPolygons}
                          onChange={(e) => setShowMaskPolygons(e.target.checked)}
                        />
                        <span>Hazard mask polygons</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={showFootprint}
                          onChange={(e) => setShowFootprint(e.target.checked)}
                        />
                        <span>Footprint boundary</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={showExposedHighlights}
                          onChange={(e) => setShowExposedHighlights(e.target.checked)}
                        />
                        <span>Highlight exposed features ({exposedGeoJson?.features?.length || 0})</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reference Layers Card */}
          <div className="card" style={{ padding: '1rem', margin: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                OpenStreetMap layers
              </h3>
              {isLoadingLayers && <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)' }}>Loading...</span>}
            </div>

            {currentZoom < MIN_ZOOM_FOR_LAYERS ? (
              <p style={{ fontSize: '0.8rem', color: 'var(--status-warning-text)', marginBottom: '0.5rem' }}>
                Zoom in (level 13+) to inspect OpenStreetMap reference layers. (Current: {currentZoom})
              </p>
            ) : isTruncated ? (
              <div className="alert alert-warning" style={{ padding: '0.5rem', fontSize: '0.75rem', marginBottom: '0.5rem' }}>
                Feature limit reached for current viewport. Zoom in for complete coverage.
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
              {(['roads', 'buildings', 'settlements', 'admin_boundaries', 'infrastructure'] as LayerType[]).map((t) => (
                <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={activeLayers[t]}
                    onChange={() => toggleLayer(t)}
                  />
                  <span
                    style={{
                      display: 'inline-block',
                      width: '12px',
                      height: '12px',
                      borderRadius: '2px',
                      backgroundColor: LAYER_COLORS[t],
                    }}
                  />
                  <span style={{ textTransform: 'capitalize' }}>{t.replace('_', ' ')}</span>
                  {layerFeatures[t]?.features && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                      ({layerFeatures[t]?.features.length})
                    </span>
                  )}
                </label>
              ))}
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.6rem', lineHeight: 1.4 }}>
              Data © OpenStreetMap contributors (ODbL 1.0). Map data may be incomplete.
            </p>
          </div>

          {/* Coordinate Inspector Card */}
          <div className="card" style={{ padding: '1rem', margin: 0 }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              Coordinate inspector
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              Click anywhere on the map or enter coordinates to locate.
            </p>
            <form onSubmit={handleManualCoordsSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }} htmlFor="coord-lat">
                    Latitude
                  </label>
                  <input
                    id="coord-lat"
                    type="number"
                    step="any"
                    placeholder="e.g. 23.25"
                    className="form-input"
                    value={inputLat}
                    onChange={(e) => setInputLat(e.target.value)}
                    style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }} htmlFor="coord-lng">
                    Longitude
                  </label>
                  <input
                    id="coord-lng"
                    type="number"
                    step="any"
                    placeholder="e.g. 77.41"
                    className="form-input"
                    value={inputLng}
                    onChange={(e) => setInputLng(e.target.value)}
                    style={{ padding: '0.4rem 0.5rem', fontSize: '0.85rem' }}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
                Go to coordinates
              </button>
            </form>
            {selectedCoords && (
              <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Selected: <strong>{selectedCoords.lat.toFixed(5)}° N, {selectedCoords.lng.toFixed(5)}° E</strong>
              </div>
            )}
          </div>

          {/* Map Legend */}
          <div className="card" style={{ padding: '1rem', margin: 0 }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              Legend
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ width: '14px', height: '14px', backgroundColor: '#1e90ff', opacity: 0.85, borderRadius: '2px' }} />
                <span>Water outside usual water bodies</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ width: '14px', height: '14px', backgroundColor: '#00a8cc', opacity: 0.75, borderRadius: '2px' }} />
                <span>Permanent water (JRC GSW)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ width: '14px', height: '14px', backgroundColor: '#e65100', opacity: 0.85, borderRadius: '2px' }} />
                <span>Landslide hazard area</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ width: '14px', height: '14px', border: '2px dashed #f59e0b', borderRadius: '2px' }} />
                <span>Footprint boundary</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ width: '14px', height: '14px', backgroundColor: '#ef4444', borderRadius: '50%' }} />
                <span>Potential exposure</span>
              </div>
            </div>
          </div>

          {/* Text summary beside map */}
          <div className="card" style={{ padding: '1rem', margin: 0 }} aria-label="Map text summary">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.45rem' }}>
              Map text summary
            </h3>
            {selectedAssessment ? (
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Showing published {selectedAssessment.hazard_type} observation{' '}
                <strong>{selectedAssessment.source_name}</strong> (captured{' '}
                {selectedAssessment.acquisition_time
                  ? new Date(selectedAssessment.acquisition_time).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    }) + ' IST'
                  : 'time unrecorded'}
                ). Usable radar data:{' '}
                {selectedAssessment.summary?.usable_data_percent != null
                  ? `${selectedAssessment.summary.usable_data_percent.toFixed(1)}%`
                  : 'N/A'}
                . Water outside usual water bodies indicates potential surface water only, not confirmed damage or closed roads.
              </p>
            ) : (
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                No published hazard overlay is currently selected. Base map shows OpenStreetMap contributors data (may be incomplete).
              </p>
            )}
          </div>
        </div>

        {/* Leaflet Map Container */}
        <div
          className="card map-container-wrap"
          style={{
            padding: 0,
            margin: 0,
            overflow: 'hidden',
            height: 'calc(100vh - 170px)',
            minHeight: '600px',
            position: 'relative',
          }}
        >
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            style={{ width: '100%', height: '100%' }}
            scrollWheelZoom={true}
          >
            <TileLayer url={BASE_TILE_URL} attribution={TILE_ATTRIBUTION} />
            <ScaleControl position="bottomleft" metric={true} imperial={false} />

            <MapClickHandler onLocationSelect={handleLocationSelect} />
            <MapViewportSync onViewportChange={handleViewportChange} />
            <FitBoundsHandler bounds={manualFitBounds} />

            {/* Clicked location marker */}
            {selectedCoords && (
              <CircleMarker
                center={[selectedCoords.lat, selectedCoords.lng]}
                radius={8}
                pathOptions={{ color: '#ffffff', fillColor: '#3b82f6', fillOpacity: 0.9, weight: 2 }}
              >
                <Popup>
                  <div style={{ fontSize: '0.85rem' }}>
                    <strong>Selected Location</strong>
                    <div>Lat: {selectedCoords.lat.toFixed(5)}</div>
                    <div>Lng: {selectedCoords.lng.toFixed(5)}</div>
                  </div>
                </Popup>
              </CircleMarker>
            )}

            {/* Assessment Raster Overlay */}
            {selectedAssessment?.is_georeferenced &&
              showOverlay &&
              leafletOverlayBounds && (
                <ImageOverlay
                  url={getOverlayImageUrl(selectedAssessment.assessment_id)}
                  bounds={leafletOverlayBounds}
                  opacity={overlayOpacity}
                />
              )}

            {/* Assessment Footprint Outline */}
            {selectedAssessment?.is_georeferenced &&
              showFootprint &&
              selectedAssessment.location && (
                <LeafletGeoJSON
                  key={`footprint-${selectedAssessment.assessment_id}`}
                  data={selectedAssessment.location as unknown as GeoJSON.GeoJsonObject}
                  style={{
                    color: '#f59e0b',
                    weight: 2,
                    dashArray: '5, 5',
                    fillOpacity: 0.05,
                    fillColor: '#f59e0b',
                  }}
                >
                  <Popup>
                    <div style={{ fontSize: '0.85rem' }}>
                      <strong>Assessment Footprint</strong>
                      <div>ID: {selectedAssessment.assessment_id}</div>
                      <div>Source: {selectedAssessment.source_name}</div>
                      <div>Hazard: {selectedAssessment.hazard_type}</div>
                    </div>
                  </Popup>
                </LeafletGeoJSON>
              )}

            {/* Assessment Mask Polygons */}
            {selectedAssessment?.is_georeferenced &&
              showMaskPolygons &&
              maskGeoJson && (
                <LeafletGeoJSON
                  key={`mask-${selectedAssessment.assessment_id}`}
                  data={maskGeoJson}
                  style={{
                    color: selectedAssessment.hazard_type === 'flood' ? '#2563eb' : '#c2410c',
                    weight: 1.5,
                    fillColor: selectedAssessment.hazard_type === 'flood' ? '#3b82f6' : '#ea580c',
                    fillOpacity: 0.35,
                  }}
                >
                  <Popup>
                    <div style={{ fontSize: '0.85rem' }}>
                      <strong>Hazard mask</strong>
                      <div>Type: {selectedAssessment.hazard_type}</div>
                    </div>
                  </Popup>
                </LeafletGeoJSON>
              )}

            {/* Exposed Features Highlight */}
            {showExposedHighlights && selectedAssessment && exposedGeoJson && (
              <LeafletGeoJSON
                key={`exposed-${selectedAssessment.assessment_id}-${exposedGeoJson.features.length}`}
                data={exposedGeoJson}
                style={{
                  color: '#ef4444',
                  weight: 3,
                  fillColor: '#ef4444',
                  fillOpacity: 0.5,
                }}
                pointToLayer={(_feat, latlng) => {
                  return L.circleMarker(latlng, {
                    radius: 7,
                    fillColor: '#ef4444',
                    color: '#ffffff',
                    weight: 2,
                    fillOpacity: 0.9,
                  });
                }}
                onEachFeature={(feature, layer) => {
                  const name = feature.properties?.name ? String(feature.properties.name) : 'Unnamed Feature';
                  const expPercent = feature.properties?.exposure_percent;
                  layer.bindPopup(() => {
                    const div = document.createElement('div');
                    div.style.fontSize = '0.85rem';

                    const title = document.createElement('strong');
                    title.textContent = name;
                    div.appendChild(title);

                    const expP = document.createElement('div');
                    expP.style.color = '#ef4444';
                    expP.style.fontWeight = 'bold';
                    expP.style.marginTop = '0.2rem';
                    expP.textContent = `Potential exposure: ${
                      expPercent !== undefined && expPercent !== null
                        ? Number(expPercent).toFixed(1) + '%'
                        : 'Overlap detected'
                    }`;
                    div.appendChild(expP);

                    return div;
                  });
                }}
              />
            )}

            {/* OpenStreetMap Reference Layers */}
            {currentZoom >= MIN_ZOOM_FOR_LAYERS &&
              (Object.keys(activeLayers) as LayerType[]).map((layerType) => {
                if (!activeLayers[layerType]) return null;
                const col = layerFeatures[layerType];
                if (!col || !col.features || col.features.length === 0) return null;

                return (
                  <LeafletGeoJSON
                    key={`layer-${layerType}-${col.features.length}-${currentZoom}`}
                    data={col as unknown as GeoJSON.GeoJsonObject}
                    style={(feature) => {
                      const isLine =
                        feature?.geometry?.type === 'LineString' ||
                        feature?.geometry?.type === 'MultiLineString';
                      return {
                        color: LAYER_COLORS[layerType],
                        weight: isLine ? 3 : 1.5,
                        fillColor: LAYER_COLORS[layerType],
                        fillOpacity: 0.3,
                      };
                    }}
                    pointToLayer={(_feat, latlng) => {
                      return L.circleMarker(latlng, {
                        radius: 6,
                        fillColor: LAYER_COLORS[layerType],
                        color: '#ffffff',
                        weight: 1.5,
                        fillOpacity: 0.8,
                      });
                    }}
                    onEachFeature={(feature, layer) => {
                      const name = feature.properties?.name ? String(feature.properties.name) : 'Unnamed Feature';
                      const props = feature.properties || {};
                      layer.bindPopup(() => {
                        const div = document.createElement('div');
                        div.style.fontSize = '0.85rem';

                        const title = document.createElement('strong');
                        title.textContent = name;
                        div.appendChild(title);

                        const typeP = document.createElement('div');
                        typeP.textContent = `Layer: ${layerType.replace('_', ' ')}`;
                        div.appendChild(typeP);

                        if (props.source) {
                          const srcP = document.createElement('div');
                          srcP.style.fontSize = '0.75rem';
                          srcP.style.color = '#94a3b8';
                          srcP.textContent = `Source: ${String(props.source)}`;
                          div.appendChild(srcP);
                        }

                        return div;
                      });
                    }}
                  />
                );
              })}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};
