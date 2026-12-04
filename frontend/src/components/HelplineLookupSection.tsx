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
import { SingleRule } from './SingleRule';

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
        — {item.service}.{' '}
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

  const primary112 = nationalHelplines.find((h) => h.number === '112');
  const ndmaControl = nationalHelplines.find((h) => h.number.includes('26701728'));
  const coreServices = nationalHelplines.filter((h) =>
    ['100', '101', '108'].includes(h.number)
  );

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

      {/* Main emergency colour blocks following designstyle.md (grey / cream / grey, no bordered card) */}
      <div className="colour-blocks helpline-main-blocks">
        {primary112 && (
          <div className="colour-block colour-block-grey">
            <h3 className="block-caption">Emergency</h3>
            <p className="colour-block-body">
              <a href={primary112.tel_href} className="helpline-block-number">
                {primary112.number}
              </a>
            </p>
            <p className="colour-block-body">{primary112.service}</p>
            <p className="source-credit" style={{ margin: 0 }}>
              <a href={primary112.source_url} target="_blank" rel="noopener noreferrer">
                MHA ERSS
              </a>{' '}
              · {primary112.date_checked}
            </p>
          </div>
        )}

        {ndmaControl && (
          <div className="colour-block colour-block-cream">
            <h3 className="block-caption">NDMA Control</h3>
            <p className="colour-block-body">
              <a href={ndmaControl.tel_href} className="helpline-block-number">
                {ndmaControl.number}
              </a>
            </p>
            <p className="colour-block-body">{ndmaControl.service}</p>
            <p className="source-credit" style={{ margin: 0 }}>
              <a href={ndmaControl.source_url} target="_blank" rel="noopener noreferrer">
                NDMA SACHET
              </a>{' '}
              · {ndmaControl.date_checked}
            </p>
          </div>
        )}

        {coreServices.length > 0 && (
          <div className="colour-block colour-block-grey">
            <h3 className="block-caption">Core Services</h3>
            <p className="colour-block-body">
              {coreServices.map((svc, idx) => (
                <React.Fragment key={svc.number}>
                  {idx > 0 && ' · '}
                  <a href={svc.tel_href}>
                    <strong>{svc.number}</strong>
                  </a>
                </React.Fragment>
              ))}
            </p>
            <p className="colour-block-body">Police (100) · Fire (101) · Ambulance (108)</p>
            <p className="source-credit" style={{ margin: 0 }}>
              <a href={coreServices[0].source_url} target="_blank" rel="noopener noreferrer">
                India.gov.in
              </a>{' '}
              · {coreServices[0].date_checked}
            </p>
          </div>
        )}
      </div>

      {showSearch && (
        <>
          <SingleRule />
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
                  {activeState ? `All cities in ${activeState}` : 'Select a state / UT first'}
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
            showCoverageNote={false}
            onSelectLocation={(loc) => {
              setLocation(loc);
              if (loc) {
                setSelectedStateFilter(loc.state);
              }
            }}
            label="Or search any city in India"
          />
        </>
      )}

      <SingleRule />

      <div className="long-list-container">
        {location && (
          <p className="prose" style={{ textAlign: 'left', marginBottom: '8px' }}>
            Showing helplines for <strong>{formatLocationLabel(location)}</strong>
          </p>
        )}

        {location && districtHelplines.length > 0 && (
          <>
            <h3 className="long-list-subhead">
              District helplines ({location.district}, {location.state})
            </h3>
            <HelplineList items={districtHelplines} />
          </>
        )}

        {activeState && stateOnlyHelplines.length > 0 && (
          <>
            <h3 className="long-list-subhead">State helplines ({activeState})</h3>
            <HelplineList items={stateOnlyHelplines} />
          </>
        )}

        <h3 className="long-list-subhead">Main emergency helplines (All India)</h3>
        <HelplineList items={nationalHelplines} />
      </div>
    </section>
  );
};
