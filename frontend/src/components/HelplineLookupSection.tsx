import React, { useId, useMemo, useState } from 'react';
import {
  formatLocationLabel,
  getLocationsForState,
  indiaStatesList,
  resolveHelplinesForLocation,
  resolveStateHelplines,
} from '../lib/locations';
import type { HelplineCategory, IndiaLocation, StructuredHelplineRecord } from '../types/api';
import { CitySearch } from './CitySearch';

interface HelplineLookupSectionProps {
  selectedLocation?: IndiaLocation | null;
  onSelectLocation?: (loc: IndiaLocation | null) => void;
  showSearch?: boolean;
  prioritizeCategory?: HelplineCategory;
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
  prioritizeCategory,
  title = 'Helplines',
}) => {
  const stateSelectId = useId();
  const citySelectId = useId();

  const [internalLocation, setInternalLocation] = useState<IndiaLocation | null>(null);
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>('');

  const location = controlledLocation !== undefined ? controlledLocation : internalLocation;
  const setLocation = controlledSetter || setInternalLocation;

  const activeState = location?.state || selectedStateFilter;
  const citiesInState = useMemo(() => getLocationsForState(activeState), [activeState]);

  const { districtHelplines, stateHelplines, nationalHelplines } =
    resolveHelplinesForLocation(location, prioritizeCategory);

  const stateOnlyHelplines =
    location !== null ? stateHelplines : resolveStateHelplines(selectedStateFilter);

  const primary112 = nationalHelplines.find((h) => h.number === '112') || nationalHelplines[0];
  const otherNational = nationalHelplines.filter((h) => h.number !== '112');

  const handleStateChange = (newState: string) => {
    setSelectedStateFilter(newState);
    if (location && newState !== location.state) {
      setLocation(null);
    }
  };

  const handleCitySelectChange = (key: string) => {
    if (!key) {
      setLocation(null);
      return;
    }
    const found = citiesInState.find(
      (c) => `${c.city}|${c.district}|${c.state}` === key
    );
    if (found) {
      setLocation(found);
      setSelectedStateFilter(found.state);
    }
  };

  const citySelectValue = location
    ? `${location.city}|${location.district}|${location.state}`
    : '';

  return (
    <section id="helplines" className="section-block" aria-label={title}>
      <h2 className="section-heading">{title}</h2>

      {primary112 && (
        <div className="helpline-primary-box">
          <p className="prose" style={{ margin: '0 0 4px' }}>
            <a href={primary112.tel_href} className="helpline-primary-number">
              {primary112.number}
            </a>
          </p>
          <p className="prose" style={{ margin: '0 0 4px' }}>
            {primary112.service}
          </p>
          <p className="source-credit" style={{ margin: 0 }}>
            Source:{' '}
            <a href={primary112.source_url} target="_blank" rel="noopener noreferrer">
              Official MHA ERSS
            </a>{' '}
            · Checked {primary112.date_checked}
          </p>
        </div>
      )}

      {showSearch && (
        <div>
          <div className="selector-row">
            <div className="selector-field">
              <label htmlFor={stateSelectId} className="selector-label">
                State / UT
              </label>
              <select
                id={stateSelectId}
                className="input-native"
                value={activeState}
                onChange={(e) => handleStateChange(e.target.value)}
              >
                <option value="">All states / UTs</option>
                {indiaStatesList.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="selector-field">
              <label htmlFor={citySelectId} className="selector-label">
                City in state
              </label>
              <select
                id={citySelectId}
                className="input-native"
                value={citySelectValue}
                disabled={!activeState}
                onChange={(e) => handleCitySelectChange(e.target.value)}
              >
                <option value="">
                  {activeState ? `Select city in ${activeState}` : 'Select a state first or search below'}
                </option>
                {citiesInState.map((c) => {
                  const optKey = `${c.city}|${c.district}|${c.state}`;
                  return (
                    <option key={optKey} value={optKey}>
                      {c.city} ({c.district})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <CitySearch
            selectedLocation={location}
            locations={activeState ? citiesInState : undefined}
            onSelectLocation={(loc) => {
              setLocation(loc);
              if (loc) {
                setSelectedStateFilter(loc.state);
              }
            }}
            label="Or search any city in India"
          />
        </div>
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
          {stateOnlyHelplines.length > 0 ? (
            <HelplineList items={stateOnlyHelplines} />
          ) : (
            <p className="placeholder" style={{ minHeight: '64px', margin: '8px 0 12px' }}>
              <strong>State helplines are not available.</strong>
            </p>
          )}

          {otherNational.length > 0 && (
            <>
              <h3 className="long-list-subhead">National helplines (India)</h3>
              <HelplineList items={otherNational} />
            </>
          )}
        </div>
      ) : selectedStateFilter ? (
        <div className="long-list-container">
          <h3 className="long-list-subhead">State helplines ({selectedStateFilter})</h3>
          {stateOnlyHelplines.length > 0 ? (
            <HelplineList items={stateOnlyHelplines} />
          ) : (
            <p className="placeholder" style={{ minHeight: '64px', margin: '8px 0 12px' }}>
              <strong>State helplines are not available.</strong>
            </p>
          )}

          {otherNational.length > 0 && (
            <>
              <h3 className="long-list-subhead">National helplines (India)</h3>
              <HelplineList items={otherNational} />
            </>
          )}
        </div>
      ) : (
        <div className="long-list-container">
          {otherNational.length > 0 && (
            <>
              <h3 className="long-list-subhead">National helplines (India)</h3>
              <HelplineList items={otherNational} />
            </>
          )}
        </div>
      )}
    </section>
  );
};
