import axios, { AxiosError } from 'axios';
import type {
  ApiError,
  ApiErrorEnvelope,
  Assessment,
  AssessmentsListResponse,
  MonitoredArea,
  OfficialAlertsResponse,
  PublicApiResponse,
} from '../types/api';

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function parseApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiErrorEnvelope>;
    if (axiosError.response?.data?.error) {
      return {
        code: axiosError.response.data.error.code || 'API_ERROR',
        message: axiosError.response.data.error.message || 'Information unavailable.',
        details: axiosError.response.data.error.details,
      };
    }
    if (axiosError.code === 'ECONNABORTED' || axiosError.message.toLowerCase().includes('timeout')) {
      return {
        code: 'TIMEOUT',
        message: 'Request timed out.',
      };
    }
    if (!axiosError.response) {
      return {
        code: 'NETWORK_ERROR',
        message: 'Information unavailable.',
      };
    }
    return {
      code: `HTTP_${axiosError.response.status}`,
      message: 'Information unavailable.',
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
    message: 'Information unavailable.',
  };
}

export interface FetchAssessmentsParams {
  hazard_type?: 'flood' | 'landslide';
  status?: 'processing' | 'completed' | 'failed';
  area_id?: string;
  limit?: number;
  offset?: number;
}

export async function fetchAssessments(
  params?: FetchAssessmentsParams
): Promise<PublicApiResponse<AssessmentsListResponse>> {
  const response = await apiClient.get<PublicApiResponse<AssessmentsListResponse>>(
    '/api/assessments',
    { params }
  );
  return response.data;
}

export async function fetchAssessment(id: string): Promise<PublicApiResponse<Assessment | null>> {
  const response = await apiClient.get<PublicApiResponse<Assessment | null>>(
    `/api/assessments/${id}`
  );
  return response.data;
}

export async function fetchMonitoredAreas(): Promise<PublicApiResponse<MonitoredArea[]>> {
  const response = await apiClient.get<PublicApiResponse<MonitoredArea[]>>(
    '/api/satellite/areas'
  );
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

export function getOverlayImageUrl(assessmentId: string): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/overlay.png`;
}

export function getMaskGeoJsonUrl(assessmentId: string): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/mask.geojson`;
}

export function getFileDownloadUrl(assessmentId: string, kind: 'mask' | 'probability'): string {
  return `${API_BASE_URL}/api/assessments/${assessmentId}/files/${kind}`;
}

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
