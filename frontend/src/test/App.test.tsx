import { render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

vi.mock('../components/HazardMap', () => ({
  HazardMap: () => <div data-testid="hazard-map" />,
}));

describe('NIRVYX Navigation, Removed Features & Route Redirects', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders only NIRVYX (Home), Flood, and Landslide without 112 bar, status badge, or Hindi toggle', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockResolvedValue({
      available: true,
      data: {
        source_name: 'NDMA SACHET CAP Feed',
        source_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml',
        portal_url: 'https://sachet.ndma.gov.in/About',
        area_id: 'bhopal',
        area_name: 'Bhopal, Madhya Pradesh',
        scope: 'area',
        etag: null,
        cached: false,
        active_count: 0,
        alerts: [],
        message: null,
      },
      source: 'NDMA SACHET CAP Feed',
      updatedAt: '2026-12-04T00:00:00Z',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: 'NIRVYX' })).toHaveAttribute('href', '/');
    expect(within(nav).getByRole('link', { name: 'Flood' })).toHaveAttribute('href', '/flood');
    expect(within(nav).getByRole('link', { name: 'Landslide' })).toHaveAttribute(
      'href',
      '/landslide'
    );

    // Removed nav links and UI controls must not exist
    for (const removed of [
      'Dashboard',
      'Alerts',
      'Map',
      'Exposure',
      'History',
      'Safety',
      'Helplines',
      'About',
      'Team',
      'हिन्दी',
    ]) {
      expect(within(nav).queryByText(removed)).toBeNull();
    }
    expect(screen.queryByRole('region', { name: /Emergency notice/i })).toBeNull();
    expect(screen.queryByTestId('connection-status')).toBeNull();

    // Home still renders offline safety and helplines (including 112 inside helplines)
    expect(screen.getByRole('heading', { level: 2, name: /Helplines/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '112' })).toHaveAttribute('href', 'tel:112');

    await waitFor(() => {
      expect(screen.getByText(/No alerts were returned by the feed/i)).toBeInTheDocument();
    });
  });

  it('redirects all removed routes to Home', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockRejectedValue(new Error('offline'));

    for (const oldRoute of [
      '/admin',
      '/alerts',
      '/map',
      '/exposure',
      '/history',
      '/history/123',
      '/safety',
      '/helplines',
      '/about',
      '/system',
      '/unknown',
    ]) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[oldRoute]}>
          <App />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { level: 1, name: /Official alerts/i })
        ).toBeInTheDocument();
      });
      unmount();
    }
  });

  it('shows Official alerts are not available when SACHET feed fails without technical text', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockRejectedValue(
      new Error('ECONNREFUSED 127.0.0.1:8000')
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Official alerts are not available\./i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/ECONNREFUSED/i)).toBeNull();
    expect(screen.queryByText(/127\.0\.0\.1/i)).toBeNull();
  });
});
