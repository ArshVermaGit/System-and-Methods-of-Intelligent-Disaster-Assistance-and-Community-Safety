import React, { useState } from 'react';
import {
  formatLocationLabel,
  resolveHelplinesForLocation,
} from '../lib/locations';
import type { IndiaLocation, StructuredHelplineRecord } from '../types/api';
import { CitySearch } from './CitySearch';

interface HelplineLookupSectionProps {
  selectedLocation?: IndiaLocation | null;
  onSelectLocation?: (loc: IndiaLocation | null) => void;
  showSearch?: boolean;
  title?: string;
}

const HelplineList: React.FC<{ items: StructuredHelplineRecord[] }> = ({ items }) => (
  <ul>
    {items.map((item) => (
      <li key={`${item.state}-${item.district || 'state'}-${item.number}-${item.service}`}>
        <a href={item.tel_href}>
          <strong>{item.number}</strong>
        </a>{' '}
        — {item.service} ({item.category}). Source:{' '}
        <a href={item.source_url} target="_blank" rel="noopener noreferrer">
          Official source
        </a>{' '}
        · Checked {item.date_checked}
      </li>
    ))}
  </ul>
);

export const HelplineLookupSection: React.FC<HelplineLookupSectionProps> = ({
  selectedLocation: controlledLocation,
  onSelectLocation: controlledSetter,
  showSearch = true,
  title = 'Helplines',
}) => {
  const [internalLocation, setInternalLocation] = useState<IndiaLocation | null>(null);
  const location = controlledLocation !== undefined ? controlledLocation : internalLocation;
  const setLocation = controlledSetter || setInternalLocation;

  const { districtHelplines, stateHelplines, nationalHelplines } =
    resolveHelplinesForLocation(location);

  return (
    <section id="helplines" className="section-block" aria-label={title}>
      <h2 className="section-heading">{title}</h2>

      {showSearch && (
        <CitySearch
          selectedLocation={location}
          onSelectLocation={setLocation}
          label="Find helplines by city"
        />
      )}

      {location ? (
        <div className="long-list-container">
          <p className="prose" style={{ textAlign: 'left', marginBottom: '12px' }}>
            Showing helplines for <strong>{formatLocationLabel(location)}</strong>:
          </p>

          <h3 className="long-list-subhead">
            District helplines ({location.district || 'Unknown'}, {location.state})
          </h3>
          {districtHelplines.length > 0 ? (
            <HelplineList items={districtHelplines} />
          ) : (
            <p className="placeholder" style={{ minHeight: '64px', margin: '8px 0 12px' }}>
              <strong>District helplines are not available.</strong>
            </p>
          )}

          <h3 className="long-list-subhead">State helplines ({location.state})</h3>
          {stateHelplines.length > 0 ? (
            <HelplineList items={stateHelplines} />
          ) : (
            <p className="placeholder" style={{ minHeight: '64px', margin: '8px 0 12px' }}>
              <strong>State helplines are not available.</strong>
            </p>
          )}

          <h3 className="long-list-subhead">National helplines (India)</h3>
          <HelplineList items={nationalHelplines} />
        </div>
      ) : (
        <div className="long-list-container">
          <p className="prose" style={{ textAlign: 'left', marginBottom: '10px' }}>
            Search any city above to view verified district, state, and national helplines.
          </p>
          <h3 className="long-list-subhead">National helplines (India)</h3>
          <HelplineList items={nationalHelplines} />
        </div>
      )}
    </section>
  );
};
