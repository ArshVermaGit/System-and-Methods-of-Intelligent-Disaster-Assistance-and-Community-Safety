import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { ContactFooter } from '../components/ContactFooter';
import * as apiModule from '../lib/api';
import type { Assessment } from '../types/api';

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

const bhopalFloodObs: Assessment = {
  assessment_id: 'home-obs-001',
  hazard_type: 'flood',
  status: 'completed',
  publication_status: 'published',
  area_id: 'bhopal',
  source_name: 'Copernicus Sentinel-1 (Bhopal)',
  acquisition_time: '2026-08-14T06:30:00Z',
  processing_time: '2026-08-14T06:35:00Z',
  processing_duration_ms: 4200,
  model_version: 'v2',
  is_georeferenced: true,
  location: null,
  bounds: [77.2, 23.1, 77.55, 23.35],
  overlay_bounds: [
    [23.1, 77.2],
    [23.35, 77.55],
  ],
  summary: null,
  links: { overlay: null, mask_geojson: null, mask: null, probability: null },
  error: null,
  created_at: '2026-08-14T06:35:00Z',
};

describe('NIRVYX Home Page Order, Interactive Alerts, Map Selectors & Contact', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Home sections in exact order with offline safety, 112 helplines, CitySearch + Flood/Landslide map selectors when backend fails, and Contact repo link', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockResolvedValue({
      available: true,
      data: {
        source_name: 'NDMA SACHET CAP Feed',
        source_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml',
        portal_url: 'https://sachet.ndma.gov.in/About',
        area_id: 'bhopal',
        area_name: 'Bhopal, Madhya Pradesh',
        scope: 'all',
        etag: null,
        cached: false,
        active_count: 0,
        alerts: [],
        message: null,
      },
      source: 'NDMA SACHET CAP Feed',
      updatedAt: '2026-12-04T00:00:00Z',
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'NIRVYX Home' })).toHaveAttribute('href', '/');

    // Exact main section order on Home
    const sections = Array.from(document.querySelectorAll('main section, section[aria-label="Contact"]'));
    const labels = sections.map((s) => s.getAttribute('aria-label'));
    expect(labels).toEqual([
      'Official alerts',
      'Disasters',
      'Map',
      'Basic safety guidelines',
      'Helplines',
      'Contact',
    ]);

    // Credited photos in Disasters
    const floodImg = screen.getByRole('img', { name: /Vaigai River/i });
    const landslideImg = screen.getByRole('img', { name: /Himalaya/i });
    expect(floodImg).toHaveAttribute('src', '/images/flood.jpg');
    expect(landslideImg).toHaveAttribute('src', '/images/landslide.jpg');
    expect(screen.getByText(/Sundaram Perumal/i)).toBeInTheDocument();
    expect(screen.getByText(/A\. J\. T\. Johnsingh/i)).toBeInTheDocument();

    // Map renders immediately with CitySearch + active Flood/Landslide Disaster selector even offline
    const mapSection = screen.getByRole('region', { name: 'Map' });
    expect(within(mapSection).getByTestId('hazard-map')).toBeInTheDocument();
    expect(within(mapSection).queryByText('Search for a city.')).toBeNull();
    const disasterSelect = within(mapSection).getByLabelText('Disaster') as HTMLSelectElement;
    expect(disasterSelect).not.toBeDisabled();
    expect(within(disasterSelect).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Flood',
      'Landslide',
    ]);

    // Selecting a city offline shows clean unavailable state for both Flood & Landslide
    const cityInput = within(mapSection).getByRole('combobox', { name: /Search city in India/i });
    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: 'Damoh' } });
    fireEvent.click((await within(mapSection).findAllByRole('option', { name: /^Damoh —/i }))[0]);
    await waitFor(() => {
      expect(within(mapSection).getByText(/Flood data is not available for Damoh\./i)).toBeInTheDocument();
    });
    fireEvent.change(disasterSelect, { target: { value: 'landslide' } });
    expect(
      within(mapSection).getByText(/Landslide data is not available for Damoh\./i)
    ).toBeInTheDocument();

    // Basic safety guidelines colour blocks: Before, During, After
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('During')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();

    // Helplines: Main emergency colour blocks + 112 prominent + State selector, zero "not available" boxes
    expect(screen.getAllByRole('link', { name: '112' })[0]).toHaveAttribute('href', 'tel:112');
    expect(screen.getByLabelText('State / UT')).toBeInTheDocument();
    expect(screen.queryByText(/helplines are not available/i)).toBeNull();

    // Empty alerts message
    expect(screen.getByText(/No alerts were returned by the feed at/i)).toBeInTheDocument();

    // Contact GitHub logo link without student line
    const contact = screen.getByRole('region', { name: 'Contact' });
    expect(within(contact).queryByText(/VIT Bhopal/i)).toBeNull();
    expect(within(contact).getByRole('link', { name: /GitHub Repository/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://github.com/')
    );
    expect(contact.querySelector('svg')).not.toBeNull();
  });

  it('shows expandable SACHET alerts with area/severity/times and populates Home Map for searched cities and disaster selection', async () => {
    const fourAlerts = [1, 2, 3, 4].map((idx) => ({
      identifier: `ALERT-${idx}`,
      sender: 'imd.gov.in',
      sent: '2026-12-04T06:00:00Z',
      status: 'Actual',
      msg_type: 'Alert',
      category: 'Met',
      event: 'Heavy Rain',
      urgency: 'Expected',
      severity: idx === 1 ? 'Severe' : 'Moderate',
      certainty: 'Likely',
      effective: '2026-12-04T06:00:00Z',
      onset: null,
      expires: '2026-12-05T06:00:00Z',
      headline: `Official Test Warning ${idx}`,
      description: null,
      instruction: null,
      area_desc: [`District ${idx}`],
      language: 'en-IN',
      source_url: `https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=ALERT-${idx}`,
    }));

    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockResolvedValue({
      available: true,
      data: {
        source_name: 'NDMA SACHET CAP Feed',
        source_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml',
        portal_url: 'https://sachet.ndma.gov.in/About',
        area_id: 'bhopal',
        area_name: 'Bhopal, Madhya Pradesh',
        scope: 'all',
        etag: null,
        cached: false,
        active_count: 4,
        alerts: fourAlerts,
        message: null,
      },
      source: 'NDMA SACHET CAP Feed',
      updatedAt: '2026-12-04T06:05:00Z',
    });
    vi.spyOn(apiModule, 'fetchAssessments').mockResolvedValue({
      available: true,
      data: { items: [bhopalFloodObs], total: 1, limit: 100, offset: 0 },
      source: 'NIRVYX Satellite Observations',
      updatedAt: '2026-08-14T06:35:00Z',
    });
    vi.spyOn(apiModule, 'fetchAssessmentMaskGeoJson').mockResolvedValue({
      type: 'FeatureCollection',
      features: [],
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Official Test Warning 1')).toBeInTheDocument();
    });
    expect(screen.getByText(/Severity: Severe/i)).toBeInTheDocument();
    expect(screen.queryByText('Official Test Warning 4')).toBeNull();

    // Expand alerts inline
    fireEvent.click(screen.getByRole('button', { name: /Show all 4 alerts/i }));
    expect(screen.getByText('Official Test Warning 4')).toBeInTheDocument();

    // Home Map works identically to Flood/Landslide: search city + select Flood/Landslide
    const mapSection = screen.getByRole('region', { name: 'Map' });
    const cityInput = within(mapSection).getByRole('combobox', { name: /Search city in India/i });
    const disasterSelect = within(mapSection).getByLabelText('Disaster') as HTMLSelectElement;
    expect(disasterSelect).not.toBeDisabled();

    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: 'Bhopal' } });
    fireEvent.click((await within(mapSection).findAllByRole('option', { name: /^Bhopal —/i }))[0]);

    await waitFor(() => {
      expect(within(mapSection).getByTestId('hazard-map')).toHaveAttribute(
        'data-assessment',
        'home-obs-001'
      );
    });
    expect(
      within(mapSection).getAllByText(/Copernicus Sentinel-1 \(Bhopal\)/i).length
    ).toBeGreaterThanOrEqual(1);

    // Switch Disaster to Landslide -> shows honest landslide unavailable for Bhopal
    fireEvent.change(disasterSelect, { target: { value: 'landslide' } });
    expect(
      within(mapSection).getByText(/Landslide data is not available for Bhopal\./i)
    ).toBeInTheDocument();

    // Switch back to Flood & select Patna (outside Bhopal radar swath)
    fireEvent.change(disasterSelect, { target: { value: 'flood' } });
    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: 'Patna' } });
    fireEvent.click((await within(mapSection).findAllByRole('option', { name: /^Patna —/i }))[0]);
    expect(
      within(mapSection).getByText(/Flood data is not available for Patna\./i)
    ).toBeInTheDocument();
  });

  it('ContactFooter displays "Repository link is not available." when no git remote exists', () => {
    render(<ContactFooter repositoryUrl="" />);
    expect(screen.getByText('Repository link is not available.')).toBeInTheDocument();
  });

  it('redirects all removed or unknown routes to Home', async () => {
    vi.spyOn(apiModule, 'fetchOfficialAlerts').mockRejectedValue(new Error('offline'));
    vi.spyOn(apiModule, 'fetchAssessments').mockRejectedValue(new Error('offline'));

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
});
