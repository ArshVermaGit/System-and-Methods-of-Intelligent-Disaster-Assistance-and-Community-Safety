import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { CitySearch } from '../components/CitySearch';
import { ColourBlocks } from '../components/ColourBlocks';
import { DoubleRule } from '../components/DoubleRule';
import { ImageTextRow } from '../components/ImageTextRow';
import { PhotoPair } from '../components/PhotoPair';
import { Placeholder } from '../components/Placeholder';
import { SingleRule } from '../components/SingleRule';
import type { MonitoredArea } from '../types/api';

const sampleCities: MonitoredArea[] = [
  {
    area_id: 'bhopal',
    name: 'Bhopal',
    state: 'Madhya Pradesh',
    country: 'India',
    bbox: [77.2, 23.1, 77.55, 23.35],
    center: [23.2599, 77.4126],
    description: 'Bhopal area',
    enabled: true,
  },
  {
    area_id: 'narmadapuram',
    name: 'Narmadapuram',
    state: 'Madhya Pradesh',
    country: 'India',
    bbox: [77.6, 22.65, 77.85, 22.85],
    center: [22.75, 77.72],
    description: 'Narmadapuram area',
    enabled: true,
  },
];

describe('Reusable Design System Components', () => {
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

  it('CitySearch supports keyboard ArrowDown and Enter selection', () => {
    const onSelect = vi.fn();
    render(
      <CitySearch
        cities={sampleCities}
        selectedCityId=""
        onSelectCity={onSelect}
      />
    );

    const input = screen.getByRole('combobox', { name: /Search monitored city/i });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelect).toHaveBeenCalledWith('narmadapuram');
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
});
