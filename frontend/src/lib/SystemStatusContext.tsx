/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fetchApiHealth, fetchSystemInfo, parseApiError } from './api';
import type { ApiError, ApiHealthResponse, SystemInfoResponse } from '../types/api';

export type ConnectionState = 'checking' | 'connected' | 'unreachable';

export interface SystemStatusContextValue {
  connectionState: ConnectionState;
  healthData: ApiHealthResponse | null;
  systemInfo: SystemInfoResponse | null;
  error: ApiError | null;
  refresh: () => Promise<void>;
}

const SystemStatusContext = createContext<SystemStatusContextValue | undefined>(undefined);

export const SystemStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking');
  const [healthData, setHealthData] = useState<ApiHealthResponse | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const checkStatus = useCallback(async () => {
    setConnectionState('checking');
    setError(null);
    try {
      const health = await fetchApiHealth();
      setHealthData(health);
      setConnectionState('connected');
      // Fetch system diagnostics after health confirmed
      try {
        const sys = await fetchSystemInfo();
        setSystemInfo(sys);
      } catch {
        // System info failure is secondary; health is primary
      }
    } catch (err) {
      setHealthData(null);
      setSystemInfo(null);
      setError(parseApiError(err));
      setConnectionState('unreachable');
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const health = await fetchApiHealth();
        if (ignore) return;
        setHealthData(health);
        setConnectionState('connected');
        try {
          const sys = await fetchSystemInfo();
          if (ignore) return;
          setSystemInfo(sys);
        } catch {
          // secondary
        }
      } catch (err) {
        if (ignore) return;
        setHealthData(null);
        setSystemInfo(null);
        setError(parseApiError(err));
        setConnectionState('unreachable');
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <SystemStatusContext.Provider
      value={{
        connectionState,
        healthData,
        systemInfo,
        error,
        refresh: checkStatus,
      }}
    >
      {children}
    </SystemStatusContext.Provider>
  );
};

export function useSystemStatus(): SystemStatusContextValue {
  const ctx = useContext(SystemStatusContext);
  if (!ctx) {
    return {
      connectionState: 'connected',
      healthData: null,
      systemInfo: null,
      error: null,
      refresh: async () => {},
    };
  }
  return ctx;
}
