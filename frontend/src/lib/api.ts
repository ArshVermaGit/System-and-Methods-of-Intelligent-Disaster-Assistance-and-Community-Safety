import axios, { AxiosError, type AxiosProgressEvent } from 'axios';
import type {
  AdminAuthVerifyResponse,
  AdminOverviewResponse,
  ApiError,
  ApiErrorEnvelope,
  ApiHealthResponse,
  Assessment,
  AssessmentsListResponse,
  ExposureReport,
  HindiTranslationReviewInfo,
  LayerFeatureCollection,
  LayerImportResponse,
  LayerSummary,
  LayerType,
  MonitoredArea,
  OfficialAlertsResponse,
  OfficialInfoResponse,
  OsmSyncResponse,
  PublicConfigResponse,
  ReviewActionRequest,
  SatelliteFetchRequest,
  SatelliteFetchResponse,
  SystemInfoResponse,
} from '../types/api';

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getTeamKey(): string | null {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('nirvyx_team_key');
    if (stored && stored.trim()) {
      return stored.trim();
    }
  }
  const envKey = import.meta.env.VITE_TEAM_API_KEY as string | undefined;
  return envKey && envKey.trim() ? envKey.trim() : null;
}

export function setTeamKey(key: string | null): void {
  if (typeof window !== 'undefined') {
    if (key) {
      localStorage.setItem('nirvyx_team_key', key);
    } else {
      localStorage.removeItem('nirvyx_team_key');
    }
  }
}

apiClient.interceptors.request.use((config) => {
  const teamKey = getTeamKey();
  if (teamKey) {
    config.headers['X-Team-Key'] = teamKey;
  }
  return config;
});

/**
 * Standardizes API responses, network failures, and timeouts into { code, message, details }.
 */
export function parseApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiErrorEnvelope>;
    if (axiosError.response?.data?.error) {
      return {
        code: axiosError.response.data.error.code || 'API_ERROR',
        message: axiosError.response.data.error.message || 'An error was returned by the server.',
        details: axiosError.response.data.error.details,
      };
    }
    if (axiosError.code === 'ECONNABORTED' || axiosError.message.toLowerCase().includes('timeout')) {
      return {
        code: 'TIMEOUT',
        message: 'The prediction or data request timed out. Processing satellite rasters may take extra time.',
      };
    }
    if (!axiosError.response) {
      return {
        code: 'NETWORK_ERROR',
        message: `Unable to reach NIRVYX backend at ${API_BASE_URL}. Ensure the backend service is running.`,
      };
    }
    return {
      code: `HTTP_${axiosError.response.status}`,
      message: axiosError.message || `HTTP error ${axiosError.response.status}`,
    };
  }
  if (error instanceof Error) {
    return {
      code: 'UNKNOWN_ERROR',
      message: error.message,
    };
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected application error occurred.',
  };
}

// --- Health & Diagnostic ---

export async function fetchApiHealth(): Promise<ApiHealthResponse> {
  const response = await apiClient.get<ApiHealthResponse>('/api/health');
  return response.data;
}

export async function fetchSystemInfo(): Promise<SystemInfoResponse> {
  const response = await apiClient.get<SystemInfoResponse>('/api/system/info');
  return response.data;
}

// --- Hazard Predictions ---

/**
 * Submit flood prediction raster with progress callback.
 * Long timeout (120s) and headers omitted so browser sets multipart boundary.
 */
export async function predictFlood(
  formData: FormData,
  onUploadProgress?: (progressEvent: AxiosProgressEvent) => void
): Promise<Assessment> {
  const response = await apiClient.post<Assessment>('/api/flood/predict', formData, {
    timeout: 120000,
    headers: {
      'Content-Type': undefined, // Let axios set boundary
    },
    onUploadProgress,
  });
  return response.data;
}

/**
 * Submit landslide prediction raster/HDF5 with progress callback.
 */
export async function predictLandslide(
  formData: FormData,
  onUploadProgress?: (progressEvent: AxiosProgressEvent) => void
): Promise<Assessment> {
  const response = await apiClient.post<Assessment>('/api/landslide/predict', formData, {
    timeout: 120000,
    headers: {
      'Content-Type': undefined,
    },
    onUploadProgress,
  });
  return response.data;
}

// --- Assessments & History ---

export interface FetchAssessmentsParams {
  hazard_type?: 'flood' | 'landslide';
  status?: 'processing' | 'completed' | 'failed';
  publication_status?: 'pending_review' | 'published' | 'withdrawn';
  area_id?: string;
  include_pending?: boolean;
  limit?: number;
  offset?: number;
}

export async function fetchAssessments(params?: FetchAssessmentsParams): Promise<AssessmentsListResponse> {
  const response = await apiClient.get<AssessmentsListResponse>('/api/assessments', {
    params,
  });
  return response.data;
}

export async function fetchAssessment(id: string): Promise<Assessment> {
  const response = await apiClient.get<Assessment>(`/api/assessments/${id}`);
  return response.data;
}

export async function publishAssessment(
  id: string,
  reviewData?: ReviewActionRequest
): Promise<Assessment> {
  const response = await apiClient.post<Assessment>(
    `/api/assessments/${id}/publish`,
    reviewData || {}
  );
  return response.data;
}

export async function withdrawAssessment(
  id: string,
  reviewData: ReviewActionRequest
): Promise<Assessment> {
  const response = await apiClient.post<Assessment>(
    `/api/assessments/${id}/withdraw`,
    reviewData
  );
  return response.data;
}

export async function fetchMonitoredAreas(): Promise<MonitoredArea[]> {
  const response = await apiClient.get<MonitoredArea[]>('/api/satellite/areas');
  return response.data;
}

export async function fetchSatelliteScenes(
  req: SatelliteFetchRequest
): Promise<SatelliteFetchResponse> {
  const response = await apiClient.post<SatelliteFetchResponse>('/api/satellite/fetch', req);
  return response.data;
}

// --- Exposure ---

export async function fetchAssessmentExposure(id: string): Promise<ExposureReport> {
  const response = await apiClient.get<ExposureReport>(`/api/assessments/${id}/exposure`);
  return response.data;
}

export async function computeAssessmentExposure(
  id: string,
  layers?: LayerType[]
): Promise<ExposureReport> {
  const body = layers ? { layers } : {};
  const response = await apiClient.post<ExposureReport>(`/api/assessments/${id}/exposure`, body);
  return response.data;
}

// --- Layers ---

export async function fetchLayers(): Promise<LayerSummary[]> {
  const response = await apiClient.get<LayerSummary[]>('/api/layers');
  return response.data;
}

export async function uploadLayer(formData: FormData): Promise<LayerImportResponse> {
  const response = await apiClient.post<LayerImportResponse>('/api/layers', formData, {
    headers: {
      'Content-Type': undefined,
    },
  });
  return response.data;
}

export async function syncOsmLayers(
  areaId: string,
  layers?: LayerType[]
): Promise<OsmSyncResponse> {
  const response = await apiClient.post<OsmSyncResponse>(
    '/api/layers/sync-osm',
    { area_id: areaId, layers },
    { timeout: 180000 }
  );
  return response.data;
}

// --- Direct Asset URL Builders ---

export function getOverlayImageUrl(assessmentId: string): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/overlay.png`;
}

export function getMaskGeoJsonUrl(assessmentId: string): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/mask.geojson`;
}

export function getFileDownloadUrl(assessmentId: string, kind: 'mask' | 'probability'): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/files/${kind}`;
}

export async function fetchLayerFeatures(
  layerType: LayerType,
  bbox?: [number, number, number, number],
  limit = 1000
): Promise<LayerFeatureCollection> {
  const params: Record<string, string | number> = { limit };
  if (bbox) {
    params.bbox = `${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]}`;
  }
  const response = await apiClient.get<LayerFeatureCollection>(`/api/layers/${layerType}/features`, {
    params,
  });
  return response.data;
}

export async function fetchAssessmentMaskGeoJson(
  assessmentId: string
): Promise<GeoJSON.FeatureCollection> {
  const response = await apiClient.get<GeoJSON.FeatureCollection>(
    `/api/assessments/${assessmentId}/mask.geojson`
  );
  return response.data;
}

export async function fetchAssessmentExposureGeoJson(
  assessmentId: string
): Promise<GeoJSON.FeatureCollection> {
  const response = await apiClient.get<GeoJSON.FeatureCollection>(
    `/api/assessments/${assessmentId}/exposure.geojson`
  );
  return response.data;
}

export function getExposureGeoJsonUrl(assessmentId: string): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/exposure.geojson`;
}

// --- Official Alerts & Content ---

export async function fetchOfficialAlerts(
  areaId = 'bhopal',
  scope: 'area' | 'all' = 'area',
  refresh = false
): Promise<OfficialAlertsResponse> {
  const response = await apiClient.get<OfficialAlertsResponse>('/api/official/alerts', {
    params: { area_id: areaId, scope, refresh },
  });
  return response.data;
}

export async function fetchOfficialInfo(): Promise<OfficialInfoResponse> {
  const response = await apiClient.get<OfficialInfoResponse>('/api/official/info');
  return response.data;
}

// --- Public Safe Config & Team Admin ---

export async function fetchPublicConfig(): Promise<PublicConfigResponse> {
  const response = await apiClient.get<PublicConfigResponse>('/api/public/config');
  return response.data;
}

export async function verifyAdminAuth(): Promise<AdminAuthVerifyResponse> {
  const response = await apiClient.post<AdminAuthVerifyResponse>('/api/admin/auth/verify');
  return response.data;
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  const response = await apiClient.get<AdminOverviewResponse>('/api/admin/overview');
  return response.data;
}

export async function approveHindiTranslation(
  approved: boolean,
  reviewer?: string
): Promise<HindiTranslationReviewInfo> {
  const response = await apiClient.post<HindiTranslationReviewInfo>(
    '/api/admin/translations/hi/approve',
    { approved, reviewer }
  );
  return response.data;
}
