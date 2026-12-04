import React, { useEffect, useMemo } from 'react';
import type { LatLngBoundsExpression } from 'leaflet';
import {
  MapContainer,
  TileLayer,
  ImageOverlay,
  GeoJSON as LeafletGeoJSON,
  ScaleControl,
  useMap,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getOverlayImageUrl } from '../lib/api';
import type { Assessment } from '../types/api';
import { Placeholder, type OfficialSourceLink, type PlaceholderStatus } from './Placeholder';

const DEFAULT_CENTER_LAT = Number(import.meta.env.VITE_MAP_DEFAULT_LAT ?? 23.2599);
const DEFAULT_CENTER_LNG = Number(import.meta.env.VITE_MAP_DEFAULT_LNG ?? 77.4126);
const DEFAULT_CENTER: [number, number] = [
  Number.isNaN(DEFAULT_CENTER_LAT) ? 23.2599 : DEFAULT_CENTER_LAT,
  Number.isNaN(DEFAULT_CENTER_LNG) ? 77.4126 : DEFAULT_CENTER_LNG,
];
const DEFAULT_ZOOM = Number(import.meta.env.VITE_MAP_DEFAULT_ZOOM ?? 12) || 12;

const BASE_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors (<a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noreferrer">ODbL 1.0</a>)';

interface FitBoundsHandlerProps {
  bounds: LatLngBoundsExpression | null;
  center: [number, number];
  zoom: number;
}

const FitBoundsHandler: React.FC<FitBoundsHandlerProps> = ({ bounds, center, zoom }) => {
  const map = useMap();

  useEffect(() => {
    if (bounds) {
      try {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
        return;
      } catch {
        // Ignore invalid bounds
      }
    }
    try {
      map.setView(center, zoom);
    } catch {
      // Ignore map view update errors
    }
  }, [map, bounds, center, zoom]);

  return null;
};

export interface MapViewProps {
  status?: PlaceholderStatus;
  unavailableText?: string;
  safetyNote?: string;
  officialSource?: OfficialSourceLink;
  assessment?: Assessment | null;
  maskGeoJson?: GeoJSON.FeatureCollection | null;
  center?: [number, number];
  zoom?: number;
}

export const MapView: React.FC<MapViewProps> = ({
  status = 'ready',
  unavailableText = 'Map is not available.',
  safetyNote,
  officialSource,
  assessment = null,
  maskGeoJson = null,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
}) => {
  const overlayBounds: LatLngBoundsExpression | null = useMemo(() => {
    if (!assessment?.is_georeferenced || !assessment.overlay_bounds) {
      return null;
    }
    return assessment.overlay_bounds as LatLngBoundsExpression;
  }, [assessment]);

  if (status !== 'ready') {
    return (
      <Placeholder
        status={status}
        variant="map"
        unavailableText={unavailableText}
        safetyNote={safetyNote}
        officialSource={officialSource}
      />
    );
  }

  return (
    <div className="map-frame" data-testid="hazard-map">
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ width: '100%', height: '100%' }}
        scrollWheelZoom={true}
      >
        <TileLayer url={BASE_TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ScaleControl position="bottomleft" metric={true} imperial={false} />
        <FitBoundsHandler bounds={overlayBounds} center={center} zoom={zoom} />

        {assessment?.is_georeferenced && overlayBounds && (
          <ImageOverlay
            url={getOverlayImageUrl(assessment.assessment_id)}
            bounds={overlayBounds}
            opacity={0.75}
          />
        )}

        {assessment?.is_georeferenced && assessment.location && (
          <LeafletGeoJSON
            key={`footprint-${assessment.assessment_id}`}
            data={assessment.location as unknown as GeoJSON.GeoJsonObject}
            style={{
              color: '#f59e0b',
              weight: 2,
              dashArray: '5, 5',
              fillOpacity: 0.05,
              fillColor: '#f59e0b',
            }}
          />
        )}

        {assessment?.is_georeferenced && maskGeoJson && (
          <LeafletGeoJSON
            key={`mask-${assessment.assessment_id}`}
            data={maskGeoJson}
            style={{
              color: '#0000EE',
              weight: 1.5,
              fillColor: '#0000EE',
              fillOpacity: 0.35,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};
