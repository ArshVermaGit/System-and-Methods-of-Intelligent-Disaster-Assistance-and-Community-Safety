import React, { useId, useMemo, useState } from 'react';
import {
  formatLocationLabel,
  indiaLocationsDataset,
  searchIndiaLocations,
} from '../lib/locations';
import type { IndiaLocation } from '../types/api';

export interface CitySearchProps {
  selectedLocation: IndiaLocation | null;
  onSelectLocation: (loc: IndiaLocation | null) => void;
  locations?: IndiaLocation[];
  label?: string;
  placeholder?: string;
  showCoverageNote?: boolean;
  disabled?: boolean;
}

export const CitySearch: React.FC<CitySearchProps> = ({
  selectedLocation,
  onSelectLocation,
  locations,
  label = 'Search city in India',
  placeholder = 'Type city, district, or state (for example Bhopal)',
  showCoverageNote = true,
  disabled = false,
}) => {
  const inputId = useId();
  const listboxId = useId();

  const [query, setQuery] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const filteredLocations = useMemo(() => {
    if (!locations) {
      return searchIndiaLocations(query, 25);
    }
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return locations.slice(0, 25);
    }
    return locations
      .filter(
        (loc) =>
          loc.city.toLowerCase().includes(clean) ||
          loc.district.toLowerCase().includes(clean) ||
          loc.state.toLowerCase().includes(clean)
      )
      .slice(0, 25);
  }, [locations, query]);

  const commitSelection = (loc: IndiaLocation | null) => {
    if (!loc) {
      onSelectLocation(null);
      setQuery('');
      setIsOpen(false);
      return;
    }
    onSelectLocation(loc);
    setQuery(formatLocationLabel(loc));
    setIsOpen(false);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!query.trim()) {
      commitSelection(null);
      return;
    }
    const target = filteredLocations[highlightedIndex] || filteredLocations[0] || null;
    if (target) {
      commitSelection(target);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((prev) =>
        filteredLocations.length === 0 ? 0 : (prev + 1) % filteredLocations.length
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((prev) =>
        filteredLocations.length === 0
          ? 0
          : (prev - 1 + filteredLocations.length) % filteredLocations.length
      );
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    } else if (event.key === 'Enter' && isOpen && filteredLocations.length > 0) {
      event.preventDefault();
      commitSelection(filteredLocations[highlightedIndex] || filteredLocations[0]);
    }
  };

  const displayValue =
    isOpen || query !== ''
      ? query
      : selectedLocation
        ? formatLocationLabel(selectedLocation)
        : '';

  return (
    <form className="city-search" role="search" onSubmit={handleSubmit}>
      <label htmlFor={inputId} className="city-search-label">
        {label}
      </label>
      <div className="city-search-controls">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          className="input-native"
          placeholder={placeholder}
          value={displayValue}
          disabled={disabled}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
        <button type="submit" className="btn-native" disabled={disabled}>
          Search
        </button>
        {selectedLocation && (
          <button
            type="button"
            className="btn-native"
            onClick={() => commitSelection(null)}
            disabled={disabled}
          >
            Clear
          </button>
        )}
      </div>

      {isOpen && filteredLocations.length > 0 && (
        <ul id={listboxId} role="listbox" aria-label="Matching cities in India" className="city-search-list">
          {filteredLocations.map((loc, idx) => {
            const key = `${loc.city}|${loc.district}|${loc.state}|${loc.lat}`;
            const isSelected =
              selectedLocation?.city === loc.city &&
              selectedLocation?.district === loc.district &&
              selectedLocation?.state === loc.state;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li key={key} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`city-search-option ${isHighlighted ? 'highlighted' : ''}`}
                  onClick={() => commitSelection(loc)}
                >
                  <strong>{loc.city}</strong> — {loc.district ? `${loc.district} district, ` : ''}
                  <span>{loc.state}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {showCoverageNote && (
        <p className="source-credit" style={{ marginTop: '8px' }}>
          {indiaLocationsDataset.coverage_note}
        </p>
      )}
    </form>
  );
};
