import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { Navbar } from '../components/Navbar';
import { Dashboard } from '../pages/Dashboard';
import { FloodPage } from '../pages/FloodPage';
import { LandslidePage } from '../pages/LandslidePage';
import { ExposurePage } from '../pages/ExposurePage';
import { SystemStatusProvider } from '../lib/SystemStatusContext';
import * as apiModule from '../lib/api';
import { API_BASE_URL } from '../lib/api';
import type { Assessment, AssessmentsListResponse, SystemInfoResponse } from '../types/api';

describe('Step 12 UI Cleanup Requirements', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. navbar shows unreachable when health fails', async () => {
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
      expect(statusBadge).toHaveTextContent(/unreachable/i);
    });
  });

  it('2. unavailable model shows "not connected" and disables submit', async () => {
    const unavailableSystemInfo: SystemInfoResponse = {
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
      database: { status: 'ready', message: 'PostGIS active' },
      models: {
        flood: { status: 'unavailable', reason: 'Weights not found' },
        landslide: { status: 'unavailable', reason: 'Weights not found' },
      },
      input_specs: {
        flood: { format: 'GeoTIFF', channels: 2, description: 'Sentinel-1' },
        landslide: { format: 'HDF5', channels: 14, description: 'Landslide4Sense' },
      },
      limits: { max_upload_mb: 200, max_pixels: 25000000 },
      disclaimer: 'Potential exposure only.',
    };

    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });
    vi.spyOn(apiModule, 'fetchSystemInfo').mockResolvedValue(unavailableSystemInfo);

    render(
      <MemoryRouter>
        <SystemStatusProvider>
          <FloodPage />
        </SystemStatusProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText('The flood model is not connected yet.')
      ).toBeInTheDocument();
    });

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const validFile = new File(['dummy tiff'], 'flood.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const submitBtn = screen.getByRole('button', { name: /run assessment/i });
    expect(submitBtn).toBeDisabled();

    // Verify Landslide page unavailable behavior as well
    render(
      <MemoryRouter>
        <SystemStatusProvider>
          <LandslidePage />
        </SystemStatusProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText('The landslide model is not connected yet.')
      ).toBeInTheDocument();
    });

    const landslideFileInput = document.getElementById('landslide-file-input') as HTMLInputElement;
    const validH5 = new File(['dummy h5'], 'patch.h5', { type: 'application/x-hdf5' });
    fireEvent.change(landslideFileInput, { target: { files: [validH5] } });

    const landslideSubmitBtn = screen.getAllByRole('button', { name: /run assessment/i })[1];
    expect(landslideSubmitBtn).toBeDisabled();
  });

  it('3. ready status enables submit', async () => {
    const readySystemInfo: SystemInfoResponse = {
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
      database: { status: 'ready', message: 'PostGIS active' },
      models: {
        flood: { status: 'ready', reason: 'Model loaded' },
        landslide: { status: 'ready', reason: 'Model loaded' },
      },
      input_specs: {
        flood: { format: 'GeoTIFF', channels: 2, description: 'Sentinel-1' },
        landslide: { format: 'HDF5', channels: 14, description: 'Landslide4Sense' },
      },
      limits: { max_upload_mb: 200, max_pixels: 25000000 },
      disclaimer: 'Potential exposure only.',
    };

    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });
    vi.spyOn(apiModule, 'fetchSystemInfo').mockResolvedValue(readySystemInfo);

    render(
      <MemoryRouter>
        <SystemStatusProvider>
          <FloodPage />
        </SystemStatusProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByText('The flood model is not connected yet.')).not.toBeInTheDocument();
    });

    const fileInput = document.getElementById('flood-file-input') as HTMLInputElement;
    const validFile = new File(['dummy tiff'], 'flood.tif', { type: 'image/tiff' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    const submitBtn = screen.getByRole('button', { name: /run assessment/i });
    expect(submitBtn).not.toBeDisabled();
  });

  it('4. failed count request does not show 0', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });
    vi.spyOn(apiModule, 'fetchSystemInfo').mockResolvedValue({
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
      database: { status: 'ready', message: 'PostGIS active' },
      models: {
        flood: { status: 'mock', reason: 'Mock' },
        landslide: { status: 'mock', reason: 'Mock' },
      },
      input_specs: {
        flood: { format: 'GeoTIFF', channels: 2, description: 'Sentinel-1' },
        landslide: { format: 'HDF5', channels: 14, description: 'Landslide4Sense' },
      },
      limits: { max_upload_mb: 200, max_pixels: 25000000 },
      disclaimer: 'Potential exposure only.',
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
      const unavailableElements = screen.getAllByText('Unavailable');
      expect(unavailableElements.length).toBeGreaterThan(0);
    });

    // Verify it did not show "0" for counts
    const totalBox = screen.getByText('Total assessments').closest('.stat-box');
    expect(totalBox).toHaveTextContent('Unavailable');
    expect(totalBox).not.toHaveTextContent(/^0$/);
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
      result_path: 'results/flood/asm-exposure-test-456',
      is_mock: false,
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
      const downloadLink = screen.getByRole('link', { name: /download exposed geojson/i });
      expect(downloadLink).toBeInTheDocument();
      expect(downloadLink).toHaveAttribute(
        'href',
        `${API_BASE_URL}/api/assessments/asm-exposure-test-456/exposure.geojson`
      );
    });
  });
});
