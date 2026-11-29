import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router';
import { MapPage } from '../pages/MapPage';
import * as apiModule from '../lib/api';
import type {
  Assessment,
  AssessmentsListResponse,
  LayerFeatureCollection,
} from '../types/api';

interface MockContainerProps {
  children?: React.ReactNode;
  center?: unknown;
  zoom?: unknown;
}
interface MockTileProps {
  url?: string;
  attribution?: string;
}
interface MockOverlayProps {
  url?: string;
  bounds?: unknown;
  opacity?: number;
}
interface MockGeoJSONProps {
  data?: { features?: unknown[] };
  style?: unknown;
}
interface MockMarkerProps {
  center?: unknown;
  children?: React.ReactNode;
}
interface MockScaleProps {
  position?: string;
}

// Mock react-leaflet so Leaflet DOM-dependent canvas/SVG renders cleanly in jsdom
vi.mock('react-leaflet', () => {
  return {
    MapContainer: ({ children, center, zoom }: MockContainerProps) => (
      <div data-testid="map-container" data-center={JSON.stringify(center)} data-zoom={zoom}>
        {children}
      </div>
    ),
    TileLayer: ({ url, attribution }: MockTileProps) => (
      <div data-testid="tile-layer" data-url={url} data-attribution={attribution} />
    ),
    ImageOverlay: ({ url, bounds, opacity }: MockOverlayProps) => (
      <div
        data-testid="image-overlay"
        data-url={url}
        data-bounds={JSON.stringify(bounds)}
        data-opacity={opacity}
      />
    ),
    GeoJSON: ({ data, style }: MockGeoJSONProps) => (
      <div
        data-testid="leaflet-geojson"
        data-count={data?.features ? data.features.length : 1}
        data-style={JSON.stringify(typeof style === 'function' ? (style as (d: unknown) => unknown)(data) : style)}
      />
    ),
    CircleMarker: ({ center, children }: MockMarkerProps) => (
      <div data-testid="circle-marker" data-center={JSON.stringify(center)}>
        {children}
      </div>
    ),
    Popup: ({ children }: { children?: React.ReactNode }) => <div data-testid="leaflet-popup">{children}</div>,
    ScaleControl: ({ position }: MockScaleProps) => <div data-testid="scale-control" data-position={position} />,
    useMap: () => ({
      fitBounds: vi.fn(),
      getBounds: () => ({
        getWest: () => 77.3,
        getSouth: () => 23.2,
        getEast: () => 77.5,
        getNorth: () => 23.4,
      }),
      getZoom: () => 14,
      on: vi.fn(),
      off: vi.fn(),
    }),
    useMapEvents: () => null,
  };
});

const mockGeoreferencedFloodAssessment: Assessment = {
  assessment_id: 'flood-bhopal-001',
  hazard_type: 'flood',
  status: 'completed',
  source_name: 'Sentinel-1 Bhopal Scene',
  acquisition_time: '2026-11-29T08:00:00Z',
  processing_time: '2026-11-29T08:05:00Z',
  created_at: '2026-11-29T08:00:00Z',
  processing_duration_ms: 3500,
  is_georeferenced: true,
  location: {
    type: 'Polygon',
    coordinates: [
      [
        [77.3, 23.2],
        [77.5, 23.2],
        [77.5, 23.4],
        [77.3, 23.4],
        [77.3, 23.2],
      ],
    ],
  },
  bounds: [77.3, 23.2, 77.5, 23.4],
  overlay_bounds: [
    [23.2001, 77.3001],
    [23.3999, 77.4999],
  ],
  result_path: 'results/flood/flood-bhopal-001',
  is_mock: true,
  model_version: 'mock-flood-v1',
  summary: {
    valid_pixel_count: 50000,
    hazard_pixel_count: 7500,
    hazard_fraction: 0.15,
    hazard_area_m2: 2450000,
    threshold: 0.5,
  },
  links: {
    overlay: '/api/assessments/flood-bhopal-001/overlay.png',
    mask_geojson: '/api/assessments/flood-bhopal-001/mask.geojson',
    mask: '/api/assessments/flood-bhopal-001/files/mask',
    probability: '/api/assessments/flood-bhopal-001/files/probability',
  },
  error: null,
};

const mockNonGeoreferencedLandslideAssessment: Assessment = {
  assessment_id: 'landslide-patch-002',
  hazard_type: 'landslide',
  status: 'completed',
  source_name: 'Landslide4Sense Patch #99',
  acquisition_time: null,
  processing_time: '2026-11-29T08:10:00Z',
  created_at: '2026-11-29T08:10:00Z',
  processing_duration_ms: 1200,
  is_georeferenced: false,
  location: null,
  bounds: null,
  overlay_bounds: null,
  result_path: 'results/landslide/landslide-patch-002',
  is_mock: true,
  model_version: 'mock-landslide-v1',
  summary: {
    valid_pixel_count: 16384,
    hazard_pixel_count: 600,
    hazard_fraction: 0.0366,
    hazard_area_m2: null,
    threshold: 0.5,
  },
  links: {
    overlay: null,
    mask_geojson: null,
    mask: '/api/assessments/landslide-patch-002/files/mask',
    probability: '/api/assessments/landslide-patch-002/files/probability',
  },
  error: null,
};

const mockAssessmentsList: AssessmentsListResponse = {
  items: [mockGeoreferencedFloodAssessment, mockNonGeoreferencedLandslideAssessment],
  total: 2,
  limit: 100,
  offset: 0,
};

const mockMaskGeoJson: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { hazard: 1 },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [77.35, 23.25],
            [77.45, 23.25],
            [77.45, 23.35],
            [77.35, 23.35],
            [77.35, 23.25],
          ],
        ],
      },
    },
  ],
};

const mockExposedGeoJson: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        feature_id: 1,
        layer_type: 'buildings',
        name: 'District Hospital',
        exposure_percent: 65.5,
      },
      geometry: {
        type: 'Point',
        coordinates: [77.4, 23.3],
      },
    },
  ],
};

const mockRoadsCollection: LayerFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 1,
      properties: { name: 'Bhopal Bypass Road', source: '© OpenStreetMap contributors' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [77.3, 23.2],
          [77.5, 23.4],
        ],
      },
    },
  ],
  truncated: true, // test truncation flag
};

describe('Interactive GIS Map Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders map with base OSM tile layer and attribution', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockGeoreferencedFloodAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue(mockMaskGeoJson);
    vi.spyOn(apiModule, 'fetchAssessmentExposureGeoJson').mockResolvedValue(mockExposedGeoJson);

    render(
      <MemoryRouter initialEntries={['/map']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /interactive gis hazard map/i })).toBeInTheDocument();

    const tileLayer = screen.getByTestId('tile-layer');
    expect(tileLayer).toBeInTheDocument();
    expect(tileLayer.getAttribute('data-attribution')).toContain('OpenStreetMap');
  });

  it('passes overlay_bounds unchanged to Leaflet ImageOverlay', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockGeoreferencedFloodAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue(mockMaskGeoJson);
    vi.spyOn(apiModule, 'fetchAssessmentExposureGeoJson').mockResolvedValue(mockExposedGeoJson);

    render(
      <MemoryRouter initialEntries={['/map?assessment=flood-bhopal-001']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      const overlay = screen.getByTestId('image-overlay');
      expect(overlay).toBeInTheDocument();
      // Verify exact bounds passed without manipulation: [[23.2001, 77.3001], [23.3999, 77.4999]]
      expect(overlay.getAttribute('data-bounds')).toBe(
        JSON.stringify([
          [23.2001, 77.3001],
          [23.3999, 77.4999],
        ])
      );
    });

    // Check mock badge is shown
    expect(screen.getByText(/mock result/i)).toBeInTheDocument();
  });

  it('never draws non-georeferenced assessment on map and displays warning notice', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockNonGeoreferencedLandslideAssessment);

    render(
      <MemoryRouter initialEntries={['/map?assessment=landslide-patch-002']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/non-georeferenced assessment/i)).toBeInTheDocument();
      expect(
        screen.getByText(/lacks geographical coordinates \(crs\) and cannot be displayed on a spatial map/i)
      ).toBeInTheDocument();
    });

    // Image overlay must never be drawn for non-georeferenced assessments
    expect(screen.queryByTestId('image-overlay')).toBeNull();
  });

  it('supports layer toggles and opacity slider', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockGeoreferencedFloodAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue(mockMaskGeoJson);
    vi.spyOn(apiModule, 'fetchAssessmentExposureGeoJson').mockResolvedValue(mockExposedGeoJson);

    render(
      <MemoryRouter initialEntries={['/map?assessment=flood-bhopal-001']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('image-overlay')).toBeInTheDocument();
    });

    // Toggle off Raster Overlay
    const overlayCheckbox = screen.getByLabelText(/raster overlay/i);
    fireEvent.click(overlayCheckbox);
    expect(screen.queryByTestId('image-overlay')).toBeNull();

    // Toggle back on
    fireEvent.click(overlayCheckbox);
    expect(screen.getByTestId('image-overlay')).toBeInTheDocument();

    // Adjust opacity slider
    const opacitySlider = screen.getByRole('slider');
    fireEvent.change(opacitySlider, { target: { value: '0.4' } });
    expect(screen.getByTestId('image-overlay').getAttribute('data-opacity')).toBe('0.4');
  });

  it('displays truncation notice when layer features exceed limit', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockGeoreferencedFloodAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue(mockMaskGeoJson);
    vi.spyOn(apiModule, 'fetchAssessmentExposureGeoJson').mockResolvedValue(mockExposedGeoJson);
    vi.spyOn(apiModule, 'fetchLayerFeatures').mockResolvedValue(mockRoadsCollection);

    render(
      <MemoryRouter initialEntries={['/map?assessment=flood-bhopal-001']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Turn on roads reference layer
    const roadsCheckbox = screen.getByRole('checkbox', { name: /roads/i });
    fireEvent.click(roadsCheckbox);

    await waitFor(() => {
      expect(
        screen.getByText(/feature limit reached for current viewport/i)
      ).toBeInTheDocument();
    });
  });

  it('updates coordinates when entering latitude and longitude manually', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(mockAssessmentsList);
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockGeoreferencedFloodAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue(mockMaskGeoJson);
    vi.spyOn(apiModule, 'fetchAssessmentExposureGeoJson').mockResolvedValue(mockExposedGeoJson);

    render(
      <MemoryRouter initialEntries={['/map']}>
        <Routes>
          <Route path="/map" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    );

    const latInput = screen.getByLabelText(/latitude/i);
    const lngInput = screen.getByLabelText(/longitude/i);
    const goBtn = screen.getByRole('button', { name: /go to coordinates/i });

    fireEvent.change(latInput, { target: { value: '23.25000' } });
    fireEvent.change(lngInput, { target: { value: '77.41000' } });
    fireEvent.click(goBtn);

    await waitFor(() => {
      expect(screen.getByText(/23.25000° N, 77.41000° E/i)).toBeInTheDocument();
    });
  });
});
