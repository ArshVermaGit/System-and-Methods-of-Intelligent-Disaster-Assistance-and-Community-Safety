import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { FloodPage } from '../pages/FloodPage';
import { LandslidePage } from '../pages/LandslidePage';
import * as apiModule from '../lib/api';
import type { Assessment } from '../types/api';

vi.mock('../components/MapView', async () => {
  const actual = await vi.importActual<typeof import('../components/Placeholder')>(
    '../components/Placeholder'
  );
  return {
    MapView: ({
      status = 'ready',
      unavailableText = 'Map is not available.',
      safetyNote,
      officialSource,
      assessment,
    }: {
      status?: 'loading' | 'unavailable' | 'timeout' | 'ready';
      unavailableText?: string;
      safetyNote?: string;
      officialSource?: { label: string; url: string };
      assessment?: Assessment | null;
    }) =>
      status !== 'ready' ? (
        <actual.Placeholder
          status={status}
          variant="map"
          unavailableText={unavailableText}
          safetyNote={safetyNote}
          officialSource={officialSource}
        />
      ) : (
        <div data-testid="hazard-map" data-assessment={assessment?.assessment_id || ''} />
      ),
  };
});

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

  it('FloodPage renders MapView, published observation, legend, and offline flood safety', async () => {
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

    await waitFor(() => {
      expect(screen.getByTestId('hazard-map')).toBeInTheDocument();
    });
    expect(screen.getByText(/1\.50 km²/)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Water outside usual water bodies/i).length
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole('heading', { level: 2, name: /Flood safety guidance/i })
    ).toBeInTheDocument();
    expect(document.getElementById('flood-file-input')).toBeNull();
  });

  it('FloodPage renders Map and Flood placeholders cleanly when backend is switched off', async () => {
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockRejectedValue(new Error('offline'));
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Map is not available\./i)).toBeInTheDocument();
      expect(screen.getByText(/Flood data is not available\./i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/This does not mean the area is safe\./i).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { level: 2, name: /Flood safety guidance/i })
    ).toBeInTheDocument();
  });

  it('LandslidePage renders unavailable notice, GSI Bhusanket link, and static NDMA safety guidance', () => {
    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Landslide data is not available\./i)).toBeInTheDocument();
    expect(screen.getByText(/This does not mean the area is safe\./i)).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /GSI Bhusanket Portal/i })[0]
    ).toHaveAttribute('href', 'https://bhusanket.gsi.gov.in/');
    expect(
      screen.getByRole('heading', { level: 2, name: /Landslide safety guidance/i })
    ).toBeInTheDocument();
  });
});
