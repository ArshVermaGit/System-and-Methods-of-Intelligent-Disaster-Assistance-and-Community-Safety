import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import * as apiModule from '../lib/api';
import { observationCoversCity } from '../lib/locations';
import { FloodPage } from '../pages/FloodPage';
import { LandslidePage } from '../pages/LandslidePage';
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
      center,
    }: {
      status?: 'loading' | 'unavailable' | 'timeout' | 'ready';
      unavailableText?: string;
      safetyNote?: string;
      officialSource?: { label: string; url: string };
      assessment?: Assessment | null;
      center?: [number, number];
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
        <div
          data-testid="hazard-map"
          data-assessment={assessment?.assessment_id || ''}
          data-center={center ? `${center[0].toFixed(2)},${center[1].toFixed(2)}` : ''}
        />
      ),
  };
});

const publishedBhopalFlood: Assessment = {
  assessment_id: 'pub-flood-001',
  hazard_type: 'flood',
  status: 'completed',
  publication_status: 'published',
  area_id: 'bhopal',
  source_name: 'Copernicus Sentinel-1 (Bhopal)',
  acquisition_time: '2026-08-14T06:30:00Z',
  processing_time: '2026-08-14T06:35:00Z',
  processing_duration_ms: 4200,
  model_version: 'v2',
  is_georeferenced: true,
  location: {
    type: 'Polygon',
    coordinates: [
      [
        [77.2, 23.1],
        [77.55, 23.1],
        [77.55, 23.35],
        [77.2, 23.35],
        [77.2, 23.1],
      ],
    ],
  },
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

  it('renders base map immediately before city selection without redundant prompt and renders 4 Flood safety colour blocks', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: { items: [publishedBhopalFlood], total: 1, limit: 100, offset: 0 },
      source: 'NIRVYX Satellite Observations',
      updatedAt: '2026-08-14T06:35:00Z',
    });

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('hazard-map')).toHaveAttribute('data-assessment', '');
    });
    expect(screen.queryByText('Search for a city.')).toBeNull();
    expect(screen.queryByText(/1\.50 km²/)).toBeNull();
    expect(screen.getByText('Past satellite observation. Not a forecast or live warning.')).toBeInTheDocument();

    // 4 colour blocks: Prepare, When likely, Evacuating, After
    expect(screen.getByText('Prepare')).toBeInTheDocument();
    expect(screen.getByText('When likely')).toBeInTheDocument();
    expect(screen.getByText('Evacuating')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NDMA floods' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'IMD Agrimet flood sheet' })).toBeInTheDocument();
  });

  it('filters published flood observations strictly by city radar coverage and resolves flood helplines', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: { items: [publishedBhopalFlood], total: 1, limit: 100, offset: 0 },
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

    const searchInput = screen.getByRole('combobox', { name: /Search city in India/i });

    // Select Bhopal -> shows Bhopal radar observation + MP/National helplines
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Bhopal' } });
    fireEvent.click((await screen.findAllByRole('option', { name: /^Bhopal —/i }))[0]);

    await waitFor(() => {
      expect(screen.getByTestId('hazard-map')).toHaveAttribute('data-assessment', 'pub-flood-001');
    });
    expect(screen.getByText(/1\.50 km²/)).toBeInTheDocument();
    expect(screen.getByText(/No data.*is never counted as dry\./i)).toBeInTheDocument();
    expect(screen.getByText(/District helplines are not available\./i)).toBeInTheDocument();
    expect(screen.getByText('1079')).toBeInTheDocument();

    // Select Patna -> outside Bhopal radar coverage: never shows Bhopal data; centres base map on Patna + Patna helplines
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Patna' } });
    fireEvent.click((await screen.findAllByRole('option', { name: /^Patna —/i }))[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Flood data is not available for Patna\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId('hazard-map')).toHaveAttribute('data-assessment', '');
    expect(screen.queryByText(/1\.50 km²/)).toBeNull();
    expect(screen.getByText('0612-2219810')).toBeInTheDocument();
    expect(screen.getByText('1070')).toBeInTheDocument();
  });

  it('checks geometric radar polygon exclusion when point is inside bbox but outside valid swath polygon', () => {
    const diagonalSwath: Assessment = {
      ...publishedBhopalFlood,
      bounds: [77.0, 23.0, 78.0, 24.0],
      location: {
        type: 'Polygon',
        coordinates: [
          [
            [77.0, 23.0],
            [77.3, 23.0],
            [77.3, 23.3],
            [77.0, 23.3],
            [77.0, 23.0],
          ],
        ],
      },
    };
    // Inside bbox [77..78, 23..24] yet outside the [77..77.3, 23..23.3] radar polygon
    expect(
      observationCoversCity(diagonalSwath, {
        city: 'Bhopal',
        district: 'Bhopal',
        state: 'Madhya Pradesh',
        lat: 23.8,
        lon: 77.8,
      })
    ).toBe(false);
  });

  it('shows "Flood data is not available for <city>." cleanly with no data or backend off while keeping base map, safety, and helplines working', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    const searchInput = screen.getByRole('combobox', { name: /Search city in India/i });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Damoh' } });
    fireEvent.click((await screen.findAllByRole('option', { name: /^Damoh —/i }))[0]);

    await waitFor(() => {
      expect(screen.getByText(/Flood data is not available for Damoh\./i)).toBeInTheDocument();
    });
    expect(screen.getByText(/This does not mean the area is safe\./i)).toBeInTheDocument();
    expect(screen.getByTestId('hazard-map')).toBeInTheDocument();
    expect(screen.getByText('Prepare')).toBeInTheDocument();
    expect(screen.getByText('07812-350300')).toBeInTheDocument();
    expect(screen.queryByText(/offline/i)).toBeNull();
  });

  it('LandslidePage renders base map immediately without redundant prompt, 4 NDMA safety colour blocks, and helplines before selection', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: { items: [], total: 0, limit: 100, offset: 0 },
      source: 'NIRVYX Satellite Observations',
      updatedAt: '2026-12-04T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('hazard-map')).toHaveAttribute('data-assessment', '');
    });
    expect(screen.queryByText('Search for a city.')).toBeNull();

    expect(screen.getByText('Prepare')).toBeInTheDocument();
    expect(screen.getByText('Warning signs')).toBeInTheDocument();
    expect(screen.getByText('During')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NDMA landslides' })).toHaveAttribute(
      'href',
      'https://ndma.gov.in/Natural-Hazards/Landslide/Dos-Donts'
    );
    expect(screen.getByRole('link', { name: '112' })).toHaveAttribute('href', 'tel:112');
  });

  it('LandslidePage shows "Landslide data is not available for <city>." + GSI Bhusanket + helplines with no data', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: { items: [], total: 0, limit: 100, offset: 0 },
      source: 'NIRVYX Satellite Observations',
      updatedAt: '2026-12-04T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    const searchInput = screen.getByRole('combobox', { name: /Search city in India/i });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Shimla' } });
    fireEvent.click((await screen.findAllByRole('option', { name: /^Shimla —/i }))[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Landslide data is not available for Shimla\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/This does not mean the area is safe\./i)).toBeInTheDocument();
    expect(screen.getByTestId('hazard-map')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /GSI Bhusanket Portal/i })[0]
    ).toHaveAttribute('href', 'https://bhusanket.gsi.gov.in/');
    expect(screen.getByText('1077')).toBeInTheDocument();
    expect(screen.getByText('1070')).toBeInTheDocument();
  });

  it('LandslidePage works cleanly with backend off for Wayanad', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('ECONNREFUSED'));

    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    const searchInput = screen.getByRole('combobox', { name: /Search city in India/i });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Wayanad' } });
    fireEvent.click((await screen.findAllByRole('option', { name: /Wayanad district, Kerala/i }))[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Landslide data is not available for/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText('04936-204151')).toBeInTheDocument();
    expect(screen.getByText('1070')).toBeInTheDocument();
    expect(screen.queryByText(/ECONNREFUSED/i)).toBeNull();
  });
});
