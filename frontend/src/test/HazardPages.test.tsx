import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { FloodPage } from '../pages/FloodPage';
import { LandslidePage } from '../pages/LandslidePage';
import * as apiModule from '../lib/api';
import type { Assessment } from '../types/api';

vi.mock('../components/HazardMap', () => ({
  HazardMap: ({ assessment }: { assessment?: Assessment | null }) => (
    <div data-testid="hazard-map" data-assessment={assessment?.assessment_id || ''} />
  ),
}));

const publishedFlood: Assessment = {
  assessment_id: 'pub-flood-001',
  hazard_type: 'flood',
  status: 'completed',
  publication_status: 'published',
  source_name: 'Copernicus Sentinel-1 (Bhopal)',
  acquisition_time: '2026-08-14T06:30:00Z',
  processing_time: '2026-08-14T06:35:00Z',
  processing_duration_ms: 4200,
  model_version: 'v2',
  is_georeferenced: true,
  location: null,
  bounds: [77.2, 23.1, 77.55, 23.35],
  overlay_bounds: [
    [23.1, 77.2],
    [23.35, 77.55],
  ],
  summary: {
    hazard_pixel_count: 1500,
    valid_pixel_count: 10000,
    usable_data_percent: 96.5,
    hazard_fraction: 0.15,
    hazard_area_m2: 1500000,
    inundated_water_area_m2: 1500000,
    permanent_water_area_m2: 500000,
    all_water_area_m2: 2000000,
    threshold: 0.35,
    permanent_water_threshold: 80,
    permanent_water_attribution: 'Source: EC JRC/Google (Pekel et al. 2016)',
  },
  links: {
    overlay: '/api/assessments/pub-flood-001/overlay.png',
    mask_geojson: '/api/assessments/pub-flood-001/mask.geojson',
    mask: '/api/assessments/pub-flood-001/files/mask',
    probability: '/api/assessments/pub-flood-001/files/probability',
  },
  error: null,
  created_at: '2026-08-14T06:35:00Z',
};

describe('FloodPage & LandslidePage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('FloodPage renders HazardMap, published observation, legend, and offline flood safety', async () => {
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue({
      available: true,
      data: [],
      source: 'NIRVYX Configured Monitoring Areas',
      updatedAt: null,
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: {
        items: [publishedFlood],
        total: 1,
        limit: 20,
        offset: 0,
      },
      source: 'NIRVYX Satellite Observations',
      updatedAt: '2026-08-14T06:35:00Z',
    });
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue({
      type: 'FeatureCollection',
      features: [],
    });

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    expect(screen.getByTestId('hazard-map')).toBeInTheDocument();
    expect(screen.getByText(/Water outside usual water bodies/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/1\.50 km²/)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { level: 2, name: /Flood safety guidance/i })).toBeInTheDocument();
    expect(document.getElementById('flood-file-input')).toBeNull();
  });

  it('FloodPage shows Flood data is not available when backend reports unavailable or fails', async () => {
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue({
      available: true,
      data: [],
      source: 'NIRVYX Configured Monitoring Areas',
      updatedAt: null,
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: false,
      data: {
        items: [],
        total: 0,
        limit: 20,
        offset: 0,
      },
      source: 'NIRVYX Satellite Observations',
      updatedAt: null,
    });

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Flood data is not available\./i)).toBeInTheDocument();
    });
    expect(screen.getByText(/This does not mean the area is safe\./i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Flood safety guidance/i })).toBeInTheDocument();
  });

  it('LandslidePage renders unavailable notice, GSI Bhusanket link, and static NDMA safety guidance', () => {
    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Satellite landslide assessment is not yet available/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /GSI Bhusanket Portal/i })).toHaveAttribute(
      'href',
      'https://bhusanket.gsi.gov.in/'
    );
    expect(screen.getByRole('heading', { level: 2, name: /Landslide safety guidance/i })).toBeInTheDocument();
  });
});
