import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { Navbar } from '../components/Navbar';
import { Dashboard } from '../pages/Dashboard';
import { AdminPage } from '../pages/AdminPage';
import { LandslidePage } from '../pages/LandslidePage';
import { ExposurePage } from '../pages/ExposurePage';
import { SystemStatusProvider } from '../lib/SystemStatusContext';
import * as apiModule from '../lib/api';
import { API_BASE_URL } from '../lib/api';
import type { AdminOverviewResponse, Assessment, AssessmentsListResponse } from '../types/api';

const makeOverview = (floodStatus: 'ready' | 'unavailable'): AdminOverviewResponse => ({
  system_info: {
    application: 'NIRVYX',
    version: '1.0.0',
    environment: 'development',
    database: { status: 'ready', message: 'PostGIS active' },
    models: {
      flood: { status: floodStatus, reason: floodStatus === 'ready' ? 'Ready' : 'Weights not found' },
      landslide: { status: 'unavailable', reason: 'Not yet available' },
    },
    input_specs: {
      flood: { format: 'GeoTIFF', channels: 2, description: 'Sentinel-1' },
      landslide: { format: 'HDF5', channels: 14, description: 'Landslide4Sense' },
    },
    limits: { max_upload_mb: 200, max_pixels: 25000000 },
    disclaimer: 'Potential exposure only.',
  },
  assessment_counts: {
    total: 1,
    published: 1,
    pending_review: 0,
    withdrawn: 0,
    completed: 1,
    failed: 0,
  },
  source_health: {
    sachet_status: 'ok',
    sachet_last_checked: '2026-12-02T07:00:00Z',
    sachet_etag: 'W/"123"',
    copernicus_configured: false,
    copernicus_backscatter_verified: false,
    satellite_automation_enabled: false,
    jrc_permanent_water_tiles: 1,
  },
  recent_logs: [],
  hindi_translation: {
    review_status: 'needs_human_review',
    published: false,
    note: 'Needs review',
    approved_by: null,
    approved_at: null,
    strings: {},
  },
});

describe('Step 12 & Phase 7 UI Separation Requirements', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiModule.setTeamKey(null);
  });

  it('1. navbar shows unreachable/offline when health fails', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(new Error('Connection refused'));

    render(
      <MemoryRouter>
        <SystemStatusProvider>
          <Navbar />
        </SystemStatusProvider>
      </MemoryRouter>
    );

    const statusBadge = screen.getByTestId('connection-status');
    expect(statusBadge).toHaveTextContent(/checking/i);

    await waitFor(() => {
      expect(statusBadge).toHaveTextContent(/unreachable|offline/i);
    });
  });

  it('2. AdminPage unavailable model disables submit and LandslidePage shows not available', async () => {
    apiModule.setTeamKey('test-team-key');
    vi.spyOn(apiModule, 'verifyAdminAuth').mockResolvedValue({ authenticated: true, role: 'team_member' });
    vi.spyOn(apiModule, 'fetchAdminOverview').mockResolvedValue(makeOverview('unavailable'));
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 30,
      offset: 0,
    });
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/The flood model is not connected yet\./i)).toBeInTheDocument();
    });

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const validFile = new File(['dummy tiff'], 'flood.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const submitBtn = screen.getByRole('button', { name: /run assessment/i });
    expect(submitBtn).toBeDisabled();

    render(
      <MemoryRouter>
        <LandslidePage />
      </MemoryRouter>
    );

    expect(
      screen.getByText('Satellite landslide assessment is not yet available')
    ).toBeInTheDocument();
  });

  it('3. AdminPage ready status enables submit', async () => {
    apiModule.setTeamKey('test-team-key');
    vi.spyOn(apiModule, 'verifyAdminAuth').mockResolvedValue({ authenticated: true, role: 'team_member' });
    vi.spyOn(apiModule, 'fetchAdminOverview').mockResolvedValue(makeOverview('ready'));
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 30,
      offset: 0,
    });
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Team operator area/i })).toBeInTheDocument();
    });

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const validFile = new File(['dummy tiff'], 'flood.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const submitBtn = screen.getByRole('button', { name: /run assessment/i });
    expect(submitBtn).not.toBeDisabled();
  });

  it('4. failed Dashboard fetch shows unavailable notice instead of counts or 0', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });
    vi.spyOn(apiModule, 'fetchPublicConfig').mockResolvedValue({
      application: 'NIRVYX',
      version: '1.0.0',
      observation_staleness_days: 14,
      flood_model_version: 'v2',
      disclaimer: 'Potential exposure only.',
      hindi_published: false,
      hindi_review_status: 'needs_human_review',
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('Database error'));

    render(
      <MemoryRouter>
        <SystemStatusProvider>
          <Dashboard />
        </SystemStatusProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const unavailableElements = screen.getAllByText(/Unavailable/i);
      expect(unavailableElements.length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Total assessments')).not.toBeInTheDocument();
  });

  it('5. exposure download uses configured API base URL', async () => {
    const mockAssessment: Assessment = {
      assessment_id: 'asm-exposure-test-456',
      hazard_type: 'flood',
      status: 'completed',
      source_name: 'Test Scene',
      acquisition_time: '2026-11-29T10:00:00Z',
      processing_time: '2026-11-29T10:05:00Z',
      created_at: '2026-11-29T10:05:00Z',
      processing_duration_ms: 1000,
      is_georeferenced: true,
      location: null,
      bounds: [77.3, 23.2, 77.5, 23.4],
      overlay_bounds: [[23.2, 77.3], [23.4, 77.5]],
      result_path: null,
      model_version: 'test-v1',
      summary: null,
      links: {
        overlay: null,
        mask_geojson: null,
        mask: null,
        probability: null,
      },
      error: null,
    };

    const listResp: AssessmentsListResponse = {
      items: [mockAssessment],
      total: 1,
      limit: 100,
      offset: 0,
    };

    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue(listResp);
    vi.spyOn(apiModule, 'fetchLayers').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchAssessmentExposure').mockResolvedValue({
      assessment_id: 'asm-exposure-test-456',
      disclaimer: 'Note',
      layers: [],
      features: [],
    });

    render(
      <MemoryRouter initialEntries={['/exposure?assessment_id=asm-exposure-test-456']}>
        <ExposurePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      const downloadLink = screen.getByRole('link', {
        name: /download potential exposure geojson/i,
      });
      expect(downloadLink).toBeInTheDocument();
      expect(downloadLink).toHaveAttribute(
        'href',
        `${API_BASE_URL}/api/assessments/asm-exposure-test-456/exposure.geojson`
      );
    });
  });
});
