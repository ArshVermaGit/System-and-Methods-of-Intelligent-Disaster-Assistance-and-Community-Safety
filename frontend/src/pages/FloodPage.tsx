import React, { useState } from 'react';
import type { AxiosProgressEvent } from 'axios';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { ErrorAlert } from '../components/ErrorAlert';
import { useSystemStatus } from '../lib/SystemStatusContext';
import { parseApiError, predictFlood } from '../lib/api';
import type { ApiError, Assessment } from '../types/api';

const ALLOWED_EXTENSIONS = ['.tif', '.tiff'];

export const FloodPage: React.FC = () => {
  const { systemInfo } = useSystemStatus();

  const [file, setFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [acquisitionTime, setAcquisitionTime] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Assessment | null>(null);

  const modelStatus = systemInfo?.models?.flood?.status;
  const isModelUnavailable = modelStatus === 'unavailable';
  const maxUploadMb = systemInfo?.limits?.max_upload_mb;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      const ext = '.' + selected.name.split('.').pop()?.toLowerCase();

      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setError({
          code: 'UNSUPPORTED_FORMAT',
          message: `File must be a GeoTIFF (${ALLOWED_EXTENSIONS.join(', ')}). Selected: ${selected.name}`,
        });
        setFile(null);
        return;
      }

      if (maxUploadMb) {
        const sizeMb = selected.size / (1024 * 1024);
        if (sizeMb > maxUploadMb) {
          setError({
            code: 'FILE_TOO_LARGE',
            message: `File size (${sizeMb.toFixed(1)} MB) exceeds the maximum allowed limit of ${maxUploadMb} MB.`,
          });
          setFile(null);
          return;
        }
      }

      setError(null);
      setFile(selected);
      if (!sourceName) {
        setSourceName(selected.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const formatWithTimezoneOffset = (localDateTimeStr: string): string => {
    if (!localDateTimeStr) return '';
    const date = new Date(localDateTimeStr);
    if (isNaN(date.getTime())) return '';

    const pad = (num: number) => String(num).padStart(2, '0');
    const offsetMinutes = -date.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const hours = pad(Math.floor(Math.abs(offsetMinutes) / 60));
    const mins = pad(Math.abs(offsetMinutes) % 60);

    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const h = pad(date.getHours());
    const m = pad(date.getMinutes());
    const s = pad(date.getSeconds());

    return `${year}-${month}-${day}T${h}:${m}:${s}${sign}${hours}:${mins}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isModelUnavailable) return;

    if (!file) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'Please select a valid GeoTIFF file to assess.',
      });
      return;
    }

    if (!sourceName.trim()) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'Source name is required.',
      });
      return;
    }

    setError(null);
    setResult(null);
    setUploadProgress(0);
    setIsProcessing(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('source_name', sourceName.trim());

    if (acquisitionTime) {
      const formattedTime = formatWithTimezoneOffset(acquisitionTime);
      if (formattedTime) {
        formData.append('acquisition_time', formattedTime);
      }
    }

    try {
      const assessment = await predictFlood(formData, (progressEvent: AxiosProgressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      });
      setResult(assessment);
      setUploadProgress(null);
    } catch (err: unknown) {
      setError(parseApiError(err));
      setUploadProgress(null);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Flood assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.9rem' }}>
          Upload Sentinel-1 SAR imagery to detect surface water inundation.
        </p>
      </div>

      {/* Input requirements */}
      <div className="card">
        <h2 className="card-title">Input requirements</h2>
        <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
          <li>Format: 2-band GeoTIFF (.tif, .tiff)</li>
          <li>Bands: Band 1 = VV, Band 2 = VH (Sentinel-1 backscatter in dB; linear power values are rejected)</li>
          <li>Georeferencing: Valid coordinate reference system and non-singular affine transform required</li>
          <li>Valid data: Scene must contain at least 10% valid pixels (no-data is never counted as dry land)</li>
          <li>Permanent water: Baseline separated via JRC Global Surface Water occurrence (Pekel et al. 2016, occurrence ≥ 80%)</li>
          {systemInfo?.limits && (
            <li>
              Limits: {systemInfo.limits.max_upload_mb} MB maximum upload, {systemInfo.limits.max_pixels.toLocaleString()} pixels
            </li>
          )}
        </ul>
      </div>

      {isModelUnavailable && (
        <div className="alert alert-warning" role="status">
          The flood model is not connected yet.
        </div>
      )}

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Submission Form */}
      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="flood-file-input">
              GeoTIFF file
            </label>
            <input
              id="flood-file-input"
              className="form-file-input"
              type="file"
              accept=".tif,.tiff"
              onChange={handleFileChange}
              disabled={isProcessing}
            />
            {file && (
              <span className="form-hint">
                Selected: {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
              </span>
            )}
          </div>

          <div className="grid-cols-2">
            <div className="form-group">
              <label className="form-label" htmlFor="source-name">
                Source name
              </label>
              <input
                id="source-name"
                className="form-input"
                type="text"
                placeholder="e.g. Sentinel-1A IW GRD Bhopal"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                disabled={isProcessing}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="acq-time">
                Acquisition time (optional)
              </label>
              <input
                id="acq-time"
                className="form-input"
                type="datetime-local"
                value={acquisitionTime}
                onChange={(e) => setAcquisitionTime(e.target.value)}
                disabled={isProcessing}
              />
            </div>
          </div>

          {/* Upload Progress & Processing Status */}
          {uploadProgress !== null && uploadProgress < 100 && (
            <div style={{ margin: '0.75rem 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span>Uploading file...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="progress-container">
                <div className="progress-bar" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {isProcessing && uploadProgress === 100 && (
            <div className="alert alert-info" style={{ marginTop: '0.75rem' }}>
              Processing. Keep this page open.
            </div>
          )}

          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isProcessing || !file || isModelUnavailable}
            >
              {isProcessing ? 'Processing...' : 'Run assessment'}
            </button>
          </div>
        </form>
      </div>

      {/* Result View */}
      {result && <AssessmentResultView assessment={result} />}
    </div>
  );
};
