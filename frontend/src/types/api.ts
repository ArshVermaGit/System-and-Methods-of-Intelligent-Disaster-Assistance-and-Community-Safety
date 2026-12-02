/**
 * TypeScript interfaces conforming to CONTRACTS.md for NIRVYX.
 */

// --- Health & Diagnostic Endpoints ---

export interface LegacyRootResponse {
  project: string;
  phase: string;
  status: string;
  docs: string;
}

export interface LegacyHealthResponse {
  status: string;
  service: string;
  environment: string;
}

export interface ApiHealthResponse {
  status: string;
  application: string;
  version: string;
  environment: string;
}

export interface DatabaseInfo {
  status: 'ready' | 'not_configured' | 'error' | string;
  message: string;
}

export interface ModelInfo {
  status: 'ready' | 'unavailable' | string;
  reason: string;
}

export interface LimitsInfo {
  max_upload_mb: number;
  max_pixels: number;
}

export interface InputSpec {
  format: string;
  channels: number;
  description: string;
}

export interface SystemInfoResponse {
  application: string;
  version: string;
  environment: string;
  database: DatabaseInfo;
  models: Record<'flood' | 'landslide' | string, ModelInfo>;
  limits: LimitsInfo;
  input_specs: Record<'flood' | 'landslide' | string, InputSpec>;
  disclaimer: string;
}

// --- Assessment Schema ---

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
  published_by?: string | null;
  withdrawn_at?: string | null;
  withdrawn_by?: string | null;
  withdrawal_reason?: string | null;
  copernicus_credit?: string | null;
  location: Record<string, unknown> | null;
  bounds: [number, number, number, number] | null;
  overlay_bounds: [[number, number], [number, number]] | null;
  result_path: string | null;
  summary: AssessmentSummary | null;
  links: AssessmentLinks;
  error: AssessmentError | null;
  created_at: string;
}

export type AssessmentResponse = Assessment;

export interface AssessmentsListResponse {
  items: Assessment[];
  total: number;
  limit: number;
  offset: number;
}

export type AssessmentListResponse = AssessmentsListResponse;

// --- Exposure Assessment Schema ---

export type LayerType = 'roads' | 'buildings' | 'settlements' | 'admin_boundaries' | 'infrastructure';

export interface ExposureLayerSummary {
  layer_type: LayerType;
  data_status: 'analysed' | 'no_data';
  features_tested: number;
  features_exposed: number;
  exposed_area_m2: number;
  exposed_length_m: number;
  extract_date?: string | null;
  extract_provider?: string | null;
  computed_at: string;
}

export interface ExposureFeature {
  feature_id: number | null;
  layer_type: LayerType;
  name: string | null;
  facility_category?: string | null;
  geometry_type: string;
  measure: 'area_m2' | 'length_m' | 'point';
  total_value: number;
  exposed_value: number;
  exposure_percent: number;
  coverage_percent: number;
  is_exposed: boolean;
}

export type ExposureFeatureResult = ExposureFeature;

export interface ExposureReport {
  assessment_id: string;
  disclaimer: string;
  attribution?: string;
  completeness_note?: string;
  hazard_scope?: string;
  facility_counts?: Record<string, number>;
  layers: ExposureLayerSummary[];
  features: ExposureFeature[];
}

export interface ExposureComputeRequest {
  layers?: LayerType[] | null;
}

// --- Layer Metadata Schema ---

export interface LayerSummary {
  layer_type: LayerType;
  feature_count: number;
  sources: string[];
  extract_date?: string | null;
  extract_provider?: string | null;
  attribution?: string;
}

export type LayerSummaryResponse = LayerSummary;

export interface LayerImportResponse {
  layer_type: string;
  feature_count: number;
  source: string;
  extract_date?: string | null;
  extract_provider?: string | null;
  attribution?: string;
  message: string;
}

export interface OsmSyncResponse {
  area_id: string;
  area_name: string;
  extract_date: string | null;
  extract_provider: string;
  attribution: string;
  completeness_note: string;
  imported_counts: Record<string, number>;
  errors: string[];
}

export interface LayerFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id?: unknown;
    properties: Record<string, unknown>;
    geometry: Record<string, unknown>;
  }>;
  truncated: boolean;
}

// --- Standard API Error Envelope ---

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: ApiError;
}

// --- Real Satellite & Areas Configuration (Phase 4) ---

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

export interface ReviewActionRequest {
  reviewer?: string;
  reason?: string;
}

export interface SatelliteFetchRequest {
  area_id: string;
  days_back?: number;
  max_scenes?: number;
}

export interface SatelliteFetchResponse {
  area_id: string;
  area_name: string;
  scenes_found: number;
  processed_count: number;
  skipped_count: number;
  processed_assessments: Assessment[];
  skipped_scenes: string[];
  errors: string[];
}

// --- Official Information, NDMA SACHET Alerts, Safety & Helplines (Phase 6) ---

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

export interface OfficialAlertsResponse {
  source_name: string;
  source_url: string;
  portal_url: string;
  feed_status: 'ok' | 'unavailable';
  area_id: string | null;
  area_name: string | null;
  scope: 'area' | 'all';
  last_checked: string;
  etag: string | null;
  cached: boolean;
  active_count: number;
  alerts: OfficialAlertItem[];
  error_message: string | null;
  official_portals: OfficialPortalLink[];
}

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

export interface OfficialInfoResponse {
  version: string;
  last_checked: string;
  helplines: HelplineEntry[];
  official_portals: OfficialPortalLink[];
  safety_sections: SafetySection[];
  flood_evaluation?: Record<string, unknown> | null;
}

// --- Public Config & Team Admin Types (Phase 7) ---

export interface PublicConfigResponse {
  application: string;
  version: string;
  observation_staleness_days: number;
  flood_model_version: string;
  disclaimer: string;
  hindi_published: boolean;
  hindi_review_status: string;
}

export interface AdminAuthVerifyResponse {
  authenticated: boolean;
  role: string;
}

export interface AssessmentCountsSummary {
  total: number;
  published: number;
  pending_review: number;
  withdrawn: number;
  completed: number;
  failed: number;
}

export interface SourceHealthSummary {
  sachet_status: string;
  sachet_last_checked: string | null;
  sachet_etag: string | null;
  copernicus_configured: boolean;
  copernicus_backscatter_verified: boolean;
  satellite_automation_enabled: boolean;
  jrc_permanent_water_tiles: number;
}

export interface AdminEventLogItem {
  id: number;
  assessment_id: string;
  status: string;
  message: string | null;
  created_at: string;
}

export interface HindiTranslationReviewInfo {
  review_status: string;
  published: boolean;
  note: string;
  approved_by: string | null;
  approved_at: string | null;
  strings: Record<string, string>;
}

export interface AdminOverviewResponse {
  system_info: SystemInfoResponse;
  assessment_counts: AssessmentCountsSummary;
  source_health: SourceHealthSummary;
  recent_logs: AdminEventLogItem[];
  hindi_translation: HindiTranslationReviewInfo;
}
