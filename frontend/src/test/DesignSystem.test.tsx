import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { normalizeGitRemoteToWebUrl } from '../../vite.config';
import { CitySearch } from '../components/CitySearch';
import { ColourBlocks } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { HelplineLookupSection } from '../components/HelplineLookupSection';
import { ImageTextRow } from '../components/ImageTextRow';
import { PhotoPair } from '../components/PhotoPair';
import { Placeholder } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import { searchIndiaLocations } from '../lib/locations';
import type { IndiaLocation } from '../types/api';

const sampleCities: IndiaLocation[] = [
  {
    city: 'Bhopal',
    district: 'Bhopal',
    state: 'Madhya Pradesh',
    lat: 23.2547,
    lon: 77.4029,
  },
  {
    city: 'Barwani',
    district: 'Barwani',
    state: 'Madhya Pradesh',
    lat: 22.0363,
    lon: 74.9016,
  },
];

describe('Reusable Design System Components & Static Data Resolution', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders SingleRule and DoubleRule', () => {
    const { container } = render(
      <div>
        <SingleRule />
        <DoubleRule />
      </div>
    );
    expect(container.querySelectorAll('hr.single-rule').length).toBe(3);
  });

  it('Placeholder shows empty grey loading box and resolves after 10-second timeout', () => {
    vi.useFakeTimers();

    render(
      <Placeholder
        status="loading"
        unavailableText="Official alerts are not available."
        safetyNote="This does not mean the area is safe."
        officialSource={{ label: 'NDMA SACHET', url: 'https://sachet.ndma.gov.in/About' }}
        timeoutMs={10000}
      />
    );

    const box = screen.getByRole('status');
    expect(box).toHaveAttribute('data-placeholder-state', 'loading');
    expect(screen.queryByText(/Official alerts are not available\./i)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.getByText(/Official alerts are not available\./i)).toBeInTheDocument();
    expect(screen.getByText(/This does not mean the area is safe\./i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NDMA SACHET' })).toBeInTheDocument();
  });

  it('CitySearch supports keyboard ArrowDown and Enter selection with state labels', () => {
    const onSelect = vi.fn();
    render(
      <CitySearch
        locations={sampleCities}
        selectedLocation={null}
        onSelectLocation={onSelect}
      />
    );

    const input = screen.getByRole('combobox', { name: /Search city in India/i });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelect).toHaveBeenCalledWith(sampleCities[1]);
  });

  it('separates cities with the same name by showing district and state', () => {
    const matches = searchIndiaLocations('Aurangabad');
    const states = new Set(matches.map((m) => m.state));
    expect(states.has('Maharashtra')).toBe(true);
    expect(states.has('Bihar')).toBe(true);
  });

  it('resolves city to district, state, and main national helplines without showing not-available placeholders', () => {
    const { rerender } = render(
      <HelplineLookupSection
        selectedLocation={sampleCities[1]}
        showSearch={false}
      />
    );

    // Barwani has district control room 07290-224966, state 1079, national 112 + core services
    expect(screen.getByText('07290-224966')).toBeInTheDocument();
    expect(screen.getByText('1079')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '112' })[0]).toHaveAttribute('href', 'tel:112');

    // Bhopal has no extra district entry; shows state + main national helplines cleanly without any "not available" box
    rerender(
      <HelplineLookupSection
        selectedLocation={sampleCities[0]}
        showSearch={false}
      />
    );
    expect(screen.queryByText(/District helplines are not available\./i)).toBeNull();
    expect(screen.queryByText(/State helplines are not available\./i)).toBeNull();
    expect(screen.getByText('1079')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '112' })[0]).toHaveAttribute('href', 'tel:112');
  });

  it('renders PhotoPair placeholders, alternating ColourBlocks, and ImageTextRow', () => {
    const { container } = render(
      <MemoryRouter>
        <PhotoPair
          items={[
            { id: 'f', to: '/flood', caption: 'Flood' },
            { id: 'l', to: '/landslide', caption: 'Landslide' },
          ]}
        />
        <ColourBlocks
          blocks={[
            { id: 'b1', caption: 'One' },
            { id: 'b2', caption: 'Two' },
            { id: 'b3', caption: 'Three' },
          ]}
        />
        <ImageTextRow>
          <p>Row body text</p>
        </ImageTextRow>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /Flood/i })).toHaveAttribute('href', '/flood');
    expect(screen.getByRole('link', { name: /Landslide/i })).toHaveAttribute(
      'href',
      '/landslide'
    );

    const blocks = container.querySelectorAll('.colour-block');
    expect(blocks[0].className).toContain('colour-block-grey');
    expect(blocks[1].className).toContain('colour-block-cream');
    expect(blocks[2].className).toContain('colour-block-grey');
    expect(screen.getByText('Row body text')).toBeInTheDocument();
  });

  it('normalizes git SSH and HTTPS remote URLs into clean GitHub web links', () => {
    expect(normalizeGitRemoteToWebUrl('git@github.com:ArshVermaGit/nirvyx.git')).toBe(
      'https://github.com/ArshVermaGit/nirvyx'
    );
    expect(normalizeGitRemoteToWebUrl('https://github.com/ArshVermaGit/nirvyx.git')).toBe(
      'https://github.com/ArshVermaGit/nirvyx'
    );
    expect(normalizeGitRemoteToWebUrl('')).toBe('');
  });
});
