import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router';
import { FloodPage } from '../pages/FloodPage';
import { AdminPage } from '../pages/AdminPage';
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
  model_version: 'NIRVYX-U-Net-V2',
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
  model_version: 'landslide-v1',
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

describe('Flood Hazard Assessment Page & Admin Upload', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiModule.setTeamKey(null);
  });

  it('public /flood renders published observation without upload form', async () => {
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [{ ...mockCompletedAssessment, publication_status: 'published' }],
      total: 1,
      limit: 20,
      offset: 0,
    });
    vi.spyOn(apiModule, 'fetchAssessmentExposure').mockResolvedValue(mockExposureReport);

    render(
      <MemoryRouter>
        <FloodPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/1.50 km²/i)).toBeInTheDocument();
    });
    expect(document.getElementById('flood-file-input')).toBeNull();
    expect(screen.getByRole('link', { name: /Overlay PNG/i })).toBeInTheDocument();
    expect(screen.getByText(/Advanced downloads \(GeoTIFF rasters\)/i)).toBeInTheDocument();
  });

  it('validates file extension and submits GeoTIFF inside AdminPage', async () => {
    apiModule.setTeamKey('test-team-key');
    vi.spyOn(apiModule, 'verifyAdminAuth').mockResolvedValue({ authenticated: true, role: 'team_member' });
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 30,
      offset: 0,
    });
    vi.spyOn(apiModule, 'fetchAdminOverview').mockResolvedValue({
      system_info: {
        application: 'NIRVYX',
        version: '1.0.0',
        environment: 'development',
        database: { status: 'ready', message: 'PostGIS' },
        models: { flood: { status: 'ready', reason: 'OK' } },
        limits: { max_upload_mb: 200, max_pixels: 25000000 },
        input_specs: {},
        disclaimer: 'Disclaimer',
      },
      assessment_counts: {
        total: 0,
        published: 0,
        pending_review: 0,
        withdrawn: 0,
        completed: 0,
        failed: 0,
      },
      source_health: {
        sachet_status: 'ok',
        sachet_last_checked: null,
        sachet_etag: null,
        copernicus_configured: false,
        copernicus_backscatter_verified: false,
        satellite_automation_enabled: false,
        jrc_permanent_water_tiles: 0,
      },
      recent_logs: [],
      hindi_translation: {
        review_status: 'needs_human_review',
        published: false,
        note: 'Pending review',
        approved_by: null,
        approved_at: null,
        strings: {},
      },
    });
    const predictSpy = vi.spyOn(apiModule, 'predictFlood').mockResolvedValue(mockCompletedAssessment);

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.getElementById('flood-file-input')).not.toBeNull();
    });

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const invalidFile = new File(['dummy'], 'invalid.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    await waitFor(() => {
      expect(screen.getByText(/file must be a geotiff/i)).toBeInTheDocument();
    });

    const validFile = new File(['dummy tiff'], 'flood_scene.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const sourceInput = screen.getByLabelText(/source name/i);
    fireEvent.change(sourceInput, { target: { value: 'Sentinel-1 Test Scene' } });

    const acqInput = screen.getByLabelText(/acquisition timestamp/i);
    fireEvent.change(acqInput, { target: { value: '2026-05-15T10:30' } });

    const submitBtn = screen.getByRole('button', { name: /run assessment/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(predictSpy).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/1.50 km²/i)).toBeInTheDocument();
  });
});

describe('Landslide Hazard Assessment Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays unavailable message and official safety guidance', () => {
    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Satellite landslide assessment is not yet available/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /GSI Bhusanket Portal/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Landslide safety guidance/i)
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

    // Click Calculate Potential Exposure
    const computeBtn = screen.getByRole('button', { name: /calculate potential exposure/i });
    fireEvent.click(computeBtn);

    await waitFor(() => {
      expect(computeSpy).toHaveBeenCalledTimes(1);
    });

    // Check mandatory disclaimer, ODbL attribution, and OSM completeness notice
    expect(
      screen.getByText(/geographical overlap indicates potential exposure/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/ODbL 1\.0/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/may be incomplete/i).length).toBeGreaterThan(0);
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

    apiModule.setTeamKey('test-team-key');
    vi.spyOn(apiModule, 'fetchSystemInfo').mockResolvedValue(mockSysInfo);

    render(
      <MemoryRouter>
        <SystemInfoPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /system information/i })).toBeInTheDocument();
      expect(screen.getByText(/Arsh Verma/i)).toBeInTheDocument();
      expect(screen.getByText(/Ayush Gupta/i)).toBeInTheDocument();
      expect(screen.getByText(/Akshay Ujjwal/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Sentinel-1/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/OpenStreetMap/i).length).toBeGreaterThan(0);
    });
    apiModule.setTeamKey(null);
  });
});
