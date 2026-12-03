import { render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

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
      assessment?: { assessment_id: string } | null;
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

describe('NIRVYX Header, Design System Routes & Offline Alerts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Header with NIRVYX title link to Home and only Flood | Landslide nav links', async () => {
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

    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'NIRVYX Home' })).toHaveAttribute('href', '/');

    const nav = within(banner).getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: 'Flood' })).toHaveAttribute('href', '/flood');
    expect(within(nav).getByRole('link', { name: 'Landslide' })).toHaveAttribute(
      'href',
      '/landslide'
    );

    // Removed nav links and top 112 bar must not exist
    for (const removed of ['Dashboard', 'Alerts', 'Map', 'Exposure', 'History', 'Admin', 'हिन्दी']) {
      expect(within(banner).queryByText(removed)).toBeNull();
    }
    expect(screen.queryByRole('region', { name: /Emergency notice/i })).toBeNull();
    expect(screen.queryByTestId('connection-status')).toBeNull();

    // ContactFooter renders repo link, VIT Bhopal text, and 112 notice
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('heading', { level: 2, name: 'Contact' })).toBeInTheDocument();
    expect(within(footer).getByText(/VIT Bhopal University student project/i)).toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: /GitHub Repository/i })).toBeInTheDocument();

    // Helplines section renders verified 112 inside helplines
    expect(screen.getByRole('heading', { level: 2, name: /Helplines/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '112' })).toHaveAttribute('href', 'tel:112');

    await waitFor(() => {
      expect(screen.getByText(/No alerts were returned by the feed/i)).toBeInTheDocument();
    });
  });

  it('highlights active nav link as bold on /flood', async () => {
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockRejectedValue(new Error('offline'));
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter initialEntries={['/flood']}>
        <App />
      </MemoryRouter>
    );

    const floodLink = screen.getByRole('link', { name: 'Flood' });
    const landslideLink = screen.getByRole('link', { name: 'Landslide' });
    expect(floodLink.className).toContain('active');
    expect(landslideLink.className).not.toContain('active');

    await waitFor(() => {
      expect(screen.getByText(/Flood data is not available\./i)).toBeInTheDocument();
    });
  });

  it('redirects all removed or unknown routes to Home', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockRejectedValue(new Error('offline'));

    for (const oldRoute of ['/admin', '/alerts', '/map', '/exposure', '/history', '/unknown']) {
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

  it('shows Official alerts are not available when backend is off without leaking errors', async () => {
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
