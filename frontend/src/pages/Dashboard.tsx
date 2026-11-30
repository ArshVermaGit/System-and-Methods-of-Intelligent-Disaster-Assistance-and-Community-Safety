import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSystemStatus } from '../lib/SystemStatusContext';
import { MockBadge } from '../components/MockBadge';
import { fetchAssessments } from '../lib/api';
import type { Assessment } from '../types/api';

type CountState = number | 'Unavailable' | 'Checking';

export const Dashboard: React.FC = () => {
  const { connectionState, systemInfo, refresh } = useSystemStatus();

  const [recentAssessments, setRecentAssessments] = useState<Assessment[] | null>(null);
  const [totalCount, setTotalCount] = useState<CountState>('Checking');
  const [floodCount, setFloodCount] = useState<CountState>('Checking');
  const [landslideCount, setLandslideCount] = useState<CountState>('Checking');
  const [recentError, setRecentError] = useState(false);

  useEffect(() => {
    let ignore = false;
    if (connectionState === 'connected') {
      async function fetchDashboardData() {
        try {
          const [recentRes, floodRes, landslideRes] = await Promise.all([
            fetchAssessments({ limit: 5 }),
            fetchAssessments({ hazard_type: 'flood', limit: 1 }),
            fetchAssessments({ hazard_type: 'landslide', limit: 1 }),
          ]);
          if (ignore) return;
          setRecentAssessments(recentRes.items);
          setTotalCount(recentRes.total);
          setFloodCount(floodRes.total);
          setLandslideCount(landslideRes.total);
          setRecentError(false);
        } catch {
          if (ignore) return;
          setRecentError(true);
          setRecentAssessments(null);
          setTotalCount('Unavailable');
          setFloodCount('Unavailable');
          setLandslideCount('Unavailable');
        }
      }
      fetchDashboardData();
    }
    return () => {
      ignore = true;
    };
  }, [connectionState]);

  const displayTotal = connectionState === 'unreachable' ? 'Unavailable' : totalCount;
  const displayFlood = connectionState === 'unreachable' ? 'Unavailable' : floodCount;
  const displayLandslide = connectionState === 'unreachable' ? 'Unavailable' : landslideCount;

  // Model and database status formatting
  const getDatabaseStatusText = () => {
    if (connectionState === 'checking') return 'Checking';
    if (connectionState === 'unreachable') return 'Unavailable';
    if (!systemInfo) return 'Unknown';
    if (systemInfo.database.status === 'ready') return 'Ready';
    if (systemInfo.database.status === 'not_configured') return 'Not configured';
    return 'Unavailable';
  };

  const getModelStatusText = (type: 'flood' | 'landslide') => {
    if (connectionState === 'checking') return 'Checking';
    if (connectionState === 'unreachable') return 'Unavailable';
    if (!systemInfo) return 'Unknown';
    const status = systemInfo.models[type]?.status;
    if (status === 'ready') return 'Ready';
    if (status === 'mock') return 'Mock';
    if (status === 'unavailable') return 'Not connected';
    return 'Unknown';
  };

  return (
    <div>
      <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '1.25rem' }}>Dashboard</h1>

      {/* Block 1: Assessment counts */}
      <section className="card" aria-label="Assessment counts">
        <h2 className="card-title">Assessment counts</h2>
        <div className="grid-cols-3">
          <div className="stat-box">
            <div className="stat-label">Total assessments</div>
            <div className="stat-value">{displayTotal}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Flood assessments</div>
            <div className="stat-value">{displayFlood}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Landslide assessments</div>
            <div className="stat-value">{displayLandslide}</div>
          </div>
        </div>
      </section>

      {/* Block 2: System status */}
      <section className="card" aria-label="System status">
        <div className="card-title">
          <h2>System status</h2>
          {connectionState === 'unreachable' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={refresh}
            >
              Retry connection
            </button>
          )}
        </div>
        <div className="grid-cols-4">
          <div className="stat-box">
            <div className="stat-label">Backend API</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span className={`status-badge ${connectionState}`}>
                {connectionState === 'checking' && 'Checking'}
                {connectionState === 'connected' && 'Connected'}
                {connectionState === 'unreachable' && 'Unreachable'}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Database</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getDatabaseStatusText() === 'Ready'
                    ? 'ready'
                    : getDatabaseStatusText() === 'Checking'
                    ? 'checking'
                    : 'unavailable'
                }`}
              >
                {getDatabaseStatusText()}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Flood model</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getModelStatusText('flood') === 'Ready'
                    ? 'ready'
                    : getModelStatusText('flood') === 'Mock'
                    ? 'mock'
                    : getModelStatusText('flood') === 'Checking'
                    ? 'checking'
                    : 'not-connected'
                }`}
              >
                {getModelStatusText('flood')}
              </span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Landslide model</div>
            <div style={{ marginTop: '0.5rem' }}>
              <span
                className={`status-badge ${
                  getModelStatusText('landslide') === 'Ready'
                    ? 'ready'
                    : getModelStatusText('landslide') === 'Mock'
                    ? 'mock'
                    : getModelStatusText('landslide') === 'Checking'
                    ? 'checking'
                    : 'not-connected'
                }`}
              >
                {getModelStatusText('landslide')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Block 3: Recent assessments table */}
      <section className="card" aria-label="Recent assessments">
        <div className="card-title">
          <h2>Recent assessments</h2>
          <Link to="/history" className="btn btn-secondary btn-sm">
            History
          </Link>
        </div>

        {recentError || connectionState === 'unreachable' ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-secondary)' }}>
            Unavailable
          </div>
        ) : recentAssessments === null ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-muted)' }}>
            Loading assessments...
          </div>
        ) : recentAssessments.length === 0 ? (
          <div style={{ padding: '1rem 0', color: 'var(--text-secondary)' }}>
            No assessments yet.
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hazard</th>
                  <th>Source name</th>
                  <th>Status</th>
                  <th>Mode</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentAssessments.map((item) => (
                  <tr key={item.assessment_id}>
                    <td>{item.hazard_type === 'flood' ? 'Flood' : 'Landslide'}</td>
                    <td>{item.source_name}</td>
                    <td>
                      <span className={`status-badge ${item.status}`}>
                        {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      {item.is_mock ? <MockBadge label="Mock" /> : 'Real'}
                    </td>
                    <td>{new Date(item.created_at).toLocaleString()}</td>
                    <td>
                      <Link
                        to={`/history/${item.assessment_id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
