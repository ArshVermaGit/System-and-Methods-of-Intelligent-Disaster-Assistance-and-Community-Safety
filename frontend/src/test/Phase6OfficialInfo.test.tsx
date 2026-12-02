import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

describe('Phase 6: Official info, SACHET alerts, safety, helplines & about', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders persistent 112 emergency top bar and student non-government footer on every page', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter initialEntries={['/safety']}>
        <App />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('region', { name: /Emergency notice/i })
    ).toHaveTextContent(/Emergency\? Call 112\. NIRVYX is not an official warning service\./i);
    expect(screen.getByRole('link', { name: /Call 112/i })).toHaveAttribute('href', 'tel:112');
    expect(
      screen.getByText(
        /NIRVYX is a student project at VIT Bhopal University and is not affiliated with or endorsed by any government agency\./i
      )
    ).toBeInTheDocument();
  });

  it('renders SafetyPage and HelplinesPage offline when all backend/DB API calls fail and omits unverified numbers', () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(new Error('Network down'));
    vi.spyOn(apiModule, 'fetchOfficialInfo').mockRejectedValue(new Error('Network down'));
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockRejectedValue(new Error('Network down'));

    const safetyRender = render(
      <MemoryRouter initialEntries={['/safety']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Safety guidance/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Floods$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Urban floods$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Landslides$/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Summarised from/i).length).toBeGreaterThanOrEqual(3);
    safetyRender.unmount();

    const { container } = render(
      <MemoryRouter initialEntries={['/helplines']}>
        <App />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Emergency helplines/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call 112 now/i })).toHaveAttribute('href', 'tel:112');
    expect(screen.getByRole('link', { name: '1079' })).toHaveAttribute('href', 'tel:1079');
    expect(screen.getByRole('link', { name: '108' })).toHaveAttribute('href', 'tel:108');
    expect(screen.getByRole('link', { name: '101' })).toHaveAttribute('href', 'tel:101');
    expect(screen.getByRole('link', { name: '100' })).toHaveAttribute('href', 'tel:100');
    expect(screen.getByRole('link', { name: '+91-11-26701728' })).toHaveAttribute(
      'href',
      'tel:+911126701728'
    );

    // Must never show unverified pending numbers
    const pageText = container.textContent || '';
    expect(pageText).not.toContain('1070');
    expect(pageText).not.toContain('1077');
    expect(pageText).not.toContain('1078');
  });

  it('AlertsPage shows Information unavailable on feed failure (never No alerts) and IST times on live alerts', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(new Error('offline'));
    vi.spyOn(apiModule, 'fetchMonitoredAreas').mockResolvedValue([]);
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockResolvedValueOnce({
      source_name: 'NDMA SACHET CAP Feed',
      source_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml',
      portal_url: 'https://sachet.ndma.gov.in/About',
      feed_status: 'unavailable',
      area_id: 'bhopal',
      area_name: 'Bhopal, Madhya Pradesh',
      scope: 'area',
      last_checked: '2026-11-30T08:20:00Z',
      etag: null,
      cached: false,
      active_count: 0,
      alerts: [],
      error_message: 'Upstream SACHET DNS timeout',
      official_portals: [],
    });

    const failedView = render(
      <MemoryRouter initialEntries={['/alerts']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Information unavailable, check the official source\./i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/No active non-expired CAP alerts/i)).not.toBeInTheDocument();
    failedView.unmount();

    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockResolvedValueOnce({
      source_name: 'NDMA SACHET CAP Feed',
      source_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml',
      portal_url: 'https://sachet.ndma.gov.in/About',
      feed_status: 'ok',
      area_id: 'bhopal',
      area_name: 'Bhopal, Madhya Pradesh',
      scope: 'area',
      last_checked: '2026-11-30T08:20:00Z',
      etag: 'W/"abc"',
      cached: false,
      active_count: 1,
      alerts: [
        {
          identifier: 'CAP-TEST-100',
          sender: 'IMD Bhopal',
          sent: '2026-11-30T08:20:00Z',
          status: 'Actual',
          msg_type: 'Alert',
          category: 'Met',
          event: 'Heavy Rain',
          urgency: 'Expected',
          severity: 'Moderate',
          certainty: 'Likely',
          effective: '2026-11-30T08:20:00Z',
          onset: null,
          expires: '2026-12-01T08:20:00Z',
          headline: 'Heavy Rain Alert over Bhopal District',
          description: 'Verbatim SACHET CAP description for Bhopal.',
          instruction: 'Stay away from flooded bridges.',
          area_desc: ['Bhopal, Madhya Pradesh'],
          language: 'en-IN',
          source_url: 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=CAP-TEST-100',
        },
      ],
      error_message: null,
      official_portals: [],
    });

    render(
      <MemoryRouter initialEntries={['/alerts']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Heavy Rain Alert over Bhopal District')).toBeInTheDocument();
    });
    expect(screen.getByText('Verbatim SACHET CAP description for Bhopal.')).toBeInTheDocument();
    expect(screen.getAllByText(/30 Nov 2026, 1:50 PM IST/i).length).toBeGreaterThanOrEqual(1);
  });

  it('AboutPage explains method, limitations, credits, and unverified accuracy status', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(new Error('offline'));
    vi.spyOn(apiModule, 'fetchOfficialInfo').mockResolvedValue({
      version: '2026-11-30',
      last_checked: '2026-11-30',
      helplines: [],
      official_portals: [],
      safety_sections: [],
      flood_evaluation: {
        dataset: 'Sen1Floods11',
        model_architecture: 'NIRVYX-U-Net-V2',
        model_version: 'v2',
        applied_threshold: 0.35,
        status: 'unverified',
        accuracy_figure_published: false,
        reason: 'Held-out chips are not stored locally.',
      },
    });

    render(
      <MemoryRouter initialEntries={['/about']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Held-out chips are not stored locally\./i)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { level: 1, name: /How NIRVYX works/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Important limitations/i })).toBeInTheDocument();
    expect(screen.getByText(/Copernicus Sentinel data/i)).toBeInTheDocument();
    expect(screen.getByText(/OpenStreetMap contributors/i)).toBeInTheDocument();
  });
});
