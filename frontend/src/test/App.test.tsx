import { render, screen, waitFor, within } from '@testing-library/react';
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
    expect(within(nav).getByRole('link', { name: 'Team' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('connection-status')).toHaveTextContent(/connected/i);
    });
  });

  it('renders public flood observations page without upload form', () => {
    render(
      <MemoryRouter initialEntries={['/flood']}>
        <App />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /published flood observations/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Map legend:/i)).toBeInTheDocument();
    expect(document.getElementById('flood-file-input')).toBeNull();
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

  it('shows connected state when backend /api/health responds and omits counts from public dashboard', async () => {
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
      disclaimer: 'Geographical overlap indicates potential exposure.',
      hindi_published: false,
      hindi_review_status: 'needs_human_review',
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

    expect(screen.queryByText(/Total assessments/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/System status/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Official alerts/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Latest published satellite observation/i })
    ).toBeInTheDocument();
  });

  it('shows offline state cleanly when backend fails', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(
      new Error('Network connection refused')
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      const badge = screen.getByTestId('connection-status');
      expect(badge).toHaveTextContent(/unreachable|offline/i);
    });
  });
});
