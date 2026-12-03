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
}

const FitBoundsHandler: React.FC<FitBoundsHandlerProps> = ({ bounds }) => {
  const map = useMap();

  useEffect(() => {
    if (bounds) {
      try {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
      } catch {
        // Ignore invalid bounds
      }
    }
  }, [map, bounds]);

  return null;
};

export interface HazardMapProps {
  assessment?: Assessment | null;
  maskGeoJson?: GeoJSON.FeatureCollection | null;
  center?: [number, number];
  zoom?: number;
  height?: string;
}

export const HazardMap: React.FC<HazardMapProps> = ({
  assessment = null,
  maskGeoJson = null,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
  height = '420px',
}) => {
  const overlayBounds: LatLngBoundsExpression | null = useMemo(() => {
    if (!assessment?.is_georeferenced || !assessment.overlay_bounds) {
      return null;
    }
    return assessment.overlay_bounds as LatLngBoundsExpression;
  }, [assessment]);

  return (
    <div
      style={{
        width: '100%',
        height,
        border: '1px solid #333333',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ width: '100%', height: '100%' }}
        scrollWheelZoom={true}
      >
        <TileLayer url={BASE_TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ScaleControl position="bottomleft" metric={true} imperial={false} />
        <FitBoundsHandler bounds={overlayBounds} />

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
              color: assessment.hazard_type === 'flood' ? '#2563eb' : '#c2410c',
              weight: 1.5,
              fillColor: assessment.hazard_type === 'flood' ? '#3b82f6' : '#ea580c',
              fillOpacity: 0.35,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};
