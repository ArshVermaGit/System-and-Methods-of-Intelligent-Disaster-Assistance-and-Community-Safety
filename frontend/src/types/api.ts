/**
 * Read-only TypeScript interfaces for NIRVYX public API and static official data.
 */

export interface AssessmentSummary {
  hazard_pixel_count: number;
  valid_pixel_count: number;
  total_pixel_count?: number;
  usable_data_percent?: number;
  hazard_fraction: number;
  hazard_area_m2: number | null;
  all_water_pixels?: number;
  all_water_area_m2?: number | null;
  permanent_water_pixels?: number;
  permanent_water_area_m2?: number | null;
  inundated_water_pixels?: number;
  inundated_water_area_m2?: number | null;
  threshold: number;
  permanent_water_threshold?: number;
  permanent_water_attribution?: string;
  permanent_water_note?: string;
}

export interface AssessmentLinks {
  overlay: string | null;
  mask_geojson: string | null;
  mask: string | null;
  probability: string | null;
}

export interface AssessmentError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface Assessment {
  assessment_id: string;
  hazard_type: 'flood' | 'landslide';
  status: 'processing' | 'completed' | 'failed';
  source_name: string;
  acquisition_time: string | null;
  processing_time: string;
  processing_duration_ms: number | null;
  model_version: string | null;
  is_georeferenced: boolean;
  publication_status?: 'pending_review' | 'published' | 'withdrawn';
  product_id?: string | null;
  orbit_direction?: string | null;
  processing_settings?: Record<string, unknown> | null;
  area_id?: string | null;
  published_at?: string | null;
  copernicus_credit?: string | null;
  location: Record<string, unknown> | null;
  bounds: [number, number, number, number] | null;
  overlay_bounds: [[number, number], [number, number]] | null;
  summary: AssessmentSummary | null;
  links: AssessmentLinks;
  error: AssessmentError | null;
  created_at: string;
}

export interface AssessmentsListResponse {
  items: Assessment[];
  total: number;
  limit: number;
  offset: number;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: ApiError;
}

export interface MonitoredArea {
  area_id: string;
  name: string;
  state: string;
  country: string;
  bbox: [number, number, number, number];
  center: [number, number];
  description: string;
  enabled: boolean;
}

export interface OfficialAlertItem {
  identifier: string;
  sender: string;
  sent: string | null;
  status: string;
  msg_type: string;
  category: string | null;
  event: string | null;
  urgency: string | null;
  severity: string | null;
  certainty: string | null;
  effective: string | null;
  onset: string | null;
  expires: string | null;
  headline: string;
  description: string | null;
  instruction: string | null;
  area_desc: string[];
  language: string | null;
  source_url: string;
}

export interface OfficialPortalLink {
  id: string;
  name: string;
  description: string;
  url: string;
  secondary_url?: string | null;
  feed_url?: string | null;
  access_mode: 'live_feed' | 'link_only';
  coverage_note: string;
  last_checked: string;
}

export interface PublicApiResponse<T> {
  available: boolean;
  data: T;
  source: string;
  updatedAt: string | null;
}

export interface OfficialAlertsData {
  source_name: string;
  source_url: string;
  portal_url: string;
  area_id: string | null;
  area_name: string | null;
  scope: 'area' | 'all';
  etag: string | null;
  cached: boolean;
  active_count: number;
  alerts: OfficialAlertItem[];
  message: string | null;
}

export type OfficialAlertsResponse = PublicApiResponse<OfficialAlertsData>;

export interface HelplineEntry {
  number: string;
  tel_href: string;
  service: string;
  region: string;
  source_name: string;
  source_url: string;
  secondary_source_url?: string | null;
  last_checked: string;
  is_primary: boolean;
}

export interface SafetySection {
  id: string;
  title: string;
  summary_label: string;
  sources: Array<{ name: string; url: string }>;
  last_checked: string;
  review_status: string;
  groups: Array<{ heading: string; items: string[] }>;
}

export interface IndiaLocation {
  city: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
}

export interface IndiaLocationsDataset {
  source: string;
  licence: string;
  district_reference: string;
  last_checked: string;
  coverage_note: string;
  locations: IndiaLocation[];
}

export type HelplineCategory = 'general' | 'flood' | 'landslide';

export interface StructuredHelplineRecord {
  state: string;
  district: string | null;
  service: string;
  number: string;
  tel_href: string;
  category: HelplineCategory;
  source_url: string;
  date_checked: string;
}

export interface StructuredHelplinesDataset {
  last_checked: string;
  source_policy: string;
  helplines: StructuredHelplineRecord[];
}
