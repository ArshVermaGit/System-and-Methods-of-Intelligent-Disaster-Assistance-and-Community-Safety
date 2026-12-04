import indiaLocationsRaw from '../data/indiaLocations.json';
import helplinesRaw from '../data/helplines.json';
import type {
  IndiaLocation,
  IndiaLocationsDataset,
  MonitoredArea,
  StructuredHelplineRecord,
  StructuredHelplinesDataset,
} from '../types/api';

export const indiaLocationsDataset = indiaLocationsRaw as IndiaLocationsDataset;
export const helplinesDataset = helplinesRaw as StructuredHelplinesDataset;

export const indiaStatesList: string[] = Array.from(
  new Set(indiaLocationsDataset.locations.map((loc) => loc.state))
).sort((a, b) => a.localeCompare(b));

export function getLocationsForState(stateName: string): IndiaLocation[] {
  if (!stateName) {
    return [];
  }
  const target = stateName.toLowerCase();
  return indiaLocationsDataset.locations
    .filter((loc) => loc.state.toLowerCase() === target)
    .sort((a, b) => a.city.localeCompare(b.city));
}

export function resolveStateHelplines(stateName: string): StructuredHelplineRecord[] {
  if (!stateName) {
    return [];
  }
  const target = stateName.toLowerCase();
  return helplinesDataset.helplines.filter(
    (h) => h.district === null && h.state.toLowerCase() === target
  );
}

export function formatLocationLabel(loc: IndiaLocation): string {
  if (loc.district && loc.district.toLowerCase() !== loc.city.toLowerCase()) {
    return `${loc.city}, ${loc.district} district, ${loc.state}`;
  }
  return `${loc.city}, ${loc.state}`;
}

function foldText(val: string): string {
  return val
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function searchIndiaLocations(query: string, limit = 25): IndiaLocation[] {
  const clean = foldText(query);
  const all = indiaLocationsDataset.locations;
  if (!clean) {
    return all.slice(0, limit);
  }

  const exactCity: IndiaLocation[] = [];
  const prefixCity: IndiaLocation[] = [];
  const containsCity: IndiaLocation[] = [];
  const districtOrState: IndiaLocation[] = [];

  for (const loc of all) {
    const cityL = foldText(loc.city);
    const distL = foldText(loc.district);
    const stateL = foldText(loc.state);
    const full = `${cityL}, ${distL}, ${stateL}`;

    if (cityL === clean) {
      exactCity.push(loc);
    } else if (cityL.startsWith(clean)) {
      prefixCity.push(loc);
    } else if (cityL.includes(clean)) {
      containsCity.push(loc);
    } else if (distL.includes(clean) || stateL.includes(clean) || full.includes(clean)) {
      districtOrState.push(loc);
    }

    if (
      exactCity.length + prefixCity.length >= limit &&
      exactCity.length >= 5
    ) {
      // Keep scanning to catch all exact city homonyms across different states
      continue;
    }
  }

  return [...exactCity, ...prefixCity, ...containsCity, ...districtOrState].slice(0, limit);
}

export interface TieredHelplinesResult {
  districtHelplines: StructuredHelplineRecord[];
  stateHelplines: StructuredHelplineRecord[];
  nationalHelplines: StructuredHelplineRecord[];
}

export function resolveHelplinesForLocation(
  location: IndiaLocation | null
): TieredHelplinesResult {
  const all = helplinesDataset.helplines;
  const nationalHelplines = all.filter((h) => h.state === 'India' && h.district === null);

  if (!location) {
    return {
      districtHelplines: [],
      stateHelplines: [],
      nationalHelplines,
    };
  }

  const targetState = location.state.toLowerCase();
  const targetDistrict = location.district.toLowerCase();

  const districtHelplines = all.filter(
    (h) =>
      h.district !== null &&
      h.state.toLowerCase() === targetState &&
      h.district.toLowerCase() === targetDistrict
  );

  const stateHelplines = all.filter(
    (h) => h.district === null && h.state.toLowerCase() === targetState
  );

  return {
    districtHelplines,
    stateHelplines,
    nationalHelplines,
  };
}

export function matchMonitoredAreaId(
  location: IndiaLocation | null,
  areas: MonitoredArea[]
): string {
  if (!location || areas.length === 0) {
    return '';
  }
  const distLower = location.district.toLowerCase();
  const cityLower = location.city.toLowerCase();
  for (const area of areas) {
    if (
      area.area_id.toLowerCase() === distLower ||
      area.name.toLowerCase() === distLower ||
      area.name.toLowerCase() === cityLower
    ) {
      return area.area_id;
    }
    const [west, south, east, north] = area.bbox;
    if (
      location.lon >= west &&
      location.lon <= east &&
      location.lat >= south &&
      location.lat <= north
    ) {
      return area.area_id;
    }
  }
  return '';
}
