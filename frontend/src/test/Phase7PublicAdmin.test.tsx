import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

describe('Phase 7: Public vs Team separation, staleness, Hindi guard, and Admin portal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiModule.setTeamKey(null);
  });

  it('shows staleness notice when latest published observation exceeds configured days', async () => {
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
      disclaimer: 'Not a forecast.',
      hindi_published: false,
      hindi_review_status: 'needs_human_review',
    });
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [
        {
          assessment_id: 'old-obs-1',
          hazard_type: 'flood',
          status: 'completed',
          publication_status: 'published',
          source_name: 'Old Sentinel Scene',
          acquisition_time: '2025-01-01T10:00:00Z',
          processing_time: '2025-01-01T10:05:00Z',
          created_at: '2025-01-01T10:05:00Z',
          processing_duration_ms: 1200,
          is_georeferenced: false,
          location: null,
          bounds: null,
          overlay_bounds: null,
          result_path: null,
          model_version: 'NIRVYX-U-Net-V2',
          summary: {
            hazard_pixel_count: 10,
            valid_pixel_count: 1000,
            usable_data_percent: 98.5,
            hazard_fraction: 0.01,
            hazard_area_m2: 1000,
            threshold: 0.35,
          },
          links: { overlay: null, mask_geojson: null, mask: null, probability: null },
          error: null,
        },
      ],
      total: 1,
      limit: 10,
      offset: 0,
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No recent observation for this area\. This does not mean the area is safe\./i)
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Text summary of latest map observation/i)).toBeInTheDocument();
    expect(screen.queryByText(/Total assessments/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/System status/i)).not.toBeInTheDocument();
  });

  it('keeps machine-drafted Hindi unpublished until approved by team', async () => {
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
      disclaimer: 'Not a forecast.',
      hindi_published: false,
      hindi_review_status: 'needs_human_review',
    });

    render(
      <MemoryRouter initialEntries={['/safety']}>
        <App />
      </MemoryRouter>
    );

    const hiBtn = screen.getByRole('button', { name: 'हिन्दी' });
    fireEvent.click(hiBtn);

    await waitFor(() => {
      expect(screen.getByText(/Translation review pending:/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/अप्रकाशित है/i)).toBeInTheDocument();
    // Public headings stay in approved English when Hindi is unpublished
    expect(screen.getByRole('heading', { level: 1, name: /Safety guidance/i })).toBeInTheDocument();
  });

  it('requires team login on /admin and verifies credentials on the server', async () => {
    const verifySpy = vi
      .spyOn(apiModule, 'verifyAdminAuth')
      .mockResolvedValue({ authenticated: true, role: 'team_member' });
    vi.spyOn(apiModule, 'fetchAdminOverview').mockResolvedValue({
      system_info: {
        application: 'NIRVYX',
        version: '1.0.0',
        environment: 'development',
        database: { status: 'ready', message: 'PostGIS operational' },
        models: { flood: { status: 'ready', reason: 'OK' } },
        limits: { max_upload_mb: 200, max_pixels: 25000000 },
        input_specs: {},
        disclaimer: 'Disclaimer',
      },
      assessment_counts: {
        total: 4,
        published: 2,
        pending_review: 1,
        withdrawn: 1,
        completed: 4,
        failed: 0,
      },
      source_health: {
        sachet_status: 'ok',
        sachet_last_checked: '2026-12-02T07:00:00Z',
        sachet_etag: 'W/"abc"',
        copernicus_configured: false,
        copernicus_backscatter_verified: false,
        satellite_automation_enabled: false,
        jrc_permanent_water_tiles: 1,
      },
      recent_logs: [
        {
          id: 1,
          assessment_id: '12345678-1234-1234-1234-123456789012',
          status: 'completed',
          message: 'Assessment completed.',
          created_at: '2026-12-02T07:00:00Z',
        },
      ],
      hindi_translation: {
        review_status: 'needs_human_review',
        published: false,
        note: 'Needs review',
        approved_by: null,
        approved_at: null,
        strings: { nav_dashboard: 'डैशबोर्ड' },
      },
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 30,
      offset: 0,
    });
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Team admin sign in/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Team access key/i), {
      target: { value: 'valid-secret-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify & enter team area/i }));

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalled();
      expect(
        screen.getByRole('heading', { level: 1, name: /Team operator area/i })
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/System status & workflow counts/i)).toBeInTheDocument();
    expect(screen.getByText(/Hindi translation review/i)).toBeInTheDocument();
    expect(screen.getByText(/Recent assessment logs/i)).toBeInTheDocument();
  });
});
