import React, { useId, useMemo, useState } from 'react';
import type { MonitoredArea } from '../types/api';

export interface CitySearchProps {
  cities: MonitoredArea[];
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
}

export const CitySearch: React.FC<CitySearchProps> = ({
  cities,
  selectedCityId,
  onSelectCity,
  label = 'Search monitored city',
  placeholder = 'Type city or state (for example Bhopal)',
  disabled = false,
}) => {
  const inputId = useId();
  const listboxId = useId();

  const selectedCity = cities.find((c) => c.area_id === selectedCityId);
  const [query, setQuery] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const filteredCities = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return cities;
    }
    return cities.filter(
      (c) =>
        c.name.toLowerCase().includes(clean) ||
        c.state.toLowerCase().includes(clean) ||
        c.area_id.toLowerCase().includes(clean)
    );
  }, [cities, query]);

  const commitSelection = (area: MonitoredArea | null) => {
    if (!area) {
      onSelectCity('');
      setQuery('');
      setIsOpen(false);
      return;
    }
    onSelectCity(area.area_id);
    setQuery(`${area.name}, ${area.state}`);
    setIsOpen(false);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!query.trim()) {
      commitSelection(null);
      return;
    }
    const target = filteredCities[highlightedIndex] || filteredCities[0] || null;
    if (target) {
      commitSelection(target);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((prev) =>
        filteredCities.length === 0 ? 0 : (prev + 1) % filteredCities.length
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((prev) =>
        filteredCities.length === 0
          ? 0
          : (prev - 1 + filteredCities.length) % filteredCities.length
      );
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    } else if (event.key === 'Enter' && isOpen && filteredCities.length > 0) {
      event.preventDefault();
      commitSelection(filteredCities[highlightedIndex] || filteredCities[0]);
    }
  };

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
          value={query || (selectedCity && !isOpen ? `${selectedCity.name}, ${selectedCity.state}` : query)}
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
        {selectedCityId && (
          <button
            type="button"
            className="btn-native"
            onClick={() => commitSelection(null)}
            disabled={disabled}
          >
            All areas
          </button>
        )}
      </div>

      {isOpen && filteredCities.length > 0 && (
        <ul id={listboxId} role="listbox" aria-label="Monitored cities" className="city-search-list">
          {filteredCities.map((city, idx) => {
            const isSelected = city.area_id === selectedCityId;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li key={city.area_id} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`city-search-option ${isHighlighted ? 'highlighted' : ''}`}
                  onClick={() => commitSelection(city)}
                >
                  {city.name}, {city.state}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
};
