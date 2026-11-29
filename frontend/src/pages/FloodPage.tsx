import React, { useState } from 'react';
import type { AxiosProgressEvent } from 'axios';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { ErrorAlert } from '../components/ErrorAlert';
import { parseApiError, predictFlood } from '../lib/api';
import type { ApiError, Assessment } from '../types/api';

const MAX_UPLOAD_MB = 200;
const ALLOWED_EXTENSIONS = ['.tif', '.tiff'];

export const FloodPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [acquisitionTime, setAcquisitionTime] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Assessment | null>(null);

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

      const sizeMb = selected.size / (1024 * 1024);
      if (sizeMb > MAX_UPLOAD_MB) {
        setError({
          code: 'FILE_TOO_LARGE',
          message: `File size (${sizeMb.toFixed(1)} MB) exceeds the maximum allowed limit of ${MAX_UPLOAD_MB} MB.`,
        });
        setFile(null);
        return;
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
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700 }}>Flood Hazard Assessment</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
          Upload Sentinel-1 SAR imagery to detect surface water inundation and generate hazard masks.
        </p>
      </div>

      {/* Input Specifications Callout */}
      <div className="card" style={{ borderLeft: '4px solid var(--accent-primary)', padding: '1rem 1.25rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--accent-primary)' }}>
          📋 Flood Input Specifications (CONTRACTS.md Section 6)
        </h3>
        <ul style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.5rem', paddingLeft: '1.25rem', lineHeight: 1.6 }}>
          <li><strong>Format:</strong> 2-band GeoTIFF (<code>.tif</code>, <code>.tiff</code>)</li>
          <li><strong>Bands:</strong> Band 1 = VV polarization, Band 2 = VH polarization (Sentinel-1 backscatter in dB)</li>
          <li><strong>Georeferencing:</strong> Valid EPSG CRS and coordinate transform are strictly required</li>
          <li><strong>Limits:</strong> Maximum upload size: 200 MB; Maximum image pixels: 25,000,000</li>
        </ul>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Submission Form */}
      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="flood-file-input">
              Satellite GeoTIFF File *
            </label>
            <div
              className="file-dropzone"
              onClick={() => document.getElementById('flood-file-input')?.click()}
            >
              <input
                id="flood-file-input"
                type="file"
                accept=".tif,.tiff"
                onChange={handleFileChange}
                disabled={isProcessing}
              />
              <div style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>🌊</div>
              <p style={{ fontWeight: 600 }}>
                {file ? file.name : 'Click or drop 2-band Sentinel-1 GeoTIFF here'}
              </p>
              <p className="form-hint" style={{ marginTop: '0.25rem' }}>
                {file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : 'Supported extensions: .tif, .tiff (Max 200 MB)'}
              </p>
            </div>
          </div>

          <div className="grid-cols-2">
            <div className="form-group">
              <label className="form-label" htmlFor="source-name">
                Source Name *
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
              <span className="form-hint">Descriptive identifier for satellite acquisition</span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="acq-time">
                Acquisition Time (Optional)
              </label>
              <input
                id="acq-time"
                className="form-input"
                type="datetime-local"
                value={acquisitionTime}
                onChange={(e) => setAcquisitionTime(e.target.value)}
                disabled={isProcessing}
              />
              <span className="form-hint">Satellite pass timestamp (sent with local timezone offset)</span>
            </div>
          </div>

          {/* Upload Progress & Processing Status */}
          {uploadProgress !== null && uploadProgress < 100 && (
            <div style={{ margin: '1rem 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span>Uploading raster...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="progress-container">
                <div className="progress-bar" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {isProcessing && uploadProgress === 100 && (
            <div className="alert alert-info" style={{ marginTop: '1rem' }}>
              <div>
                <strong>⚙️ Processing Inference...</strong>
                <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  Running deep learning segmentation model on satellite bands. This may take a few moments.
                </p>
              </div>
            </div>
          )}

          <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isProcessing || !file}
            >
              {isProcessing ? 'Analyzing Imagery...' : 'Run Flood Assessment'}
            </button>
            {isProcessing && (
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Please do not refresh the page.
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Result View */}
      {result && <AssessmentResultView assessment={result} />}
    </div>
  );
};
