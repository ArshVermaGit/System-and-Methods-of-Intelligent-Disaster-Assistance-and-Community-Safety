import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import * as apiModule from '../lib/api';

describe('NIRVYX Frontend Navigation & Pages', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders navbar navigation links correctly', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /flood assessment/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /landslide assessment/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /interactive map/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /exposure analysis/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /history/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /system info/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('connection-status')).toHaveTextContent(/connected/i);
    });
  });

  it('renders placeholder page for flood assessment', () => {
    render(
      <MemoryRouter initialEntries={['/flood']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /flood assessment/i })).toBeInTheDocument();
    expect(screen.getByText(/scheduled for implementation in/i)).toBeInTheDocument();
    expect(screen.getByText(/Step 5 \(Hazard Pipelines\)/i)).toBeInTheDocument();
  });

  it('renders 404 page for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/nonexistent-route']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /return to dashboard/i })).toBeInTheDocument();
  });
});

describe('Dashboard Live Backend Status', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows connected state when backend /api/health responds', async () => {
    vi.spyOn(apiModule, 'fetchApiHealth').mockResolvedValue({
      status: 'running',
      application: 'NIRVYX',
      version: '1.0.0',
      environment: 'development',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    // Initial loading or fast resolution
    await waitFor(() => {
      const badge = screen.getByTestId('connection-status');
      expect(badge).toHaveTextContent(/connected/i);
    });

    expect(screen.getByText(/operational connection established with nirvyx api/i)).toBeInTheDocument();
    expect(screen.getByText('v1.0.0')).toBeInTheDocument();
  });

  it('shows unreachable state with retry button when backend fails', async () => {
    const healthSpy = vi.spyOn(apiModule, 'fetchApiHealth').mockRejectedValue(
      new Error('Network connection refused')
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      const badge = screen.getByTestId('connection-status');
      expect(badge).toHaveTextContent(/backend unreachable/i);
    });

    const retryBtn = screen.getByRole('button', { name: /retry connection/i });
    expect(retryBtn).toBeInTheDocument();

    // Click retry
    await act(async () => {
      fireEvent.click(retryBtn);
    });
    expect(healthSpy).toHaveBeenCalledTimes(2);
  });
});
