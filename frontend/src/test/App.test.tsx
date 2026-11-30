import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

describe('NIRVYX Frontend Navigation & Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders navbar navigation links correctly', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(nav).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Flood' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Landslide' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Map' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Exposure' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'History' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'System' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('connection-status')).toHaveTextContent(/connected/i);
    });
  });

  it('renders flood assessment page with input specs and form', () => {
    render(
      <MemoryRouter initialEntries={['/flood']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /flood assessment/i })).toBeInTheDocument();
    expect(screen.getByText(/input requirements/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/source name/i)).toBeInTheDocument();
  });

  it('renders interactive map page on /map', async () => {
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 100,
      offset: 0,
    });

    render(
      <MemoryRouter initialEntries={['/map']}>
        <App />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Map' })
    ).toBeInTheDocument();
  });

  it('renders 404 page for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/nonexistent-route']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /return to dashboard/i })).toBeInTheDocument();
  });
});

describe('Dashboard Live Backend Status', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows connected state when backend /api/health responds', async () => {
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
        flood: { status: 'mock', reason: 'Mock model active' },
        landslide: { status: 'mock', reason: 'Mock model active' },
      },
      input_specs: {
        flood: { format: 'GeoTIFF', channels: 2, description: 'Sentinel-1 SAR' },
        landslide: { format: 'HDF5', channels: 14, description: 'Landslide4Sense' },
      },
      limits: { max_upload_mb: 200, max_pixels: 25000000 },
      disclaimer: 'Geographical overlap indicates potential exposure.',
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      items: [],
      total: 0,
      limit: 5,
      offset: 0,
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      const badge = screen.getByTestId('connection-status');
      expect(badge).toHaveTextContent(/connected/i);
    });

    expect(screen.getByText(/Total assessments/i)).toBeInTheDocument();
    expect(screen.getByText(/Flood assessments/i)).toBeInTheDocument();
    expect(screen.getByText(/Landslide assessments/i)).toBeInTheDocument();
    expect(screen.getByText(/System status/i)).toBeInTheDocument();
  });

  it('shows unreachable state with retry button when backend fails', async () => {
    const healthSpy = vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(
      new Error('Network connection refused')
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      const badge = screen.getByTestId('connection-status');
      expect(badge).toHaveTextContent(/unreachable/i);
    });

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    expect(retryBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(retryBtn);
    });
    expect(healthSpy).toHaveBeenCalledTimes(2);
  });
});
