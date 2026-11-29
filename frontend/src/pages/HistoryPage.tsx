import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { MockBadge } from '../components/MockBadge';
import { ErrorAlert } from '../components/ErrorAlert';
import { fetchAssessments, parseApiError } from '../lib/api';
import type { ApiError, Assessment } from '../types/api';

const PAGE_SIZE = 10;

export const HistoryPage: React.FC = () => {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hazardFilter, setHazardFilter] = useState<'all' | 'flood' | 'landslide'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadData() {
      try {
        const params = {
          hazard_type: hazardFilter === 'all' ? undefined : hazardFilter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        };
        const data = await fetchAssessments(params);
        if (!ignore) {
          setAssessments(data.items);
          setTotal(data.total);
          setError(null);
          setIsLoading(false);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(parseApiError(err));
          setIsLoading(false);
        }
      }
    }
    loadData();
    return () => {
      ignore = true;
    };
  }, [hazardFilter, statusFilter, page]);

  const handleHazardChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setIsLoading(true);
    setHazardFilter(e.target.value as 'all' | 'flood' | 'landslide');
    setPage(0);
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setIsLoading(true);
    setStatusFilter(e.target.value as 'all' | 'completed' | 'processing' | 'failed');
    setPage(0);
  };

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1;

  return (
    <div>
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700 }}>Assessment History</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Browse and filter historical flood and landslide evaluations stored in PostgreSQL.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Link to="/flood" className="btn btn-primary btn-sm">
            + Flood
          </Link>
          <Link to="/landslide" className="btn btn-primary btn-sm" style={{ backgroundColor: '#ea580c' }}>
            + Landslide
          </Link>
        </div>
      </div>

      <ErrorAlert error={error} onDismiss={() => setError(null)} />

      {/* Filter Toolbar */}
      <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label htmlFor="hazard-filter" className="form-label" style={{ marginBottom: 0 }}>
              Hazard:
            </label>
            <select
              id="hazard-filter"
              className="form-select"
              style={{ width: 'auto' }}
              value={hazardFilter}
              onChange={handleHazardChange}
            >
              <option value="all">All Hazards</option>
              <option value="flood">Flood Inundation</option>
              <option value="landslide">Landslide Susceptibility</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label htmlFor="status-filter" className="form-label" style={{ marginBottom: 0 }}>
              Status:
            </label>
            <select
              id="status-filter"
              className="form-select"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={handleStatusChange}
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Showing {assessments.length} of {total} records
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {isLoading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading historical assessments...
          </div>
        ) : assessments.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No assessments found matching the selected filters.
          </div>
        ) : (
          <div className="table-container" style={{ margin: 0, border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hazard</th>
                  <th>Source Name</th>
                  <th>Status</th>
                  <th>Mode</th>
                  <th>Spatial CRS</th>
                  <th>Acquisition Time</th>
                  <th>Submitted At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((item) => (
                  <tr key={item.assessment_id}>
                    <td style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                      {item.hazard_type === 'flood' ? '🌊 Flood' : '⛰️ Landslide'}
                    </td>
                    <td>{item.source_name}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          item.status === 'completed'
                            ? 'connected'
                            : item.status === 'failed'
                            ? 'unreachable'
                            : 'loading'
                        }`}
                      >
                        <span className="status-dot" />
                        {item.status}
                      </span>
                    </td>
                    <td>
                      {item.is_mock ? <MockBadge label="Mock" /> : <span className="badge-info">Real</span>}
                    </td>
                    <td>
                      {item.is_georeferenced ? (
                        <span style={{ color: 'var(--success-text)', fontSize: '0.85rem' }}>✓ EPSG</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Non-georef</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {item.acquisition_time
                        ? new Date(item.acquisition_time).toLocaleString()
                        : 'Not provided'}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <Link
                          to={`/history/${item.assessment_id}`}
                          className="btn btn-secondary btn-sm"
                        >
                          View Detail
                        </Link>
                        {item.is_georeferenced && item.status === 'completed' && (
                          <Link
                            to={`/map?assessment=${item.assessment_id}`}
                            className="btn btn-secondary btn-sm"
                            title="View on interactive GIS map"
                          >
                            🗺️ Map
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="pagination">
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0 || isLoading}
          >
            ← Previous
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1 || isLoading}
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
};
