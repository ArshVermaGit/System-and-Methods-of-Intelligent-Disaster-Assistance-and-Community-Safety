import indiaLocationsRaw from '../data/indiaLocations.json';
import helplinesRaw from '../data/helplines.json';
import type {
  Assessment,
  HelplineCategory,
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

function sortByCategoryPriority(
  records: StructuredHelplineRecord[],
  prioritizeCategory?: HelplineCategory
): StructuredHelplineRecord[] {
  if (!prioritizeCategory) {
    return records;
  }
  return [...records].sort((a, b) => {
    const scoreA = a.category === prioritizeCategory ? 0 : a.category === 'general' ? 1 : 2;
    const scoreB = b.category === prioritizeCategory ? 0 : b.category === 'general' ? 1 : 2;
    return scoreA - scoreB;
  });
}

export function resolveHelplinesForLocation(
  location: IndiaLocation | null,
  prioritizeCategory?: HelplineCategory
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

  const districtHelplines = sortByCategoryPriority(
    all.filter(
      (h) =>
        h.district !== null &&
        h.state.toLowerCase() === targetState &&
        h.district.toLowerCase() === targetDistrict
    ),
    prioritizeCategory
  );

  const stateHelplines = sortByCategoryPriority(
    all.filter((h) => h.district === null && h.state.toLowerCase() === targetState),
    prioritizeCategory
  );

  return {
    districtHelplines,
    stateHelplines,
    nationalHelplines,
  };
}

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lon: number, lat: number, rings: number[][][]): boolean {
  if (!rings.length || !pointInRing(lon, lat, rings[0])) {
    return false;
  }
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lon, lat, rings[h])) {
      return false;
    }
  }
  return true;
}

function pointInGeoJson(lon: number, lat: number, geom: Record<string, unknown>): boolean {
  const gType = geom.type as string | undefined;
  if (gType === 'Feature' && geom.geometry && typeof geom.geometry === 'object') {
    return pointInGeoJson(lon, lat, geom.geometry as Record<string, unknown>);
  }
  if (gType === 'FeatureCollection' && Array.isArray(geom.features)) {
    return (geom.features as Array<Record<string, unknown>>).some((feat) =>
      pointInGeoJson(lon, lat, feat)
    );
  }
  const coords = geom.coordinates as unknown;
  if (gType === 'Polygon' && Array.isArray(coords)) {
    return pointInPolygonCoords(lon, lat, coords as number[][][]);
  }
  if (gType === 'MultiPolygon' && Array.isArray(coords)) {
    return (coords as number[][][][]).some((poly) => pointInPolygonCoords(lon, lat, poly));
  }
  return false;
}

export function observationCoversCity(obs: Assessment, city: IndiaLocation): boolean {
  if (
    obs.publication_status !== 'published' ||
    obs.status !== 'completed' ||
    !obs.is_georeferenced ||
    !obs.bounds ||
    obs.bounds.length < 4
  ) {
    return false;
  }

  const [west, south, east, north] = obs.bounds;
  if (city.lon < west || city.lon > east || city.lat < south || city.lat > north) {
    return false;
  }

  if (obs.location && typeof obs.location === 'object') {
    return pointInGeoJson(city.lon, city.lat, obs.location);
  }
  return true;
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
