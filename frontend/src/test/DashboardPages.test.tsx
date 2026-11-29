import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router';
import { FloodPage } from '../pages/FloodPage';
import { LandslidePage } from '../pages/LandslidePage';
import { HistoryPage } from '../pages/HistoryPage';
import { AssessmentDetailPage } from '../pages/AssessmentDetailPage';
import { ExposurePage } from '../pages/ExposurePage';
import { SystemInfoPage } from '../pages/SystemInfoPage';
import * as apiModule from '../lib/api';
import type {
  Assessment,
  AssessmentsListResponse,
  ExposureReport,
  LayerSummary,
  SystemInfoResponse,
} from '../types/api';

const mockCompletedAssessment: Assessment = {
  assessment_id: 'test-flood-1234',
  hazard_type: 'flood',
  status: 'completed',
  source_name: 'Sentinel-1 Test Scene',
  acquisition_time: '2026-11-29T10:00:00Z',
  processing_time: '2026-11-29T10:05:05Z',
  created_at: '2026-11-29T10:05:00Z',
  processing_duration_ms: 5000,
  is_georeferenced: true,
  location: null,
  bounds: [77.3, 23.2, 77.5, 23.4],
  overlay_bounds: [[23.2, 77.3], [23.4, 77.5]],
  result_path: 'results/flood/test-flood-1234',
  is_mock: true,
  model_version: 'mock-sen1floods11-v1',
  summary: {
    valid_pixel_count: 10000,
    hazard_pixel_count: 1500,
    hazard_fraction: 0.15,
    hazard_area_m2: 1500000,
    threshold: 0.5,
  },
  links: {
    overlay: '/api/assessments/test-flood-1234/overlay.png',
    mask_geojson: '/api/assessments/test-flood-1234/mask.geojson',
    mask: '/api/assessments/test-flood-1234/files/mask',
    probability: '/api/assessments/test-flood-1234/files/probability',
  },
  error: null,
};

const mockLandslidePatchAssessment: Assessment = {
  assessment_id: 'test-landslide-patch-5678',
  hazard_type: 'landslide',
  status: 'completed',
  source_name: 'Landslide4Sense Patch #42',
  acquisition_time: null,
  processing_time: '2026-11-29T10:10:02Z',
  created_at: '2026-11-29T10:10:00Z',
  processing_duration_ms: 2000,
  is_georeferenced: false,
  location: null,
  bounds: null,
  overlay_bounds: null,
  result_path: 'results/landslide/test-landslide-patch-5678',
  is_mock: true,
  model_version: 'mock-landslide4sense-v1',
  summary: {
    valid_pixel_count: 16384,
    hazard_pixel_count: 800,
    hazard_fraction: 0.048,
    hazard_area_m2: null,
    threshold: 0.5,
  },
  links: {
    overlay: null,
    mask_geojson: null,
    mask: '/api/assessments/test-landslide-patch-5678/files/mask',
    probability: '/api/assessments/test-landslide-patch-5678/files/probability',
  },
  error: null,
};

const mockExposureReport: ExposureReport = {
  assessment_id: 'test-flood-1234',
  disclaimer:
    'Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility.',
  layers: [
    {
      layer_type: 'buildings',
      data_status: 'analysed',
      features_tested: 20,
      features_exposed: 5,
      exposed_area_m2: 12500,
      exposed_length_m: 0,
      computed_at: '2026-11-29T10:15:00Z',
    },
    {
      layer_type: 'roads',
      data_status: 'analysed',
      features_tested: 10,
      features_exposed: 3,
      exposed_area_m2: 0,
      exposed_length_m: 3000,
      computed_at: '2026-11-29T10:15:00Z',
    },
    {
      layer_type: 'settlements',
      data_status: 'no_data',
      features_tested: 0,
      features_exposed: 0,
      exposed_area_m2: 0,
      exposed_length_m: 0,
      computed_at: '2026-11-29T10:15:00Z',
    },
    {
      layer_type: 'infrastructure',
      data_status: 'analysed',
      features_tested: 4,
      features_exposed: 1,
      exposed_area_m2: 0,
      exposed_length_m: 0,
      computed_at: '2026-11-29T10:15:00Z',
    },
    {
      layer_type: 'admin_boundaries',
      data_status: 'no_data',
      features_tested: 0,
      features_exposed: 0,
      exposed_area_m2: 0,
      exposed_length_m: 0,
      computed_at: '2026-11-29T10:15:00Z',
    },
  ],
  features: [
    {
      feature_id: 101,
      layer_type: 'buildings',
      name: 'Community Center',
      geometry_type: 'Polygon',
      measure: 'area_m2',
      total_value: 2000,
      exposed_value: 1000,
      exposure_percent: 50.0,
      coverage_percent: 10.0,
      is_exposed: true,
    },
    {
      feature_id: 102,
      layer_type: 'roads',
      name: 'Main Access Road',
      geometry_type: 'LineString',
      measure: 'length_m',
      total_value: 5000,
      exposed_value: 1500,
      exposure_percent: 30.0,
      coverage_percent: 5.0,
      is_exposed: true,
    },
  ],
};

describe('Flood Hazard Assessment Form', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates file extension on client side', async () => {
    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const invalidFile = new File(['dummy'], 'invalid.txt', { type: 'text/plain' });

    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    await waitFor(() => {
      expect(screen.getByText(/file must be a geotiff/i)).toBeInTheDocument();
    });
  });

  it('submits valid GeoTIFF and displays MOCK RESULT and metrics', async () => {
    const predictSpy = vi.spyOn(apiModule, 'predictFlood').mockResolvedValue(mockCompletedAssessment);

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const validFile = new File(['dummy tiff'], 'flood_scene.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const sourceInput = screen.getByLabelText(/source name/i);
    fireEvent.change(sourceInput, { target: { value: 'Sentinel-1 Test Scene' } });

    const submitBtn = screen.getByRole('button', { name: /run flood assessment/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(predictSpy).toHaveBeenCalledTimes(1);
    });

    // Check Mock Badge is displayed prominently
    await waitFor(() => {
      expect(screen.getByText(/mock result/i)).toBeInTheDocument();
    });

    // Check stats and downloads are rendered
    expect(screen.getByText(/1.50 km²/i)).toBeInTheDocument();
    expect(screen.getByText(/Sentinel-1 Test Scene/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /⬇ Overlay PNG/i })).toBeInTheDocument();
  });
});

describe('Landslide Hazard Assessment Form', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('handles non-georeferenced HDF5 patch and displays non-georeferenced warning notice', async () => {
    vi.spyOn(apiModule, 'predictLandslide').mockResolvedValue(mockLandslidePatchAssessment);

    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    const fileInput = document.getElementById('landslide-file-input') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const validH5File = new File(['dummy h5'], 'patch.h5', { type: 'application/x-hdf5' });
    fireEvent.change(fileInput, { target: { files: [validH5File] } });

    const sourceInput = screen.getByLabelText(/source name/i);
    fireEvent.change(sourceInput, { target: { value: 'Landslide4Sense Patch #42' } });

    const submitBtn = screen.getByRole('button', { name: /run landslide assessment/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/mock result/i)).toBeInTheDocument();
    });

    // Notice for non-georeferenced patch
    expect(
      screen.getByText(/notice: non-georeferenced input/i)
    ).toBeInTheDocument();
  });
});

describe('Assessment History Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders assessments list and supports filtering', async () => {
    const listSpy = vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [mockCompletedAssessment, mockLandslidePatchAssessment],
      total: 2,
      limit: 10,
      offset: 0,
    });

    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sentinel-1 Test Scene')).toBeInTheDocument();
      expect(screen.getByText('Landslide4Sense Patch #42')).toBeInTheDocument();
    });

    // Change hazard filter to Flood
    const hazardSelect = screen.getByLabelText(/hazard:/i);
    fireEvent.change(hazardSelect, { target: { value: 'flood' } });

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ hazard_type: 'flood' })
      );
    });
  });
});

describe('Assessment Detail Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches assessment by ID and shows completed view with exposure report', async () => {
    vi.spyOn(apiModule, 'fetchAssessment').mockResolvedValue(mockCompletedAssessment);
    vi.spyOn(apiModule, 'fetchAssessmentExposure').mockResolvedValue(mockExposureReport);

    render(
      <MemoryRouter initialEntries={['/history/test-flood-1234']}>
        <Routes>
          <Route path="/history/:id" element={<AssessmentDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/test-flood-1234/i)).toBeInTheDocument();
      expect(screen.getByText(/mock result/i)).toBeInTheDocument();
    });

    // Verify Exposure section is populated
    await waitFor(() => {
      expect(screen.getByText(/Community Center/i)).toBeInTheDocument();
      expect(screen.getByText(/Main Access Road/i)).toBeInTheDocument();
    });
  });
});

describe('Exposure Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders layer summaries with distinct no_data badge and handles computation', async () => {
    const listResponse: AssessmentsListResponse = {
      items: [mockCompletedAssessment],
      total: 1,
      limit: 100,
      offset: 0,
    };
    const layersList: LayerSummary[] = [
      { layer_type: 'buildings', feature_count: 50, sources: ['OSM'] },
      { layer_type: 'roads', feature_count: 30, sources: ['OSM'] },
      { layer_type: 'settlements', feature_count: 0, sources: [] },
      { layer_type: 'infrastructure', feature_count: 10, sources: ['OSM'] },
      { layer_type: 'admin_boundaries', feature_count: 0, sources: [] },
    ];

    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(listResponse);
    vi.spyOn(apiModule, 'fetchLayers').mockResolvedValue(layersList);
    vi.spyOn(apiModule, 'fetchAssessmentExposure').mockResolvedValue(mockExposureReport);
    const computeSpy = vi
      .spyOn(apiModule, 'computeAssessmentExposure')
      .mockResolvedValue(mockExposureReport);

    render(
      <MemoryRouter initialEntries={['/exposure?assessment_id=test-flood-1234']}>
        <ExposurePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/target assessment/i)).toBeInTheDocument();
      expect(screen.getByText(/Sentinel-1 Test Scene/i)).toBeInTheDocument();
    });

    // Check layer cards and distinct NO DATA indicator
    await waitFor(() => {
      expect(screen.getAllByText('NO DATA').length).toBeGreaterThan(0);
    });

    // Click Calculate Exposure
    const computeBtn = screen.getByRole('button', { name: /calculate exposure/i });
    fireEvent.click(computeBtn);

    await waitFor(() => {
      expect(computeSpy).toHaveBeenCalledTimes(1);
    });

    // Check mandatory disclaimer banner is present
    expect(
      screen.getByText(/geographical overlap indicates potential exposure/i)
    ).toBeInTheDocument();
  });
});

describe('System Info Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders system diagnostic specifications and team attribution', async () => {
    const mockSysInfo: SystemInfoResponse = {
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
      database: { status: 'ready', message: 'PostGIS spatial extension enabled' },
      models: {
        flood: { status: 'mock', reason: 'Using mock predictor' },
        landslide: { status: 'mock', reason: 'Using mock predictor' },
      },
      input_specs: {
        flood: {
          format: '2-band GeoTIFF',
          channels: 2,
          description: 'Band 1=VV, Band 2=VH (Sentinel-1 backscatter dB)',
        },
        landslide: {
          format: '14-band GeoTIFF / HDF5',
          channels: 14,
          description: 'B1-B12 Sentinel-2 L2A + Slope + DEM',
        },
      },
      limits: { max_upload_mb: 200, max_pixels: 25000000 },
      disclaimer: 'Geographical overlap indicates potential exposure. It does not prove damage.',
    };

    vi.spyOn(apiModule, 'fetchSystemInfo').mockResolvedValue(mockSysInfo);

    render(
      <MemoryRouter>
        <SystemInfoPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/system information & specifications/i)).toBeInTheDocument();
      expect(screen.getByText(/Arsh Verma/i)).toBeInTheDocument();
      expect(screen.getByText(/Ayush Gupta/i)).toBeInTheDocument();
      expect(screen.getByText(/Akshay Ujjwal/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Sentinel-1 SAR/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/OpenStreetMap/i).length).toBeGreaterThan(0);
    });
  });
});
