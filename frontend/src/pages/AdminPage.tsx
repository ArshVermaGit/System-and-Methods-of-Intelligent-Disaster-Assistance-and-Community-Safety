import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AssessmentResultView } from '../components/AssessmentResultView';
import { ErrorAlert } from '../components/ErrorAlert';
import { useSystemStatus } from '../lib/SystemStatusContext';
import {
  approveHindiTranslation,
  fetchAdminOverview,
  fetchAssessments,
  fetchMonitoredAreas,
  fetchSatelliteScenes,
  getTeamKey,
  parseApiError,
  predictFlood,
  publishAssessment,
  setTeamKey,
  syncOsmLayers,
  verifyAdminAuth,
  withdrawAssessment,
} from '../lib/api';
import { formatIST } from '../lib/formatDate';
import type {
  AdminOverviewResponse,
  ApiError,
  Assessment,
  MonitoredArea,
  SatelliteFetchResponse,
} from '../types/api';

const ALLOWED_EXTENSIONS = ['.tif', '.tiff'];

export const AdminPage: React.FC = () => {
  const { refresh: refreshSystemContext } = useSystemStatus();

  const [teamKeyInput, setTeamKeyInput] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(() => Boolean(getTeamKey()));
  const [authError, setAuthError] = useState<ApiError | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [queue, setQueue] = useState<Assessment[]>([]);
  const [areas, setAreas] = useState<MonitoredArea[]>([]);
  const [withdrawReason, setWithdrawReason] = useState('Needs additional review');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  // Manual upload state (moved from public /flood)
  const [file, setFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [acquisitionTime, setAcquisitionTime] = useState('');
  const [areaId, setAreaId] = useState('bhopal');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFetchingSatellite, setIsFetchingSatellite] = useState(false);
  const [isSyncingOsm, setIsSyncingOsm] = useState(false);
  const [latestCreated, setLatestCreated] = useState<Assessment | null>(null);

  const loadAdminWorkspace = useCallback(async () => {
    setError(null);
    const [ov, listRes] = await Promise.all([
      fetchAdminOverview(),
      fetchAssessments({ include_pending: true, limit: 30 }),
    ]);
    setOverview(ov);
    setQueue(listRes.items);
  }, []);

  useEffect(() => {
    fetchMonitoredAreas()
      .then((list) => {
        setAreas(list);
        if (list.length > 0) setAreaId(list[0].area_id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let ignore = false;
    async function verifyExistingKey() {
      if (!getTeamKey()) {
        setCheckingAuth(false);
        setAuthenticated(false);
        return;
      }
      try {
        await verifyAdminAuth();
        if (ignore) return;
        setAuthenticated(true);
        await loadAdminWorkspace();
      } catch (err: unknown) {
        if (ignore) return;
        setTeamKey(null);
        setAuthenticated(false);
        setAuthError(parseApiError(err));
      } finally {
        if (!ignore) setCheckingAuth(false);
      }
    }
    verifyExistingKey();
    return () => {
      ignore = true;
    };
  }, [loadAdminWorkspace]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamKeyInput.trim()) return;
    setAuthError(null);
    setCheckingAuth(true);
    setTeamKey(teamKeyInput.trim());
    try {
      await verifyAdminAuth();
      setAuthenticated(true);
      setTeamKeyInput('');
      await refreshSystemContext();
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setTeamKey(null);
      setAuthenticated(false);
      setAuthError(parseApiError(err));
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleSignOut = () => {
    setTeamKey(null);
    setAuthenticated(false);
    setOverview(null);
    setQueue([]);
    setActionMsg(null);
    refreshSystemContext();
  };

  const floodModelStatus = overview?.system_info.models?.flood?.status;
  const isModelUnavailable = floodModelStatus === 'unavailable';
  const maxUploadMb = overview?.system_info.limits?.max_upload_mb;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      const ext = '.' + selected.name.split('.').pop()?.toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setError({
          code: 'UNSUPPORTED_FORMAT',
          message: `File must be a GeoTIFF (${ALLOWED_EXTENSIONS.join(', ')}).`,
        });
        setFile(null);
        return;
      }
      if (maxUploadMb && selected.size / (1024 * 1024) > maxUploadMb) {
        setError({
          code: 'FILE_TOO_LARGE',
          message: `File size exceeds maximum limit of ${maxUploadMb} MB.`,
        });
        setFile(null);
        return;
      }
      setError(null);
      setFile(selected);
      if (!sourceName) setSourceName(selected.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isModelUnavailable || !file || !sourceName.trim() || !acquisitionTime) {
      setError({
        code: 'VALIDATION_ERROR',
        message: 'GeoTIFF file, source name, and acquisition timestamp are required.',
      });
      return;
    }

    setError(null);
    setActionMsg(null);
    setIsProcessing(true);

    const parsedDate = new Date(acquisitionTime);
    const isoTime = isNaN(parsedDate.getTime()) ? acquisitionTime : parsedDate.toISOString();

    const formData = new FormData();
    formData.append('file', file);
    formData.append('source_name', sourceName.trim());
    formData.append('area_id', areaId);
    formData.append('acquisition_time', isoTime);

    try {
      const created = await predictFlood(formData);
      setLatestCreated(created);
      setActionMsg(`Created pending-review assessment ${created.assessment_id}.`);
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopernicusFetch = async () => {
    setError(null);
    setActionMsg(null);
    setIsFetchingSatellite(true);
    try {
      const res: SatelliteFetchResponse = await fetchSatelliteScenes({
        area_id: areaId,
        days_back: 10,
        max_scenes: 3,
      });
      setActionMsg(
        `Copernicus fetch (${res.area_name}): found ${res.scenes_found}, assessed ${res.processed_count}, skipped ${res.skipped_count}.` +
          (res.errors.length ? ` Errors: ${res.errors.join('; ')}` : '')
      );
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsFetchingSatellite(false);
    }
  };

  const handleOsmSync = async () => {
    setError(null);
    setActionMsg(null);
    setIsSyncingOsm(true);
    try {
      const res = await syncOsmLayers(areaId);
      setActionMsg(
        `OSM sync for ${res.area_id} complete (extract: ${res.extract_date || 'N/A'}).`
      );
    } catch (err: unknown) {
      setError(parseApiError(err));
    } finally {
      setIsSyncingOsm(false);
    }
  };

  const handlePublish = async (assessmentId: string) => {
    setError(null);
    try {
      await publishAssessment(assessmentId, { reviewer: 'team_member' });
      setActionMsg(`Published observation ${assessmentId}.`);
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setError(parseApiError(err));
    }
  };

  const handleWithdraw = async (assessmentId: string) => {
    setError(null);
    try {
      await withdrawAssessment(assessmentId, {
        reviewer: 'team_member',
        reason: withdrawReason || 'Withdrawn by team reviewer',
      });
      setActionMsg(`Withdrew observation ${assessmentId}.`);
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setError(parseApiError(err));
    }
  };

  const handleHindiApproval = async (approved: boolean) => {
    setError(null);
    try {
      await approveHindiTranslation(approved, 'team_member');
      setActionMsg(
        approved
          ? 'Approved and published Hindi translation pack.'
          : 'Reverted Hindi translation pack to unpublished / needs human review.'
      );
      await refreshSystemContext();
      await loadAdminWorkspace();
    } catch (err: unknown) {
      setError(parseApiError(err));
    }
  };

  if (checkingAuth) {
    return (
      <div className="card" style={{ color: 'var(--text-muted)' }}>
        Verifying team credentials with server...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="card" style={{ maxWidth: '480px', margin: '1.5rem auto' }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '0.4rem' }}>
          Team admin sign in
        </h1>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          Server-side authorization is required to upload GeoTIFF scenes, trigger Sentinel-1 or OSM imports, review/publish observations, or inspect system diagnostics.
        </p>
        <ErrorAlert error={authError} onDismiss={() => setAuthError(null)} />
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="admin-team-key" className="form-label">
              Team access key (X-Team-Key)
            </label>
            <input
              id="admin-team-key"
              type="password"
              className="form-input"
              value={teamKeyInput}
              onChange={(e) => setTeamKeyInput(e.target.value)}
              placeholder="Enter TEAM_API_KEY"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Verify & enter team area
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Team operator area</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.2rem' }}>
            Upload, Sentinel-1 ingestion, review/publication workflow, source health, system status, logs, and translation approval.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleSignOut}>
          Sign out
        </button>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />
      {actionMsg && (
        <div className="alert alert-info" role="status" style={{ marginBottom: '1rem' }}>
          {actionMsg}
        </div>
      )}

      {/* System Status, Counts & Source Health */}
      {overview && (
        <>
          <section className="card" aria-label="Team system status and counts">
            <h2 className="card-title">System status & workflow counts</h2>
            <div className="grid-cols-4" style={{ marginBottom: '1rem' }}>
              <div className="stat-box">
                <div className="stat-label">Database</div>
                <div className="stat-value" style={{ fontSize: '1.05rem' }}>
                  {overview.system_info.database.status}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Flood model</div>
                <div className="stat-value" style={{ fontSize: '1.05rem' }}>
                  {overview.system_info.models.flood?.status || 'unavailable'}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Landslide model</div>
                <div className="stat-value" style={{ fontSize: '1.05rem' }}>
                  {overview.system_info.models.landslide?.status || 'unavailable'}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Limits</div>
                <div className="stat-value" style={{ fontSize: '1.05rem' }}>
                  {overview.system_info.limits.max_upload_mb} MB
                </div>
              </div>
            </div>

            <div className="grid-cols-4">
              <div className="stat-box">
                <div className="stat-label">Total assessments</div>
                <div className="stat-value">{overview.assessment_counts.total}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Published</div>
                <div className="stat-value">{overview.assessment_counts.published}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Pending review</div>
                <div className="stat-value">{overview.assessment_counts.pending_review}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Withdrawn</div>
                <div className="stat-value">{overview.assessment_counts.withdrawn}</div>
              </div>
            </div>
          </section>

          <section className="card" aria-label="External source health">
            <h2 className="card-title">Source health</h2>
            <div className="grid-cols-3">
              <div className="stat-box">
                <div className="stat-label">NDMA SACHET CAP Feed</div>
                <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>
                  {overview.source_health.sachet_status}
                </div>
                <div className="stat-sub">
                  Last checked: {formatIST(overview.source_health.sachet_last_checked)}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Copernicus Sentinel Hub</div>
                <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>
                  {overview.source_health.copernicus_configured ? 'Credentials set' : 'Not configured'}
                </div>
                <div className="stat-sub">
                  Backscatter verified:{' '}
                  {overview.source_health.copernicus_backscatter_verified ? 'Yes' : 'No'} · Automation:{' '}
                  {overview.source_health.satellite_automation_enabled ? 'On' : 'Off'}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">JRC Permanent Water Baseline</div>
                <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>
                  {overview.source_health.jrc_permanent_water_tiles} GeoTIFF tile(s)
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Flood Upload, Copernicus Fetch & OSM Sync */}
      <section className="card" aria-label="Upload flood scene or sync sources">
        <h2 className="card-title">Run flood assessment & sync sources</h2>
        {isModelUnavailable && (
          <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
            <strong>The flood model is not connected yet.</strong> Upload submission is disabled until weights are configured.
          </div>
        )}
        <form onSubmit={handleUploadSubmit}>
          <div className="grid-cols-2">
            <div className="form-group">
              <label htmlFor="admin-area-select" className="form-label">
                Monitoring area
              </label>
              <select
                id="admin-area-select"
                className="form-select"
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
              >
                {areas.map((a) => (
                  <option key={a.area_id} value={a.area_id}>
                    {a.name}, {a.state}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="flood-file-input" className="form-label">
                2-band GeoTIFF (VV, VH dB)
              </label>
              <input
                id="flood-file-input"
                type="file"
                accept=".tif,.tiff"
                className="form-file-input"
                onChange={handleFileChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="admin-source-name" className="form-label">
                Source name
              </label>
              <input
                id="admin-source-name"
                type="text"
                className="form-input"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="e.g. Sentinel-1 IW GRD Bhopal"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="admin-acq-time" className="form-label">
                Acquisition timestamp (required)
              </label>
              <input
                id="admin-acq-time"
                type="datetime-local"
                className="form-input"
                value={acquisitionTime}
                onChange={(e) => setAcquisitionTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isModelUnavailable || isProcessing || !file}
            >
              {isProcessing ? 'Running...' : 'Run assessment'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isFetchingSatellite}
              onClick={handleCopernicusFetch}
            >
              {isFetchingSatellite ? 'Fetching Sentinel-1...' : 'Fetch Sentinel-1 scenes'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isSyncingOsm}
              onClick={handleOsmSync}
            >
              {isSyncingOsm ? 'Syncing OSM...' : 'Sync OpenStreetMap extract'}
            </button>
          </div>
        </form>

        {latestCreated && (
          <AssessmentResultView
            assessment={latestCreated}
            onStatusUpdated={() => loadAdminWorkspace()}
          />
        )}
      </section>

      {/* Review & Publication Queue */}
      <section className="card" aria-label="Review and publication queue">
        <div className="card-title">
          <h2>Observation review queue</h2>
          <input
            type="text"
            className="form-input"
            style={{ width: '260px', fontSize: '0.82rem' }}
            value={withdrawReason}
            onChange={(e) => setWithdrawReason(e.target.value)}
            aria-label="Default withdrawal reason"
            placeholder="Reason when withdrawing"
          />
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Scene</th>
                <th>Captured (IST)</th>
                <th>Execution</th>
                <th>Publication</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((item) => (
                <tr key={item.assessment_id}>
                  <td>
                    <Link to={`/history/${item.assessment_id}`} style={{ fontWeight: 600 }}>
                      {item.source_name}
                    </Link>
                  </td>
                  <td>{formatIST(item.acquisition_time || item.processing_time)}</td>
                  <td>{item.status}</td>
                  <td>
                    <span
                      className={`status-badge ${
                        item.publication_status === 'published'
                          ? 'connected'
                          : item.publication_status === 'withdrawn'
                          ? 'unreachable'
                          : 'loading'
                      }`}
                    >
                      {item.publication_status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      {item.publication_status !== 'published' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handlePublish(item.assessment_id)}
                        >
                          Publish
                        </button>
                      )}
                      {item.publication_status !== 'withdrawn' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleWithdraw(item.assessment_id)}
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hindi Translation Review */}
      {overview && (
        <section className="card" aria-label="Hindi translation human review">
          <div className="card-title">
            <h2>Hindi translation review ({overview.hindi_translation.review_status})</h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {!overview.hindi_translation.published ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleHindiApproval(true)}
                >
                  Approve & publish Hindi
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleHindiApproval(false)}
                >
                  Revert Hindi to unpublished
                </button>
              )}
            </div>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            {overview.hindi_translation.note}{' '}
            <strong>Status:</strong>{' '}
            {overview.hindi_translation.published ? 'Published to public users' : 'Unpublished (needs human review)'}.
          </p>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Machine-drafted Hindi</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(overview.hindi_translation.strings).map(([k, v]) => (
                  <tr key={k}>
                    <td>
                      <code>{k}</code>
                    </td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Server Event Logs */}
      {overview && (
        <section className="card" aria-label="Recent server logs">
          <h2 className="card-title">Recent assessment logs</h2>
          {overview.recent_logs.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>No log events recorded yet.</p>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time (IST)</th>
                    <th>Assessment</th>
                    <th>Status</th>
                    <th>Message</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recent_logs.map((ev) => (
                    <tr key={ev.id}>
                      <td>{formatIST(ev.created_at)}</td>
                      <td>
                        <code>{ev.assessment_id.slice(0, 8)}...</code>
                      </td>
                      <td>{ev.status}</td>
                      <td>{ev.message || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
